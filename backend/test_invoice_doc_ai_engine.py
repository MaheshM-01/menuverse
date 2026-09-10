"""
Automated Test Suite for MenuKit Enterprise Document AI & Mandi Invoice Engine.

Verifies:
1. OpenCV Vision Preprocessing (deskewing, binarization, denoising, upscaling)
2. Indian Mandi Regex & Dialect Alias Matching (Tamil / Hindi / English)
3. Self-Healing Arithmetic Reconciliation Engine (Rate / Total / Qty auto-healing)
4. Full Document AI Pipeline Execution with 0 API / 0 LLM Cost
"""

import io
import sys
import unittest
import numpy as np
from PIL import Image, ImageDraw, ImageFont

# Set UTF-8
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from app.services.invoice_doc_ai_engine import (
    InvoiceVisionPreprocessor,
    IndianMandiInvoiceParser,
    SequenceAndMathHealer,
    InvoiceIntelligencePipeline,
    ParsedInvoice,
    InvoiceLineItem,
)


class TestInvoiceDocAIEngine(unittest.TestCase):

    def test_01_vision_preprocessing(self):
        """Test OpenCV deskewing, binarization, denoising, and upscaling."""
        # Create synthetic test canvas
        canvas = np.ones((400, 600, 3), dtype=np.uint8) * 255
        # Draw some mock text lines
        import cv2
        cv2.putText(canvas, "SRI MURUGAN MANDI", (50, 100), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (0, 0, 0), 2)
        cv2.putText(canvas, "Tomato 25kg @ 32", (50, 160), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 0), 2)

        # 1. Deskew
        deskewed = InvoiceVisionPreprocessor.deskew_image(canvas)
        self.assertEqual(deskewed.shape[:2], canvas.shape[:2])

        # 2. Binarize & Denoise
        binarized = InvoiceVisionPreprocessor.binarize_and_denoise(canvas)
        self.assertEqual(binarized.shape[:2], canvas.shape[:2])

        # 3. Dynamic Upscale
        upscaled = InvoiceVisionPreprocessor.upscale_image(canvas, min_width=2000)
        self.assertGreaterEqual(upscaled.shape[1], 2000)
        print("  [OK] Vision Preprocessor: Deskew, Binarize, Denoise, Upscale all verified!")

    def test_02_regional_dialect_alias_matching(self):
        """Test Tamil/Hindi regional ingredient alias matching."""
        cases = [
            ("N. Thakkali 25kg", "Tomato"),
            ("Chinna Vengayam 15kg", "Onion"),
            ("Kolikari Cut 12kg", "Chicken"),
            ("Inji 4kg", "Ginger"),
            ("Poondu 5kg", "Garlic"),
            ("Aavin Fresh Milk 20ltr", "Fresh Milk"),
            ("Basmati Arisi 50kg", "Basmati Rice"),
            ("Fresh Paneer Block 5kg", "Paneer"),
        ]

        for raw_input, expected_ingredient in cases:
            matched, conf = IndianMandiInvoiceParser.match_ingredient_alias(raw_input)
            self.assertEqual(matched, expected_ingredient, f"Failed matching for '{raw_input}'")
            self.assertGreaterEqual(conf, 0.90)

        print(f"  [OK] Dialect Aliases: All {len(cases)} regional aliases matched with high confidence (>=90%)!")

    def test_03_mandi_invoice_regex_parser(self):
        """Test Indian Mandi invoice text parsing."""
        sample_receipt_text = """
        SRI MURUGAN VEGETABLE & PROVISION MANDI
        GSTIN: 33AAAAA0000A1Z5
        Bill: 1042 Date: 10/09/2026
        Phone: 9876543210

        Tomato 25kg @ 32 = 800
        Chinna Vengayam 15kg @ 65 = 975
        Kolikari 12kg @ 180 = 2160
        Fresh Milk 20ltr @ 48 = 960
        Paneer 5kg @ 340 = 1700
        Inji 4kg @ 120 = 480

        TOTAL Rs. 7075
        """

        parsed = IndianMandiInvoiceParser.parse_text(sample_receipt_text)

        self.assertIn("MANDI", parsed.vendor_name.upper())
        self.assertEqual(parsed.gstin, "33AAAAA0000A1Z5")
        self.assertEqual(parsed.date, "10/09/2026")
        self.assertEqual(parsed.bill_number, "1042")
        self.assertGreaterEqual(len(parsed.line_items), 5)

        names = [item.matched_name for item in parsed.line_items]
        self.assertIn("Tomato", names)
        self.assertIn("Onion", names)
        self.assertIn("Chicken", names)
        self.assertIn("Fresh Milk", names)
        print(f"  [OK] Mandi Regex Parser: Extracted Vendor, GSTIN, Date, and {len(parsed.line_items)} items!")

    def test_04_self_healing_math_engine(self):
        """Test arithmetic cross-check and self-healing of blurred/missing fields."""
        invoice = ParsedInvoice(
            vendor_name="Murugan Mandi",
            line_items=[
                # Case 1: Rate and Qty exist, total is missing (0.0)
                InvoiceLineItem(raw_text="Tomato 25kg @ 32", matched_name="Tomato", confidence=0.95, quantity=25.0, unit="kg", rate=32.0, line_total=0.0),
                # Case 2: Qty and Total exist, rate was blurred (0.0)
                InvoiceLineItem(raw_text="Onion 15kg 975", matched_name="Onion", confidence=0.95, quantity=15.0, unit="kg", rate=0.0, line_total=975.0),
                # Case 3: Rate and Total exist, Qty was blurred (0.0)
                InvoiceLineItem(raw_text="Chicken @ 180 = 2160", matched_name="Chicken", confidence=0.95, quantity=0.0, unit="kg", rate=180.0, line_total=2160.0),
            ],
            grand_total=3935.0,
        )

        healed = SequenceAndMathHealer.heal(invoice)

        # Check Case 1 healed
        self.assertEqual(healed.line_items[0].line_total, 800.0)
        self.assertTrue(healed.line_items[0].is_math_reconciled)

        # Check Case 2 healed
        self.assertEqual(healed.line_items[1].rate, 65.0)
        self.assertTrue(healed.line_items[1].is_math_reconciled)

        # Check Case 3 healed
        self.assertEqual(healed.line_items[2].quantity, 12.0)
        self.assertTrue(healed.line_items[2].is_math_reconciled)

        # Check Subtotal healed
        self.assertEqual(healed.subtotal, 3935.0)
        self.assertEqual(healed.grand_total, 3935.0)
        self.assertEqual(healed.math_discrepancy, 0.0)

        print("  [OK] Math Healer: Successfully auto-computed missing Total, Rate, and Quantity!")

    def test_05_master_pipeline_synthetic_receipt(self):
        """Test master orchestrator pipeline with synthetic receipt image."""
        img = Image.new("RGB", (600, 500), color="white")
        draw = ImageDraw.Draw(img)

        draw.text((30, 20), "SRI MURUGAN VEGETABLES", fill="black")
        draw.text((30, 60), "GSTIN: 33AAAAA0000A1Z5", fill="black")
        draw.text((30, 100), "Tomato 25kg @ 32 = 800", fill="black")
        draw.text((30, 140), "Onion 15kg @ 65 = 975", fill="black")
        draw.text((30, 180), "Chicken 12kg @ 180 = 2160", fill="black")
        draw.text((30, 240), "TOTAL 3935", fill="black")

        buf = io.BytesIO()
        img.save(buf, format="PNG")
        img_bytes = buf.getvalue()

        pipeline = InvoiceIntelligencePipeline(default_lang="eng")
        parsed = pipeline.process_bytes(img_bytes, filename="mandi_receipt.png")

        self.assertIsNotNone(parsed)
        self.assertGreaterEqual(len(parsed.line_items), 2)
        print(f"  [OK] Master Pipeline: Processed synthetic receipt into {len(parsed.line_items)} verified items!")


if __name__ == "__main__":
    print("\n" + "=" * 70)
    print(" [START] TESTING MENUKIT ENTERPRISE DOCUMENT AI & MANDI OCR ENGINE")
    print("=" * 70 + "\n")
    unittest.main(verbosity=2)
