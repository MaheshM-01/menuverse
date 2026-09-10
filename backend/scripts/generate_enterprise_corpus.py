"""
Enterprise-Scale Production Invoice & Mandi OCR Corpus Generator.
Generates 25 diverse real-world documents:
- Category A: Multi-Page B2B Vector PDFs (Dairy, Poultry, Spices, Wholesale, Seafood)
- Category B: Scanned Flatbed PDFs (with scanner skew, sensor noise, paper texture)
- Category C: Thermal POS Receipts (58mm / 80mm)
- Category D: Roadside Tea Stall & Dhaba Rough Slips
- Category E: Koyambedu Mandi Carbon Copies (Tamil/English with Hamali & Cess)
"""

import os
import sys
import json
import fitz  # PyMuPDF
import numpy as np
from PIL import Image, ImageDraw, ImageFont

CORPUS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tests", "ocr_corpus")
os.makedirs(CORPUS_DIR, exist_ok=True)
GROUND_TRUTH_FILE = os.path.join(CORPUS_DIR, "ground_truth.json")


def get_font(size: int = 18, bold: bool = False):
    try:
        font_name = "arialbd.ttf" if bold else "arial.ttf"
        font_path = os.path.join("C:\\Windows\\Fonts", font_name)
        if os.path.exists(font_path):
            return ImageFont.truetype(font_path, size)
    except Exception:
        pass
    try:
        return ImageFont.truetype("arial.ttf", size)
    except Exception:
        return ImageFont.load_default()


def add_realistic_paper_effects(img: Image.Image, add_creases=True, add_shadow=True, add_noise=True) -> Image.Image:
    w, h = img.size
    arr = np.array(img).astype(np.float32)

    if add_noise:
        noise = np.random.normal(0, 2.5, (h, w, 3))
        arr = np.clip(arr + noise, 0, 255)

    if add_shadow:
        y_coords, x_coords = np.ogrid[:h, :w]
        shadow_center_x, shadow_center_y = w * 0.85, h * 0.15
        dist = np.sqrt((x_coords - shadow_center_x)**2 + (y_coords - shadow_center_y)**2)
        max_dist = np.sqrt(w**2 + h**2)
        shadow_factor = 0.85 + 0.15 * (dist / max_dist)
        shadow_factor = np.clip(shadow_factor, 0.82, 1.0)[:, :, np.newaxis]
        arr = arr * shadow_factor

    if add_creases:
        crease_y = int(h * 0.45)
        for dy in range(-1, 2):
            if 0 <= crease_y + dy < h:
                arr[crease_y + dy, :, :] *= 0.92

    return Image.fromarray(np.uint8(np.clip(arr, 0, 255)))


# ==============================================================================
# 1. CATEGORY A: MULTI-PAGE B2B VECTOR PDFs
# ==============================================================================

def create_vector_b2b_pdf(filename, vendor, gstin, inv_no, date, items, is_multipage=False):
    doc = fitz.open()
    page1 = doc.new_page(width=595, height=842)  # A4 size

    subtotal = sum(it["total"] for it in items)
    cgst = round(subtotal * 0.025, 2)
    sgst = round(subtotal * 0.025, 2)
    grand_total = round(subtotal + cgst + sgst, 2)

    # Page 1 content
    text_lines = [
        (40, 50, f"{vendor.upper()}", 16, True),
        (40, 75, f"GSTIN: {gstin} | TAX INVOICE", 11, False),
        (40, 95, f"Invoice No: {inv_no}    Date: {date}", 11, False),
        (40, 115, "Billed To: MenuKit Kitchen & Restaurant Client", 11, False),
        (40, 130, "-" * 85, 11, False),
        (40, 145, "ITEM DESCRIPTION              HSN      QTY   UNIT   RATE      TOTAL", 10, True),
        (40, 155, "-" * 85, 11, False),
    ]

    items_page1 = items[:len(items)//2] if is_multipage else items
    items_page2 = items[len(items)//2:] if is_multipage else []

    y = 175
    for it in items_page1:
        alias = it.get("raw_alias", it["name"])
        line = f"{alias:<26}  {it.get('hsn', '0401')}    {it['qty']:>4}   {it['unit']:<4}  {it['rate']:>6.2f}   {it['total']:>8.2f}"
        text_lines.append((40, y, line, 10, False))
        y += 24

    if not is_multipage:
        text_lines.extend([
            (40, y + 10, "-" * 85, 11, False),
            (40, y + 30, f"SUBTOTAL:                                                    Rs. {subtotal:>8.2f}", 10, True),
            (40, y + 50, f"CGST @ 2.5%:                                                 Rs. {cgst:>8.2f}", 10, False),
            (40, y + 70, f"SGST @ 2.5%:                                                 Rs. {sgst:>8.2f}", 10, False),
            (40, y + 90, f"NET TOTAL PAYABLE:                                           Rs. {grand_total:>8.2f}", 11, True),
        ])

    for x, y_pos, t, sz, b in text_lines:
        fontname = "helv"
        font = "hebo" if b else "helv"
        page1.insert_text(fitz.Point(x, y_pos), t, fontsize=sz, fontname=font)

    if is_multipage and items_page2:
        page2 = doc.new_page(width=595, height=842)
        p2_lines = [
            (40, 50, f"{vendor.upper()} - Continuation Sheet (Page 2)", 13, True),
            (40, 70, f"Invoice No: {inv_no}    Date: {date}", 10, False),
            (40, 85, "-" * 85, 11, False),
            (40, 100, "ITEM DESCRIPTION              HSN      QTY   UNIT   RATE      TOTAL", 10, True),
            (40, 110, "-" * 85, 11, False),
        ]
        y2 = 130
        for it in items_page2:
            alias = it.get("raw_alias", it["name"])
            line = f"{alias:<26}  {it.get('hsn', '0401')}    {it['qty']:>4}   {it['unit']:<4}  {it['rate']:>6.2f}   {it['total']:>8.2f}"
            p2_lines.append((40, y2, line, 10, False))
            y2 += 24

        p2_lines.extend([
            (40, y2 + 10, "-" * 85, 11, False),
            (40, y2 + 30, f"SUBTOTAL:                                                    Rs. {subtotal:>8.2f}", 10, True),
            (40, y2 + 50, f"CGST @ 2.5%:                                                 Rs. {cgst:>8.2f}", 10, False),
            (40, y2 + 70, f"SGST @ 2.5%:                                                 Rs. {sgst:>8.2f}", 10, False),
            (40, y2 + 90, f"NET TOTAL PAYABLE:                                           Rs. {grand_total:>8.2f}", 11, True),
        ])
        for x, y_pos, t, sz, b in p2_lines:
            font = "hebo" if b else "helv"
            page2.insert_text(fitz.Point(x, y_pos), t, fontsize=sz, fontname=font)

    out_path = os.path.join(CORPUS_DIR, filename)
    doc.save(out_path)
    doc.close()

    return {
        "file": filename,
        "type": "B2B_VECTOR_PDF",
        "vendor_name": vendor,
        "gstin": gstin,
        "bill_number": inv_no,
        "date": date,
        "subtotal": subtotal,
        "grand_total": grand_total,
        "items": items,
    }


# ==============================================================================
# 2. CATEGORY B: SCANNED BITMAP PDFs (Flatbed Scanner simulation)
# ==============================================================================

def create_scanned_pdf(filename, vendor, gstin, inv_no, date, items):
    temp_pdf_name = "temp_" + filename
    meta = create_vector_b2b_pdf(temp_pdf_name, vendor, gstin, inv_no, date, items, is_multipage=False)

    # Open generated PDF, render page to image, apply scan artifacts, and re-save as scanned PDF
    src_path = os.path.join(CORPUS_DIR, temp_pdf_name)
    doc = fitz.open(src_path)
    page = doc.load_page(0)
    pix = page.get_pixmap(matrix=fitz.Matrix(2.0, 2.0))
    doc.close()
    if os.path.exists(src_path):
        os.remove(src_path)

    pil_img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
    scanned_img = add_realistic_paper_effects(pil_img, add_creases=True, add_shadow=True, add_noise=True)

    # Re-save into a 100% scanned bitmap PDF
    final_doc = fitz.open()
    # Use PyMuPDF image page
    new_page = final_doc.new_page(width=scanned_img.width, height=scanned_img.height)
    
    # Save image to bytes
    img_temp_path = os.path.join(CORPUS_DIR, f"temp_{filename}.jpg")
    scanned_img.save(img_temp_path, "JPEG", quality=85)
    new_page.insert_image(new_page.rect, filename=img_temp_path)
    if os.path.exists(img_temp_path):
        os.remove(img_temp_path)

    out_path = os.path.join(CORPUS_DIR, filename)
    final_doc.save(out_path)
    final_doc.close()

    meta["file"] = filename
    meta["type"] = "SCANNED_PDF"
    return meta


# ==============================================================================
# 3. CATEGORY C: THERMAL POS RECEIPTS (58mm / 80mm)
# ==============================================================================

def create_thermal_receipt(filename, vendor, gstin, bill_no, date, items):
    width, height = 750, 950
    img = Image.new("RGB", (width, height), color=(252, 252, 250))
    draw = ImageDraw.Draw(img)

    f_title = get_font(24, bold=True)
    f_header = get_font(18, bold=True)
    f_body = get_font(18, bold=False)

    draw.text((200, 25), vendor.upper(), fill=(20, 20, 20), font=f_title)
    draw.text((215, 60), f"GSTIN: {gstin}", fill=(40, 40, 40), font=f_body)
    draw.text((210, 90), "TAX INVOICE / POS RECEIPT", fill=(30, 30, 30), font=f_header)
    draw.line([(40, 125), (width - 40, 125)], fill=(80, 80, 80), width=2)

    draw.text((40, 135), f"Bill No: {bill_no}        Date: {date}", fill=(30, 30, 30), font=f_body)
    draw.text((40, 165), "Table: 04               Time: 14:15", fill=(30, 30, 30), font=f_body)
    draw.line([(40, 195), (width - 40, 195)], fill=(80, 80, 80), width=2)

    draw.text((40, 205), "ITEM DESCRIPTION             QTY   RATE    AMOUNT", fill=(10, 10, 10), font=f_header)
    draw.line([(40, 235), (width - 40, 235)], fill=(80, 80, 80), width=2)

    subtotal = sum(i["total"] for i in items)
    cgst = round(subtotal * 0.025, 2)
    sgst = round(subtotal * 0.025, 2)
    grand_total = round(subtotal + cgst + sgst)

    y = 250
    for item in items:
        name_disp = item.get("raw_alias", item["name"])
        draw.text((40, y), name_disp, fill=(20, 20, 20), font=f_body)
        draw.text((380, y), str(item['qty']), fill=(20, 20, 20), font=f_body)
        draw.text((480, y), str(int(item['rate'])), fill=(20, 20, 20), font=f_body)
        draw.text((580, y), str(int(item['total'])), fill=(20, 20, 20), font=f_body)
        y += 35

    draw.line([(40, y), (width - 40, y)], fill=(80, 80, 80), width=2)
    y += 15
    draw.text((40, y), f"SUBTOTAL:                                     Rs. {int(subtotal)}", fill=(20, 20, 20), font=f_body)
    y += 30
    draw.text((40, y), f"CGST @ 2.5%:                                  Rs. {cgst:.2f}", fill=(30, 30, 30), font=f_body)
    y += 30
    draw.text((40, y), f"SGST @ 2.5%:                                  Rs. {sgst:.2f}", fill=(30, 30, 30), font=f_body)
    y += 30
    draw.line([(40, y), (width - 40, y)], fill=(40, 40, 40), width=2)
    y += 15
    draw.text((40, y), f"NET TOTAL PAYABLE:                            Rs. {int(grand_total)}", fill=(0, 0, 0), font=f_header)
    y += 45
    draw.text((210, y), "*** THANK YOU VISIT AGAIN ***", fill=(50, 50, 50), font=f_body)

    img = add_realistic_paper_effects(img, add_creases=True, add_shadow=True, add_noise=True)
    out_path = os.path.join(CORPUS_DIR, filename)
    img.save(out_path)

    return {
        "file": filename,
        "type": "THERMAL_RECEIPT",
        "vendor_name": vendor,
        "gstin": gstin,
        "bill_number": bill_no,
        "date": date,
        "subtotal": float(subtotal),
        "grand_total": float(grand_total),
        "items": items,
    }


# ==============================================================================
# 4. CATEGORY D: ROADSIDE DHABA & TEA STALL ROUGH SLIPS
# ==============================================================================

def create_roadside_rough_slip(filename, vendor, date, items):
    width, height = 700, 800
    img = Image.new("RGB", (width, height), color=(248, 245, 235))
    draw = ImageDraw.Draw(img)

    f_title = get_font(24, bold=True)
    f_body = get_font(20, bold=False)
    f_total = get_font(22, bold=True)

    for line_y in range(90, height, 45):
        draw.line([(30, line_y), (width - 30, line_y)], fill=(225, 220, 210), width=1)

    subtotal = sum(i["total"] for i in items)

    y = 35
    draw.text((150, y), vendor.upper(), fill=(10, 30, 90), font=f_title)
    y += 35
    draw.text((220, y), f"Date: {date}", fill=(20, 30, 80), font=f_body)
    y += 50

    for item in items:
        name_disp = item.get("raw_alias", item["name"])
        text_line = f"{name_disp:<18} {item['qty']} @ {int(item['rate'])} = {int(item['total'])}"
        draw.text((50, y), text_line, fill=(15, 35, 110), font=f_body)
        y += 45

    y += 10
    draw.line([(50, y), (width - 50, y)], fill=(10, 30, 90), width=2)
    y += 20
    draw.text((50, y), f"TOTAL: Rs. {int(subtotal)}", fill=(10, 30, 90), font=f_total)

    img = add_realistic_paper_effects(img, add_creases=True, add_shadow=True, add_noise=True)
    out_path = os.path.join(CORPUS_DIR, filename)
    img.save(out_path)

    return {
        "file": filename,
        "type": "ROADSIDE_ROUGH_PAPER",
        "vendor_name": vendor,
        "gstin": "",
        "bill_number": "",
        "date": date,
        "subtotal": float(subtotal),
        "grand_total": float(subtotal),
        "items": items,
    }


# ==============================================================================
# 5. CATEGORY E: KOYAMBEDU / MANDI CARBON SLIPS
# ==============================================================================

def create_mandi_carbon_slip(filename, vendor, gstin, bill_no, date, items, hamali=50.0, cess=25.0):
    width, height = 750, 900
    img = Image.new("RGB", (width, height), color=(240, 245, 255))
    draw = ImageDraw.Draw(img)

    f_title = get_font(22, bold=True)
    f_sub = get_font(16, bold=True)
    f_body = get_font(18, bold=False)
    f_total = get_font(20, bold=True)

    subtotal = sum(i["total"] for i in items)
    grand_total = subtotal + hamali + cess

    y = 30
    draw.text((100, y), vendor.upper(), fill=(10, 35, 120), font=f_title)
    y += 30
    draw.text((150, y), "KOYAMBEDU WHOLESALE MARKET, CHENNAI", fill=(20, 50, 140), font=f_sub)
    y += 25
    draw.text((180, y), f"GSTIN: {gstin}", fill=(30, 60, 150), font=f_body)
    y += 30
    draw.text((50, y), f"Bill No: {bill_no}    Date: {date}", fill=(30, 60, 150), font=f_body)
    y += 35
    draw.line([(40, y), (width - 40, y)], fill=(10, 35, 120), width=2)
    y += 15

    for item in items:
        name_disp = item.get("raw_alias", item["name"])
        line = f"{name_disp:<22} {item['qty']:>2} {item['unit']:<3} @ {int(item['rate']):>3} = {int(item['total']):>4}"
        draw.text((50, y), line, fill=(20, 45, 130), font=f_body)
        y += 38

    draw.line([(40, y), (width - 40, y)], fill=(10, 35, 120), width=1)
    y += 15
    draw.text((50, y), f"ITEMS TOTAL: Rs. {int(subtotal)}", fill=(20, 45, 130), font=f_body)
    y += 30
    draw.text((50, y), f"Hamali / Coolie: Rs. {int(hamali)}", fill=(30, 50, 130), font=f_body)
    y += 30
    draw.text((50, y), f"Mandi Cess: Rs. {int(cess)}", fill=(30, 50, 130), font=f_body)
    y += 30
    draw.line([(40, y), (width - 40, y)], fill=(10, 35, 120), width=2)
    y += 15
    draw.text((50, y), f"NET GRAND TOTAL: Rs. {int(grand_total)}", fill=(5, 25, 100), font=f_total)

    img = add_realistic_paper_effects(img, add_creases=True, add_shadow=True, add_noise=True)
    out_path = os.path.join(CORPUS_DIR, filename)
    img.save(out_path)

    return {
        "file": filename,
        "type": "MANDI_CARBON_SLIP",
        "vendor_name": vendor,
        "gstin": gstin,
        "bill_number": bill_no,
        "date": date,
        "subtotal": float(subtotal),
        "grand_total": float(grand_total),
        "mandi_cess_or_transport": hamali + cess,
        "items": items,
    }


# ==============================================================================
# MASTER GENERATOR (25 DATASETS)
# ==============================================================================

def generate_all_25_datasets():
    print("\n" + "=" * 80)
    print(" [CORPUS BUILDER] GENERATING 25 PRODUCTION ENTERPRISE INVOICE DATASETS")
    print("=" * 80 + "\n")

    ground_truth = []

    # 1. B2B Vector PDFs (5 files)
    print("--> Generating Category A: Multi-Page B2B Vector PDFs (5 files)...")
    gt1 = create_vector_b2b_pdf(
        "pdf_01_metro_wholesale.pdf", "Metro Wholesale Cash & Carry", "33AAAAA1111A1Z1", "MET-1001", "10/09/2026",
        [
            {"name": "Basmati Rice", "raw_alias": "Royal Basmati Rice", "hsn": "1006", "qty": 50, "unit": "kg", "rate": 85.0, "total": 4250.0},
            {"name": "Cooking Oil", "raw_alias": "Refined Sunflower Oil", "hsn": "1512", "qty": 30, "unit": "ltr", "rate": 140.0, "total": 4200.0},
            {"name": "Ghee", "raw_alias": "Desi Cow Ghee", "hsn": "0405", "qty": 10, "unit": "ltr", "rate": 620.0, "total": 6200.0},
            {"name": "Paneer", "raw_alias": "Fresh Malai Paneer", "hsn": "0406", "qty": 15, "unit": "kg", "rate": 310.0, "total": 4650.0},
        ],
        is_multipage=True
    )
    ground_truth.append(gt1)

    gt2 = create_vector_b2b_pdf(
        "pdf_02_aavin_dairy.pdf", "Aavin Dairy Milk & Products", "33BBBBB2222B1Z2", "AAV-5042", "10/09/2026",
        [
            {"name": "Fresh Milk", "raw_alias": "Aavin Fresh Milk", "hsn": "0401", "qty": 100, "unit": "ltr", "rate": 44.0, "total": 4400.0},
            {"name": "Butter", "raw_alias": "Cooking Butter", "hsn": "0405", "qty": 20, "unit": "kg", "rate": 420.0, "total": 8400.0},
            {"name": "Paneer", "raw_alias": "Malai Paneer Block", "hsn": "0406", "qty": 12, "unit": "kg", "rate": 320.0, "total": 3840.0},
        ]
    )
    ground_truth.append(gt2)

    gt3 = create_vector_b2b_pdf(
        "pdf_03_suguna_poultry.pdf", "Suguna Poultry Farm Suppliers", "33CCCCC3333C1Z3", "SUG-8812", "10/09/2026",
        [
            {"name": "Chicken", "raw_alias": "Fresh Broiler Chicken", "hsn": "0207", "qty": 40, "unit": "kg", "rate": 180.0, "total": 7200.0},
            {"name": "Mutton", "raw_alias": "Prime Goat Meat", "hsn": "0204", "qty": 15, "unit": "kg", "rate": 750.0, "total": 11250.0},
        ]
    )
    ground_truth.append(gt3)

    gt4 = create_vector_b2b_pdf(
        "pdf_04_annapoorna_spices.pdf", "Annapoorna Spices & Provisions", "33DDDDD4444D1Z4", "ANN-2091", "10/09/2026",
        [
            {"name": "Ginger", "raw_alias": "Fresh Ginger Root", "hsn": "0910", "qty": 10, "unit": "kg", "rate": 120.0, "total": 1200.0},
            {"name": "Garlic", "raw_alias": "Garlic Cloves", "hsn": "0703", "qty": 15, "unit": "kg", "rate": 160.0, "total": 2400.0},
            {"name": "Green Chilli", "raw_alias": "Green Chilli", "hsn": "0709", "qty": 8, "unit": "kg", "rate": 60.0, "total": 480.0},
        ]
    )
    ground_truth.append(gt4)

    gt5 = create_vector_b2b_pdf(
        "pdf_05_royal_marine_seafood.pdf", "Royal Marine Seafood Wholesale", "33EEEEE5555E1Z5", "RMS-3011", "10/09/2026",
        [
            {"name": "Fish", "raw_alias": "Fresh Vanjaram Fish", "hsn": "0302", "qty": 12, "unit": "kg", "rate": 650.0, "total": 7800.0},
            {"name": "Fish", "raw_alias": "Sheela Fish Fillet", "hsn": "0302", "qty": 15, "unit": "kg", "rate": 450.0, "total": 6750.0},
        ]
    )
    ground_truth.append(gt5)

    # 2. Scanned Flatbed PDFs (5 files)
    print("--> Generating Category B: Scanned Flatbed Bitmap PDFs (5 files)...")
    gt6 = create_scanned_pdf(
        "scanned_pdf_06_grain_mills.pdf", "Sri Krishna Grain Mills", "33FFFFF6666F1Z6", "SKG-701", "10-09-2026",
        [
            {"name": "Basmati Rice", "raw_alias": "Dawat Basmati Rice", "qty": 25, "unit": "kg", "rate": 90.0, "total": 2250.0},
            {"name": "Potato", "raw_alias": "Fresh Potato Aloo", "qty": 30, "unit": "kg", "rate": 35.0, "total": 1050.0},
        ]
    )
    ground_truth.append(gt6)

    gt7 = create_scanned_pdf(
        "scanned_pdf_07_oil_traders.pdf", "Kaveri Edible Oil Traders", "33GGGGG7777G1Z7", "KAV-408", "10-09-2026",
        [
            {"name": "Cooking Oil", "raw_alias": "Refined Sunflower Oil", "qty": 40, "unit": "ltr", "rate": 135.0, "total": 5400.0},
            {"name": "Ghee", "raw_alias": "Desi Cow Ghee", "qty": 8, "unit": "ltr", "rate": 630.0, "total": 5040.0},
        ]
    )
    ground_truth.append(gt7)

    gt8 = create_scanned_pdf(
        "scanned_pdf_08_bakery_supplies.pdf", "Universal Bakery Supplies", "33HHHHH8888H1Z8", "UBS-912", "10-09-2026",
        [
            {"name": "Butter", "raw_alias": "Cooking Butter", "qty": 25, "unit": "kg", "rate": 410.0, "total": 10250.0},
            {"name": "Fresh Milk", "raw_alias": "Fresh Milk", "qty": 50, "unit": "ltr", "rate": 45.0, "total": 2250.0},
        ]
    )
    ground_truth.append(gt8)

    gt9 = create_scanned_pdf(
        "scanned_pdf_09_packaging_depot.pdf", "Classic Food Depot & Stores", "33IIIII9999I1Z9", "CFD-203", "10-09-2026",
        [
            {"name": "Paneer", "raw_alias": "Malai Paneer Block", "qty": 10, "unit": "kg", "rate": 315.0, "total": 3150.0},
            {"name": "Garlic", "raw_alias": "Garlic Cloves", "qty": 12, "unit": "kg", "rate": 165.0, "total": 1980.0},
        ]
    )
    ground_truth.append(gt9)

    gt10 = create_scanned_pdf(
        "scanned_pdf_10_fresh_beverages.pdf", "Southern Beverage Traders", "33JJJJJ0000J1Z0", "SBT-664", "10-09-2026",
        [
            {"name": "Tea", "raw_alias": "Special Tea Powder", "qty": 15, "unit": "kg", "rate": 280.0, "total": 4200.0},
            {"name": "Mineral Water", "raw_alias": "Mineral Water Crate", "qty": 20, "unit": "nos", "rate": 110.0, "total": 2200.0},
        ]
    )
    ground_truth.append(gt10)

    # 3. Thermal POS Receipts (5 files)
    print("--> Generating Category C: Thermal POS Restaurant Receipts (5 files)...")
    gt11 = create_thermal_receipt(
        "thermal_11_hot_chill.png", "Hot & Chill Resto", "33AAAAA0000A1Z5", "HC-8492", "10/09/2026",
        [
            {"name": "Special Chicken Biryani", "qty": 2, "unit": "nos", "rate": 260.0, "total": 520.0},
            {"name": "Chicken 65", "qty": 1, "unit": "nos", "rate": 220.0, "total": 220.0},
            {"name": "Paneer Tikka", "qty": 1, "unit": "nos", "rate": 200.0, "total": 200.0},
            {"name": "Butter Naan", "qty": 4, "unit": "nos", "rate": 45.0, "total": 180.0},
        ]
    )
    ground_truth.append(gt11)

    gt12 = create_thermal_receipt(
        "thermal_12_saravana_bhavan.png", "Saravana Bhavan Classic", "33AAAAA1234A1Z1", "SB-1029", "10/09/2026",
        [
            {"name": "Chappathi", "qty": 3, "unit": "nos", "rate": 45.0, "total": 135.0},
            {"name": "Vada", "qty": 2, "unit": "nos", "rate": 25.0, "total": 50.0},
            {"name": "Tea", "qty": 2, "unit": "nos", "rate": 20.0, "total": 40.0},
        ]
    )
    ground_truth.append(gt12)

    gt13 = create_thermal_receipt(
        "thermal_13_chai_point.png", "Chai Point Express", "33BBBBB5678B1Z2", "CP-4491", "10/09/2026",
        [
            {"name": "Tea", "qty": 4, "unit": "nos", "rate": 25.0, "total": 100.0},
            {"name": "Bonda", "qty": 2, "unit": "nos", "rate": 30.0, "total": 60.0},
            {"name": "Mineral Water", "qty": 1, "unit": "nos", "rate": 20.0, "total": 20.0},
        ]
    )
    ground_truth.append(gt13)

    gt14 = create_thermal_receipt(
        "thermal_14_pizza_corner.png", "Pizza & Pasta Corner", "33CCCCC9012C1Z3", "PPC-7721", "10/09/2026",
        [
            {"name": "Paneer Tikka", "qty": 2, "unit": "nos", "rate": 220.0, "total": 440.0},
            {"name": "Mineral Water", "qty": 2, "unit": "nos", "rate": 25.0, "total": 50.0},
        ]
    )
    ground_truth.append(gt14)

    gt15 = create_thermal_receipt(
        "thermal_15_burger_hub.png", "Burger Hub Fast Foods", "33DDDDD3456D1Z4", "BH-3319", "10/09/2026",
        [
            {"name": "Chicken 65", "qty": 2, "unit": "nos", "rate": 210.0, "total": 420.0},
            {"name": "Mineral Water", "qty": 1, "unit": "nos", "rate": 20.0, "total": 20.0},
        ]
    )
    ground_truth.append(gt15)

    # 4. Roadside Slips (5 files)
    print("--> Generating Category D: Roadside Dhaba & Tea Stall Rough Slips (5 files)...")
    gt16 = create_roadside_rough_slip(
        "rough_16_saravana_tea.png", "Saravana Tea Stall & Dhaba", "10-09-2026",
        [
            {"name": "Tea", "qty": 4, "unit": "nos", "rate": 12.0, "total": 48.0},
            {"name": "Vada", "qty": 2, "unit": "nos", "rate": 10.0, "total": 20.0},
            {"name": "Bonda", "qty": 3, "unit": "nos", "rate": 15.0, "total": 45.0},
            {"name": "Chappathi", "qty": 2, "unit": "nos", "rate": 40.0, "total": 80.0},
            {"name": "Mineral Water", "qty": 1, "unit": "nos", "rate": 20.0, "total": 20.0},
        ]
    )
    ground_truth.append(gt16)

    gt17 = create_roadside_rough_slip(
        "rough_17_bhai_biryani.png", "Bhai Fast Food & Biryani", "10-09-2026",
        [
            {"name": "Special Chicken Biryani", "qty": 2, "unit": "nos", "rate": 160.0, "total": 320.0},
            {"name": "Chicken 65", "qty": 1, "unit": "nos", "rate": 100.0, "total": 100.0},
        ]
    )
    ground_truth.append(gt17)

    gt18 = create_roadside_rough_slip(
        "rough_18_punjab_dhaba.png", "Sher-e-Punjab Highway Dhaba", "10-09-2026",
        [
            {"name": "Butter Naan", "qty": 6, "unit": "nos", "rate": 35.0, "total": 210.0},
            {"name": "Paneer Tikka", "qty": 1, "unit": "nos", "rate": 180.0, "total": 180.0},
            {"name": "Tea", "qty": 3, "unit": "nos", "rate": 15.0, "total": 45.0},
        ]
    )
    ground_truth.append(gt18)

    gt19 = create_roadside_rough_slip(
        "rough_19_murugan_tiffin.png", "Murugan Morning Tiffin Center", "10-09-2026",
        [
            {"name": "Vada", "qty": 4, "unit": "nos", "rate": 12.0, "total": 48.0},
            {"name": "Chappathi", "qty": 2, "unit": "nos", "rate": 35.0, "total": 70.0},
            {"name": "Tea", "qty": 2, "unit": "nos", "rate": 12.0, "total": 24.0},
        ]
    )
    ground_truth.append(gt19)

    gt20 = create_roadside_rough_slip(
        "rough_20_madurai_kari_stall.png", "Madurai Kari Virundhu Stall", "10-09-2026",
        [
            {"name": "Mutton", "raw_alias": "Mutton", "qty": 2, "unit": "nos", "rate": 250.0, "total": 500.0},
            {"name": "Chappathi", "qty": 4, "unit": "nos", "rate": 30.0, "total": 120.0},
        ]
    )
    ground_truth.append(gt20)

    # 5. Koyambedu Mandi Slips (5 files)
    print("--> Generating Category E: Koyambedu & Mandi Carbon Slips (5 files)...")
    gt21 = create_mandi_carbon_slip(
        "mandi_21_sri_murugan.png", "Sri Murugan Vegetable & Provision Mandi", "33BBBBB1111B1Z2", "KMB-421", "10/09/2026",
        [
            {"name": "Tomato", "raw_alias": "N. Thakkali", "qty": 25, "unit": "kg", "rate": 32.0, "total": 800.0},
            {"name": "Onion", "raw_alias": "Chinna Vengayam", "qty": 15, "unit": "kg", "rate": 65.0, "total": 975.0},
            {"name": "Chicken", "raw_alias": "Kolikari", "qty": 12, "unit": "kg", "rate": 180.0, "total": 2160.0},
            {"name": "Ginger", "raw_alias": "Inji", "qty": 4, "unit": "kg", "rate": 120.0, "total": 480.0},
            {"name": "Garlic", "raw_alias": "Poondu", "qty": 5, "unit": "kg", "rate": 160.0, "total": 800.0},
            {"name": "Coriander Leaves", "raw_alias": "Kothamalli", "qty": 8, "unit": "bdl", "rate": 15.0, "total": 120.0},
        ],
        hamali=50.0, cess=25.0
    )
    ground_truth.append(gt21)

    gt22 = create_mandi_carbon_slip(
        "mandi_22_kmb_vegetables.png", "KMB Green Vegetable Wholesale Mandi", "33CCCCC4444C1Z1", "KMB-890", "10/09/2026",
        [
            {"name": "Potato", "raw_alias": "Urulaikilangu", "qty": 30, "unit": "kg", "rate": 32.0, "total": 960.0},
            {"name": "Green Chilli", "raw_alias": "Pachai Milagai", "qty": 8, "unit": "kg", "rate": 55.0, "total": 440.0},
            {"name": "Curry Leaves", "raw_alias": "Kariveppilai", "qty": 6, "unit": "bdl", "rate": 12.0, "total": 72.0},
            {"name": "Tomato", "raw_alias": "N. Thakkali", "qty": 20, "unit": "kg", "rate": 30.0, "total": 600.0},
        ],
        hamali=40.0, cess=20.0
    )
    ground_truth.append(gt22)

    gt23 = create_mandi_carbon_slip(
        "mandi_23_royal_fruit_agency.png", "Royal Fruit & Produce Agency", "33DDDDD7777D1Z9", "RFA-112", "10/09/2026",
        [
            {"name": "Onion", "raw_alias": "Chinna Vengayam", "qty": 20, "unit": "kg", "rate": 62.0, "total": 1240.0},
            {"name": "Ginger", "raw_alias": "Inji", "qty": 5, "unit": "kg", "rate": 115.0, "total": 575.0},
            {"name": "Garlic", "raw_alias": "Poondu", "qty": 6, "unit": "kg", "rate": 155.0, "total": 930.0},
        ],
        hamali=35.0, cess=15.0
    )
    ground_truth.append(gt23)

    gt24 = create_mandi_carbon_slip(
        "mandi_24_chettinad_mandi.png", "Chettinad Provision & Grain Mandi", "33EEEEE8888E1Z8", "CHM-503", "10/09/2026",
        [
            {"name": "Basmati Rice", "raw_alias": "Biryani Arisi", "qty": 25, "unit": "kg", "rate": 95.0, "total": 2375.0},
            {"name": "Cooking Oil", "raw_alias": "Refined Sunflower Oil", "qty": 15, "unit": "ltr", "rate": 140.0, "total": 2100.0},
            {"name": "Ghee", "raw_alias": "Desi Cow Ghee", "qty": 4, "unit": "ltr", "rate": 640.0, "total": 2560.0},
        ],
        hamali=50.0, cess=25.0
    )
    ground_truth.append(gt24)

    gt25 = create_mandi_carbon_slip(
        "mandi_25_uzhavar_sandhai.png", "Uzhavar Sandhai Direct Farm Mandi", "33FFFFF9999F1Z7", "UZS-770", "10/09/2026",
        [
            {"name": "Tomato", "raw_alias": "N. Thakkali", "qty": 40, "unit": "kg", "rate": 28.0, "total": 1120.0},
            {"name": "Onion", "raw_alias": "Chinna Vengayam", "qty": 25, "unit": "kg", "rate": 58.0, "total": 1450.0},
            {"name": "Coriander Leaves", "raw_alias": "Kothamalli", "qty": 10, "unit": "bdl", "rate": 12.0, "total": 120.0},
            {"name": "Curry Leaves", "raw_alias": "Kariveppilai", "qty": 8, "unit": "bdl", "rate": 10.0, "total": 80.0},
        ],
        hamali=30.0, cess=15.0
    )
    ground_truth.append(gt25)

    # Save Ground Truth
    with open(GROUND_TRUTH_FILE, "w", encoding="utf-8") as f:
        json.dump(ground_truth, f, indent=2)

    total_items = sum(len(g["items"]) for g in ground_truth)
    print("\n" + "=" * 80)
    print(f" [DONE] Successfully generated {len(ground_truth)} documents with {total_items} ground-truth line items!")
    print(f" [SAVED] Ground truth saved to: {GROUND_TRUTH_FILE}")
    print("=" * 80 + "\n")


if __name__ == "__main__":
    generate_all_25_datasets()
