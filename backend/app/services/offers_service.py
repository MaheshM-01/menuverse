"""
Targeted Special Offers Service — Personalized VIP & Customer Discounts.
"""

import uuid
from decimal import Decimal
from datetime import datetime

from sqlalchemy import select, or_, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import SpecialOffer, Customer, CustomerCRM


class OffersService:
    """Service to create and resolve targeted discounts for customers."""

    @staticmethod
    async def create_offer(
        db: AsyncSession,
        tenant_id: uuid.UUID,
        title: str,
        discount_type: str,  # PERCENTAGE or FIXED_AMOUNT
        discount_value: Decimal,
        description: str | None = None,
        min_order_value: Decimal = Decimal("0.00"),
        target_type: str = "TIER",  # TIER or INDIVIDUAL
        target_vip_tier: str | None = None,  # CHAMPION, VIP, REGULAR, ALL
        target_customer_phone: str | None = None,
    ) -> dict:
        """Admin: Create a new targeted offer."""
        offer = SpecialOffer(
            tenant_id=tenant_id,
            title=title,
            description=description,
            discount_type=discount_type,
            discount_value=discount_value,
            min_order_value=min_order_value,
            target_type=target_type,
            target_vip_tier=target_vip_tier,
            target_customer_phone=target_customer_phone,
            is_active=True,
        )
        db.add(offer)
        await db.flush()

        return {
            "offer_id": str(offer.id),
            "title": offer.title,
            "discount_type": offer.discount_type,
            "discount_value": float(offer.discount_value),
            "target_type": offer.target_type,
            "target_vip_tier": offer.target_vip_tier,
            "target_customer_phone": offer.target_customer_phone,
        }

    @staticmethod
    async def get_eligible_offers_for_customer(
        db: AsyncSession,
        tenant_id: uuid.UUID,
        customer_phone: str | None = None,
    ) -> list[dict]:
        """
        Customer: Resolves ONLY eligible offers for a specific customer.
        Privacy Rule: Offers targeted to other VIP tiers or other phone numbers ARE HIDDEN.
        """
        # 1. Determine customer's VIP tier from CRM record
        vip_tier = "REGULAR"
        if customer_phone:
            crm_result = await db.execute(
                select(CustomerCRM)
                .join(Customer, CustomerCRM.customer_id == Customer.id)
                .where(
                    CustomerCRM.tenant_id == tenant_id,
                    Customer.phone == customer_phone,
                )
            )
            crm = crm_result.scalar_one_or_none()
            if crm:
                vip_tier = crm.vip_status  # CHAMPION, VIP, REGULAR, NEW

        # 2. Query matching active offers
        conditions = [
            SpecialOffer.tenant_id == tenant_id,
            SpecialOffer.is_active == True,
        ]

        target_conditions = [
            and_(
                SpecialOffer.target_type == "TIER",
                or_(
                    SpecialOffer.target_vip_tier == vip_tier,
                    SpecialOffer.target_vip_tier == "ALL",
                    SpecialOffer.target_vip_tier == None,
                ),
            )
        ]

        if customer_phone:
            target_conditions.append(
                and_(
                    SpecialOffer.target_type == "INDIVIDUAL",
                    SpecialOffer.target_customer_phone == customer_phone,
                )
            )

        query = select(SpecialOffer).where(and_(*conditions, or_(*target_conditions)))
        result = await db.execute(query)
        offers = result.scalars().all()

        return [
            {
                "offer_id": str(o.id),
                "title": o.title,
                "description": o.description,
                "discount_type": o.discount_type,
                "discount_value": float(o.discount_value),
                "min_order_value": float(o.min_order_value),
                "badge_label": f"{float(o.discount_value)}% OFF EXCLUSIVE"
                if o.discount_type == "PERCENTAGE"
                else f"₹{float(o.discount_value)} OFF EXCLUSIVE",
            }
            for o in offers
        ]

    @staticmethod
    async def list_admin_offers(
        db: AsyncSession,
        tenant_id: uuid.UUID,
    ) -> list[dict]:
        """Admin: List all tenant offers."""
        result = await db.execute(
            select(SpecialOffer)
            .where(SpecialOffer.tenant_id == tenant_id)
            .order_by(SpecialOffer.created_at.desc())
        )
        offers = result.scalars().all()

        return [
            {
                "offer_id": str(o.id),
                "title": o.title,
                "description": o.description,
                "discount_type": o.discount_type,
                "discount_value": float(o.discount_value),
                "min_order_value": float(o.min_order_value),
                "target_type": o.target_type,
                "target_vip_tier": o.target_vip_tier,
                "target_customer_phone": o.target_customer_phone,
                "is_active": o.is_active,
                "created_at": o.created_at.isoformat(),
            }
            for o in offers
        ]
