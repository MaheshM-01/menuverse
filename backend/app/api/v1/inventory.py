"""
Inventory API — Ingredients, Stock, Wastage, Suppliers, Purchase Orders, Food Costing.
"""

import uuid
from decimal import Decimal
from datetime import datetime, timezone
from pydantic import BaseModel
from sqlalchemy import select, func

import base64
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db
from app.core.tenant import get_current_tenant
from app.db.models import Admin, Tenant
from app.schemas.inventory_schema import (
    FoodCostReport,
    IngredientCreate,
    IngredientResponse,
    IngredientUpdate,
    LowStockAlert,
    PurchaseOrderCreate,
    PurchaseOrderResponse,
    PurchaseOrderUpdate,
    RecipeIngredientCreate,
    RecipeIngredientResponse,
    StockTransactionCreate,
    StockTransactionResponse,
    SupplierCreate,
    SupplierResponse,
    SupplierUpdate,
    WastageLogCreate,
    WastageLogResponse,
)
from app.services import inventory_service

router = APIRouter(prefix="/api/v1/inventory", tags=["Inventory"])


# ---------------------------------------------------------------------------
# Ingredients
# ---------------------------------------------------------------------------
@router.post("/ingredients", response_model=IngredientResponse, status_code=201)
async def create_ingredient(
    body: IngredientCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Add a new ingredient to inventory."""
    ingredient = await inventory_service.create_ingredient(
        db, tenant.id, body.model_dump()
    )
    await db.commit()
    return ingredient


@router.get("/ingredients", response_model=list[IngredientResponse])
async def list_ingredients(
    active_only: bool = True,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """List all ingredients for the restaurant."""
    return await inventory_service.get_ingredients(db, tenant.id, active_only)


@router.patch("/ingredients/{ingredient_id}", response_model=IngredientResponse)
async def update_ingredient(
    ingredient_id: uuid.UUID,
    body: IngredientUpdate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Update ingredient details."""
    try:
        ingredient = await inventory_service.update_ingredient(
            db, ingredient_id, body.model_dump(exclude_unset=True)
        )
        await db.commit()
        return ingredient
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


# ---------------------------------------------------------------------------
# Stock Operations
# ---------------------------------------------------------------------------
@router.post("/stock/add", response_model=StockTransactionResponse, status_code=201)
async def add_stock(
    body: StockTransactionCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Add stock (purchase, return, adjustment)."""
    try:
        txn = await inventory_service.add_stock(
            db=db,
            tenant_id=tenant.id,
            ingredient_id=body.ingredient_id,
            quantity=body.quantity,
            unit_cost=body.unit_cost,
            reference_type=body.reference_type or "manual",
            reference_id=body.reference_id,
            notes=body.notes,
            recorded_by=admin.id,
        )
        await db.commit()
        return txn
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


# ---------------------------------------------------------------------------
# Low Stock Alerts
# ---------------------------------------------------------------------------
@router.get("/alerts/low-stock", response_model=list[LowStockAlert])
async def get_low_stock_alerts(
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Get ingredients below reorder level."""
    return await inventory_service.check_low_stock(db, tenant.id)


# ---------------------------------------------------------------------------
# Wastage
# ---------------------------------------------------------------------------
@router.post("/wastage", response_model=WastageLogResponse, status_code=201)
async def record_wastage(
    body: WastageLogCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Record food waste and auto-deduct from inventory."""
    try:
        wastage = await inventory_service.record_waste(
            db=db,
            tenant_id=tenant.id,
            ingredient_id=body.ingredient_id,
            quantity=body.quantity,
            reason=body.reason,
            notes=body.notes,
            recorded_by=admin.id,
        )
        await db.commit()
        return wastage
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


# ---------------------------------------------------------------------------
# Food Cost Report
# ---------------------------------------------------------------------------
@router.get("/reports/food-cost", response_model=list[FoodCostReport])
async def get_food_cost_report(
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Calculate food cost percentage for all dishes (target < 30%)."""
    return await inventory_service.calculate_food_cost(db, tenant.id)


# ---------------------------------------------------------------------------
# Suppliers
# ---------------------------------------------------------------------------
@router.post("/suppliers", response_model=SupplierResponse, status_code=201)
async def create_supplier(
    body: SupplierCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Add a new supplier."""
    supplier = await inventory_service.create_supplier(
        db, tenant.id, body.model_dump()
    )
    await db.commit()
    return supplier


@router.get("/suppliers", response_model=list[SupplierResponse])
async def list_suppliers(
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """List all active suppliers."""
    return await inventory_service.get_suppliers(db, tenant.id)


# ---------------------------------------------------------------------------
# Purchase Orders
# ---------------------------------------------------------------------------
@router.post("/purchase-orders", response_model=PurchaseOrderResponse, status_code=201)
async def create_po(
    body: PurchaseOrderCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Create a purchase order."""
    po = await inventory_service.create_purchase_order(
        db=db,
        tenant_id=tenant.id,
        supplier_id=body.supplier_id,
        items=body.items,
        notes=body.notes,
        expected_delivery=body.expected_delivery,
        created_by=admin.id,
    )
    await db.commit()
    return po


@router.post("/purchase-orders/{po_id}/receive", response_model=PurchaseOrderResponse)
async def receive_po(
    po_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Mark PO as received — auto-adds stock for all items."""
    try:
        po = await inventory_service.receive_purchase_order(
            db=db,
            tenant_id=tenant.id,
            po_id=po_id,
            recorded_by=admin.id,
        )
        await db.commit()
        return po
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


# ---------------------------------------------------------------------------
# Zero-Cost HITL Mandi & Supplier Invoice OCR Bulk Inflow
# ---------------------------------------------------------------------------
class InflowItemIn(BaseModel):
    ingredient_name: str
    ingredient_id: uuid.UUID | None = None
    quantity: Decimal
    unit: str = "kg"
    rate_per_unit: Decimal = Decimal("0.00")
    total_price: Decimal = Decimal("0.00")


class BulkInflowRequest(BaseModel):
    vendor_name: str = "Mandi Supplier"
    vendor_gstin: str | None = None
    invoice_number: str | None = None
    invoice_date: str | None = None
    total_amount: Decimal = Decimal("0.00")
    items: list[InflowItemIn]


@router.post("/invoices/bulk-inflow")
async def bulk_invoice_inflow(
    body: BulkInflowRequest,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """
    Zero-Cost HITL Mandi & Supplier Invoice Bulk Inflow.
    Processes verified OCR line-items, auto-matches or creates ingredients,
    updates stock via weighted average unit cost, and unlocks any 86'd dishes.
    """
    from app.db.models import Ingredient

    processed_items = []
    total_inflow_val = Decimal("0.00")

    for item in body.items:
        ing = None
        if item.ingredient_id:
            res = await db.execute(
                select(Ingredient).where(
                    Ingredient.id == item.ingredient_id,
                    Ingredient.tenant_id == tenant.id,
                )
            )
            ing = res.scalar_one_or_none()

        if not ing:
            # Case-insensitive lookup by name
            clean_name = item.ingredient_name.strip()
            res = await db.execute(
                select(Ingredient).where(
                    Ingredient.tenant_id == tenant.id,
                    func.lower(Ingredient.name) == clean_name.lower(),
                )
            )
            ing = res.scalar_one_or_none()

        if not ing:
            # Auto-create ingredient
            ing = Ingredient(
                tenant_id=tenant.id,
                name=item.ingredient_name.strip().title(),
                unit=item.unit or "kg",
                cost_per_unit=item.rate_per_unit,
                current_stock=Decimal("0.00"),
                reorder_level=Decimal("5.00"),
                is_active=True,
            )
            db.add(ing)
            await db.flush()

        # Add stock via service
        inv_number = body.invoice_number or f"MANDI-{int(datetime.now(timezone.utc).timestamp())}"
        txn = await inventory_service.add_stock(
            db=db,
            tenant_id=tenant.id,
            ingredient_id=ing.id,
            quantity=item.quantity,
            unit_cost=item.rate_per_unit,
            reference_type="mandi_ocr",
            reference_id=inv_number,
            notes=f"Vendor: {body.vendor_name} | GSTIN: {body.vendor_gstin or 'N/A'}",
            recorded_by=admin.id,
        )
        total_inflow_val += txn.total_cost
        processed_items.append({
            "ingredient_id": str(ing.id),
            "name": ing.name,
            "quantity_added": float(item.quantity),
            "new_stock": float(ing.current_stock),
            "unit": ing.unit,
            "unit_cost": float(ing.cost_per_unit),
            "total_line_cost": float(txn.total_cost),
        })

    await db.commit()

    return {
        "status": "SUCCESS",
        "vendor_name": body.vendor_name,
        "invoice_number": body.invoice_number,
        "items_count": len(processed_items),
        "total_inflow_value": float(total_inflow_val),
        "items": processed_items,
        "message": f"Successfully updated stock for {len(processed_items)} items from {body.vendor_name}.",
    }


# ---------------------------------------------------------------------------
# Daily Mandi Expense & Kitchen Margin Ledger
# ---------------------------------------------------------------------------
@router.get("/ledger/daily-margins")
async def get_daily_margins(
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """
    Mathematical comparison (0 LLM Cost) of Daily F&B Sales vs Daily Mandi Raw Material Inflows.
    """
    from datetime import date
    from app.db.models import Order, StockTransaction

    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    # 1. Today's F&B Sales Revenue
    sales_res = await db.execute(
        select(func.coalesce(func.sum(Order.total_amount), Decimal("0.00")))
        .where(
            Order.tenant_id == tenant.id,
            Order.status.in_(["PAID", "CONFIRMED", "COOKING", "READY", "SERVED"]),
            Order.created_at >= today_start,
        )
    )
    today_revenue = sales_res.scalar() or Decimal("0.00")

    # 2. Today's Mandi / Supplier Inflow Raw Material Expenses
    inflow_res = await db.execute(
        select(func.coalesce(func.sum(StockTransaction.total_cost), Decimal("0.00")))
        .where(
            StockTransaction.tenant_id == tenant.id,
            StockTransaction.transaction_type == "IN",
            StockTransaction.created_at >= today_start,
        )
    )
    today_raw_expense = inflow_res.scalar() or Decimal("0.00")

    # 3. Gross Profit and Margin %
    gross_profit = today_revenue - today_raw_expense
    margin_pct = (
        round(float(gross_profit / today_revenue * 100), 1)
        if today_revenue > Decimal("0.00")
        else (0.0 if today_raw_expense == Decimal("0.00") else -100.0)
    )

    return {
        "date": str(date.today()),
        "today_revenue": float(today_revenue),
        "today_raw_expense": float(today_raw_expense),
        "gross_profit": float(gross_profit),
        "gross_margin_percent": margin_pct,
        "is_profitable": gross_profit >= Decimal("0.00"),
    }


# ---------------------------------------------------------------------------
# MenuKit Document AI: Local Mandi Invoice OCR Scanner
# ---------------------------------------------------------------------------
@router.post("/invoices/scan-file")
async def scan_invoice_file(
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """
    100% Zero-Cost Local Document AI Pipeline.
    Runs OpenCV vision preprocessing (deskewing, adaptive binarization, denoising)
    followed by Tesseract OCR, dialect aliasing, and self-healing math reconciliation.
    """
    from app.services.invoice_doc_ai_engine import InvoiceIntelligencePipeline
    from app.db.models import Ingredient

    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided")

    file_bytes = await file.read()
    if len(file_bytes) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")

    filename = file.filename.lower()
    content_type = file.content_type or "image/jpeg"

    # 1. Generate image preview data URL
    preview_url = ""
    try:
        if filename.endswith(".pdf") or file_bytes.startswith(b"%PDF"):
            import fitz
            doc = fitz.open(stream=file_bytes, filetype="pdf")
            if len(doc) > 0:
                pix = doc[0].get_pixmap(matrix=fitz.Matrix(1.5, 1.5))
                png_bytes = pix.tobytes("png")
                preview_url = f"data:image/png;base64,{base64.b64encode(png_bytes).decode()}"
            doc.close()
        else:
            preview_url = f"data:{content_type};base64,{base64.b64encode(file_bytes).decode()}"
    except Exception as e:
        preview_url = ""

    # 2. Run Document AI Pipeline
    pipeline = InvoiceIntelligencePipeline(default_lang="eng+tam")
    parsed_invoice = pipeline.process_bytes(file_bytes, filename=filename)

    # 3. Fuzzy-match against tenant's existing ingredients catalog
    ing_res = await db.execute(
        select(Ingredient).where(Ingredient.tenant_id == tenant.id)
    )
    existing_ingredients = ing_res.scalars().all()
    ing_lookup = {ing.name.lower(): ing for ing in existing_ingredients}

    line_items_data = []
    for item in parsed_invoice.line_items:
        item_dict = item.to_dict()
        item_dict["ingredient_id"] = None

        # Check direct or substring match
        matched_lower = item.matched_name.lower()
        if matched_lower in ing_lookup:
            found_ing = ing_lookup[matched_lower]
            item_dict["ingredient_id"] = str(found_ing.id)
            item_dict["matched_name"] = found_ing.name
            item_dict["unit"] = found_ing.unit
            item_dict["confidence"] = max(item_dict["confidence"], 0.95)
        else:
            # Fuzzy match token containment
            for ing_name, ing_obj in ing_lookup.items():
                if ing_name in matched_lower or matched_lower in ing_name:
                    item_dict["ingredient_id"] = str(ing_obj.id)
                    item_dict["matched_name"] = ing_obj.name
                    item_dict["unit"] = ing_obj.unit
                    item_dict["confidence"] = max(item_dict["confidence"], 0.88)
                    break

        line_items_data.append(item_dict)

    return {
        "status": "SUCCESS",
        "vendor_name": parsed_invoice.vendor_name,
        "gstin": parsed_invoice.gstin or "",
        "bill_number": parsed_invoice.bill_number or "",
        "date": parsed_invoice.date or "",
        "subtotal": parsed_invoice.subtotal,
        "grand_total": parsed_invoice.grand_total,
        "math_discrepancy": parsed_invoice.math_discrepancy,
        "ocr_confidence_score": parsed_invoice.ocr_confidence_score,
        "preview_url": preview_url,
        "line_items": line_items_data,
        "raw_text": parsed_invoice.raw_text,
    }


SAMPLE_INVOICE_CATALOG = [
    {
        "id": "mandi_66_sri_murugan",
        "title": "🥬 Sri Murugan Mandi Carbon Copy (Koyambedu)",
        "category": "MANDI_CARBON_SLIP",
        "filename": "mandi_66_sri_murugan.png",
        "description": "Tamil carbon copy slip with Hamali, Mandi Cess & 6 vegetable items",
        "item_count": 6,
    },
    {
        "id": "pdf_01_metro_wholesale",
        "title": "🏢 Metro Wholesale Cash & Carry Tax Invoice (B2B PDF)",
        "category": "B2B_VECTOR_PDF",
        "filename": "pdf_01_metro_wholesale.pdf",
        "description": "Multi-page B2B invoice with HSN codes, GSTIN & multi-tax breakdown",
        "item_count": 4,
    },
    {
        "id": "thermal_37_saravana_bhavan",
        "title": "☕ Saravana Bhavan Thermal POS Bill (Chennai)",
        "category": "THERMAL_RECEIPT",
        "filename": "thermal_37_saravana_bhavan.png",
        "description": "Standard 80mm thermal POS receipt with aligned columns & GST",
        "item_count": 3,
    },
    {
        "id": "rough_51_saravana_tea",
        "title": "🫖 Saravana Tea Stall Roadside Rough Slip",
        "category": "ROADSIDE_ROUGH_PAPER",
        "filename": "rough_51_saravana_tea.png",
        "description": "Notebook paper rough slip with free-form handwritten pencil notes",
        "item_count": 5,
    },
    {
        "id": "scanned_pdf_32_seafood_dock",
        "title": "🐟 Kasimedu Marine Seafood Dock Scanned Invoice (PDF)",
        "category": "SCANNED_PDF",
        "filename": "scanned_pdf_32_seafood_dock.pdf",
        "description": "Flatbed scanned receipt with sensor noise and regional seafood names",
        "item_count": 2,
    },
    {
        "id": "pdf_06_amul_dairy_union",
        "title": "🥛 Amul Dairy Products Union B2B Tax Invoice (PDF)",
        "category": "B2B_VECTOR_PDF",
        "filename": "pdf_06_amul_dairy_union.pdf",
        "description": "Commercial dairy supplier invoice with processed butter & cheese",
        "item_count": 2,
    },
]


@router.get("/invoices/sample-bills")
async def get_sample_bills(
    tenant: Tenant = Depends(get_current_tenant),
):
    """Returns curated production-grade sample bills across all Indian receipt formats."""
    return {"samples": SAMPLE_INVOICE_CATALOG}


@router.post("/invoices/scan-sample/{sample_id}")
async def scan_sample_invoice(
    sample_id: str,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Directly scans a curated production sample bill from the enterprise corpus."""
    from app.services.invoice_doc_ai_engine import InvoiceIntelligencePipeline
    from app.db.models import Ingredient
    import os

    sample_meta = next((s for s in SAMPLE_INVOICE_CATALOG if s["id"] == sample_id), None)
    if not sample_meta:
        raise HTTPException(status_code=404, detail=f"Sample invoice '{sample_id}' not found")

    corpus_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))), "tests", "ocr_corpus")
    file_path = os.path.join(corpus_dir, sample_meta["filename"])

    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail=f"Sample file '{sample_meta['filename']}' not found in corpus")

    with open(file_path, "rb") as f:
        file_bytes = f.read()

    filename = sample_meta["filename"].lower()
    content_type = "application/pdf" if filename.endswith(".pdf") else "image/png"

    # Preview generation
    preview_url = ""
    try:
        if filename.endswith(".pdf") or file_bytes.startswith(b"%PDF"):
            import fitz
            doc = fitz.open(stream=file_bytes, filetype="pdf")
            if len(doc) > 0:
                pix = doc[0].get_pixmap(matrix=fitz.Matrix(1.5, 1.5))
                png_bytes = pix.tobytes("png")
                preview_url = f"data:image/png;base64,{base64.b64encode(png_bytes).decode()}"
            doc.close()
        else:
            preview_url = f"data:{content_type};base64,{base64.b64encode(file_bytes).decode()}"
    except Exception:
        preview_url = ""

    pipeline = InvoiceIntelligencePipeline(default_lang="eng+tam")
    parsed_invoice = pipeline.process_bytes(file_bytes, filename=filename)

    ing_res = await db.execute(
        select(Ingredient).where(Ingredient.tenant_id == tenant.id)
    )
    existing_ingredients = ing_res.scalars().all()
    ing_lookup = {ing.name.lower(): ing for ing in existing_ingredients}

    line_items_data = []
    for item in parsed_invoice.line_items:
        item_dict = item.to_dict()
        item_dict["ingredient_id"] = None

        matched_lower = item.matched_name.lower()
        if matched_lower in ing_lookup:
            found_ing = ing_lookup[matched_lower]
            item_dict["ingredient_id"] = str(found_ing.id)
            item_dict["matched_name"] = found_ing.name
            item_dict["unit"] = found_ing.unit
            item_dict["confidence"] = max(item_dict["confidence"], 0.95)
        else:
            for ing_name, ing_obj in ing_lookup.items():
                if ing_name in matched_lower or matched_lower in ing_name:
                    item_dict["ingredient_id"] = str(ing_obj.id)
                    item_dict["matched_name"] = ing_obj.name
                    item_dict["unit"] = ing_obj.unit
                    item_dict["confidence"] = max(item_dict["confidence"], 0.88)
                    break

        line_items_data.append(item_dict)

    return {
        "status": "SUCCESS",
        "sample_id": sample_id,
        "sample_title": sample_meta["title"],
        "vendor_name": parsed_invoice.vendor_name,
        "gstin": parsed_invoice.gstin or "",
        "bill_number": parsed_invoice.bill_number or "",
        "date": parsed_invoice.date or "",
        "subtotal": parsed_invoice.subtotal,
        "grand_total": parsed_invoice.grand_total,
        "math_discrepancy": parsed_invoice.math_discrepancy,
        "ocr_confidence_score": parsed_invoice.ocr_confidence_score,
        "preview_url": preview_url,
        "line_items": line_items_data,
        "raw_text": parsed_invoice.raw_text,
    }



