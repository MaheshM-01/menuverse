"""
Customer CRM API Routes — Directory, LTV, VIP Badges, Export.
"""

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tenant import get_current_tenant
from app.db.models import Tenant
from app.db.session import get_db
from app.services.crm_service import CRMService

router = APIRouter(prefix="/api/v1/crm", tags=["crm"])


@router.get("/customers")
async def get_customer_directory(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=5, le=100),
    vip_filter: str | None = Query(None),
    search: str | None = Query(None),
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Get paginated customer directory with CRM data."""
    return await CRMService.get_customer_directory(
        db, tenant.id, page, per_page, vip_filter, search
    )


@router.get("/stats")
async def get_crm_stats(
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Get aggregate CRM dashboard statistics."""
    return await CRMService.get_crm_summary(db, tenant.id)


@router.get("/export")
async def export_customers_csv(
    vip_filter: str | None = Query(None),
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Export customer directory as CSV download."""
    csv_data = await CRMService.export_csv(db, tenant.id, vip_filter)

    return StreamingResponse(
        iter([csv_data]),
        media_type="text/csv",
        headers={
            "Content-Disposition": f"attachment; filename=customers_{tenant.slug}.csv"
        },
    )
