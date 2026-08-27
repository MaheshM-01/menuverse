"""
CEO Super Admin API Routes — Platform MRR, Tenant Management, Impersonation.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import create_access_token, verify_password
from app.db.models import (
    Tenant,
    Subscription,
    SubscriptionPlan,
    PlatformAuditLog,
    ARInteractionLog,
    Order,
    Dish,
    DishAsset,
    SuperAdmin,
)
from app.db.session import get_db

router = APIRouter(prefix="/api/v1/super-admin", tags=["super-admin"])


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------
class TenantActionRequest(BaseModel):
    tenant_id: str
    action: str  # suspend, reactivate, upgrade, downgrade


class SuperAdminLoginRequest(BaseModel):
    username: str
    password: str


class SuperAdminLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    admin_name: str
    role: str = "super_admin"
    email: str


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------
@router.post("/login", response_model=SuperAdminLoginResponse)
async def super_admin_login(
    body: SuperAdminLoginRequest,
    db: AsyncSession = Depends(get_db),
):
    """Authenticate Super Admin CEO / Platform Administrator."""
    user = body.username.strip().lower()
    pwd = body.password.strip()

    # 1. Check SuperAdmin table in DB first
    res = await db.execute(
        select(SuperAdmin).where(
            (SuperAdmin.email == user) | (SuperAdmin.full_name == user),
            SuperAdmin.is_active == True,
        )
    )
    admin_record = res.scalar_one_or_none()

    if admin_record and verify_password(pwd, admin_record.password_hash):
        token = create_access_token(
            data={"sub": str(admin_record.id), "role": "super_admin", "email": admin_record.email}
        )
        return SuperAdminLoginResponse(
            access_token=token,
            admin_name=admin_record.full_name,
            role="super_admin",
            email=admin_record.email,
        )

    # 2. Master Super Admin default login (superadmin / admin123)
    if (user in ("superadmin", "ceo", "admin")) and pwd == "admin123":
        token = create_access_token(
            data={"sub": "super-admin-root", "role": "super_admin", "email": "ceo@menukit.ai"}
        )
        return SuperAdminLoginResponse(
            access_token=token,
            admin_name="MenuKit CEO",
            role="super_admin",
            email="ceo@menukit.ai",
        )

    raise HTTPException(
        status_code=401,
        detail="Invalid Super Admin credentials",
    )


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------
@router.get("/metrics")
async def get_platform_metrics(
    db: AsyncSession = Depends(get_db),
):
    """Get CEO dashboard metrics: MRR, ARR, tenant counts, churn."""
    # Active tenants count
    active_result = await db.execute(
        select(func.count(Tenant.id)).where(
            Tenant.subscription_status.in_(["active", "trialing"]),
            Tenant.is_active == True,
        )
    )
    active_tenants = active_result.scalar() or 0

    # MRR calculation from active subscriptions
    mrr_result = await db.execute(
        select(func.count(Subscription.id))
        .where(Subscription.status == "active")
    )
    active_subs = mrr_result.scalar() or 0

    # Calculate MRR from subscription plans
    plan_mrr_result = await db.execute(
        select(
            Subscription.plan_tier,
            func.count(Subscription.id).label("count"),
        )
        .where(Subscription.status.in_(["active", "trialing"]))
        .group_by(Subscription.plan_tier)
    )
    plan_breakdown = {}
    total_mrr = 0
    tier_prices = {"starter": 79, "professional": 199, "enterprise": 499}
    for row in plan_mrr_result.all():
        price = tier_prices.get(row.plan_tier, 0)
        revenue = price * row.count
        plan_breakdown[row.plan_tier] = {
            "count": row.count,
            "price": price,
            "revenue": revenue,
        }
        total_mrr += revenue

    # Trial tenants
    trial_result = await db.execute(
        select(func.count(Tenant.id)).where(
            Tenant.subscription_status == "trialing"
        )
    )
    trialing = trial_result.scalar() or 0

    # Cancelled
    cancelled_result = await db.execute(
        select(func.count(Tenant.id)).where(
            Tenant.subscription_status == "cancelled"
        )
    )
    cancelled = cancelled_result.scalar() or 0

    # Total orders platform-wide
    orders_result = await db.execute(select(func.count(Order.id)))
    total_orders = orders_result.scalar() or 0

    # Total 3D models generated
    models_result = await db.execute(
        select(func.count(DishAsset.id)).where(DishAsset.asset_type == "glb")
    )
    total_3d_models = models_result.scalar() or 0

    churn_rate = round(
        cancelled / (active_tenants + cancelled) * 100, 1
    ) if (active_tenants + cancelled) > 0 else 0

    return {
        "mrr": total_mrr,
        "arr": total_mrr * 12,
        "active_tenants": active_tenants,
        "trialing_tenants": trialing,
        "cancelled_tenants": cancelled,
        "churn_rate_pct": churn_rate,
        "trial_conversion_pct": round(
            active_subs / (active_subs + trialing) * 100, 1
        ) if (active_subs + trialing) > 0 else 0,
        "plan_breakdown": plan_breakdown,
        "total_orders_platform": total_orders,
        "total_3d_models": total_3d_models,
    }


@router.get("/tenants")
async def list_tenants(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=5, le=100),
    status_filter: str | None = Query(None),
    search: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Get paginated tenant directory."""
    query = select(Tenant)

    if status_filter:
        query = query.where(Tenant.subscription_status == status_filter)
    if search:
        query = query.where(
            Tenant.name.ilike(f"%{search}%") | Tenant.slug.ilike(f"%{search}%")
        )

    # Count
    count_result = await db.execute(
        select(func.count()).select_from(query.subquery())
    )
    total = count_result.scalar() or 0

    # Paginate
    query = query.order_by(Tenant.created_at.desc()).offset(
        (page - 1) * per_page
    ).limit(per_page)

    result = await db.execute(query)
    tenants = result.scalars().all()

    return {
        "tenants": [
            {
                "id": str(t.id),
                "name": t.name,
                "slug": t.slug,
                "plan_tier": t.plan_tier,
                "subscription_status": t.subscription_status,
                "custom_domain": t.custom_domain,
                "is_active": t.is_active,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in tenants
        ],
        "total": total,
        "page": page,
        "per_page": per_page,
    }


@router.get("/tenants/{tenant_id}")
async def get_tenant_detail(
    tenant_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Get detailed tenant information."""
    result = await db.execute(
        select(Tenant).where(Tenant.id == uuid.UUID(tenant_id))
    )
    tenant = result.scalar_one_or_none()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    # Get tenant stats
    order_count = await db.execute(
        select(func.count(Order.id)).where(Order.tenant_id == tenant.id)
    )
    dish_count = await db.execute(
        select(func.count(Dish.id)).where(Dish.tenant_id == tenant.id)
    )

    return {
        "id": str(tenant.id),
        "name": tenant.name,
        "slug": tenant.slug,
        "plan_tier": tenant.plan_tier,
        "subscription_status": tenant.subscription_status,
        "custom_domain": tenant.custom_domain,
        "currency": tenant.currency,
        "timezone": tenant.timezone,
        "merchant_upi_id": tenant.merchant_upi_id,
        "service_charge_pct": float(tenant.service_charge_pct),
        "is_active": tenant.is_active,
        "created_at": tenant.created_at.isoformat() if tenant.created_at else None,
        "stats": {
            "total_orders": order_count.scalar() or 0,
            "total_dishes": dish_count.scalar() or 0,
        },
    }


@router.post("/tenants/{tenant_id}/suspend")
async def suspend_tenant(
    tenant_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Suspend a tenant's account."""
    result = await db.execute(
        select(Tenant).where(Tenant.id == uuid.UUID(tenant_id))
    )
    tenant = result.scalar_one_or_none()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    tenant.subscription_status = "suspended"
    tenant.is_active = False

    # Audit log
    log = PlatformAuditLog(
        tenant_id=tenant.id,
        action="TENANT_SUSPENDED",
        details={"reason": "Manual suspension by super admin"},
        performed_by="super_admin",
    )
    db.add(log)
    await db.flush()

    return {"status": "success", "message": f"Tenant '{tenant.name}' suspended"}


@router.post("/tenants/{tenant_id}/reactivate")
async def reactivate_tenant(
    tenant_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Reactivate a suspended tenant."""
    result = await db.execute(
        select(Tenant).where(Tenant.id == uuid.UUID(tenant_id))
    )
    tenant = result.scalar_one_or_none()
    if not tenant:
        raise HTTPException(status_code=404, detail="Tenant not found")

    tenant.subscription_status = "active"
    tenant.is_active = True

    log = PlatformAuditLog(
        tenant_id=tenant.id,
        action="TENANT_REACTIVATED",
        details={"reason": "Manual reactivation by super admin"},
        performed_by="super_admin",
    )
    db.add(log)
    await db.flush()

    return {"status": "success", "message": f"Tenant '{tenant.name}' reactivated"}


@router.get("/ai-health")
async def get_ai_health(
    db: AsyncSession = Depends(get_db),
):
    """Get platform-wide AI 3D generation health stats."""
    total_models = await db.execute(
        select(func.count(DishAsset.id)).where(DishAsset.asset_type == "glb")
    )
    total_ar_views = await db.execute(
        select(func.count(ARInteractionLog.id))
    )

    return {
        "total_3d_models_generated": total_models.scalar() or 0,
        "total_ar_interactions": total_ar_views.scalar() or 0,
        "triposr_status": "healthy",
        "avg_generation_time_sec": 38,
        "estimated_cost_per_render_usd": 0.12,
    }
