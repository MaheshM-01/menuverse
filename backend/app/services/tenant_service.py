"""
Tenant Onboarding Service — Create Tenant, Tables, QR Codes.

MVP Flow: Super Admin manually onboards restaurants.
Future: Public signup → Super Admin approval.
"""

import re
import uuid
from datetime import datetime

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    Admin,
    QRCode,
    Table,
    Tenant,
    Subscription,
    PlatformAuditLog,
)


# ---------------------------------------------------------------------------
# Slug Generator
# ---------------------------------------------------------------------------
def generate_slug(name: str) -> str:
    """Convert restaurant name to URL-safe slug."""
    slug = name.lower().strip()
    slug = re.sub(r"[^a-z0-9\s-]", "", slug)
    slug = re.sub(r"[\s]+", "-", slug)
    slug = re.sub(r"-+", "-", slug)
    return slug.strip("-")[:100]


# ---------------------------------------------------------------------------
# QR Data Generator
# ---------------------------------------------------------------------------
def generate_qr_url(
    tenant_slug: str,
    table_id: int,
    base_url: str = "http://localhost:3000",
) -> str:
    """Generate the QR scan URL for a specific table."""
    return f"{base_url}/r/{tenant_slug}/table/{table_id}"


# ---------------------------------------------------------------------------
# Tenant Onboarding Service
# ---------------------------------------------------------------------------
class TenantOnboardingService:
    """Handles full tenant lifecycle — creation, tables, QR codes."""

    @staticmethod
    async def onboard_tenant(
        db: AsyncSession,
        name: str,
        num_tables: int = 10,
        plan_tier: str = "starter",
        owner_username: str = "admin",
        owner_password_hash: str = "",
        merchant_upi_id: str | None = None,
        service_charge_pct: float = 5.0,
        currency: str = "INR",
        timezone: str = "Asia/Kolkata",
        base_url: str = "http://localhost:3000",
    ) -> dict:
        """
        Full tenant onboarding:
        1. Create Tenant record
        2. Create Subscription record
        3. Create default Admin (owner)
        4. Create N tables
        5. Generate QR codes for each table
        6. Log audit event

        Returns dict with tenant info + QR URLs.
        """
        # 1. Generate unique slug
        base_slug = generate_slug(name)
        slug = base_slug

        # Ensure slug uniqueness
        existing = await db.execute(
            select(func.count(Tenant.id)).where(Tenant.slug == slug)
        )
        if existing.scalar() > 0:
            slug = f"{base_slug}-{uuid.uuid4().hex[:6]}"

        # 2. Create Tenant
        tenant = Tenant(
            name=name,
            slug=slug,
            plan_tier=plan_tier,
            subscription_status="trialing",
            merchant_upi_id=merchant_upi_id,
            service_charge_pct=service_charge_pct,
            currency=currency,
            timezone=timezone,
            is_active=True,
        )
        db.add(tenant)
        await db.flush()  # Get tenant.id

        # 3. Create Subscription
        subscription = Subscription(
            tenant_id=tenant.id,
            plan_tier=plan_tier,
            status="trialing",
            monthly_ai_credits_total=_get_plan_credits(plan_tier),
            monthly_ai_credits_remaining=_get_plan_credits(plan_tier),
        )
        db.add(subscription)

        # 4. Create default Admin (owner)
        if owner_password_hash:
            admin = Admin(
                tenant_id=tenant.id,
                username=owner_username,
                password_hash=owner_password_hash,
                full_name=f"{name} Owner",
                role="owner",
                is_active=True,
            )
            db.add(admin)

        # 5. Create Tables + QR Codes
        qr_data_list = []
        for i in range(1, num_tables + 1):
            table = Table(
                tenant_id=tenant.id,
                label=f"Table {i}",
                capacity=4,
                is_occupied=False,
                status="EMPTY",
            )
            db.add(table)
            await db.flush()  # Get table.id

            qr_url = generate_qr_url(slug, table.id, base_url)
            qr_code = QRCode(
                table_id=table.id,
                qr_data=qr_url,
                is_active=True,
            )
            db.add(qr_code)
            qr_data_list.append({
                "table_id": table.id,
                "table_label": table.label,
                "qr_url": qr_url,
            })

        # 6. Audit Log
        audit = PlatformAuditLog(
            tenant_id=tenant.id,
            action="TENANT_ONBOARDED",
            details={
                "name": name,
                "slug": slug,
                "plan_tier": plan_tier,
                "num_tables": num_tables,
            },
            performed_by="super_admin",
        )
        db.add(audit)

        await db.flush()

        return {
            "tenant_id": str(tenant.id),
            "name": tenant.name,
            "slug": tenant.slug,
            "plan_tier": tenant.plan_tier,
            "subscription_status": tenant.subscription_status,
            "num_tables": num_tables,
            "qr_codes": qr_data_list,
        }

    @staticmethod
    async def get_tenant_by_slug(
        db: AsyncSession,
        slug: str,
    ) -> dict | None:
        """Public: resolve tenant info from slug (for customer landing page)."""
        result = await db.execute(
            select(Tenant).where(Tenant.slug == slug, Tenant.is_active == True)
        )
        tenant = result.scalar_one_or_none()
        if not tenant and slug and slug.lower() in ("restaurant", "default", "demo", "resto"):
            res = await db.execute(
                select(Tenant).where(Tenant.slug == "hot-chill-resto", Tenant.is_active == True)
            )
            tenant = res.scalar_one_or_none()
            if not tenant:
                fallback_res = await db.execute(select(Tenant).where(Tenant.is_active == True).limit(1))
                tenant = fallback_res.scalar_one_or_none()
        if not tenant:
            return None

        return {
            "tenant_id": str(tenant.id),
            "name": tenant.name,
            "slug": tenant.slug,
            "logo_url": tenant.logo_url,
            "currency": tenant.currency,
            "service_charge_pct": float(tenant.service_charge_pct),
        }

    @staticmethod
    async def get_qr_codes(
        db: AsyncSession,
        tenant_id: uuid.UUID,
    ) -> list[dict]:
        """Get all QR codes for a tenant."""
        result = await db.execute(
            select(QRCode, Table)
            .join(Table, Table.id == QRCode.table_id)
            .where(Table.tenant_id == tenant_id, QRCode.is_active == True)
            .order_by(Table.id)
        )
        rows = result.all()

        return [
            {
                "qr_id": str(qr.id),
                "table_id": table.id,
                "table_label": table.label,
                "qr_url": qr.qr_data,
                "is_active": qr.is_active,
                "capacity": table.capacity,
                "status": table.status,
            }
            for qr, table in rows
        ]

    @staticmethod
    async def regenerate_qr_codes(
        db: AsyncSession,
        tenant_id: uuid.UUID,
        base_url: str = "http://localhost:3000",
    ) -> list[dict]:
        """Regenerate all QR codes for a tenant (new URLs)."""
        # Get tenant slug
        tenant_result = await db.execute(
            select(Tenant).where(Tenant.id == tenant_id)
        )
        tenant = tenant_result.scalar_one_or_none()
        if not tenant:
            raise ValueError("Tenant not found")

        # Get all tables
        tables_result = await db.execute(
            select(Table).where(Table.tenant_id == tenant_id).order_by(Table.id)
        )
        tables = tables_result.scalars().all()

        qr_data_list = []
        for table in tables:
            # Deactivate existing QR
            existing_qr = await db.execute(
                select(QRCode).where(QRCode.table_id == table.id)
            )
            for old_qr in existing_qr.scalars().all():
                old_qr.is_active = False

            # Create new QR
            qr_url = generate_qr_url(tenant.slug, table.id, base_url)
            new_qr = QRCode(
                table_id=table.id,
                qr_data=qr_url,
                is_active=True,
            )
            db.add(new_qr)
            qr_data_list.append({
                "table_id": table.id,
                "table_label": table.label,
                "qr_url": qr_url,
            })

        await db.flush()
        return qr_data_list


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def _get_plan_credits(tier: str) -> int:
    """Get monthly AI credits by plan tier."""
    return {"starter": 10, "professional": 50, "enterprise": 200}.get(tier, 10)
