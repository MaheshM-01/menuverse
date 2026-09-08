"""
Report Service — DSR, P&L, GST, Revenue, Performance Reports.

Generates comprehensive restaurant reports:
- Daily Sales Report (DSR)
- Profit & Loss Statement
- GST Summary for filing
- Revenue Analytics
- Staff Performance
- Inventory Valuation
"""

import uuid
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import select, func, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    DailySettlement,
    GuestInvoice,
    Ingredient,
    Order,
    Payment,
    Review,
    StockTransaction,
    WastageLog,
)


# ---------------------------------------------------------------------------
# Daily Sales Report (DSR)
# ---------------------------------------------------------------------------
async def generate_dsr(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    report_date: datetime,
) -> dict:
    """
    Generate Daily Sales Report — the single most important daily report.
    """
    start = report_date.replace(hour=0, minute=0, second=0, microsecond=0)
    end = report_date.replace(hour=23, minute=59, second=59, microsecond=999999)

    # Orders
    orders_result = await db.execute(
        select(Order).where(
            Order.tenant_id == tenant_id,
            Order.created_at >= start,
            Order.created_at <= end,
        )
    )
    orders = list(orders_result.scalars().all())

    total_orders = len(orders)
    paid_orders = [o for o in orders if o.status == "PAID"]
    cancelled_orders = [o for o in orders if o.status == "CANCELLED"]

    gross_revenue = sum(o.total_amount for o in paid_orders)
    avg_order_value = (gross_revenue / len(paid_orders)) if paid_orders else Decimal("0")

    # Payments breakdown
    payments_result = await db.execute(
        select(Payment).where(
            Payment.tenant_id == tenant_id,
            Payment.status == "SUCCESS",
            Payment.created_at >= start,
            Payment.created_at <= end,
        )
    )
    payments = list(payments_result.scalars().all())

    payment_breakdown = {}
    for p in payments:
        method = p.payment_method
        if method not in payment_breakdown:
            payment_breakdown[method] = {"count": 0, "amount": Decimal("0")}
        payment_breakdown[method]["count"] += 1
        payment_breakdown[method]["amount"] += p.amount

    # Invoices & Tax
    invoices_result = await db.execute(
        select(GuestInvoice).where(
            GuestInvoice.tenant_id == tenant_id,
            GuestInvoice.created_at >= start,
            GuestInvoice.created_at <= end,
        )
    )
    invoices = list(invoices_result.scalars().all())

    total_cgst = sum(i.food_cgst for i in invoices)
    total_sgst = sum(i.food_sgst for i in invoices)
    total_alcohol_tax = sum(i.alcohol_tax for i in invoices)
    total_service_charge = sum(i.service_charge for i in invoices)
    total_tax = total_cgst + total_sgst + total_alcohol_tax

    # Hourly breakdown
    hourly = {}
    for o in paid_orders:
        hour = o.created_at.hour
        if hour not in hourly:
            hourly[hour] = {"orders": 0, "revenue": Decimal("0")}
        hourly[hour]["orders"] += 1
        hourly[hour]["revenue"] += o.total_amount

    peak_hour = max(hourly, key=lambda h: hourly[h]["orders"]) if hourly else 0

    return {
        "report_type": "DSR",
        "date": report_date.strftime("%Y-%m-%d"),
        "summary": {
            "total_orders": total_orders,
            "paid_orders": len(paid_orders),
            "cancelled_orders": len(cancelled_orders),
            "gross_revenue": str(gross_revenue),
            "avg_order_value": str(avg_order_value.quantize(Decimal("0.01"))),
        },
        "payment_breakdown": {
            k: {"count": v["count"], "amount": str(v["amount"])}
            for k, v in payment_breakdown.items()
        },
        "tax_breakdown": {
            "food_cgst": str(total_cgst),
            "food_sgst": str(total_sgst),
            "alcohol_tax": str(total_alcohol_tax),
            "service_charge": str(total_service_charge),
            "total_tax": str(total_tax),
        },
        "hourly_breakdown": {
            str(h): {"orders": v["orders"], "revenue": str(v["revenue"])}
            for h, v in sorted(hourly.items())
        },
        "peak_hour": peak_hour,
    }


# ---------------------------------------------------------------------------
# P&L Statement
# ---------------------------------------------------------------------------
async def generate_pnl(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    start_date: datetime,
    end_date: datetime,
) -> dict:
    """Generate Profit & Loss statement for a date range."""
    # Revenue
    orders_result = await db.execute(
        select(Order).where(
            Order.tenant_id == tenant_id,
            Order.status == "PAID",
            Order.created_at >= start_date,
            Order.created_at <= end_date,
        )
    )
    orders = list(orders_result.scalars().all())
    total_revenue = sum(o.total_amount for o in orders)

    # COGS (Cost of Goods Sold) from stock transactions
    cogs_result = await db.execute(
        select(func.sum(StockTransaction.total_cost)).where(
            StockTransaction.tenant_id == tenant_id,
            StockTransaction.transaction_type == "OUT",
            StockTransaction.created_at >= start_date,
            StockTransaction.created_at <= end_date,
        )
    )
    cogs = cogs_result.scalar() or Decimal("0")

    # Waste cost
    waste_result = await db.execute(
        select(func.sum(WastageLog.estimated_cost)).where(
            WastageLog.tenant_id == tenant_id,
            WastageLog.created_at >= start_date,
            WastageLog.created_at <= end_date,
        )
    )
    waste_cost = waste_result.scalar() or Decimal("0")

    # Refunds
    refunds_result = await db.execute(
        select(func.sum(Payment.refund_amount)).where(
            Payment.tenant_id == tenant_id,
            Payment.status == "REFUNDED",
            Payment.refunded_at >= start_date,
            Payment.refunded_at <= end_date,
        )
    )
    total_refunds = refunds_result.scalar() or Decimal("0")

    gross_profit = total_revenue - cogs
    net_profit = gross_profit - waste_cost - total_refunds
    food_cost_pct = (cogs / total_revenue * 100) if total_revenue > 0 else Decimal("0")

    return {
        "report_type": "P&L",
        "period": f"{start_date.strftime('%Y-%m-%d')} to {end_date.strftime('%Y-%m-%d')}",
        "revenue": {
            "total_revenue": str(total_revenue),
            "total_orders": len(orders),
        },
        "costs": {
            "cogs": str(cogs),
            "waste_cost": str(waste_cost),
            "refunds": str(total_refunds),
            "total_costs": str(cogs + waste_cost + total_refunds),
        },
        "profit": {
            "gross_profit": str(gross_profit),
            "net_profit": str(net_profit),
            "food_cost_pct": str(food_cost_pct.quantize(Decimal("0.1"))),
            "gross_margin_pct": str(
                ((gross_profit / total_revenue * 100) if total_revenue > 0 else Decimal("0")).quantize(Decimal("0.1"))
            ),
        },
    }


# ---------------------------------------------------------------------------
# GST Summary
# ---------------------------------------------------------------------------
async def generate_gst_summary(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    start_date: datetime,
    end_date: datetime,
) -> dict:
    """Generate GST summary for tax filing."""
    invoices_result = await db.execute(
        select(GuestInvoice).where(
            GuestInvoice.tenant_id == tenant_id,
            GuestInvoice.status == "PAID",
            GuestInvoice.created_at >= start_date,
            GuestInvoice.created_at <= end_date,
        )
    )
    invoices = list(invoices_result.scalars().all())

    total_taxable = sum(i.subtotal for i in invoices)
    total_cgst = sum(i.food_cgst for i in invoices)
    total_sgst = sum(i.food_sgst for i in invoices)
    total_alcohol = sum(i.alcohol_tax for i in invoices)
    total_tax_collected = total_cgst + total_sgst + total_alcohol

    return {
        "report_type": "GST_SUMMARY",
        "period": f"{start_date.strftime('%Y-%m-%d')} to {end_date.strftime('%Y-%m-%d')}",
        "total_invoices": len(invoices),
        "total_taxable_value": str(total_taxable),
        "gst_breakdown": {
            "food_cgst_2_5": str(total_cgst),
            "food_sgst_2_5": str(total_sgst),
            "alcohol_gst_18": str(total_alcohol),
            "total_tax_collected": str(total_tax_collected),
        },
        "filing_note": "Food: 5% GST (2.5% CGST + 2.5% SGST) | Alcohol: 18% GST",
    }


# ---------------------------------------------------------------------------
# Revenue Analytics
# ---------------------------------------------------------------------------
async def generate_revenue_analytics(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    start_date: datetime,
    end_date: datetime,
) -> dict:
    """Generate revenue analytics with trends."""
    orders_result = await db.execute(
        select(Order).where(
            Order.tenant_id == tenant_id,
            Order.status == "PAID",
            Order.created_at >= start_date,
            Order.created_at <= end_date,
        ).order_by(Order.created_at)
    )
    orders = list(orders_result.scalars().all())

    if not orders:
        return {"report_type": "REVENUE_ANALYTICS", "message": "No data for period"}

    # Daily revenue
    daily_revenue: dict[str, Decimal] = {}
    for o in orders:
        day_key = o.created_at.strftime("%Y-%m-%d")
        daily_revenue[day_key] = daily_revenue.get(day_key, Decimal("0")) + o.total_amount

    # Day of week analysis
    dow_revenue: dict[int, list[Decimal]] = {}
    for o in orders:
        dow = o.created_at.weekday()
        if dow not in dow_revenue:
            dow_revenue[dow] = []
        dow_revenue[dow].append(o.total_amount)

    dow_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    dow_analysis = {}
    for dow, amounts in dow_revenue.items():
        dow_analysis[dow_names[dow]] = {
            "avg_revenue": str(Decimal(str(sum(amounts) / len(amounts))).quantize(Decimal("0.01"))),
            "total_orders": len(amounts),
        }

    total_revenue = sum(o.total_amount for o in orders)
    total_days = len(daily_revenue) or 1
    avg_daily = total_revenue / total_days

    return {
        "report_type": "REVENUE_ANALYTICS",
        "period": f"{start_date.strftime('%Y-%m-%d')} to {end_date.strftime('%Y-%m-%d')}",
        "total_revenue": str(total_revenue),
        "total_orders": len(orders),
        "avg_daily_revenue": str(avg_daily.quantize(Decimal("0.01"))),
        "avg_order_value": str(
            (total_revenue / len(orders)).quantize(Decimal("0.01")) if orders else Decimal("0")
        ),
        "daily_revenue": {k: str(v) for k, v in sorted(daily_revenue.items())},
        "day_of_week_analysis": dow_analysis,
        "best_day": max(dow_analysis, key=lambda d: Decimal(dow_analysis[d]["avg_revenue"])) if dow_analysis else "N/A",
    }
