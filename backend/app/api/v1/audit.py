"""
Audit Log API — View menu change history.
ISOLATED ROUTER — Does NOT modify any existing API routes.
"""

import uuid
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_admin
from app.services.audit_service import get_audit_logs

router = APIRouter(prefix="/audit", tags=["Audit Trail"])


@router.get("/menu-changes")
async def list_menu_changes(
    tenant_slug: str = Query(...),
    entity_type: str | None = Query(None),
    entity_id: str | None = Query(None),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: AsyncSession = Depends(get_db),
    admin=Depends(get_current_admin),
):
    """List menu audit log entries for a tenant."""
    from sqlalchemy import select
    from app.db.models import Tenant

    # Resolve tenant_id from slug
    res = await db.execute(select(Tenant).where(Tenant.slug == tenant_slug))
    tenant = res.scalar_one_or_none()
    if not tenant:
        return {"logs": [], "total": 0}

    logs = await get_audit_logs(
        db=db,
        tenant_id=tenant.id,
        entity_type=entity_type,
        entity_id=entity_id,
        limit=limit,
        offset=offset,
    )

    return {"logs": logs, "count": len(logs)}
