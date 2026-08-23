"""
Table Service — status lifecycle state machine and floor plan queries.
"""

from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import Customer, Table


# Valid state transitions
TRANSITIONS: dict[str, list[str]] = {
    "EMPTY": ["OCCUPIED_BROWSING"],
    "OCCUPIED_BROWSING": ["FOOD_COOKING", "EMPTY"],
    "FOOD_COOKING": ["FOOD_SERVED", "FOOD_COOKING", "EMPTY"],
    "FOOD_SERVED": ["AWAITING_PAYMENT", "FOOD_COOKING", "OCCUPIED_BROWSING", "EMPTY"],
    "AWAITING_PAYMENT": ["CASH_VERIFICATION", "PAID", "EMPTY"],
    "CASH_VERIFICATION": ["PAID", "EMPTY"],
    "PAID": ["EMPTY"],
}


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
        table.is_occupied = False
        table.current_customer_id = None
        table.occupied_since = None

    await db.flush()
    return table


async def clear_table(db: AsyncSession, table_id: int) -> Table:
    """Manager clears a table back to EMPTY from any state."""
    result = await db.execute(select(Table).where(Table.id == table_id))
    table = result.scalar_one_or_none()
    if table is None:
        raise ValueError(f"Table {table_id} not found")

    table.status = "EMPTY"
    table.is_occupied = False
    table.current_customer_id = None
    table.occupied_since = None
    await db.flush()
    return table


async def get_floor_plan(db: AsyncSession) -> list[dict]:
    """
    Return all tables with current status and customer info for the floor plan.
    """
    result = await db.execute(
        select(Table).order_by(Table.id)
    )
    tables = result.scalars().all()

    floor_plan = []
    for t in tables:
        customer_name = None
        if t.current_customer_id:
            cust_result = await db.execute(
                select(Customer.name).where(Customer.id == t.current_customer_id)
            )
            customer_name = cust_result.scalar_one_or_none()

        floor_plan.append({
            "id": t.id,
            "label": t.label,
            "capacity": t.capacity,
            "is_occupied": t.is_occupied,
            "status": t.status,
            "current_customer_name": customer_name,
            "occupied_since": t.occupied_since,
        })

    return floor_plan
