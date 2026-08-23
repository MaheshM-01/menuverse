"""
Multi-Tenant Context Resolver — FastAPI Middleware & Dependencies.

Resolves tenant from:
  1. X-Tenant-ID header (API clients)
  2. Subdomain (spicy-bites.menukit.ai → slug='spicy-bites')
  3. Path parameter (/r/spicy-bites → slug='spicy-bites')
  4. Custom domain CNAME (menu.tajhotel.com → custom_domain lookup)
  5. Default tenant (for development / single-tenant mode)
"""

import uuid
from typing import Optional

from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Tenant
from app.db.session import get_db


# ---------------------------------------------------------------------------
# Development / Single-Tenant Fallback
# ---------------------------------------------------------------------------
DEFAULT_TENANT_SLUG = "default"


async def _get_or_create_default_tenant(db: AsyncSession) -> Tenant:
    """Get or create a default tenant for development / single-tenant mode."""
    result = await db.execute(
        select(Tenant).where(Tenant.slug == DEFAULT_TENANT_SLUG)
    )
    tenant = result.scalar_one_or_none()
    if tenant:
        return tenant

    # Auto-create default tenant for dev
    tenant = Tenant(
        name="MenuKit AI (Default)",
        slug=DEFAULT_TENANT_SLUG,
        plan_tier="enterprise",
        subscription_status="active",
    )
    db.add(tenant)
    await db.flush()
    return tenant


# ---------------------------------------------------------------------------
# Tenant Resolution Logic
# ---------------------------------------------------------------------------
async def resolve_tenant_from_request(
    request: Request,
    db: AsyncSession,
) -> Optional[Tenant]:
    """
    Resolve tenant using priority-based lookup:
    1. X-Tenant-ID header
    2. X-Tenant-Slug header
    3. Subdomain extraction
    4. Path-based /r/{slug} extraction
    5. Custom domain CNAME
    """
    # 1. Explicit tenant ID header
    tenant_id_header = request.headers.get("X-Tenant-ID")
    if tenant_id_header:
        try:
            tid = uuid.UUID(tenant_id_header)
            result = await db.execute(
                select(Tenant).where(Tenant.id == tid, Tenant.is_active == True)
            )
            return result.scalar_one_or_none()
        except (ValueError, Exception):
            pass

    # 2. Tenant slug header
    slug_header = request.headers.get("X-Tenant-Slug")
    if slug_header:
        result = await db.execute(
            select(Tenant).where(Tenant.slug == slug_header, Tenant.is_active == True)
        )
        return result.scalar_one_or_none()

    # 3. Subdomain extraction (e.g. spicy-bites.menukit.ai)
    host = request.headers.get("host", "")
    parts = host.split(".")
    if len(parts) >= 3:
        subdomain = parts[0]
        if subdomain not in ("www", "api", "admin"):
            result = await db.execute(
                select(Tenant).where(
                    Tenant.slug == subdomain, Tenant.is_active == True
                )
            )
            tenant = result.scalar_one_or_none()
            if tenant:
                return tenant

    # 4. Path-based resolution: /r/{slug}/...
    path = request.url.path
    if path.startswith("/r/"):
        slug = path.split("/")[2] if len(path.split("/")) > 2 else None
        if slug:
            result = await db.execute(
                select(Tenant).where(
                    Tenant.slug == slug, Tenant.is_active == True
                )
            )
            tenant = result.scalar_one_or_none()
            if tenant:
                return tenant

    # 5. Custom domain CNAME lookup
    if host and "menukit" not in host and "localhost" not in host:
        result = await db.execute(
            select(Tenant).where(
                Tenant.custom_domain == host, Tenant.is_active == True
            )
        )
        tenant = result.scalar_one_or_none()
        if tenant:
            return tenant

    return None


# ---------------------------------------------------------------------------
# FastAPI Dependency — Inject Current Tenant
# ---------------------------------------------------------------------------
async def get_current_tenant(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> Tenant:
    """
    FastAPI dependency that resolves the current tenant.
    Falls back to default tenant in development mode.
    """
    tenant = await resolve_tenant_from_request(request, db)

    if tenant:
        # Check subscription status
        if tenant.subscription_status == "suspended":
            raise HTTPException(
                status_code=403,
                detail="This restaurant's subscription has been suspended. Please contact support.",
            )
        return tenant

    # Fallback to default tenant (development mode)
    return await _get_or_create_default_tenant(db)


async def get_optional_tenant(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> Optional[Tenant]:
    """
    Optional tenant resolution — returns None if no tenant found.
    Used for public routes (marketing site, super admin).
    """
    return await resolve_tenant_from_request(request, db)
