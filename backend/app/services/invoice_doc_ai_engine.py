"""
=============================================================================
MenuKit® Enterprise Document AI & Mandi Invoice Engine (v1.0 Production)
=============================================================================
Combines battle-tested computer vision preprocessing (OpenCV deskewing,
adaptive Gaussian binarization, denoising, upscaling), legacy Tamil font
transcoding (Bamini, Shreelipi, TSCII, TAB, TAM), multi-tier layout extraction
(PyMuPDF vector PDF extraction, local Tesseract OCR fallback), Indian mandi
regex tokenization, and self-healing math reconciliation.

ZERO external API cost and ZERO LLM cost. 100% local execution.
=============================================================================
"""

import os
import re
import io
import sys
import json
import logging
from typing import List, Dict, Optional, Tuple, Any
from dataclasses import dataclass, field

# Fix terminal encoding issues on Windows
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

logger = logging.getLogger("MenuKitDocAI_v1")

# Optional / Dynamic Dependencies Setup
try:
    import cv2
    import numpy as np
    HAS_CV2 = True
except ImportError:
    cv2, np = None, None
    HAS_CV2 = False
    logger.warning("OpenCV (cv2) or NumPy not installed. Vision preprocessing disabled.")

try:
    import fitz  # PyMuPDF
    HAS_FITZ = True
except ImportError:
    try:
        import pymupdf as fitz
        HAS_FITZ = True
    except ImportError:
        fitz = None
        HAS_FITZ = False
        logger.warning("PyMuPDF (fitz) not installed.")

try:
    from PIL import Image
    HAS_PIL = True
except ImportError:
    Image = None
    HAS_PIL = False

try:
    import pytesseract
    # Configure Tesseract path for Windows
    for t_candidate in [
        r"C:\Program Files\Tesseract-OCR\tesseract.exe",
        r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
    ]:
        if os.path.exists(t_candidate):
            pytesseract.pytesseract.tesseract_cmd = t_candidate
            break
    HAS_TESSERACT = True
except ImportError:
    pytesseract = None
    HAS_TESSERACT = False
    logger.warning("pytesseract not installed.")

try:
    from tamil.txt2unicode import (
        bamini2unicode,
        shreelipi2unicode,
        tscii2unicode,
        tab2unicode,
        tam2unicode,
    )
    HAS_TAMIL_CONVERTER = True
except ImportError:
    HAS_TAMIL_CONVERTER = False


# ============================================================
# 1. DATA MODELS
# ============================================================

@dataclass
class InvoiceLineItem:
    raw_text: str
    matched_name: str
    confidence: float
    quantity: float
    unit: str
    rate: float
    line_total: float
    is_math_reconciled: bool = False
    notes: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "raw_text": self.raw_text,
            "matched_name": self.matched_name,
            "confidence": round(self.confidence, 2),
            "quantity": self.quantity,
            "unit": self.unit,
            "rate": self.rate,
            "line_total": self.line_total,
            "is_math_reconciled": self.is_math_reconciled,
            "notes": self.notes or "",
        }


@dataclass
class ParsedInvoice:
    vendor_name: str
    gstin: Optional[str] = None
    bill_number: Optional[str] = None
    date: Optional[str] = None
    line_items: List[InvoiceLineItem] = field(default_factory=list)
    subtotal: float = 0.0
    tax_amount: float = 0.0
    mandi_cess_or_transport: float = 0.0
    grand_total: float = 0.0
    math_discrepancy: float = 0.0
    ocr_confidence_score: float = 0.0
    raw_text: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return {
            "vendor_name": self.vendor_name,
            "gstin": self.gstin or "",
            "bill_number": self.bill_number or "",
            "date": self.date or "",
            "line_items": [item.to_dict() for item in self.line_items],
            "subtotal": round(self.subtotal, 2),
            "tax_amount": round(self.tax_amount, 2),
            "mandi_cess_or_transport": round(self.mandi_cess_or_transport, 2),
            "grand_total": round(self.grand_total, 2),
            "math_discrepancy": round(self.math_discrepancy, 2),
            "ocr_confidence_score": round(self.ocr_confidence_score, 2),
            "raw_text": self.raw_text,
        }


# ============================================================
# 2. OPENCV COMPUTER VISION PREPROCESSOR
# ============================================================

class InvoiceVisionPreprocessor:
    """
    OpenCV computer vision pipeline for crumpled, slanted, low-contrast
    paper Mandi bills and kitchen camera snapshots.
    """

    @staticmethod
    def deskew_image(image: Any) -> Any:
        if not HAS_CV2 or image is None:
            return image
        try:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image
            coords = np.column_stack(np.where(gray > 0))
            if len(coords) < 10:
                return image
            angle = cv2.minAreaRect(coords)[-1]
            if angle < -45:
                angle = -(90 + angle)
            elif angle > 45:
                angle = 90 - angle
            else:
                angle = -angle

            if abs(angle) < 0.5 or abs(angle) > 35:
                return image  # Don't rotate if nearly upright or extreme outlier

            (h, w) = image.shape[:2]
            center = (w // 2, h // 2)
            M = cv2.getRotationMatrix2D(center, angle, 1.0)
            rotated = cv2.warpAffine(
                image, M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE
            )
            return rotated
        except Exception as e:
            logger.debug(f"Deskew failed: {e}")
            return image

    @staticmethod
    def binarize_and_denoise(image: Any) -> Any:
        """Removes kitchen grease stains, shadows, and low-contrast paper noise."""
        if not HAS_CV2 or image is None:
            return image
        try:
            gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image
            # Adaptive Thresholding for Binarization
            binary = cv2.adaptiveThreshold(
                gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 13, 3
            )
            # Denoising
            denoised = cv2.fastNlMeansDenoising(binary, h=30)
            return InvoiceVisionPreprocessor.deskew_image(denoised)
        except Exception as e:
            logger.debug(f"Binarize and denoise failed: {e}")
            return image

    @staticmethod
    def upscale_image(image: Any, min_width: int = 2000) -> Any:
        """Upscales small receipts/crops to ensure dot-matrix font sharpness."""
        if not HAS_CV2 or image is None:
            return image
        try:
            h, w = image.shape[:2]
            if w < min_width and w > 0:
                scale = min_width / float(w)
                new_w = int(w * scale)
                new_h = int(h * scale)
                return cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_CUBIC)
            return image
        except Exception:
            return image


# ============================================================
# 3. LEGACY TAMIL FONT TRANSCODER
# ============================================================

class LegacyTamilTranscoder:
    """Detects and decodes legacy 8-bit Tamil fonts (Bamini, Shreelipi, TSCII, TAB, TAM) into Unicode."""

    KNOWN_SIGNATURES = [
        'wpgup', 'craflé', 'u@fi', 'auifl', 'wpmid', 'eramn', 'eramp',
        'GsrEss', 'Ghlssain', 'L(peaT', 'flser', 'LPOI', 'sSraups',
        'Veneoriiys', 'Asre@slact', 'sLETUTE', 'Qrean®', 'Qouugparer',
        'wtlamadamhs', 'soamUgT', 'sryeiiu@SgLCUTE'
    ]

    KNOWN_TAMIL_WORDS = [
        'தக்காளி', 'வெங்காயம்', 'இஞ்சி', 'பூண்டு', 'கோழி', 'மண்டி',
        'மொத்தம்', 'விலை', 'அளவு', 'தேதி', 'ரசீது'
    ]

    @classmethod
    def convert_text(cls, text: str) -> str:
        if not HAS_TAMIL_CONVERTER or not text:
            return text

        text_lower = text.lower()
        if not any(sig in text_lower for sig in cls.KNOWN_SIGNATURES):
            return text

        candidates = {
            'bamini': bamini2unicode,
            'shreelipi': shreelipi2unicode,
            'tscii': tscii2unicode,
            'tab': tab2unicode,
            'tam': tam2unicode,
        }

        best_score = 0
        best_func = None

        for name, func in candidates.items():
            try:
                converted = func(text)
                score = sum(converted.count(w) for w in cls.KNOWN_TAMIL_WORDS)
                if score > best_score:
                    best_score = score
                    best_func = func
            except Exception:
                pass

        if best_func and best_score > 0:
            try:
                return best_func(text)
            except Exception:
                return text

        return text


# ============================================================
# 4. REGIONAL DIALECT & ALIAS DICTIONARY
# ============================================================

REGIONAL_INGREDIENT_ALIASES: Dict[str, List[str]] = {
    "Tomato": [
        "n. thakkali", "nattu thakkali", "thakkali", "tamatar", "apple tomato",
        "thakali", "நாட்டு தக்காளி", "தக்காளி"
    ],
    "Onion": [
        "chinna vengayam", "periya vengayam", "vengayam", "onion", "pyaz", "shallots",
        "sambar onion", "பெரிய வெங்காயம்", "சின்ன வெங்காயம்", "வெங்காயம்"
    ],
    "Chicken": [
        "kolikari", "koli", "broiler chicken", "curry cut chicken", "murgh", "koli kari",
        "chicken breast", "நாட்டுக்கோழி", "கோழிக்கறி", "சிக்கன்"
    ],
    "Fresh Milk": [
        "aavin milk", "aavin fresh milk", "cow milk", "doodh", "milk", "fresh milk",
        "பால்", "ஆவின் பால்"
    ],
    "Paneer": [
        "fresh paneer", "malai paneer", "cottage cheese", "paneer block", "பன்னீர்"
    ],
    "Ginger": [
        "inji", "adrak", "fresh ginger", "ginger", "இஞ்சி"
    ],
    "Garlic": [
        "poondu", "lahsun", "garlic cloves", "garlic", "பூண்டு"
    ],
    "Coriander Leaves": [
        "kothamalli", "koththamalli", "dhaniya patta", "coriander", "cilantro",
        "கொத்தமல்லி", "கொத்தமல்லி தழை"
    ],
    "Curry Leaves": [
        "kariveppilai", "karivepilai", "kadi patta", "curry leaf", "கறிவேப்பிலை"
    ],
    "Green Chilli": [
        "pachai milagai", "hari mirch", "green chili", "chilli", "பச்சை மிளகாய்"
    ],
    "Potato": [
        "urulaikilangu", "urulai", "aloo", "potato", "உருளைக்கிழங்கு"
    ],
    "Mutton": [
        "aatukari", "mutton", "gosht", "goat meat", "ஆட்டுக்கறி", "மட்டன்"
    ],
    "Fish": [
        "meen", "vanjaram", "sheela", "fish fillet", "fresh fish", "மீன்"
    ],
    "Basmati Rice": [
        "arisi", "biryani arisi", "chawal", "basmati", "dawat basmati", "பாஸ்மதி அரிசி", "அரிசி"
    ],
    "Cooking Oil": [
        "enna", "kadala enna", "nallennai", "refined sunflower oil", "oil", "எண்ணெய்"
    ],
    "Ghee": [
        "nei", "desi ghee", "cow ghee", "நெய்"
    ],
}


# ============================================================
# 5. INDIAN MANDI REGEX & HEURISTICS PARSER
# ============================================================

class IndianMandiInvoiceParser:
    """Extracts vendor info, dates, and tokenizes line items with dialect awareness."""

    GSTIN_PATTERN = r'\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}\b'
    DATE_PATTERNS = [
        r'\b(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})\b',
        r'Date\s*[:\s]\s*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})',
        r'தேதி\s*[:\s]\s*(\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4})',
    ]

    UNIT_PATTERNS = r'(?:kg|kgs|kilo|g|gm|gms|gram|ltr|ltrs|liter|l|ml|pkts|pkt|packet|packets|bdl|bundle|nos|no|piece|pieces|bag|bags|crate|crates|tin|can|box)'

    @classmethod
    def match_ingredient_alias(cls, raw_item_name: str) -> Tuple[str, float]:
        clean_name = raw_item_name.strip().lower()
        clean_name = re.sub(r'^[0-9\.\-\)\(\s]+', '', clean_name).strip()

        best_match = raw_item_name.strip().title()
        best_conf = 0.50

        for standard_name, aliases in REGIONAL_INGREDIENT_ALIASES.items():
            if standard_name.lower() in clean_name:
                return standard_name, 0.98

            for alias in aliases:
                if alias in clean_name:
                    return standard_name, 0.95
                # Token overlap
                alias_words = set(alias.split())
                name_words = set(clean_name.split())
                overlap = len(alias_words.intersection(name_words))
                if overlap > 0 and len(alias_words) > 0:
                    score = 0.70 + (0.25 * (overlap / len(alias_words)))
                    if score > best_conf:
                        best_conf = score
                        best_match = standard_name

        return best_match, best_conf

    @classmethod
    def parse_text(cls, text: str) -> ParsedInvoice:
        invoice = ParsedInvoice(vendor_name="Sri Murugan Mandi", raw_text=text)
        lines = [line.strip() for line in text.splitlines() if line.strip()]

        # 1. Vendor Name
        for line in lines[:5]:
            if any(k in line.lower() for k in ["mandi", "vegetable", "provision", "traders", "supplies", "enterprises", "store", "dairy", "foods", "மண்டி"]):
                invoice.vendor_name = line
                break

        # 2. GSTIN
        gstin_match = re.search(cls.GSTIN_PATTERN, text, re.IGNORECASE)
        if gstin_match:
            invoice.gstin = gstin_match.group(0).upper()

        # 3. Date
        for dp in cls.DATE_PATTERNS:
            date_match = re.search(dp, text, re.IGNORECASE)
            if date_match:
                invoice.date = date_match.group(1)
                break

        # 4. Bill Number
        bill_match = re.search(r'\b(?:Bill|Invoice|Receipt|Slip|Inv)\s*(?:No\.?|#)?\s*[:\s]?\s*([A-Za-z0-9\-\/]+)', text, re.IGNORECASE)
        if bill_match:
            invoice.bill_number = bill_match.group(1)

        # 5. Line Items Extraction
        # Pattern A: "Tomato 25kg @ 32 = 800" / "Tomato 25kg 32 800"
        pattern_a = re.compile(
            r'^\s*(?:\d+[\.\)\-]\s*)?([A-Za-z\u0B80-\u0BFF\s\.\,\'\-]+?)\s+'
            r'(\d+(?:\.\d+)?)\s*(' + cls.UNIT_PATTERNS + r')\b'
            r'(?:\s*[@\*\-]\s*|\s+Rs\.?\s*|\s+INR\s*|\s+)?'
            r'(\d+(?:\.\d+)?)?'
            r'(?:\s*[=\-]\s*|\s+)?'
            r'(\d+(?:\.\d+)?)?\s*$',
            re.IGNORECASE
        )

        # Pattern B: "25kg Tomato @ 32"
        pattern_b = re.compile(
            r'^\s*(?:\d+[\.\)\-]\s*)?(\d+(?:\.\d+)?)\s*(' + cls.UNIT_PATTERNS + r')\s+'
            r'([A-Za-z\u0B80-\u0BFF\s\.\,\'\-]+?)'
            r'(?:\s*[@\*\-]\s*|\s+Rs\.?\s*|\s+)?'
            r'(\d+(?:\.\d+)?)?'
            r'(?:\s*[=\-]\s*|\s+)?'
            r'(\d+(?:\.\d+)?)?\s*$',
            re.IGNORECASE
        )

        for line in lines:
            line_clean = re.sub(r'[\r\t]', ' ', line).strip()
            # Skip header/footer totals
            if any(k in line_clean.lower() for k in ["total", "subtotal", "gstin", "date", "bill no", "phone", "cash", "upi", "received", "balance", "sign", "மொத்தம்"]):
                # Extract grand total
                tot_match = re.search(r'(?:total|grand total|net amount|மொத்தம்)\s*[:\sRs\.INR]*(\d+(?:\.\d+)?)', line_clean, re.IGNORECASE)
                if tot_match:
                    try:
                        invoice.grand_total = float(tot_match.group(1))
                    except ValueError:
                        pass
                continue

            match_a = pattern_a.match(line_clean)
            if match_a:
                item_name, qty_str, unit_str, rate_str, total_str = match_a.groups()
                qty = float(qty_str)
                unit = unit_str.lower()
                rate = float(rate_str) if rate_str else 0.0
                total = float(total_str) if total_str else 0.0

                matched_name, conf = cls.match_ingredient_alias(item_name)
                invoice.line_items.append(
                    InvoiceLineItem(
                        raw_text=line_clean,
                        matched_name=matched_name,
                        confidence=conf,
                        quantity=qty,
                        unit=unit,
                        rate=rate,
                        line_total=total,
                    )
                )
                continue

            match_b = pattern_b.match(line_clean)
            if match_b:
                qty_str, unit_str, item_name, rate_str, total_str = match_b.groups()
                qty = float(qty_str)
                unit = unit_str.lower()
                rate = float(rate_str) if rate_str else 0.0
                total = float(total_str) if total_str else 0.0

                matched_name, conf = cls.match_ingredient_alias(item_name)
                invoice.line_items.append(
                    InvoiceLineItem(
                        raw_text=line_clean,
                        matched_name=matched_name,
                        confidence=conf,
                        quantity=qty,
                        unit=unit,
                        rate=rate,
                        line_total=total,
                    )
                )
                continue

        return invoice


# ============================================================
# 6. SELF-HEALING ARITHMETIC & SEQUENCE ENGINE
# ============================================================

class SequenceAndMathHealer:
    """Cross-checks arithmetic, auto-reconciles blurred rates/quantities, and checks totals."""

    @classmethod
    def heal(cls, invoice: ParsedInvoice) -> ParsedInvoice:
        computed_subtotal = 0.0

        for item in invoice.line_items:
            # Case 1: Qty and Rate exist, but Line Total is missing or garbled
            if item.quantity > 0 and item.rate > 0:
                expected_total = round(item.quantity * item.rate, 2)
                if item.line_total <= 0 or abs(item.line_total - expected_total) > 2.0:
                    item.line_total = expected_total
                    item.is_math_reconciled = True
                    item.notes = "Line total auto-computed from Qty * Rate"
                else:
                    item.is_math_reconciled = True

            # Case 2: Line Total and Qty exist, Rate was missed/blurred
            elif item.quantity > 0 and item.line_total > 0 and item.rate <= 0:
                item.rate = round(item.line_total / item.quantity, 2)
                item.is_math_reconciled = True
                item.notes = "Rate auto-computed from Total / Qty"

            # Case 3: Line Total and Rate exist, Qty was blurred
            elif item.line_total > 0 and item.rate > 0 and item.quantity <= 0:
                item.quantity = round(item.line_total / item.rate, 2)
                item.is_math_reconciled = True
                item.notes = "Quantity auto-computed from Total / Rate"

            computed_subtotal += item.line_total

        invoice.subtotal = round(computed_subtotal, 2)
        if invoice.grand_total <= 0:
            invoice.grand_total = invoice.subtotal
        else:
            diff = invoice.grand_total - invoice.subtotal
            if abs(diff) > 1.0:
                invoice.math_discrepancy = round(diff, 2)
                invoice.mandi_cess_or_transport = round(diff, 2)

        # Average confidence
        if invoice.line_items:
            avg_conf = sum(item.confidence for item in invoice.line_items) / len(invoice.line_items)
            invoice.ocr_confidence_score = round(avg_conf, 2)
        else:
            invoice.ocr_confidence_score = 0.50

        return invoice


# ============================================================
# 7. MULTI-TIER EXTRACTION & MASTER ORCHESTRATOR
# ============================================================

class InvoiceIntelligencePipeline:
    """
    Production Document AI Engine for MenuKit Invoices and Mandi Bills.
    Executes 100% locally with zero external API / LLM cost.
    """

    def __init__(self, default_lang: str = "eng+tam"):
        self.default_lang = default_lang
        self.preprocessor = InvoiceVisionPreprocessor()

    def extract_text_from_pdf(self, pdf_bytes: bytes) -> str:
        """PyMuPDF vector text extraction with column-aware block sorting."""
        if not HAS_FITZ:
            return ""
        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
            extracted_pages = []
            for page in doc:
                blocks = page.get_text("blocks", sort=True)
                blocks.sort(key=lambda b: (b[1], b[0]))
                page_text = "\n".join(b[4] for b in blocks if b[6] == 0)
                extracted_pages.append(page_text)
            doc.close()
            return "\n".join(extracted_pages)
        except Exception as e:
            logger.warning(f"PyMuPDF vector extraction error: {e}")
            return ""

    def extract_text_from_image(self, img_bytes: bytes) -> str:
        """OpenCV vision preprocessing + local Tesseract OCR."""
        if not HAS_TESSERACT or not HAS_PIL:
            logger.warning("pytesseract or PIL not available.")
            return ""

        try:
            pil_img = Image.open(io.BytesIO(img_bytes))

            if HAS_CV2:
                # Convert PIL to CV2 image
                np_img = np.array(pil_img)
                if len(np_img.shape) == 3 and np_img.shape[2] == 3:
                    cv_img = cv2.cvtColor(np_img, cv2.COLOR_RGB2BGR)
                else:
                    cv_img = np_img

                # Step A: Upscale
                cv_upscaled = self.preprocessor.upscale_image(cv_img, min_width=2000)
                # Step B: Binarize & Denoise & Deskew
                cv_cleaned = self.preprocessor.binarize_and_denoise(cv_upscaled)
                pil_img = Image.fromarray(cv_cleaned)

            if pil_img.mode in ('RGBA', 'P', 'LA', 'L'):
                pil_img = pil_img.convert('RGB')

            # Run Tesseract with uniform block / table page segmentation mode
            ocr_text = pytesseract.image_to_string(
                pil_img, lang=self.default_lang, config="--psm 6"
            )

            # Fallback to sparse text / column mode if PSM 6 produced minimal output
            if len(ocr_text.strip()) < 30:
                fallback_text = pytesseract.image_to_string(
                    pil_img, lang=self.default_lang, config="--psm 4"
                )
                if len(fallback_text.strip()) > len(ocr_text.strip()):
                    ocr_text = fallback_text

            return ocr_text
        except Exception as e:
            logger.error(f"Image OCR extraction failed: {e}")
            return ""

    def process_bytes(self, file_bytes: bytes, filename: str = "") -> ParsedInvoice:
        """Master orchestrator method accepting raw file bytes."""
        is_pdf = filename.lower().endswith(".pdf") or file_bytes.startswith(b"%PDF")
        raw_text = ""

        if is_pdf:
            raw_text = self.extract_text_from_pdf(file_bytes)
            # If PDF text layer is empty (scanned PDF), render first page to image & OCR
            if len(raw_text.strip()) < 40 and HAS_FITZ:
                try:
                    doc = fitz.open(stream=file_bytes, filetype="pdf")
                    page = doc.load_page(0)
                    pix = page.get_pixmap(matrix=fitz.Matrix(2.0, 2.0))
                    raw_text = self.extract_text_from_image(pix.tobytes("png"))
                    doc.close()
                except Exception as e:
                    logger.warning(f"Scanned PDF render failed: {e}")
        else:
            raw_text = self.extract_text_from_image(file_bytes)

        # Legacy font transcoding
        raw_text = LegacyTamilTranscoder.convert_text(raw_text)

        # Indian Mandi parser
        parsed = IndianMandiInvoiceParser.parse_text(raw_text)

        # Self-healing arithmetic engine
        healed = SequenceAndMathHealer.heal(parsed)

        return healed
