"""
Reports API — DSR, P&L, GST, Revenue Analytics.
"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db
from app.core.tenant import get_current_tenant
from app.db.models import Admin, Tenant
from app.services import report_service

router = APIRouter(prefix="/api/v1/reports", tags=["Reports"])


@router.get("/dsr")
async def get_dsr(
    date: str = Query(..., description="YYYY-MM-DD"),
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Generate Daily Sales Report."""
    try:
        report_date = datetime.fromisoformat(date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    return await report_service.generate_dsr(db, tenant.id, report_date)


@router.get("/pnl")
async def get_pnl(
    start_date: str = Query(..., description="YYYY-MM-DD"),
    end_date: str = Query(..., description="YYYY-MM-DD"),
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Generate Profit & Loss statement."""
    try:
        start = datetime.fromisoformat(start_date)
        end = datetime.fromisoformat(end_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    return await report_service.generate_pnl(db, tenant.id, start, end)


@router.get("/gst")
async def get_gst_summary(
    start_date: str = Query(..., description="YYYY-MM-DD"),
    end_date: str = Query(..., description="YYYY-MM-DD"),
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Generate GST summary for tax filing."""
    try:
        start = datetime.fromisoformat(start_date)
        end = datetime.fromisoformat(end_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    return await report_service.generate_gst_summary(db, tenant.id, start, end)


@router.get("/revenue")
async def get_revenue_analytics(
    start_date: str = Query(..., description="YYYY-MM-DD"),
    end_date: str = Query(..., description="YYYY-MM-DD"),
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Revenue analytics with daily/weekly trends."""
    try:
        start = datetime.fromisoformat(start_date)
        end = datetime.fromisoformat(end_date)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format")
    return await report_service.generate_revenue_analytics(db, tenant.id, start, end)
