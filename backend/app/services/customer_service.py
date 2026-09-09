"""
Customer Service — registration, unique ID generation, session token, table binding.
Supports Table != Session architecture with atomic resume and concurrency defense.
"""

from datetime import datetime, timedelta, timezone
import secrets
from typing import Any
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

    # If phone is provided, check if returning customer already exists for this tenant
    cleaned_phone = phone.strip() if phone else None
    customer = None
    if cleaned_phone and resolved_tenant_id:
        from app.core.phone_utils import normalize_phone_e164
        try:
            norm_phone = normalize_phone_e164(cleaned_phone)
        except ValueError:
            norm_phone = cleaned_phone

        stmt_phone = (
            select(Customer)
            .where(
                Customer.tenant_id == resolved_tenant_id,
                (Customer.phone == norm_phone) | (Customer.phone == cleaned_phone),
            )
            .order_by(Customer.created_at.desc())
            .with_for_update()
        )
        customer = (await db.execute(stmt_phone)).scalars().first()
        if customer:
            # Returning customer: update session, table, and ensure phone is normalized
            customer.phone = norm_phone
            customer.table_id = actual_table_id
            customer.session_token = f"tok-{secrets.token_urlsafe(24)}"
            customer.status = "ACTIVE"
            customer.is_active = True
            if device_token:
                customer.device_token = device_token
            customer.last_activity_at = now
            customer.expires_at = now + timedelta(minutes=settings.SESSION_TTL_MINUTES)
            if name and name.strip() not in ("", "Guest", "Guest Diner"):
                customer.name = name.strip()

    if not customer:
        cust_id = uuid.uuid4()
        if not name or name.strip() in ("", "Guest", "Guest Diner"):
            assigned_name = f"Guest-{str(cust_id)[:4]}"
        else:
            assigned_name = name.strip()

        session_token = f"tok-{secrets.token_urlsafe(24)}"
        customer = Customer(
            id=cust_id,
            tenant_id=resolved_tenant_id,
            session_token=session_token,
            name=assigned_name,
            phone=norm_phone if cleaned_phone else None,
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


async def verify_and_migrate_customer(
    db: AsyncSession,
    tenant_id: uuid.UUID | None,
    table_id: int,
    session_token: str,
    e164_phone: str,
    name: str | None = None,
    consent_save_contact: bool = False,
) -> tuple[Customer, bool, int]:
    """
    Atomically verify customer, link to existing CRM or profile,
    migrate unlinked guest orders, and re-attach active bills if resuming.
    Returns: (customer, active_order_resumed, migrated_orders_count)
    """
    now = datetime.now(timezone.utc)
    migrated_orders_count = 0
    active_order_resumed = False

    # 1. Check if an active Customer profile already exists for this tenant & phone
    stmt = (
        select(Customer)
        .where(Customer.tenant_id == tenant_id, Customer.phone == e164_phone)
        .order_by(Customer.created_at.desc())
        .with_for_update()
    )
    existing_customer = (await db.execute(stmt)).scalars().first()

    # 2. Check current guest session customer
    curr_res = await db.execute(
        select(Customer).where(Customer.session_token == session_token).with_for_update()
    )
    current_session_customer = curr_res.scalar_one_or_none()

    if existing_customer:
        customer = existing_customer
        customer.is_phone_verified = True
        customer.table_id = table_id
        customer.last_activity_at = now
        customer.expires_at = now + timedelta(minutes=settings.SESSION_TTL_MINUTES)
        if name and name.strip() and name.strip() not in ("Guest", "Guest Diner"):
            customer.name = name.strip()
        if consent_save_contact:
            customer.consent_saved_at = now

        # If current guest session customer exists and is different, migrate its orders to existing_customer
        if current_session_customer and current_session_customer.id != existing_customer.id:
            # Free up the session_token from the temporary guest customer to avoid UniqueConstraint violation
            current_session_customer.session_token = f"merged_{current_session_customer.id}"
            current_session_customer.is_active = False
            current_session_customer.status = "MERGED"

            from app.db.models import Order
            orders_res = await db.execute(
                select(Order).where(Order.customer_id == current_session_customer.id)
            )
            guest_orders = orders_res.scalars().all()
            for go in guest_orders:
                go.customer_id = existing_customer.id
                migrated_orders_count += 1

        customer.session_token = session_token

        # Check for active unpaid orders at this table
        from app.db.models import Order
        active_order_stmt = select(Order).where(
            Order.customer_id == customer.id,
            Order.table_id == table_id,
            Order.status.notin_(["PAID", "CANCELLED"]),
        )
        active_orders = (await db.execute(active_order_stmt)).scalars().all()
        if active_orders:
            active_order_resumed = True
    else:
        # No existing customer with this phone
        if current_session_customer:
            customer = current_session_customer
            customer.phone = e164_phone
            customer.is_phone_verified = True
            customer.table_id = table_id
            customer.last_activity_at = now
            if name and name.strip() and name.strip() not in ("Guest", "Guest Diner"):
                customer.name = name.strip()
            if consent_save_contact:
                customer.consent_saved_at = now
        else:
            cust_id = uuid.uuid4()
            assigned_name = name.strip() if (name and name.strip()) else f"Diner-{str(cust_id)[:4]}"
            customer = Customer(
                id=cust_id,
                tenant_id=tenant_id,
                session_token=session_token,
                name=assigned_name,
                phone=e164_phone,
                table_id=table_id,
                is_phone_verified=True,
                status="ACTIVE",
                started_at=now,
                last_activity_at=now,
                expires_at=now + timedelta(minutes=settings.SESSION_TTL_MINUTES),
                is_active=True,
                consent_saved_at=now if consent_save_contact else None,
            )
            db.add(customer)

    # 3. Update or create CustomerCRM record
    from app.db.models import CustomerCRM
    crm_res = await db.execute(
        select(CustomerCRM).where(CustomerCRM.customer_id == customer.id)
    )
    crm_rec = crm_res.scalar_one_or_none()
    if not crm_rec and tenant_id:
        crm_rec = CustomerCRM(
            tenant_id=tenant_id,
            customer_id=customer.id,
            total_visits=1,
            vip_status="REGULAR",
        )
        db.add(crm_rec)
    elif crm_rec:
        crm_rec.total_visits += 1
        crm_rec.last_visit_at = now

    await db.flush()
    return customer, active_order_resumed, migrated_orders_count


async def recover_order_by_claim_code(
    db: AsyncSession,
    table_id: int,
    claim_code: str,
    session_token: str,
) -> tuple[Any, Customer]:
    """
    Recover active order and session for an anonymous diner using human-readable claim code (e.g. TAB4-8921).
    """
    from app.db.models import Order
    cleaned_code = claim_code.strip().upper()
    order_res = await db.execute(
        select(Order).where(
            Order.table_id == table_id,
            Order.claim_code == cleaned_code,
            Order.status.notin_(["PAID", "CANCELLED"]),
        )
    )
    order = order_res.scalar_one_or_none()
    if not order:
        raise ValueError(f"No active unpaid order found for claim code '{cleaned_code}' at Table {table_id}")

    cust_res = await db.execute(select(Customer).where(Customer.id == order.customer_id))
    customer = cust_res.scalar_one_or_none()
    if not customer:
        raise ValueError("Customer record for this order could not be located")

    # Re-bind session token to customer
    customer.session_token = session_token
    customer.last_activity_at = datetime.now(timezone.utc)
    await db.flush()

    return order, customer

