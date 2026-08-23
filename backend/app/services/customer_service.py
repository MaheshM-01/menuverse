"""
Customer Service — registration, unique ID generation, session token, table binding.
"""

import secrets
import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Customer, Table


async def register_customer(
    db: AsyncSession,
    name: str,
    table_id: int | None = None,
    phone: str | None = None,
    order_mode: str = "DINE_IN",
) -> Customer:
    """
    Register a customer session:
    1. For DINE_IN: Bind to table, set OCCUPIED_BROWSING, allow multi-guest joining.
    2. For TAKEAWAY / PRE_BOOKING: No table required.
    3. Return customer with session_token.
    """
    # Create customer
    session_token = f"tok-{secrets.token_urlsafe(24)}"
    customer = Customer(
        id=uuid.uuid4(),
        session_token=session_token,
        name=name,
        phone=phone,
        table_id=table_id,
        is_active=True,
    )
    db.add(customer)

    # Bind to table if DINE_IN and table_id provided
    if table_id:
        result = await db.execute(select(Table).where(Table.id == table_id))
        table = result.scalar_one_or_none()
        if table:
            table.is_occupied = True
            table.status = "OCCUPIED_BROWSING"
            table.current_customer_id = customer.id
            table.occupied_since = datetime.now(timezone.utc)

    await db.flush()
    return customer


async def get_customer_by_session(
    db: AsyncSession, session_token: str
) -> Customer | None:
    """Lookup a customer by their session token."""
    result = await db.execute(
        select(Customer).where(
            Customer.session_token == session_token,
            Customer.is_active == True,
        )
    )
    return result.scalar_one_or_none()
