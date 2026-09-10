"""
Multi-Tenant Context Resolver — FastAPI Middleware & Dependencies.

Resolves tenant from:
  1. X-Tenant-ID header (API clients)
  2. X-Tenant-Slug header (API clients)
  3. Authorization Bearer JWT token (authenticated admin/staff/customer)
  4. Path parameter (/r/{slug}/...)
  5. Subdomain (spicy-bites.menukit.ai → slug='spicy-bites')
  6. Custom domain CNAME (menu.tajhotel.com → custom_domain lookup)
  7. Flagship restaurant fallback (for root/dev requests, resolves hot-chill-resto)
"""

import uuid
from typing import Optional

import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models import Tenant
from app.db.session import get_db


PRIMARY_TENANT_SLUG = "hot-chill-resto"
GENERIC_TENANT_SLUGS = {"restaurant", "default", "demo", "resto"}


async def _resolve_slug_or_alias(slug_val: str, db: AsyncSession) -> Optional[Tenant]:
    if not slug_val:
        return None
    # 1. Exact match
    res = await db.execute(
        select(Tenant).where(Tenant.slug == slug_val, Tenant.is_active == True)
    )
    tenant = res.scalar_one_or_none()
    if tenant:
        return tenant
    # 2. Generic alias resolution (e.g. /r/restaurant -> flagship restaurant)
    if slug_val.lower() in GENERIC_TENANT_SLUGS:
        res = await db.execute(
            select(Tenant).where(Tenant.slug == PRIMARY_TENANT_SLUG, Tenant.is_active == True)
        )
        tenant = res.scalar_one_or_none()
        if tenant:
            return tenant
        # Fallback to first active tenant if primary not found
        res = await db.execute(
            select(Tenant).where(Tenant.is_active == True).limit(1)
        )
        return res.scalar_one_or_none()
    return None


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
    3. JWT Bearer token claims (tenant_id / tenant_slug)
    4. Path-based /r/{slug} extraction
    5. Subdomain extraction
    6. Custom domain CNAME
    7. Primary active restaurant fallback (Hot & Chill Resto)
    """
    # 1. Explicit tenant ID header
    tenant_id_header = request.headers.get("X-Tenant-ID")
    if tenant_id_header:
        try:
            tid = uuid.UUID(tenant_id_header)
            result = await db.execute(
                select(Tenant).where(Tenant.id == tid, Tenant.is_active == True)
            )
            tenant = result.scalar_one_or_none()
            if tenant:
                return tenant
        except (ValueError, Exception):
            pass

    # 2. Tenant slug header
    slug_header = request.headers.get("X-Tenant-Slug")
    if slug_header:
        tenant = await _resolve_slug_or_alias(slug_header, db)
        if tenant:
            return tenant

    # 3. JWT Bearer token claims
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
        try:
            payload = jwt.decode(
                token,
                settings.JWT_SECRET_KEY,
                algorithms=[settings.JWT_ALGORITHM],
                options={"verify_exp": False},
            )
            token_tid = payload.get("tenant_id")
            if token_tid:
                result = await db.execute(
                    select(Tenant).where(Tenant.id == uuid.UUID(token_tid), Tenant.is_active == True)
                )
                tenant = result.scalar_one_or_none()
                if tenant:
                    return tenant
            token_slug = payload.get("tenant_slug")
            if token_slug:
                tenant = await _resolve_slug_or_alias(token_slug, db)
                if tenant:
                    return tenant
        except Exception:
            pass

    # 4. Path-based resolution: /r/{slug}/...
    path = request.url.path
    if path.startswith("/r/"):
        slug = path.split("/")[2] if len(path.split("/")) > 2 else None
        if slug:
            tenant = await _resolve_slug_or_alias(slug, db)
            if tenant:
                return tenant

    # 5. Subdomain extraction (e.g. hot-chill-resto.menukit.ai)
    host = request.headers.get("host", "")
    parts = host.split(".")
    if len(parts) >= 3:
        subdomain = parts[0]
        if subdomain not in ("www", "api", "admin"):
            tenant = await _resolve_slug_or_alias(subdomain, db)
            if tenant:
                return tenant

    # 6. Custom domain CNAME lookup
    if host and "menukit" not in host and "localhost" not in host:
        result = await db.execute(
            select(Tenant).where(
                Tenant.custom_domain == host, Tenant.is_active == True
            )
        )
        tenant = result.scalar_one_or_none()
        if tenant:
            return tenant

    # 7. Query parameters: ?tenant_slug=xxx or ?tenant_id=xxx
    qp_slug = request.query_params.get("tenant_slug")
    if qp_slug:
        tenant = await _resolve_slug_or_alias(qp_slug, db)
        if tenant:
            return tenant

    qp_tid = request.query_params.get("tenant_id")
    if qp_tid:
        try:
            tid = uuid.UUID(qp_tid)
            result = await db.execute(
                select(Tenant).where(Tenant.id == tid, Tenant.is_active == True)
            )
            tenant = result.scalar_one_or_none()
            if tenant:
                return tenant
        except (ValueError, Exception):
            pass

    # No silent fallbacks: strict isolation requires explicit tenant context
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
    Guarantees strict tenant isolation.
    """
    tenant = await resolve_tenant_from_request(request, db)

    if not tenant:
        raise HTTPException(
            status_code=400,
            detail="Restaurant context required. Please provide X-Tenant-Slug header or /r/{slug}/ path.",
        )

    # Check subscription status
    if tenant.subscription_status == "suspended":
        raise HTTPException(
            status_code=403,
            detail="This restaurant's subscription has been suspended. Please contact support.",
        )
    return tenant


async def get_optional_tenant(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> Optional[Tenant]:
    """
    Optional tenant resolution — returns None if no tenant found.
    Used for public routes (marketing site, super admin).
    """
    return await resolve_tenant_from_request(request, db)
