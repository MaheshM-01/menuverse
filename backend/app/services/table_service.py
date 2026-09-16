"""
Table Service — status lifecycle state machine, aggregate state evaluation,
and floor plan queries with real-time sync.
"""

from datetime import datetime, timedelta, timezone
import uuid

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import Customer, Order, Table


# Valid state transitions
TRANSITIONS: dict[str, list[str]] = {
    "EMPTY": ["LOCKED", "OCCUPIED_BROWSING"],
    "LOCKED": ["EMPTY", "OCCUPIED_BROWSING"],
    "OCCUPIED_BROWSING": ["FOOD_COOKING", "EMPTY"],
    "FOOD_COOKING": ["FOOD_SERVED", "FOOD_COOKING", "EMPTY"],
    "FOOD_SERVED": ["AWAITING_PAYMENT", "CASH_VERIFICATION", "FOOD_COOKING", "OCCUPIED_BROWSING", "EMPTY"],
    "AWAITING_PAYMENT": ["CASH_VERIFICATION", "PAID", "EMPTY"],
    "CASH_VERIFICATION": ["PAID", "AWAITING_PAYMENT", "EMPTY"],
    "PAID": ["CLEANING", "EMPTY"],
    "CLEANING": ["EMPTY"],
}


def compute_aggregate_table_status(sessions: list, orders: list) -> str:
    """
    Computes derived table status based on aggregate state of active sessions and orders.
    Constraint-safe: produces states within ck_tables_status.
    """
    active_sessions = [
        s for s in sessions
        if getattr(s, "status", "ACTIVE") in ("ACTIVE", "BILL_REQUESTED")
    ]
    if not active_sessions:
        paid_sessions = [s for s in sessions if getattr(s, "status", None) == "PAID"]
        if paid_sessions:
            return "CLEANING"
        return "EMPTY"

    # Check for cooking/ready orders
    cooking_orders = [
        o for o in orders
        if getattr(o, "status", "") in ("CONFIRMED", "COOKING", "READY")
    ]
    if cooking_orders:
        return "FOOD_COOKING"

    # Check if any session requested bill
    bill_requested = [
        s for s in active_sessions
        if getattr(s, "status", "") == "BILL_REQUESTED"
    ]
    if bill_requested:
        return "AWAITING_PAYMENT"

    # Check if orders have been served
    served_orders = [
        o for o in orders
        if getattr(o, "status", "") == "SERVED"
    ]
    if served_orders:
        return "FOOD_SERVED"

    # Default for active browsing sessions with no active orders
    return "OCCUPIED_BROWSING"


async def recompute_and_update_table_status(db: AsyncSession, table_id: int) -> str:
    """
    Recomputes table status from DB state and applies transition atomically.
    """
    tbl_res = await db.execute(
        select(Table).where(Table.id == table_id).with_for_update()
    )
    table = tbl_res.scalar_one_or_none()
    if not table:
        return "EMPTY"

    # Fetch active sessions
    cust_res = await db.execute(
        select(Customer).where(
            Customer.table_id == table_id,
            Customer.is_active == True,
        )
    )
    sessions = cust_res.scalars().all()

    # Fetch active orders scoped to currently active sessions
    active_cust_ids = [
        s.id for s in sessions
        if getattr(s, "status", None) in ("ACTIVE", "BILL_REQUESTED")
    ]
    if active_cust_ids:
        ord_res = await db.execute(
            select(Order).where(
                Order.table_id == table_id,
                Order.customer_id.in_(active_cust_ids),
                Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"]),
            )
        )
        orders = ord_res.scalars().all()
    else:
        orders = []

    computed_status = compute_aggregate_table_status(sessions, orders)
    table.status = computed_status
    if computed_status == "EMPTY":
        table.is_occupied = False
        table.current_customer_id = None
        table.cleaning_until = None
    elif computed_status == "CLEANING":
        table.is_occupied = True
        table.cleaning_until = datetime.now(timezone.utc) + timedelta(minutes=5)
    else:
        table.is_occupied = True

    await db.flush()
    return computed_status


async def transition_table(
    db: AsyncSession, table_id: int, new_status: str
) -> Table:
    """
    Transition a table to a new status.
    Validates the transition is allowed per the state machine.
    """
    result = await db.execute(select(Table).where(Table.id == table_id))
    table = result.scalar_one_or_none()
    if table is None:
        raise ValueError(f"Table {table_id} not found")

    allowed = TRANSITIONS.get(table.status, [])
    if new_status not in allowed:
        raise ValueError(
            f"Cannot transition Table {table_id} from '{table.status}' to '{new_status}'. "
            f"Allowed: {allowed}"
        )

    table.status = new_status

    # Side effects
    if new_status == "OCCUPIED_BROWSING":
        table.is_occupied = True
        table.occupied_since = datetime.now(timezone.utc)
    elif new_status == "EMPTY":
        import secrets
        table.is_occupied = False
        table.current_customer_id = None
        table.occupied_since = None
        table.cleaning_until = None
        table.current_pin = f"{secrets.randbelow(9000) + 1000}"
        table.pin_updated_at = datetime.now(timezone.utc)

    await db.flush()
    return table


async def clear_table(db: AsyncSession, table_id: int) -> Table:
    """Manager clears a table back to EMPTY from any state (Audit Gap B5)."""
    import secrets
    result = await db.execute(select(Table).where(Table.id == table_id))
    table = result.scalar_one_or_none()
    if table is None:
        raise ValueError(f"Table {table_id} not found")

    table.status = "EMPTY"
    table.is_occupied = False
    table.current_customer_id = None
    table.occupied_since = None
    table.cleaning_until = None
    table.current_pin = f"{secrets.randbelow(9000) + 1000}"
    table.pin_updated_at = datetime.now(timezone.utc)

    # Close any lingering active sessions for this table
    from sqlalchemy import update
    await db.execute(
        update(Customer)
        .where(
            Customer.table_id == table_id,
            Customer.status.in_(["ACTIVE", "BILL_REQUESTED", "PAID"]),
        )
        .values(status="CLOSED", is_active=False)
    )
    # Also cancel any unfinished orders for this cleared table
    await db.execute(
        update(Order)
        .where(
            Order.table_id == table_id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"]),
        )
        .values(status="CANCELLED")
    )
    await db.flush()
    return table


async def get_floor_plan(
    db: AsyncSession,
    tenant_id: uuid.UUID | None = None,
    section: str | None = None,
) -> list[dict]:
    """
    Returns full floor plan: table status, active customer, capacity, occupied_since.
    Now enriched with sub_tables array for multi-diner shared seating (Table 5-A, 5-B, 5-C)
    and daily sequential token numbers (#042) for seamless floor/kitchen dispatch.
    """
    stmt = select(Table)
    if tenant_id:
        stmt = stmt.where(Table.tenant_id == tenant_id)
    if section:
        stmt = stmt.where(Table.section == section)
    stmt = stmt.order_by(Table.id)

    result = await db.execute(stmt)
    tables = result.scalars().all()

    floor_plan = []
    now = datetime.now(timezone.utc)

    for t in tables:
        # Fetch current sessions for this table (active or recently settled while table is occupied)
        cust_res = await db.execute(
            select(Customer).where(
                Customer.table_id == t.id,
                Customer.status.in_(["ACTIVE", "BILL_REQUESTED", "PAID"]),
                Customer.is_active == True,
            ).order_by(Customer.created_at.asc())
        )
        sessions = cust_res.scalars().all()
        active_sessions = [s for s in sessions if s.status in ("ACTIVE", "BILL_REQUESTED")]

        # Fetch active or completed orders for this table's diners
        session_cust_ids = [s.id for s in sessions]
        if session_cust_ids and t.status != "EMPTY":
            ord_objs_res = await db.execute(
                select(Order).where(
                    Order.table_id == t.id,
                    Order.customer_id.in_(session_cust_ids),
                    Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED", "PAID"]),
                ).order_by(Order.created_at.asc())
            )
            active_orders = ord_objs_res.scalars().all()
        else:
            active_orders = []
        orders_by_cust = {o.customer_id: o for o in active_orders}

        # Build detailed Sub-Table Tabs (Table 5-A, 5-B, 5-C) breakdown
        sub_tables = []
        for s in sessions:
            ord_for_s = orders_by_cust.get(s.id)
            tok_num = ord_for_s.token_number if ord_for_s else None
            tok_disp = f"#{tok_num:03d}" if tok_num else None
            tab_name = ord_for_s.sub_table_tab if (ord_for_s and ord_for_s.sub_table_tab) else f"{t.id}-A"
            diner_name = ord_for_s.customer_name if (ord_for_s and ord_for_s.customer_name) else s.name
            diner_phone = ord_for_s.customer_phone if (ord_for_s and ord_for_s.customer_phone) else s.phone
            is_paid = (s.status == "PAID") or (ord_for_s and ord_for_s.status == "PAID")
            
            sub_tables.append({
                "customer_id": str(s.id),
                "name": diner_name,
                "phone": diner_phone,
                "sub_table_tab": tab_name,
                "token_number": tok_num,
                "token_display": tok_disp,
                "order_id": str(ord_for_s.id) if ord_for_s else None,
                "order_status": ord_for_s.status if ord_for_s else "BROWSING",
                "approval_status": ord_for_s.approval_status if ord_for_s else "APPROVED",
                "total_amount": float(ord_for_s.total_amount) if ord_for_s else 0.0,
                "payment_status": "PAID" if is_paid else "PENDING",
            })

        # Calculate running total across active orders (strictly 0 if table is EMPTY or no sessions)
        running_total = sum(float(o.total_amount) for o in active_orders) if (t.status != "EMPTY" and sessions) else 0.0

        seated_min = 0
        if t.occupied_since:
            delta = now - t.occupied_since
            seated_min = max(0, int(delta.total_seconds() // 60))

        cust_name = sub_tables[0]["name"] if sub_tables else (active_sessions[0].name if active_sessions else None)
        floor_plan.append({
            "id": t.id,
            "label": t.label,
            "table_name": getattr(t, "table_name", None),
            "capacity": t.capacity,
            "is_occupied": t.is_occupied,
            "status": t.status,
            "current_customer_name": cust_name,
            "qr_version": t.qr_version,
            "qr_token": str(t.qr_token),
            "active_sessions_count": len(active_sessions),
            "active_sessions": [
                {"customer_id": str(s.id), "name": s.name, "status": s.status}
                for s in active_sessions
            ],
            "sub_tables": sub_tables,
            "running_total": running_total,
            "occupied_since": t.occupied_since,
            "seated_duration_min": seated_min,
        })

    return floor_plan


async def list_tables(db: AsyncSession, tenant_id: uuid.UUID | None = None) -> list[Table]:
    """Fetch tables with self-healing persistent state reconciliation and tenant isolation."""
    from app.services.table_turnover_service import table_turnover_service
    await table_turnover_service.reconcile_expired_turnovers(db)
    stmt = select(Table)
    if tenant_id:
        stmt = stmt.where(Table.tenant_id == tenant_id)
    res = await db.execute(stmt.order_by(Table.id))
    return list(res.scalars().all())
