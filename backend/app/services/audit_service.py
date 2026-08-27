"""
Audit Service — Track all menu changes with before/after snapshots.
ISOLATED SERVICE — Does NOT modify any existing service.
"""

import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import select, insert, text
from sqlalchemy.ext.asyncio import AsyncSession


async def log_menu_change(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    entity_type: str,       # "dish" | "category"
    entity_id: str,
    action: str,            # "CREATE" | "UPDATE" | "DELETE"
    before_snapshot: Optional[dict],
    after_snapshot: Optional[dict],
    changed_by: Optional[uuid.UUID] = None,
) -> dict:
    """
    Insert an audit log entry for a menu change.
    Uses raw SQL to avoid needing a new ORM model migration.
    """
    log_id = uuid.uuid4()
    now = datetime.now(timezone.utc)

    try:
        import json
        await db.execute(
            text("""
                INSERT INTO menu_audit_log
                    (id, tenant_id, entity_type, entity_id, action,
                     before_snapshot, after_snapshot, changed_by, created_at)
                VALUES
                    (:id, :tenant_id, :entity_type, :entity_id, :action,
                     :before_snapshot::jsonb, :after_snapshot::jsonb, :changed_by, :created_at)
            """),
            {
                "id": log_id,
                "tenant_id": tenant_id,
                "entity_type": entity_type,
                "entity_id": entity_id,
                "action": action,
                "before_snapshot": json.dumps(before_snapshot) if before_snapshot else None,
                "after_snapshot": json.dumps(after_snapshot) if after_snapshot else None,
                "changed_by": changed_by,
                "created_at": now,
            }
        )
        await db.commit()
    except Exception as e:
        # Table might not exist yet — silently skip
        await db.rollback()
        return {"status": "skipped", "reason": str(e)}

    return {
        "status": "logged",
        "log_id": str(log_id),
        "entity_type": entity_type,
        "entity_id": entity_id,
        "action": action,
        "created_at": now.isoformat(),
    }


async def get_audit_logs(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    entity_type: Optional[str] = None,
    entity_id: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
) -> list[dict]:
    """Retrieve audit log entries for a tenant."""
    try:
        query = "SELECT * FROM menu_audit_log WHERE tenant_id = :tenant_id"
        params: dict = {"tenant_id": tenant_id}

        if entity_type:
            query += " AND entity_type = :entity_type"
            params["entity_type"] = entity_type
        if entity_id:
            query += " AND entity_id = :entity_id"
            params["entity_id"] = entity_id

        query += " ORDER BY created_at DESC LIMIT :limit OFFSET :offset"
        params["limit"] = limit
        params["offset"] = offset

        result = await db.execute(text(query), params)
        rows = result.mappings().all()

        return [
            {
                "id": str(row["id"]),
                "entity_type": row["entity_type"],
                "entity_id": row["entity_id"],
                "action": row["action"],
                "before_snapshot": row["before_snapshot"],
                "after_snapshot": row["after_snapshot"],
                "changed_by": str(row["changed_by"]) if row["changed_by"] else None,
                "created_at": row["created_at"].isoformat() if row["created_at"] else None,
            }
            for row in rows
        ]
    except Exception:
        return []
