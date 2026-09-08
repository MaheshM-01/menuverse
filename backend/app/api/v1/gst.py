"""
GST Reporting Router — GSTR-1 & GSTR-3B Compliant CSV Exporter.
"""

import csv
import io
from datetime import datetime
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_current_admin
from app.core.tenant import get_current_tenant
from app.db.models import Admin, GuestInvoice, Order, OrderItem, Tenant
from app.db.session import get_db

router = APIRouter(prefix="/gst", tags=["GST Reports"])


@router.get("/export-csv")
async def export_gstr_csv(
    start_date: str = Query(..., description="Start date (YYYY-MM-DD)"),
    end_date: str = Query(..., description="End date (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
    tenant: Tenant = Depends(get_current_tenant),
):
    """
    Export GSTR-1 compliant sales invoice report in CSV format for tax accountants.
    """
    try:
        start_dt = datetime.strptime(start_date, "%Y-%m-%d")
        end_dt = datetime.strptime(end_date, "%Y-%m-%d").replace(hour=23, minute=59, second=59)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    result = await db.execute(
        select(GuestInvoice)
        .options(selectinload(GuestInvoice.order).selectinload(Order.items).selectinload(OrderItem.dish))
        .where(
            GuestInvoice.tenant_id == tenant.id,
            GuestInvoice.created_at >= start_dt,
            GuestInvoice.created_at <= end_dt,
        )
        .order_by(GuestInvoice.created_at)
    )
    invoices = list(result.scalars().all())

    # Build CSV in memory
    output = io.StringIO()
    writer = csv.writer(output)

    # GSTR-1 Header
    writer.writerow([
        "Invoice Number",
        "Invoice Date",
        "GSTIN",
        "Place of Supply",
        "Subtotal",
        "Food CGST (2.5%)",
        "Food SGST (2.5%)",
        "Alcohol Tax (18%)",
        "Service Charge",
        "Total Invoice Amount",
        "Status",
    ])

    for inv in invoices:
        writer.writerow([
            inv.invoice_number,
            inv.created_at.strftime("%Y-%m-%d %H:%M:%S"),
            tenant.gstin or "N/A",
            tenant.city or "State",
            f"{inv.subtotal:.2f}",
            f"{inv.food_cgst:.2f}",
            f"{inv.food_sgst:.2f}",
            f"{inv.alcohol_tax:.2f}",
            f"{inv.service_charge:.2f}",
            f"{inv.total_amount:.2f}",
            inv.status,
        ])

    output.seek(0)
    filename = f"GSTR1_{tenant.slug}_{start_date}_to_{end_date}.csv"

    return StreamingResponse(
        io.BytesIO(output.getvalue().encode("utf-8")),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
