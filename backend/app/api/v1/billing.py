"""
Billing API Routes — Guest POS Invoicing, UPI QR, Bill Splitter.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tenant import get_current_tenant
from app.db.models import Tenant
from app.db.session import get_db
from app.services.billing_service import (
    BillSplitCalculator,
    InvoiceService,
    ThermalReceiptFormatter,
    UPIQRGenerator,
)

router = APIRouter(prefix="/api/v1/billing", tags=["billing"])


# ---------------------------------------------------------------------------
# Request / Response Schemas
# ---------------------------------------------------------------------------
class GenerateInvoiceRequest(BaseModel):
    order_id: str


class SplitBillRequest(BaseModel):
    invoice_id: str
    split_type: str  # EQUAL, BY_ITEM, CUSTOM
    num_people: int | None = None
    splits: list[dict] | None = None


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------
@router.post("/generate-invoice")
async def generate_invoice(
    req: GenerateInvoiceRequest,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Generate a tax invoice for an order."""
    try:
        invoice = await InvoiceService.generate_invoice(
            db, tenant, uuid.UUID(req.order_id)
        )
        return {
            "status": "success",
            "invoice": {
                "id": str(invoice.id),
                "invoice_number": invoice.invoice_number,
                "subtotal": float(invoice.subtotal),
                "food_cgst": float(invoice.food_cgst),
                "food_sgst": float(invoice.food_sgst),
                "alcohol_tax": float(invoice.alcohol_tax),
                "service_charge": float(invoice.service_charge),
                "total_amount": float(invoice.total_amount),
                "status": invoice.status,
            },
        }
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.get("/upi-qr/{invoice_id}")
async def get_upi_qr(
    invoice_id: str,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Generate dynamic UPI QR code for an invoice."""
    from sqlalchemy import select
    from app.db.models import GuestInvoice

    result = await db.execute(
        select(GuestInvoice).where(
            GuestInvoice.id == uuid.UUID(invoice_id),
            GuestInvoice.tenant_id == tenant.id,
        )
    )
    invoice = result.scalar_one_or_none()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    upi_string = UPIQRGenerator.generate_upi_string(
        merchant_upi_id=tenant.merchant_upi_id or "menukit@upi",
        merchant_name=tenant.name,
        amount=invoice.total_amount,
        txn_note=f"Bill {invoice.invoice_number}",
        txn_ref=invoice.invoice_number,
    )

    return {
        "upi_string": upi_string,
        "amount": float(invoice.total_amount),
        "merchant_name": tenant.name,
        "invoice_number": invoice.invoice_number,
    }


@router.post("/split-bill")
async def split_bill(
    req: SplitBillRequest,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Split a bill N ways."""
    from sqlalchemy import select
    from app.db.models import GuestInvoice
    from decimal import Decimal

    result = await db.execute(
        select(GuestInvoice).where(
            GuestInvoice.id == uuid.UUID(req.invoice_id),
            GuestInvoice.tenant_id == tenant.id,
        )
    )
    invoice = result.scalar_one_or_none()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    if req.split_type == "EQUAL" and req.num_people:
        shares = BillSplitCalculator.split_equal(
            invoice.total_amount, req.num_people
        )
        split_data = [
            {"payer_name": f"Person {i+1}", "amount": shares[i]}
            for i in range(len(shares))
        ]
    elif req.split_type == "CUSTOM" and req.splits:
        split_data = [
            {"payer_name": s["payer_name"], "amount": Decimal(str(s["amount"]))}
            for s in req.splits
        ]
    else:
        split_data = req.splits or []

    bill_splits = await InvoiceService.create_bill_splits(
        db, invoice.id, req.split_type, split_data
    )

    return {
        "status": "success",
        "splits": [
            {
                "payer_name": bs.payer_name,
                "amount": float(bs.amount),
                "status": bs.status,
            }
            for bs in bill_splits
        ],
    }


@router.get("/receipt/{invoice_id}")
async def get_receipt(
    invoice_id: str,
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Get formatted receipt for thermal printer."""
    from sqlalchemy import select
    from sqlalchemy.orm import selectinload
    from app.db.models import GuestInvoice, Order, OrderItem

    result = await db.execute(
        select(GuestInvoice)
        .where(
            GuestInvoice.id == uuid.UUID(invoice_id),
            GuestInvoice.tenant_id == tenant.id,
        )
    )
    invoice = result.scalar_one_or_none()
    if not invoice:
        raise HTTPException(status_code=404, detail="Invoice not found")

    # Get order items
    order_result = await db.execute(
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(Order.id == invoice.order_id)
    )
    order = order_result.scalar_one_or_none()

    items = []
    if order:
        for item in order.items:
            items.append({
                "name": item.dish.name if item.dish else "Unknown",
                "qty": item.quantity,
                "subtotal": item.subtotal,
            })

    receipt_text = ThermalReceiptFormatter.format_receipt(
        restaurant_name=tenant.name,
        invoice=invoice,
        items=items,
        table_label=f"Table {order.table_id}" if order else "N/A",
    )

    return {
        "receipt_text": receipt_text,
        "invoice_number": invoice.invoice_number,
    }
