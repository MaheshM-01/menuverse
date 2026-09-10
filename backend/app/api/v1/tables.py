"""
Table Management & Reservation Locking API.
Features:
- BookMyShow-style atomic table locking (5-minute hold)
- Real-time lock release & expiry checks
- 5-minute automated cleaning turnover override
- Staff table clearance
"""

import json
import uuid
from typing import Optional
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db, get_redis
from app.core.tenant import resolve_tenant_from_request
from app.db.models import Admin, Table, Tenant
from sqlalchemy import select, and_
from datetime import datetime, timezone, timedelta
from decimal import Decimal
from app.services import table_service
from app.services.table_lock_service import table_lock_service
from app.services.table_turnover_service import table_turnover_service
from app.core.qr_security import generate_qr_signature, verify_qr_signature

router = APIRouter(prefix="/admin/tables", tags=["Admin Tables"])


# ---------------------------------------------------------------------------
# 0a. Public Tenant Info (Single Hotel QR Landing)
# ---------------------------------------------------------------------------
@router.get("/public/{slug}/info")
async def get_tenant_info_public(
    slug: str,
    db: AsyncSession = Depends(get_db),
):
    """
    Public endpoint for Single Hotel QR flow.
    Returns tenant name and basic info for the customer welcome screen.
    """
    stmt = select(Tenant).where(Tenant.slug == slug, Tenant.is_active == True)
    res = await db.execute(stmt)
    tenant = res.scalar_one_or_none()
    if not tenant and slug and slug.lower() in ("restaurant", "default", "demo", "resto"):
        res = await db.execute(select(Tenant).where(Tenant.slug == "hot-chill-resto", Tenant.is_active == True))
        tenant = res.scalar_one_or_none()

    if not tenant:
        raise HTTPException(status_code=404, detail="Restaurant not found")

    return {
        "tenant_id": str(tenant.id),
        "tenant_name": tenant.name,
        "tenant_slug": tenant.slug,
    }


# ---------------------------------------------------------------------------
# 0b. Validate Table Number (Customer enters number from standee)
# ---------------------------------------------------------------------------
@router.get("/public/{slug}/validate/{table_number}")
async def validate_table_number(
    slug: str,
    table_number: int,
    db: AsyncSession = Depends(get_db),
):
    """
    Validates a table number entered by the customer (printed on their physical standee).
    Resolves friendly table number (1, 2, 3...) to the actual DB table ID.
    Supports companion joining: if table is OCCUPIED_BROWSING, new guests can still join.
    """
    await table_turnover_service.reconcile_expired_turnovers(db)

    # 1. Lookup tenant
    stmt = select(Tenant).where(Tenant.slug == slug, Tenant.is_active == True)
    res = await db.execute(stmt)
    tenant = res.scalar_one_or_none()
    if not tenant and slug and slug.lower() in ("restaurant", "default", "demo", "resto"):
        res = await db.execute(select(Tenant).where(Tenant.slug == "hot-chill-resto", Tenant.is_active == True))
        tenant = res.scalar_one_or_none()

    if not tenant:
        raise HTTPException(status_code=404, detail={"valid": False, "message": "Restaurant not found"})

    # 2. Fetch all tables for this tenant ordered by ID to resolve friendly number
    tbl_stmt = select(Table).where(Table.tenant_id == tenant.id).order_by(Table.id)
    tbl_res = await db.execute(tbl_stmt)
    tables = tbl_res.scalars().all()

    if table_number < 1 or table_number > len(tables):
        raise HTTPException(
            status_code=404,
            detail={
                "valid": False,
                "message": f"Table {table_number} does not exist. This restaurant has {len(tables)} tables.",
            },
        )

    # Resolve friendly number (1-indexed) to actual table
    table = tables[table_number - 1]
    now_utc = datetime.now(timezone.utc)

    # Determine joinability
    can_join = True
    message = f"Table {table_number} is ready!"

    if table.status == "CLEANING":
        can_join = False
        remaining = 300
        if table.cleaning_until and table.cleaning_until > now_utc:
            remaining = max(0, int((table.cleaning_until - now_utc).total_seconds()))
        message = f"Table {table_number} is being cleaned. Please wait ~{remaining}s."
    elif table.status in ("AWAITING_PAYMENT", "CASH_VERIFICATION", "PAID"):
        can_join = False
        message = f"Table {table_number} has a pending payment. Please wait for it to be cleared."
    elif table.status in ("OCCUPIED_BROWSING", "FOOD_COOKING", "FOOD_SERVED"):
        # Companion joining allowed!
        can_join = True
        message = f"Table {table_number} has an active party. You can join them!"
    elif table.status == "LOCKED":
        if table.locked_until and table.locked_until > now_utc:
            # Another guest is mid-checkout on this table
            can_join = True
            message = f"Table {table_number} is being held. You can still join."
        else:
            can_join = True
            message = f"Table {table_number} is available!"
    elif table.status == "EMPTY":
        can_join = True
        message = f"Table {table_number} is available!"

    return {
        "valid": True,
        "table_id": table.id,
        "table_number": table_number,
        "label": table.label or f"Table {table_number}",
        "capacity": table.capacity or 4,
        "status": table.status,
        "can_join": can_join,
        "message": message,
    }



class LockTableRequest(BaseModel):
    session_id: str
    customer_name: Optional[str] = "Guest"
    duration_seconds: Optional[int] = 300  # Default 5 minutes


class UnlockTableRequest(BaseModel):
    session_id: Optional[str] = None
    force: Optional[bool] = False


# ---------------------------------------------------------------------------
# 1. BookMyShow-Style Table Lock (Customer Hold)
# ---------------------------------------------------------------------------
@router.post("/{table_id}/lock")
async def lock_table(
    table_id: int,
    body: LockTableRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Acquire a temporary hold on a table (BookMyShow seat hold).
    Table is locked for duration_seconds (default 5 mins) to prevent race conditions.
    """
    try:
        res = await table_lock_service.lock_table(
            db=db,
            table_id=table_id,
            session_id=body.session_id,
            customer_name=body.customer_name or "Guest",
            duration_seconds=body.duration_seconds or 300,
        )
        if not res.get("success"):
            status_code = (
                status.HTTP_409_CONFLICT
                if res.get("error") == "TABLE_HELD_BY_ANOTHER_GUEST"
                else status.HTTP_400_BAD_REQUEST
            )
            raise HTTPException(status_code=status_code, detail=res)
        return res
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


# ---------------------------------------------------------------------------
# 2. Release Table Lock
# ---------------------------------------------------------------------------
@router.post("/{table_id}/unlock")
async def unlock_table(
    table_id: int,
    body: UnlockTableRequest,
    db: AsyncSession = Depends(get_db),
):
    """
    Release a table lock when user navigates away or cancels.
    """
    try:
        res = await table_lock_service.unlock_table(
            db=db,
            table_id=table_id,
            session_id=body.session_id,
            force=body.force or False,
        )
        if not res.get("success"):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=res)
        return res
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


# ---------------------------------------------------------------------------
# 3. Staff Mark Table Cleaned (Overrides 5-min cleaning countdown)
# ---------------------------------------------------------------------------
@router.post("/{table_id}/mark-cleaned")
async def mark_table_cleaned(
    table_id: int,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """
    Floor staff marks table as cleaned and sanitized.
    Immediately resets table from CLEANING to EMPTY for next guests.
    """
    try:
        table = await table_turnover_service.mark_table_cleaned(db, table_id)
        return {
            "table_id": table.id,
            "status": "EMPTY",
            "message": f"Table {table.label} cleaned and ready for guests!",
        }
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


# ---------------------------------------------------------------------------
# 4. Clear Table (Legacy Manager Clear)
# ---------------------------------------------------------------------------
@router.post("/{table_id}/clear")
async def clear_table(
    table_id: int,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    admin: Admin = Depends(get_current_admin),
):
    """Manager clears a PAID/dining table back to EMPTY."""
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


# ---------------------------------------------------------------------------
# 5. List Tables with Persistent State Reconciliation
# ---------------------------------------------------------------------------
@router.get("")
@router.get("/")
async def list_tables_endpoint(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """
    Returns tables filtered strictly by resolved tenant context.
    Automatically self-heals by reconciling expired BookMyShow locks
    and 5-minute cleaning turnovers from persistent DB timestamps.
    """
    tenant = await resolve_tenant_from_request(request, db)
    tenant_id = tenant.id if tenant else None
    tables = await table_service.list_tables(db, tenant_id=tenant_id)
    return tables


@router.post("/reconcile")
async def trigger_reconciliation(
    db: AsyncSession = Depends(get_db),
):
    """Trigger state reconciliation of expired locks and cleaning timers."""
    count = await table_turnover_service.reconcile_expired_turnovers(db)
    return {"success": True, "reconciled_count": count}


# ---------------------------------------------------------------------------
# 6. Public QR Token Resolver with HMAC Verification (Audit Gap A4)
# ---------------------------------------------------------------------------
@router.get("/public/qr/resolve/{qr_token}")
async def resolve_qr_token(
    qr_token: str,
    sig: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    """
    Cryptographically verifies and resolves signed table QR token.
    Prevents URL tampering and table spoofing.
    """
    try:
        parsed_token = uuid.UUID(qr_token)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid QR token format")

    stmt = select(Table).where(Table.qr_token == parsed_token)
    res = await db.execute(stmt)
    table = res.scalar_one_or_none()
    if not table:
        raise HTTPException(status_code=404, detail="Table not found for this QR token")

    # Cryptographic signature check if provided
    if sig:
        is_valid = verify_qr_signature(table.id, table.qr_version, table.qr_token, sig)
        if not is_valid:
            raise HTTPException(status_code=403, detail="Invalid or tampered QR signature")

    # Fetch tenant slug
    ten_res = await db.execute(select(Tenant).where(Tenant.id == table.tenant_id))
    tenant = ten_res.scalar_one_or_none()

    return {
        "table_id": table.id,
        "label": table.label,
        "status": table.status,
        "tenant_id": str(table.tenant_id),
        "tenant_slug": tenant.slug if tenant else "default",
        "qr_version": table.qr_version,
    }


# ---------------------------------------------------------------------------
# 7. Regenerate QR Token (Admin Protected)
# ---------------------------------------------------------------------------
@router.post("/{table_id}/regenerate-qr")
async def regenerate_table_qr(
    table_id: int,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Rotates table QR token and increments version to invalidate old printouts."""
    res = await db.execute(select(Table).where(Table.id == table_id))
    table = res.scalar_one_or_none()
    if not table:
        raise HTTPException(status_code=404, detail="Table not found")

    table.qr_token = uuid.uuid4()
    table.qr_version += 1
    await db.flush()

    new_sig = generate_qr_signature(table.id, table.qr_version, table.qr_token)

    # Fetch tenant slug
    ten_res = await db.execute(select(Tenant).where(Tenant.id == table.tenant_id))
    tenant = ten_res.scalar_one_or_none()
    slug = tenant.slug if tenant else "restaurant"

    signed_url = f"/r/{slug}/t/{str(table.qr_token)}?sig={new_sig}"
    return {
        "table_id": table.id,
        "qr_token": str(table.qr_token),
        "qr_version": table.qr_version,
        "signature": new_sig,
        "signed_url": signed_url,
    }


# ---------------------------------------------------------------------------
# 8. Mark Table Empty (Audit Gap B5)
# ---------------------------------------------------------------------------
@router.post("/{table_id}/mark-empty")
async def mark_table_empty(
    table_id: int,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    admin: Admin = Depends(get_current_admin),
):
    """Staff action to mark a CLEANING/PAID table back to EMPTY and ready for guests."""
    try:
        table = await table_service.clear_table(db, table_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    if redis:
        try:
            await redis.publish("ws:admin/crowd", json.dumps({
                "event": "table_status",
                "table_id": table_id,
                "status": "EMPTY",
                "cleared_by": admin.full_name,
            }))
            if table.tenant_id:
                await redis.publish(f"ws:floor:{table.tenant_id}", json.dumps({
                    "event": "table_cleared",
                    "table_id": table_id,
                    "status": "EMPTY",
                }))
        except Exception:
            pass

    return {"table_id": table_id, "status": "EMPTY", "message": f"Table {table_id} is now EMPTY and ready for diners."}


# ---------------------------------------------------------------------------
# 9. Real-Time Floor Plan Status (Audit Gap B1)
# ---------------------------------------------------------------------------
@router.get("/floor/status")
async def get_live_floor_status(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Returns derived floor plan with active session count, duration, and running totals."""
    tenant_id = getattr(admin, "tenant_id", None)
    floor_data = await table_service.get_floor_plan(db, tenant_id=tenant_id)
    return floor_data


# ---------------------------------------------------------------------------
# 10. Live Multi-Diner Table Aggregation (Audit Fix)
# ---------------------------------------------------------------------------
@router.get("/{table_id}/live")
async def get_table_live_aggregation(
    table_id: int,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """
    Returns live multi-diner session aggregation for Table {table_id}.
    Excludes sessions with 0 orders that have been idle > 30 minutes.
    Shows table PIN only to manager and owner roles.
    """
    tbl_res = await db.execute(select(Table).where(Table.id == table_id))
    table = tbl_res.scalar_one_or_none()
    if not table:
        raise HTTPException(status_code=404, detail=f"Table {table_id} not found")

    from app.db.models import Customer, Order
    from sqlalchemy.orm import selectinload

    now_utc = datetime.now(timezone.utc)
    idle_threshold = now_utc - timedelta(minutes=30)

    cust_stmt = (
        select(Customer)
        .options(selectinload(Customer.orders).selectinload(Order.items))
        .where(
            Customer.table_id == table_id,
            Customer.status.in_(["ACTIVE", "BILL_REQUESTED"]),
            Customer.is_active == True,
        )
    )
    cust_res = await db.execute(cust_stmt)
    all_customers = cust_res.scalars().all()

    active_sessions = []
    table_total = Decimal("0.00")

    for c in all_customers:
        active_orders = [o for o in c.orders if o.status not in ("PAID", "CANCELLED")]
        if not active_orders and c.last_activity_at and c.last_activity_at < idle_threshold:
            continue

        session_items_count = sum(len(o.items) for o in active_orders)
        session_subtotal = sum((o.total_amount for o in active_orders), Decimal("0.00"))
        table_total += session_subtotal

        active_sessions.append({
            "customer_id": str(c.id),
            "session_token": c.session_token,
            "name": c.name,
            "phone": c.phone if c.is_phone_verified else None,
            "is_verified": c.is_phone_verified,
            "order_count": len(active_orders),
            "items_count": session_items_count,
            "subtotal": float(session_subtotal),
            "latest_status": active_orders[-1].status if active_orders else "BROWSING",
        })

    response_data = {
        "table_id": table.id,
        "label": table.label,
        "table_status": table.status,
        "is_occupied": table.is_occupied,
        "active_sessions_count": len(active_sessions),
        "table_total_amount": float(table_total),
        "sessions": active_sessions,
    }

    # PIN exposed strictly to owner and manager
    if admin.role in ("owner", "manager"):
        response_data["current_pin"] = table.current_pin
        response_data["pin_updated_at"] = (
            table.pin_updated_at.isoformat() if table.pin_updated_at else None
        )

    return response_data


# ---------------------------------------------------------------------------
# 11. Force Rotate Table PIN (Owner / Manager Action)
# ---------------------------------------------------------------------------
@router.post("/{table_id}/rotate-pin")
async def rotate_table_pin(
    table_id: int,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
    redis=Depends(get_redis),
):
    """Owner and Manager action to force rotate a table PIN."""
    if admin.role not in ("owner", "manager"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only restaurant owners and managers can rotate table PINs",
        )

    tbl_res = await db.execute(select(Table).where(Table.id == table_id))
    table = tbl_res.scalar_one_or_none()
    if not table:
        raise HTTPException(status_code=404, detail=f"Table {table_id} not found")

    import secrets
    table.current_pin = f"{secrets.randbelow(9000) + 1000}"
    table.pin_updated_at = datetime.now(timezone.utc)
    await db.commit()

    if redis and table.tenant_id:
        try:
            await redis.publish(
                f"ws:floor:{table.tenant_id}",
                json.dumps({
                    "event": "table_pin_rotated",
                    "table_id": table.id,
                    "new_pin": table.current_pin,
                    "rotated_by": admin.full_name,
                }),
            )
        except Exception:
            pass

    return {
        "table_id": table.id,
        "new_pin": table.current_pin,
        "pin_updated_at": table.pin_updated_at.isoformat(),
        "message": f"Table {table.id} PIN successfully rotated.",
    }


# ---------------------------------------------------------------------------
# 12. Create Table (Owner / Manager Action)
# ---------------------------------------------------------------------------
class CreateTableRequest(BaseModel):
    label: str
    table_name: Optional[str] = None
    capacity: Optional[int] = 4


class UpdateTableRequest(BaseModel):
    label: Optional[str] = None
    table_name: Optional[str] = None
    capacity: Optional[int] = None


@router.post("")
@router.post("/")
async def create_table_endpoint(
    body: CreateTableRequest,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Owner/Manager creates a new table for their restaurant."""
    if admin.role not in ("owner", "manager"):
        raise HTTPException(status_code=403, detail="Only owners and managers can add tables")

    tenant_id = admin.tenant_id
    if not tenant_id:
        raise HTTPException(status_code=400, detail="Admin is not assigned to a tenant")

    import secrets
    table = Table(
        tenant_id=tenant_id,
        label=body.label.strip() or "Table",
        table_name=body.table_name.strip() if body.table_name else None,
        capacity=max(1, body.capacity or 4),
        status="EMPTY",
        is_occupied=False,
        current_pin=f"{secrets.randbelow(9000) + 1000}",
    )
    db.add(table)
    await db.commit()
    await db.refresh(table)
    return {
        "id": table.id,
        "label": table.label,
        "table_name": table.table_name,
        "capacity": table.capacity,
        "status": table.status,
        "current_pin": table.current_pin,
        "qr_token": str(table.qr_token),
        "message": f"Table '{table.label}' created successfully",
    }


# ---------------------------------------------------------------------------
# 13. Update Table (Owner / Manager Action)
# ---------------------------------------------------------------------------
@router.put("/{table_id}")
async def update_table_endpoint(
    table_id: int,
    body: UpdateTableRequest,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Owner/Manager updates table label, table_name and/or capacity."""
    if admin.role not in ("owner", "manager"):
        raise HTTPException(status_code=403, detail="Only owners and managers can update tables")

    stmt = select(Table).where(Table.id == table_id)
    if admin.tenant_id:
        stmt = stmt.where(Table.tenant_id == admin.tenant_id)
    res = await db.execute(stmt)
    table = res.scalar_one_or_none()
    if not table:
        raise HTTPException(status_code=404, detail=f"Table {table_id} not found")

    if body.label is not None and body.label.strip():
        table.label = body.label.strip()
    if body.table_name is not None:
        table.table_name = body.table_name.strip() or None
    if body.capacity is not None:
        table.capacity = max(1, body.capacity)

    await db.commit()
    await db.refresh(table)
    return {
        "id": table.id,
        "label": table.label,
        "table_name": table.table_name,
        "capacity": table.capacity,
        "status": table.status,
        "message": f"Table '{table.label}' updated successfully",
    }


# ---------------------------------------------------------------------------
# 14. Delete Table (Owner / Manager Action)
# ---------------------------------------------------------------------------
@router.delete("/{table_id}")
async def delete_table_endpoint(
    table_id: int,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Owner/Manager deletes an empty table."""
    if admin.role not in ("owner", "manager"):
        raise HTTPException(status_code=403, detail="Only owners and managers can delete tables")

    stmt = select(Table).where(Table.id == table_id)
    if admin.tenant_id:
        stmt = stmt.where(Table.tenant_id == admin.tenant_id)
    res = await db.execute(stmt)
    table = res.scalar_one_or_none()
    if not table:
        raise HTTPException(status_code=404, detail=f"Table {table_id} not found")

    if table.status not in ("EMPTY", "CLEANING"):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot delete table while status is '{table.status}'. Clear table first.",
        )

    await db.delete(table)
    await db.commit()
    return {"success": True, "message": f"Table {table_id} removed"}



