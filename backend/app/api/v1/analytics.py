"""
AI Analytics API Routes — Demand Forecast, Margins, AR Conversion, Upselling.
"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.tenant import get_current_tenant
from app.db.models import Tenant
from app.db.session import get_db
from app.services.analytics_service import (
    ARConversionTracker,
    CustomerSegmenter,
    DemandForecaster,
    MarginAnalyzer,
    UpsellRecommender,
)

router = APIRouter(prefix="/api/v1/analytics", tags=["analytics"])


@router.get("/demand-forecast")
async def get_demand_forecast(
    days_back: int = Query(30, ge=7, le=90),
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Get hourly demand forecast and peak rush predictions."""
    hourly = await DemandForecaster.get_hourly_order_counts(
        db, tenant.id, days_back
    )
    predictions = DemandForecaster.predict_peak_hours(hourly)
    daily_revenue = await DemandForecaster.get_daily_revenue(
        db, tenant.id, days_back
    )

    return {
        "hourly_history": hourly,
        "peak_hour_predictions": predictions[:10],
        "daily_revenue": daily_revenue,
    }


@router.get("/margins")
async def get_dish_margins(
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Get dish-level profit margin analysis."""
    margins = await MarginAnalyzer.get_dish_margins(db, tenant.id)
    return {
        "dishes": margins,
        "total_dishes": len(margins),
        "avg_margin_pct": (
            round(sum(m["margin_pct"] for m in margins) / len(margins), 1)
            if margins
            else 0
        ),
    }


@router.get("/ar-conversion")
async def get_ar_conversion(
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Get 3D/AR view-to-order conversion statistics."""
    stats = await ARConversionTracker.get_conversion_stats(db, tenant.id)
    summary = await ARConversionTracker.get_summary(db, tenant.id)

    return {
        "summary": summary,
        "per_dish": stats,
    }


@router.get("/upsell-combos")
async def get_upsell_combos(
    min_support: int = Query(3, ge=1, le=50),
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Get frequently-bought-together dish combos for smart upselling."""
    combos = await UpsellRecommender.get_item_co_occurrences(
        db, tenant.id, min_support
    )
    return {"combos": combos, "total": len(combos)}


@router.get("/customer-segments")
async def get_customer_segments(
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Get customer RFM segment breakdown."""
    segments = await CustomerSegmenter.get_customer_segments(db, tenant.id)
    top_customers = await CustomerSegmenter.get_top_customers(db, tenant.id)

    return {
        "segments": segments,
        "top_customers": top_customers,
    }


@router.get("/dashboard")
async def get_analytics_dashboard(
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Combined analytics dashboard data in a single call."""
    hourly = await DemandForecaster.get_hourly_order_counts(db, tenant.id, 30)
    predictions = DemandForecaster.predict_peak_hours(hourly)
    daily_revenue = await DemandForecaster.get_daily_revenue(db, tenant.id, 30)
    margins = await MarginAnalyzer.get_dish_margins(db, tenant.id)
    ar_summary = await ARConversionTracker.get_summary(db, tenant.id)
    combos = await UpsellRecommender.get_item_co_occurrences(db, tenant.id)
    segments = await CustomerSegmenter.get_customer_segments(db, tenant.id)

    return {
        "demand": {
            "peak_hours": predictions[:5],
            "daily_revenue": daily_revenue[-7:],
        },
        "margins": {
            "top_5_highest": margins[:5],
            "top_5_lowest": margins[-5:] if len(margins) >= 5 else margins,
        },
        "ar_conversion": ar_summary,
        "upsell_combos": combos[:5],
        "customer_segments": segments,
    }
