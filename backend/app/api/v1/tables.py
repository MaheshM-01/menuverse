"""Table management — Clear table endpoint."""

import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db, get_redis
from app.db.models import Admin
from app.services import table_service

router = APIRouter(prefix="/admin/tables", tags=["Admin Tables"])


@router.post("/{table_id}/clear")
async def clear_table(
    table_id: int,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    admin: Admin = Depends(get_current_admin),
):
    """Manager clears a PAID table back to EMPTY."""
    try:
        table = await table_service.clear_table(db, table_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Publish floor plan update
    await redis.publish("ws:admin/crowd", json.dumps({
        "event": "table_status",
        "table_id": table_id,
        "status": "EMPTY",
    }))

    return {"table_id": table_id, "status": "EMPTY", "message": f"Table {table_id} cleared"}
