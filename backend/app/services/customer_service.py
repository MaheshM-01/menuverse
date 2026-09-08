"""
Customer Service — registration, unique ID generation, session token, table binding.
Supports Table != Session architecture with atomic resume and concurrency defense.
"""

from datetime import datetime, timedelta, timezone
import secrets
import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models import Customer, Table


async def register_customer(
    db: AsyncSession,
    name: str | None = None,
    table_id: int | None = None,
    phone: str | None = None,
    order_mode: str = "DINE_IN",
    device_token: str | None = None,
    qr_token: uuid.UUID | str | None = None,
    tenant_id: uuid.UUID | None = None,
) -> Customer:
    """
    Register or resume a customer session:
    1. If qr_token provided without table_id, resolve table from qr_token.
    2. If device_token provided, atomically check for an ACTIVE session at this table (SELECT FOR UPDATE).
       Resume if found, extending TTL.
    3. Otherwise, create a new isolated Customer session with unique session_token.
    4. Set table -> OCCUPIED_BROWSING (if EMPTY or LOCKED) without wiping existing active diners.
    """
    now = datetime.now(timezone.utc)
    actual_table_id = table_id if (table_id and table_id > 0) else None

    # Resolve table from qr_token if provided
    if qr_token and not actual_table_id:
        try:
            parsed_qr = uuid.UUID(str(qr_token))
            tbl_res = await db.execute(select(Table).where(Table.qr_token == parsed_qr))
            tbl_obj = tbl_res.scalar_one_or_none()
            if tbl_obj:
                actual_table_id = tbl_obj.id
                if not tenant_id:
                    tenant_id = tbl_obj.tenant_id
        except (ValueError, TypeError):
            pass

    # A3 Race Condition Defense: Atomic check for active device session at this table
    if device_token and actual_table_id:
        stmt = (
            select(Customer)
            .where(
                Customer.device_token == device_token,
                Customer.table_id == actual_table_id,
                Customer.status == "ACTIVE",
                Customer.is_active == True,
            )
            .with_for_update()
        )
        existing_session = (await db.execute(stmt)).scalar_one_or_none()
        if existing_session:
            existing_session.last_activity_at = now
            existing_session.expires_at = now + timedelta(minutes=settings.SESSION_TTL_MINUTES)
            await db.flush()
            return existing_session

    # Generate unique ID and clean guest alias
    cust_id = uuid.uuid4()
    if not name or name.strip() in ("", "Guest", "Guest Diner"):
        assigned_name = f"Guest-{str(cust_id)[:4]}"
    else:
        assigned_name = name.strip()

    # Resolve tenant_id from table if not passed
    resolved_tenant_id = tenant_id
    table_obj = None
    if actual_table_id:
        tbl_res = await db.execute(
            select(Table).where(Table.id == actual_table_id).with_for_update()
        )
        table_obj = tbl_res.scalar_one_or_none()
        if table_obj and not resolved_tenant_id:
            resolved_tenant_id = table_obj.tenant_id

    session_token = f"tok-{secrets.token_urlsafe(24)}"
    customer = Customer(
        id=cust_id,
        tenant_id=resolved_tenant_id,
        session_token=session_token,
        name=assigned_name,
        phone=phone,
        table_id=actual_table_id,
        device_token=device_token,
        status="ACTIVE",
        started_at=now,
        last_activity_at=now,
        expires_at=now + timedelta(minutes=settings.SESSION_TTL_MINUTES),
        is_active=True,
    )
    db.add(customer)

    # Bind to table if DINE_IN and valid table_id provided
    if table_obj:
        table_obj.is_occupied = True
        if table_obj.status in ("EMPTY", "LOCKED"):
            table_obj.status = "OCCUPIED_BROWSING"
            table_obj.occupied_since = now
        if not table_obj.current_customer_id:
            table_obj.current_customer_id = customer.id

    await db.flush()
    return customer


async def get_customer_by_session(
    db: AsyncSession, session_token: str
) -> Customer | None:
    """Lookup an active customer by their session token."""
    result = await db.execute(
        select(Customer).where(
            Customer.session_token == session_token,
            Customer.is_active == True,
        )
    )
    return result.scalar_one_or_none()


async def touch_session_activity(db: AsyncSession, session_token: str) -> None:
    """Touch session activity to prevent TTL expiry on active diner requests."""
    now = datetime.now(timezone.utc)
    result = await db.execute(
        select(Customer).where(
            Customer.session_token == session_token,
            Customer.is_active == True,
        )
    )
    cust = result.scalar_one_or_none()
    if cust and cust.status == "ACTIVE":
        cust.last_activity_at = now
        cust.expires_at = now + timedelta(minutes=settings.SESSION_TTL_MINUTES)
        await db.flush()
