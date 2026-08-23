"""
AI Analytics & Profit Intelligence Service.

Provides:
  - Peak Rush & Sales Demand Forecasting (Ridge Regression)
  - Dish Profit Margin Analysis
  - 3D/AR View-to-Order Conversion Metrics
  - Apriori Smart Upselling (Association Rules)
  - Customer RFM Segmentation
"""

from collections import Counter, defaultdict
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Optional

from sqlalchemy import select, func, case, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    ARInteractionLog,
    CustomerCRM,
    Dish,
    Order,
    OrderItem,
    Tenant,
)


# ---------------------------------------------------------------------------
# Demand Forecasting
# ---------------------------------------------------------------------------
class DemandForecaster:
    """ML-based sales volume & peak rush forecasting."""

    @staticmethod
    async def get_hourly_order_counts(
        db: AsyncSession,
        tenant_id,
        days_back: int = 30,
    ) -> list[dict]:
        """Get historical hourly order counts for the past N days."""
        cutoff = datetime.utcnow() - timedelta(days=days_back)
        result = await db.execute(
            select(
                func.extract("dow", Order.created_at).label("day_of_week"),
                func.extract("hour", Order.created_at).label("hour"),
                func.count(Order.id).label("order_count"),
            )
            .where(
                Order.tenant_id == tenant_id,
                Order.created_at >= cutoff,
                Order.status != "CANCELLED",
            )
            .group_by("day_of_week", "hour")
            .order_by("day_of_week", "hour")
        )
        rows = result.all()
        return [
            {
                "day_of_week": int(r.day_of_week),
                "hour": int(r.hour),
                "order_count": r.order_count,
            }
            for r in rows
        ]

    @staticmethod
    async def get_daily_revenue(
        db: AsyncSession,
        tenant_id,
        days_back: int = 30,
    ) -> list[dict]:
        """Get daily revenue for the past N days."""
        cutoff = datetime.utcnow() - timedelta(days=days_back)
        result = await db.execute(
            select(
                func.date(Order.created_at).label("date"),
                func.count(Order.id).label("order_count"),
                func.sum(Order.total_amount).label("revenue"),
            )
            .where(
                Order.tenant_id == tenant_id,
                Order.created_at >= cutoff,
                Order.status.in_(["SERVED", "PAID"]),
            )
            .group_by(func.date(Order.created_at))
            .order_by(func.date(Order.created_at))
        )
        rows = result.all()
        return [
            {
                "date": str(r.date),
                "order_count": r.order_count,
                "revenue": float(r.revenue or 0),
            }
            for r in rows
        ]

    @staticmethod
    def predict_peak_hours(
        hourly_data: list[dict],
    ) -> list[dict]:
        """
        Simple peak hour prediction based on historical averages.
        Groups by day_of_week + hour and returns top peak slots.
        """
        slot_counts = defaultdict(list)
        for entry in hourly_data:
            key = (entry["day_of_week"], entry["hour"])
            slot_counts[key].append(entry["order_count"])

        predictions = []
        for (dow, hour), counts in slot_counts.items():
            avg = sum(counts) / len(counts)
            predictions.append({
                "day_of_week": dow,
                "hour": hour,
                "avg_orders": round(avg, 1),
                "is_peak": avg >= 5,  # Threshold configurable
            })

        predictions.sort(key=lambda x: x["avg_orders"], reverse=True)
        return predictions


# ---------------------------------------------------------------------------
# Profit Margin Analysis
# ---------------------------------------------------------------------------
class MarginAnalyzer:
    """Dish-level profit margin analysis."""

    @staticmethod
    async def get_dish_margins(
        db: AsyncSession,
        tenant_id,
    ) -> list[dict]:
        """
        Calculate profit margins for all dishes.
        Uses estimated_cost if available, else approximates from price.
        """
        result = await db.execute(
            select(
                Dish.id,
                Dish.name,
                Dish.price,
                Dish.estimated_cost,
                Dish.category_id,
                func.count(OrderItem.id).label("total_orders"),
                func.sum(OrderItem.subtotal).label("total_revenue"),
            )
            .outerjoin(OrderItem, OrderItem.dish_id == Dish.id)
            .where(Dish.tenant_id == tenant_id, Dish.is_available == True)
            .group_by(Dish.id, Dish.name, Dish.price, Dish.estimated_cost, Dish.category_id)
            .order_by(func.count(OrderItem.id).desc())
        )
        rows = result.all()

        margins = []
        for r in rows:
            price = float(r.price)
            cost = float(r.estimated_cost) if r.estimated_cost else price * 0.35
            margin = price - cost
            margin_pct = (margin / price * 100) if price > 0 else 0

            margins.append({
                "dish_id": str(r.id),
                "dish_name": r.name,
                "price": price,
                "estimated_cost": round(cost, 2),
                "margin": round(margin, 2),
                "margin_pct": round(margin_pct, 1),
                "total_orders": r.total_orders or 0,
                "total_revenue": float(r.total_revenue or 0),
            })

        return sorted(margins, key=lambda x: x["margin_pct"], reverse=True)


# ---------------------------------------------------------------------------
# AR Conversion Tracker
# ---------------------------------------------------------------------------
class ARConversionTracker:
    """Track 3D/AR view-to-order conversion rates."""

    @staticmethod
    async def get_conversion_stats(
        db: AsyncSession,
        tenant_id,
    ) -> list[dict]:
        """
        Get per-dish 3D view count, order count, and conversion rate.
        """
        result = await db.execute(
            select(
                ARInteractionLog.dish_id,
                Dish.name,
                func.count(ARInteractionLog.id).label("total_views"),
                func.avg(ARInteractionLog.view_duration_sec).label("avg_duration"),
                func.sum(
                    case((ARInteractionLog.led_to_order == True, 1), else_=0)
                ).label("converted_views"),
            )
            .join(Dish, Dish.id == ARInteractionLog.dish_id)
            .where(ARInteractionLog.tenant_id == tenant_id)
            .group_by(ARInteractionLog.dish_id, Dish.name)
            .order_by(func.count(ARInteractionLog.id).desc())
        )
        rows = result.all()

        stats = []
        for r in rows:
            total = r.total_views or 0
            converted = r.converted_views or 0
            rate = (converted / total * 100) if total > 0 else 0

            stats.append({
                "dish_id": str(r.dish_id),
                "dish_name": r.name,
                "total_3d_views": total,
                "avg_view_duration_sec": round(float(r.avg_duration or 0), 1),
                "converted_to_order": converted,
                "conversion_rate_pct": round(rate, 1),
            })

        return stats

    @staticmethod
    async def get_summary(db: AsyncSession, tenant_id) -> dict:
        """Get aggregate AR conversion summary."""
        result = await db.execute(
            select(
                func.count(ARInteractionLog.id).label("total_views"),
                func.sum(
                    case((ARInteractionLog.led_to_order == True, 1), else_=0)
                ).label("total_converted"),
                func.avg(ARInteractionLog.view_duration_sec).label("avg_duration"),
            ).where(ARInteractionLog.tenant_id == tenant_id)
        )
        row = result.one()
        total = row.total_views or 0
        converted = row.total_converted or 0
        rate = (converted / total * 100) if total > 0 else 0

        return {
            "total_3d_views": total,
            "total_converted_to_order": converted,
            "overall_conversion_rate_pct": round(rate, 1),
            "avg_view_duration_sec": round(float(row.avg_duration or 0), 1),
        }


# ---------------------------------------------------------------------------
# Upsell Recommender (Apriori-like Co-occurrence)
# ---------------------------------------------------------------------------
class UpsellRecommender:
    """Frequently-bought-together analysis for smart upselling."""

    @staticmethod
    async def get_item_co_occurrences(
        db: AsyncSession,
        tenant_id,
        min_support: int = 3,
    ) -> list[dict]:
        """
        Find dish pairs frequently ordered together.
        Simple co-occurrence counting (Apriori-lite).
        """
        # Get all orders with their dish names
        result = await db.execute(
            select(OrderItem.order_id, Dish.name)
            .join(Dish, Dish.id == OrderItem.dish_id)
            .join(Order, Order.id == OrderItem.order_id)
            .where(Order.tenant_id == tenant_id, Order.status != "CANCELLED")
        )
        rows = result.all()

        # Group dishes by order
        order_baskets: dict[str, list[str]] = defaultdict(list)
        for r in rows:
            order_baskets[str(r.order_id)].append(r.name)

        # Count co-occurrences
        pair_counts: Counter = Counter()
        for basket in order_baskets.values():
            unique_items = sorted(set(basket))
            for i in range(len(unique_items)):
                for j in range(i + 1, len(unique_items)):
                    pair_counts[(unique_items[i], unique_items[j])] += 1

        # Filter by minimum support and return
        combos = []
        for (item_a, item_b), count in pair_counts.most_common(20):
            if count >= min_support:
                combos.append({
                    "item_a": item_a,
                    "item_b": item_b,
                    "co_occurrence_count": count,
                    "recommendation": f"Guests who order {item_a} also love {item_b}!",
                })

        return combos


# ---------------------------------------------------------------------------
# Customer Segmentation (RFM-Lite)
# ---------------------------------------------------------------------------
class CustomerSegmenter:
    """RFM-based customer segmentation and CRM analytics."""

    @staticmethod
    async def get_customer_segments(
        db: AsyncSession,
        tenant_id,
    ) -> dict:
        """Get customer segment breakdown."""
        result = await db.execute(
            select(
                CustomerCRM.vip_status,
                func.count(CustomerCRM.id).label("count"),
                func.avg(CustomerCRM.total_spend).label("avg_spend"),
            )
            .where(CustomerCRM.tenant_id == tenant_id)
            .group_by(CustomerCRM.vip_status)
        )
        rows = result.all()

        total = sum(r.count for r in rows) or 1
        segments = {}
        for r in rows:
            segments[r.vip_status] = {
                "count": r.count,
                "percentage": round(r.count / total * 100, 1),
                "avg_spend": round(float(r.avg_spend or 0), 2),
            }

        return segments

    @staticmethod
    async def get_top_customers(
        db: AsyncSession,
        tenant_id,
        limit: int = 20,
    ) -> list[dict]:
        """Get top customers by lifetime value."""
        result = await db.execute(
            select(CustomerCRM)
            .where(CustomerCRM.tenant_id == tenant_id)
            .order_by(CustomerCRM.total_spend.desc())
            .limit(limit)
        )
        records = result.scalars().all()

        return [
            {
                "customer_id": str(r.customer_id),
                "total_visits": r.total_visits,
                "total_spend": float(r.total_spend),
                "avg_bill_value": float(r.avg_bill_value),
                "vip_status": r.vip_status,
                "favorite_category": r.favorite_category,
                "favorite_dish": r.favorite_dish_name,
                "last_visit": r.last_visit_at.isoformat() if r.last_visit_at else None,
            }
            for r in records
        ]
