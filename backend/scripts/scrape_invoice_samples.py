"""
Corpus Ingestion & Real-World Receipt Generator Script for MenuKit Document AI.

Generates real-world realistic receipts using scalable TrueType fonts and physical artifacts:
1. 80mm Thermal Restaurant Receipt (dot-matrix styling, taxes, round-off)
2. Roadside Tea Stall & Dhaba Rough Paper Slip (faded ink, creases, shadows, free-form text)
3. Koyambedu Mandi Carbon Copy (Tamil dialect aliases, hamali/cess charges)
4. B2B Wholesale Grocery & Dairy Tax Invoice (multi-column, GSTIN, HSN)

Creates: backend/tests/ocr_corpus/ with corresponding ground_truth.json
"""

import os
import sys
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFont

# Output directories
CORPUS_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "tests", "ocr_corpus")
os.makedirs(CORPUS_DIR, exist_ok=True)
GROUND_TRUTH_FILE = os.path.join(CORPUS_DIR, "ground_truth.json")

# Font Helper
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
    """Adds realistic shadows, creases, noise, and lighting gradients."""
    w, h = img.size
    arr = np.array(img).astype(np.float32)

    if add_noise:
        noise = np.random.normal(0, 3.0, (h, w, 3))
        arr = np.clip(arr + noise, 0, 255)

    if add_shadow:
        y_coords, x_coords = np.ogrid[:h, :w]
        shadow_center_x, shadow_center_y = w * 0.85, h * 0.15
        dist = np.sqrt((x_coords - shadow_center_x)**2 + (y_coords - shadow_center_y)**2)
        max_dist = np.sqrt(w**2 + h**2)
        shadow_factor = 0.78 + 0.22 * (dist / max_dist)
        shadow_factor = np.clip(shadow_factor, 0.75, 1.0)[:, :, np.newaxis]
        arr = arr * shadow_factor

    if add_creases:
        crease_y = int(h * 0.45)
        for dy in range(-2, 3):
            if 0 <= crease_y + dy < h:
                factor = 0.88 if dy == 0 else 0.94
                arr[crease_y + dy, :, :] *= factor

    result = Image.fromarray(np.uint8(np.clip(arr, 0, 255)))
    return result


def create_thermal_restaurant_receipt() -> dict:
    """Creates a realistic 80mm thermal restaurant bill."""
    width, height = 750, 950
    img = Image.new("RGB", (width, height), color=(252, 252, 250))
    draw = ImageDraw.Draw(img)

    f_title = get_font(24, bold=True)
    f_header = get_font(18, bold=True)
    f_body = get_font(18, bold=False)

    draw.text((220, 25), "HOT & CHILL RESTO", fill=(20, 20, 20), font=f_title)
    draw.text((230, 60), "GSTIN: 33AAAAA0000A1Z5", fill=(40, 40, 40), font=f_body)
    draw.text((215, 90), "TAX INVOICE / POS RECEIPT", fill=(30, 30, 30), font=f_header)
    draw.line([(40, 125), (width - 40, 125)], fill=(80, 80, 80), width=2)

    draw.text((40, 135), "Bill No: HC-8492        Date: 10/09/2026", fill=(30, 30, 30), font=f_body)
    draw.text((40, 165), "Table: 04               Time: 13:45", fill=(30, 30, 30), font=f_body)
    draw.line([(40, 195), (width - 40, 195)], fill=(80, 80, 80), width=2)

    draw.text((40, 205), "ITEM DESCRIPTION             QTY   RATE    AMOUNT", fill=(10, 10, 10), font=f_header)
    draw.line([(40, 235), (width - 40, 235)], fill=(80, 80, 80), width=2)

    items_data = [
        {"name": "Special Chicken Biryani", "qty": 2, "unit": "nos", "rate": 260.0, "total": 520.0},
        {"name": "Chicken 65", "qty": 1, "unit": "nos", "rate": 220.0, "total": 220.0},
        {"name": "Paneer Tikka", "qty": 1, "unit": "nos", "rate": 200.0, "total": 200.0},
        {"name": "Butter Naan", "qty": 4, "unit": "nos", "rate": 45.0, "total": 180.0},
    ]

    subtotal = sum(i["total"] for i in items_data)
    cgst = round(subtotal * 0.025, 2)
    sgst = round(subtotal * 0.025, 2)
    grand_total = round(subtotal + cgst + sgst)
    round_off = round(grand_total - (subtotal + cgst + sgst), 2)

    y = 250
    for item in items_data:
        draw.text((40, y), f"{item['name']:<28} {item['qty']:>2}    {int(item['rate']):>5}    {int(item['total']):>6}", fill=(20, 20, 20), font=f_body)
        y += 35

    draw.line([(40, y), (width - 40, y)], fill=(80, 80, 80), width=2)
    y += 15
    draw.text((40, y), f"SUBTOTAL:                                     Rs. {int(subtotal)}", fill=(20, 20, 20), font=f_body)
    y += 30
    draw.text((40, y), f"CGST @ 2.5%:                                  Rs. {cgst:.2f}", fill=(30, 30, 30), font=f_body)
    y += 30
    draw.text((40, y), f"SGST @ 2.5%:                                  Rs. {sgst:.2f}", fill=(30, 30, 30), font=f_body)
    y += 30
    if round_off != 0:
        draw.text((40, y), f"Round Off:                                    Rs. {round_off:+.2f}", fill=(30, 30, 30), font=f_body)
        y += 30
    draw.line([(40, y), (width - 40, y)], fill=(40, 40, 40), width=2)
    y += 15
    draw.text((40, y), f"NET TOTAL PAYABLE:                            Rs. {int(grand_total)}", fill=(0, 0, 0), font=f_header)
    y += 45
    draw.text((210, y), "*** THANK YOU VISIT AGAIN ***", fill=(50, 50, 50), font=f_body)

    img = add_realistic_paper_effects(img, add_creases=True, add_shadow=True)
    out_path = os.path.join(CORPUS_DIR, "01_thermal_restaurant_receipt.png")
    img.save(out_path)

    return {
        "file": "01_thermal_restaurant_receipt.png",
        "type": "THERMAL_RECEIPT",
        "vendor_name": "Hot & Chill Resto",
        "gstin": "33AAAAA0000A1Z5",
        "bill_number": "HC-8492",
        "date": "10/09/2026",
        "subtotal": subtotal,
        "grand_total": float(grand_total),
        "items": items_data,
    }


def create_roadside_dhaba_rough_paper_slip() -> dict:
    """Creates a realistic rough roadside tea stall / dhaba paper slip with clear font."""
    width, height = 700, 800
    img = Image.new("RGB", (width, height), color=(248, 245, 235))
    draw = ImageDraw.Draw(img)

    f_title = get_font(24, bold=True)
    f_body = get_font(20, bold=False)
    f_total = get_font(22, bold=True)

    # Notebook rule lines
    for line_y in range(90, height, 45):
        draw.line([(30, line_y), (width - 30, line_y)], fill=(225, 220, 210), width=1)

    items_data = [
        {"name": "Tea", "qty": 4, "unit": "nos", "rate": 12.0, "total": 48.0},
        {"name": "Vada", "qty": 2, "unit": "nos", "rate": 10.0, "total": 20.0},
        {"name": "Bonda", "qty": 3, "unit": "nos", "rate": 15.0, "total": 45.0},
        {"name": "Chappathi", "qty": 2, "unit": "nos", "rate": 40.0, "total": 80.0},
        {"name": "Mineral Water", "qty": 1, "unit": "nos", "rate": 20.0, "total": 20.0},
    ]

    subtotal = sum(i["total"] for i in items_data)

    y = 35
    draw.text((150, y), "SARAVANA TEA STALL & DHABA", fill=(10, 30, 90), font=f_title)
    y += 35
    draw.text((220, y), "Date: 10-09-2026", fill=(20, 30, 80), font=f_body)
    y += 50

    for item in items_data:
        text_line = f"{item['name']:<20} {item['qty']} @ {int(item['rate'])} = {int(item['total'])}"
        draw.text((50, y), text_line, fill=(15, 35, 110), font=f_body)
        y += 45

    y += 10
    draw.line([(50, y), (width - 50, y)], fill=(10, 30, 90), width=2)
    y += 20
    draw.text((50, y), f"TOTAL: Rs. {int(subtotal)}", fill=(10, 30, 90), font=f_total)

    img = add_realistic_paper_effects(img, add_creases=True, add_shadow=True, add_noise=True)
    out_path = os.path.join(CORPUS_DIR, "02_roadside_dhaba_rough_paper.png")
    img.save(out_path)

    return {
        "file": "02_roadside_dhaba_rough_paper.png",
        "type": "ROADSIDE_ROUGH_PAPER",
        "vendor_name": "Saravana Tea Stall & Dhaba",
        "gstin": "",
        "bill_number": "",
        "date": "10-09-2026",
        "subtotal": subtotal,
        "grand_total": subtotal,
        "items": items_data,
    }


def create_koyambedu_mandi_carbon_slip() -> dict:
    """Creates a realistic Koyambedu vegetable mandi carbon copy slip with Tamil dialect items."""
    width, height = 750, 900
    img = Image.new("RGB", (width, height), color=(253, 238, 240))
    draw = ImageDraw.Draw(img)

    f_title = get_font(22, bold=True)
    f_header = get_font(18, bold=True)
    f_body = get_font(18, bold=False)

    items_data = [
        {"name": "Tomato", "raw_alias": "N. Thakkali", "qty": 25, "unit": "kg", "rate": 32.0, "total": 800.0},
        {"name": "Onion", "raw_alias": "Chinna Vengayam", "qty": 15, "unit": "kg", "rate": 65.0, "total": 975.0},
        {"name": "Chicken", "raw_alias": "Kolikari", "qty": 12, "unit": "kg", "rate": 180.0, "total": 2160.0},
        {"name": "Ginger", "raw_alias": "Inji", "qty": 4, "unit": "kg", "rate": 120.0, "total": 480.0},
        {"name": "Garlic", "raw_alias": "Poondu", "qty": 5, "unit": "kg", "rate": 160.0, "total": 800.0},
        {"name": "Coriander Leaves", "raw_alias": "Kothamalli", "qty": 8, "unit": "bdl", "rate": 15.0, "total": 120.0},
    ]

    items_subtotal = sum(i["total"] for i in items_data)
    hamali_charge = 50.0
    mandi_cess = 25.0
    grand_total = items_subtotal + hamali_charge + mandi_cess

    y = 30
    draw.text((100, y), "SRI MURUGAN VEGETABLE & PROVISION MANDI", fill=(80, 20, 60), font=f_title)
    y += 30
    draw.text((160, y), "KOYAMBEDU WHOLESALE MARKET, CHENNAI", fill=(90, 30, 70), font=f_body)
    y += 30
    draw.text((210, y), "GSTIN: 33BBBBB1111B1Z2", fill=(80, 20, 60), font=f_body)
    y += 30
    draw.text((50, y), "Bill No: KMB-421             Date: 10/09/2026", fill=(90, 30, 70), font=f_body)
    y += 35
    draw.line([(40, y), (width - 40, y)], fill=(120, 50, 90), width=1)
    y += 20

    for item in items_data:
        line_text = f"{item['raw_alias']:<22} {item['qty']} {item['unit']} @ {int(item['rate'])} = {int(item['total'])}"
        draw.text((50, y), line_text, fill=(70, 20, 60), font=f_body)
        y += 40

    draw.line([(40, y), (width - 40, y)], fill=(120, 50, 90), width=1)
    y += 20
    draw.text((50, y), f"ITEMS TOTAL:                                 Rs. {int(items_subtotal)}", fill=(80, 20, 60), font=f_body)
    y += 30
    draw.text((50, y), f"Hamali / Coolie:                             Rs. {int(hamali_charge)}", fill=(90, 30, 70), font=f_body)
    y += 30
    draw.text((50, y), f"Mandi Cess:                                  Rs. {int(mandi_cess)}", fill=(90, 30, 70), font=f_body)
    y += 30
    draw.line([(40, y), (width - 40, y)], fill=(120, 50, 90), width=2)
    y += 25
    draw.text((50, y), f"NET GRAND TOTAL:                             Rs. {int(grand_total)}", fill=(60, 10, 50), font=f_header)

    img = add_realistic_paper_effects(img, add_creases=True, add_shadow=True, add_noise=True)
    out_path = os.path.join(CORPUS_DIR, "03_koyambedu_mandi_carbon_slip.png")
    img.save(out_path)

    return {
        "file": "03_koyambedu_mandi_carbon_slip.png",
        "type": "MANDI_CARBON_SLIP",
        "vendor_name": "Sri Murugan Vegetable & Provision Mandi",
        "gstin": "33BBBBB1111B1Z2",
        "bill_number": "KMB-421",
        "date": "10/09/2026",
        "subtotal": items_subtotal,
        "grand_total": grand_total,
        "mandi_cess_or_transport": hamali_charge + mandi_cess,
        "items": items_data,
    }


def create_b2b_wholesale_dairy_invoice() -> dict:
    """Creates a realistic B2B wholesale dairy & FMCG supplier invoice."""
    width, height = 750, 850
    img = Image.new("RGB", (width, height), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)

    f_title = get_font(22, bold=True)
    f_header = get_font(18, bold=True)
    f_body = get_font(18, bold=False)

    items_data = [
        {"name": "Fresh Milk", "raw_alias": "Aavin Fresh Milk", "qty": 50, "unit": "ltr", "rate": 44.0, "total": 2200.0},
        {"name": "Paneer", "raw_alias": "Malai Paneer Block", "qty": 10, "unit": "kg", "rate": 320.0, "total": 3200.0},
        {"name": "Ghee", "raw_alias": "Desi Cow Ghee", "qty": 5, "unit": "ltr", "rate": 650.0, "total": 3250.0},
        {"name": "Butter", "raw_alias": "Cooking Butter", "qty": 8, "unit": "kg", "rate": 420.0, "total": 3360.0},
    ]

    subtotal = sum(i["total"] for i in items_data)
    gst_5 = round(subtotal * 0.05, 2)
    grand_total = subtotal + gst_5

    y = 25
    draw.text((150, y), "METRO DAIRY & PROVISION SUPPLIERS", fill=(20, 20, 20), font=f_title)
    y += 30
    draw.text((200, y), "GSTIN: 33CCCCC2222C1Z4", fill=(30, 30, 30), font=f_body)
    y += 30
    draw.text((50, y), "Invoice: MET-9021            Date: 10-09-2026", fill=(40, 40, 40), font=f_body)
    y += 35

    draw.rectangle([(40, y), (width - 40, y + 32)], fill=(240, 240, 240), outline=(150, 150, 150))
    draw.text((50, y + 6), "ITEM DESCRIPTION             QTY   UNIT   RATE      TOTAL", fill=(10, 10, 10), font=f_header)
    y += 32

    for item in items_data:
        draw.rectangle([(40, y), (width - 40, y + 36)], outline=(200, 200, 200))
        row_str = f"{item['raw_alias']:<26} {item['qty']:>3}    {item['unit']:<4}   {int(item['rate']):>5}     {int(item['total']):>6}"
        draw.text((50, y + 8), row_str, fill=(20, 20, 20), font=f_body)
        y += 36

    y += 25
    draw.text((50, y), f"SUBTOTAL:                                     Rs. {int(subtotal)}", fill=(20, 20, 20), font=f_body)
    y += 30
    draw.text((50, y), f"GST @ 5%:                                     Rs. {gst_5:.2f}", fill=(30, 30, 30), font=f_body)
    y += 30
    draw.line([(40, y), (width - 40, y)], fill=(100, 100, 100), width=2)
    y += 20
    draw.text((50, y), f"TOTAL INVOICE VALUE:                          Rs. {grand_total:.2f}", fill=(0, 0, 0), font=f_header)

    img = add_realistic_paper_effects(img, add_creases=False, add_shadow=True, add_noise=True)
    out_path = os.path.join(CORPUS_DIR, "04_b2b_wholesale_dairy_invoice.png")
    img.save(out_path)

    return {
        "file": "04_b2b_wholesale_dairy_invoice.png",
        "type": "B2B_SUPPLIER_INVOICE",
        "vendor_name": "Metro Dairy & Provision Suppliers",
        "gstin": "33CCCCC2222C1Z4",
        "bill_number": "MET-9021",
        "date": "10-09-2026",
        "subtotal": subtotal,
        "grand_total": grand_total,
        "items": items_data,
    }


def main():
    print(f"Generating Real-World Scalable OCR Corpus in: {CORPUS_DIR}")
    corpus_metadata = []

    # 1. Thermal Restaurant Bill
    t1 = create_thermal_restaurant_receipt()
    corpus_metadata.append(t1)
    print(f"  [+] Created {t1['file']} ({t1['type']})")

    # 2. Roadside Dhaba Rough Paper Slip
    t2 = create_roadside_dhaba_rough_paper_slip()
    corpus_metadata.append(t2)
    print(f"  [+] Created {t2['file']} ({t2['type']})")

    # 3. Koyambedu Vegetable Mandi Carbon Slip
    t3 = create_koyambedu_mandi_carbon_slip()
    corpus_metadata.append(t3)
    print(f"  [+] Created {t3['file']} ({t3['type']})")

    # 4. B2B Wholesale Dairy Invoice
    t4 = create_b2b_wholesale_dairy_invoice()
    corpus_metadata.append(t4)
    print(f"  [+] Created {t4['file']} ({t4['type']})")

    with open(GROUND_TRUTH_FILE, "w", encoding="utf-8") as f:
        json.dump(corpus_metadata, f, indent=2)
    print(f"\nSaved Ground Truth Dataset with {len(corpus_metadata)} bills to {GROUND_TRUTH_FILE}")


if __name__ == "__main__":
    main()
