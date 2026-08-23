"""
Customer CRM Service — Lifetime Value, VIP Status, Guest Intelligence.

Auto-updates customer analytics on each order and provides
export capabilities for marketing campaigns.
"""

import csv
import io
import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import select, func, and_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import (
    Customer,
    CustomerCRM,
    Order,
    OrderItem,
    Dish,
    Tenant,
)


# ---------------------------------------------------------------------------
# VIP Status Calculator
# ---------------------------------------------------------------------------
def calculate_vip_status(total_visits: int, total_spend: Decimal) -> str:
    """
    Auto-calculate VIP tier based on visit count and total spend.

    Tiers:
      - CHAMPION: 10+ visits AND spend > ₹50,000
      - VIP:      6+ visits OR spend > ₹15,000
      - REGULAR:  2-5 visits, spend > ₹2,000
      - NEW:      1 visit
    """
    if total_visits >= 10 and total_spend >= Decimal("50000"):
        return "CHAMPION"
    elif total_visits >= 6 or total_spend >= Decimal("15000"):
        return "VIP"
    elif total_visits >= 2 and total_spend >= Decimal("2000"):
        return "REGULAR"
    return "NEW"


# ---------------------------------------------------------------------------
# CRM Service
# ---------------------------------------------------------------------------
class CRMService:
    """Customer Relationship Management service."""

    @staticmethod
    async def update_crm_on_order(
        db: AsyncSession,
        tenant_id: uuid.UUID,
        customer_id: uuid.UUID,
        order_total: Decimal,
    ) -> CustomerCRM:
        """Update or create CRM record when an order is completed."""
        result = await db.execute(
            select(CustomerCRM).where(
                CustomerCRM.tenant_id == tenant_id,
                CustomerCRM.customer_id == customer_id,
            )
        )
        crm = result.scalar_one_or_none()

        if crm:
            crm.total_visits += 1
            crm.total_spend += order_total
            crm.avg_bill_value = crm.total_spend / crm.total_visits
            crm.last_visit_at = datetime.utcnow()
            crm.vip_status = calculate_vip_status(
                crm.total_visits, crm.total_spend
            )
        else:
            crm = CustomerCRM(
                tenant_id=tenant_id,
                customer_id=customer_id,
                total_visits=1,
                total_spend=order_total,
                avg_bill_value=order_total,
                vip_status="NEW",
                last_visit_at=datetime.utcnow(),
            )
            db.add(crm)

        await db.flush()
        return crm

    @staticmethod
    async def update_favorite_dish(
        db: AsyncSession,
        tenant_id: uuid.UUID,
        customer_id: uuid.UUID,
    ) -> None:
        """Update customer's favorite category & dish based on order history."""
        # Find most ordered dish
        result = await db.execute(
            select(
                Dish.name,
                Dish.is_veg,
                func.count(OrderItem.id).label("order_count"),
            )
            .join(OrderItem, OrderItem.dish_id == Dish.id)
            .join(Order, Order.id == OrderItem.order_id)
            .where(
                Order.tenant_id == tenant_id,
                Order.customer_id == customer_id,
                Order.status != "CANCELLED",
            )
            .group_by(Dish.name, Dish.is_veg)
            .order_by(func.count(OrderItem.id).desc())
            .limit(1)
        )
        top = result.first()

        if top:
            crm_result = await db.execute(
                select(CustomerCRM).where(
                    CustomerCRM.tenant_id == tenant_id,
                    CustomerCRM.customer_id == customer_id,
                )
            )
            crm = crm_result.scalar_one_or_none()
            if crm:
                crm.favorite_dish_name = top.name
                crm.dietary_preference = "VEG" if top.is_veg else "NON_VEG"
                await db.flush()

    @staticmethod
    async def get_customer_directory(
        db: AsyncSession,
        tenant_id: uuid.UUID,
        page: int = 1,
        per_page: int = 20,
        vip_filter: str | None = None,
        search: str | None = None,
    ) -> dict:
        """Get paginated customer directory with CRM data."""
        query = (
            select(
                Customer.id,
                Customer.name,
                Customer.phone,
                Customer.email,
                CustomerCRM.total_visits,
                CustomerCRM.total_spend,
                CustomerCRM.avg_bill_value,
                CustomerCRM.vip_status,
                CustomerCRM.favorite_dish_name,
                CustomerCRM.dietary_preference,
                CustomerCRM.last_visit_at,
            )
            .outerjoin(
                CustomerCRM,
                and_(
                    CustomerCRM.customer_id == Customer.id,
                    CustomerCRM.tenant_id == tenant_id,
                ),
            )
            .where(Customer.tenant_id == tenant_id)
        )

        if vip_filter:
            query = query.where(CustomerCRM.vip_status == vip_filter)
        if search:
            query = query.where(
                Customer.name.ilike(f"%{search}%")
                | Customer.phone.ilike(f"%{search}%")
            )

        # Count total
        count_result = await db.execute(
            select(func.count()).select_from(query.subquery())
        )
        total = count_result.scalar() or 0

        # Paginate
        query = query.order_by(
            CustomerCRM.total_spend.desc().nullslast()
        ).offset((page - 1) * per_page).limit(per_page)

        result = await db.execute(query)
        rows = result.all()

        customers = [
            {
                "id": str(r.id),
                "name": r.name,
                "phone": r.phone,
                "email": r.email,
                "total_visits": r.total_visits or 0,
                "total_spend": float(r.total_spend or 0),
                "avg_bill_value": float(r.avg_bill_value or 0),
                "vip_status": r.vip_status or "NEW",
                "favorite_dish": r.favorite_dish_name,
                "dietary_preference": r.dietary_preference,
                "last_visit": r.last_visit_at.isoformat() if r.last_visit_at else None,
            }
            for r in rows
        ]

        return {
            "customers": customers,
            "total": total,
            "page": page,
            "per_page": per_page,
            "total_pages": (total + per_page - 1) // per_page,
        }

    @staticmethod
    async def get_crm_summary(
        db: AsyncSession,
        tenant_id: uuid.UUID,
    ) -> dict:
        """Get aggregate CRM summary stats."""
        result = await db.execute(
            select(
                func.count(CustomerCRM.id).label("total_customers"),
                func.sum(CustomerCRM.total_spend).label("total_lifetime_revenue"),
                func.avg(CustomerCRM.avg_bill_value).label("platform_avg_bill"),
                func.avg(CustomerCRM.total_visits).label("avg_visits"),
            ).where(CustomerCRM.tenant_id == tenant_id)
        )
        row = result.one()

        # Segment counts
        seg_result = await db.execute(
            select(
                CustomerCRM.vip_status,
                func.count(CustomerCRM.id).label("count"),
            )
            .where(CustomerCRM.tenant_id == tenant_id)
            .group_by(CustomerCRM.vip_status)
        )
        segments = {r.vip_status: r.count for r in seg_result.all()}

        return {
            "total_customers": row.total_customers or 0,
            "total_lifetime_revenue": float(row.total_lifetime_revenue or 0),
            "avg_bill_value": round(float(row.platform_avg_bill or 0), 2),
            "avg_visits_per_customer": round(float(row.avg_visits or 0), 1),
            "segments": segments,
        }

    @staticmethod
    async def export_csv(
        db: AsyncSession,
        tenant_id: uuid.UUID,
        vip_filter: str | None = None,
    ) -> str:
        """Export customer directory as CSV string."""
        data = await CRMService.get_customer_directory(
            db, tenant_id, page=1, per_page=10000, vip_filter=vip_filter
        )

        output = io.StringIO()
        writer = csv.DictWriter(
            output,
            fieldnames=[
                "name", "phone", "email", "total_visits",
                "total_spend", "vip_status", "favorite_dish",
                "dietary_preference", "last_visit",
            ],
        )
        writer.writeheader()
        for c in data["customers"]:
            writer.writerow({
                "name": c["name"],
                "phone": c["phone"] or "",
                "email": c["email"] or "",
                "total_visits": c["total_visits"],
                "total_spend": c["total_spend"],
                "vip_status": c["vip_status"],
                "favorite_dish": c["favorite_dish"] or "",
                "dietary_preference": c["dietary_preference"] or "",
                "last_visit": c["last_visit"] or "",
            })

        return output.getvalue()
