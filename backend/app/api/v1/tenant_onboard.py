"""
Tenant Onboarding & QR Management API Routes.

MVP: Super Admin manually onboards tenants.
Public: Tenant resolve endpoint for customer landing page.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.services.tenant_service import TenantOnboardingService

router = APIRouter(prefix="/api/v1/tenants", tags=["tenants"])


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------
class OnboardTenantRequest(BaseModel):
    name: str
    num_tables: int = 10
    plan_tier: str = "starter"
    owner_username: str = "admin"
    owner_password: str = "admin123"
    merchant_upi_id: str | None = None
    service_charge_pct: float = 5.0
    currency: str = "INR"
    timezone: str = "Asia/Kolkata"


class AddTableRequest(BaseModel):
    label: str = "New Table"
    capacity: int = 4


# ---------------------------------------------------------------------------
# Public: Resolve Tenant by Slug (for customer QR landing)
# ---------------------------------------------------------------------------
@router.get("/resolve/{slug}")
async def resolve_tenant(
    slug: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Public endpoint — resolves tenant info from URL slug.
    Used by customer landing page after QR scan.
    """
    tenant = await TenantOnboardingService.get_tenant_by_slug(db, slug)
    if not tenant:
        raise HTTPException(status_code=404, detail="Restaurant not found")
    return tenant


# ---------------------------------------------------------------------------
# Super Admin: Onboard New Tenant
# ---------------------------------------------------------------------------
@router.post("/onboard")
async def onboard_tenant(
    req: OnboardTenantRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Super Admin: Create a new tenant with tables and QR codes.
    Auto-generates slug from restaurant name.
    """
    from app.core.security import hash_password

    result = await TenantOnboardingService.onboard_tenant(
        db=db,
        name=req.name,
        num_tables=req.num_tables,
        plan_tier=req.plan_tier,
        owner_username=req.owner_username,
        owner_password_hash=hash_password(req.owner_password),
        merchant_upi_id=req.merchant_upi_id,
        service_charge_pct=req.service_charge_pct,
        currency=req.currency,
        timezone=req.timezone,
    )

    await db.commit()
    return {"status": "success", "tenant": result}


# ---------------------------------------------------------------------------
# Admin: Get QR Codes for Tenant
# ---------------------------------------------------------------------------
@router.get("/{tenant_id}/qr-codes")
async def get_qr_codes(
    tenant_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Get all QR codes for a tenant (admin view)."""
    qr_codes = await TenantOnboardingService.get_qr_codes(
        db, uuid.UUID(tenant_id)
    )
    return {"qr_codes": qr_codes, "total": len(qr_codes)}


# ---------------------------------------------------------------------------
# Admin: Regenerate QR Codes
# ---------------------------------------------------------------------------
@router.post("/{tenant_id}/qr-codes/regenerate")
async def regenerate_qr_codes(
    tenant_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Regenerate all QR codes for a tenant."""
    try:
        qr_codes = await TenantOnboardingService.regenerate_qr_codes(
            db, uuid.UUID(tenant_id)
        )
        await db.commit()
        return {"status": "success", "qr_codes": qr_codes}
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


# ---------------------------------------------------------------------------
# Admin: Add a new Table to Tenant
# ---------------------------------------------------------------------------
@router.post("/{tenant_id}/tables")
async def add_table(
    tenant_id: str,
    req: AddTableRequest,
    db: AsyncSession = Depends(get_db),
):
    """Add a new table to a tenant and generate its QR code."""
    from app.db.models import Table, QRCode, Tenant
    from sqlalchemy import select
    from app.services.tenant_service import generate_qr_url

    # Verify tenant exists
    result = await db.execute(
        select(Tenant).where(Tenant.id == uuid.UUID(tenant_id))
    )
    tenant = result.scalar_one_or_none()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    # Create table
    table = Table(
        tenant_id=tenant.id,
        label=req.label,
        capacity=req.capacity,
        is_occupied=False,
        status="EMPTY",
    )
    db.add(table)
    await db.flush()

    # Generate QR
    qr_url = generate_qr_url(tenant.slug, table.id)
    qr = QRCode(table_id=table.id, qr_data=qr_url, is_active=True)
    db.add(qr)
    await db.commit()

    return {
        "status": "success",
        "table": {
            "table_id": table.id,
            "label": table.label,
            "capacity": table.capacity,
            "qr_url": qr_url,
        },
    }
