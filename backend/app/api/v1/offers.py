"""
Targeted Offers & Discounts API Router.
"""

import uuid
from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException, Query, Header
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.services.offers_service import OffersService

router = APIRouter(prefix="/api/v1/offers", tags=["offers"])


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------
class CreateOfferRequest(BaseModel):
    title: str
    discount_type: str = "PERCENTAGE"  # PERCENTAGE or FIXED_AMOUNT
    discount_value: float
    description: str | None = None
    min_order_value: float = 0.0
    target_type: str = "TIER"  # TIER or INDIVIDUAL
    target_vip_tier: str | None = None  # CHAMPION, VIP, REGULAR, ALL
    target_customer_phone: str | None = None


# ---------------------------------------------------------------------------
# Customer: Get Exclusive Eligible Offers (Privacy Protected)
# ---------------------------------------------------------------------------
@router.get("/customer")
async def get_customer_offers(
    tenant_slug: str = Query(...),
    customer_phone: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Customer: Resolves ONLY eligible offers for this customer.
    Other VIP tier/individual offers ARE NOT SHOWN.
    """
    from app.services.tenant_service import TenantOnboardingService

    tenant = await TenantOnboardingService.get_tenant_by_slug(db, tenant_slug)
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    tenant_id = uuid.UUID(tenant["tenant_id"])
    offers = await OffersService.get_eligible_offers_for_customer(
        db, tenant_id, customer_phone
    )
    return {"offers": offers}


# ---------------------------------------------------------------------------
# Admin: Create Targeted Offer
# ---------------------------------------------------------------------------
@router.post("/admin/{tenant_id}")
async def create_offer(
    tenant_id: str,
    req: CreateOfferRequest,
    db: AsyncSession = Depends(get_db),
):
    """Admin: Create targeted offer for VIP tier or specific customer phone."""
    offer = await OffersService.create_offer(
        db=db,
        tenant_id=uuid.UUID(tenant_id),
        title=req.title,
        discount_type=req.discount_type,
        discount_value=Decimal(str(req.discount_value)),
        description=req.description,
        min_order_value=Decimal(str(req.min_order_value)),
        target_type=req.target_type,
        target_vip_tier=req.target_vip_tier,
        target_customer_phone=req.target_customer_phone,
    )
    await db.commit()
    return {"status": "success", "offer": offer}


# ---------------------------------------------------------------------------
# Admin: List Tenant Offers
# ---------------------------------------------------------------------------
@router.get("/admin/{tenant_id}")
async def list_admin_offers(
    tenant_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Admin: List all targeted offers."""
    offers = await OffersService.list_admin_offers(db, uuid.UUID(tenant_id))
    return {"offers": offers}
