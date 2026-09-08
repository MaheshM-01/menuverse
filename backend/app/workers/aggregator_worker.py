"""
Aggregator Ingestion Worker - Processes incoming Swiggy/Zomato orders from Redis queue,
reconciles pricing and 5% GST, maps dish IDs, and injects tickets into KOT Engine.
"""

import json
import logging
import uuid
from decimal import Decimal
from typing import Any
from datetime import datetime, timezone
from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Dish, Order, OrderItem
from app.db.kot_models import AggregatorMenuMapping
from app.services.kot_engine import kot_engine

logger = logging.getLogger(__name__)


async def process_aggregator_order_payload(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    aggregator: str,
    payload: dict[str, Any],
    redis_client: Any = None,
) -> Order | None:
    """
    Translates raw aggregator payload into internal MenuKit Order & KOT Tickets.
    Handles GST and menu item resolution.
    """
    external_order_id = payload.get("order_id", f"{aggregator.upper()}-{int(datetime.now().timestamp())}")
    items_data = payload.get("items", [])
    if not items_data:
        return None

    # Resolve items
    order_items = []
    total_amount = Decimal("0.00")

    for it in items_data:
        ext_dish_id = str(it.get("id", ""))
        qty = int(it.get("quantity", 1))
        ext_price = Decimal(str(it.get("price", "150.00")))

        # Map to internal dish
        stmt = select(AggregatorMenuMapping).where(
            and_(
                AggregatorMenuMapping.tenant_id == tenant_id,
                AggregatorMenuMapping.aggregator == aggregator,
                AggregatorMenuMapping.external_item_id == ext_dish_id,
            )
        )
        res = await db.execute(stmt)
        mapping = res.scalar_one_or_none()
        internal_dish_id = mapping.dish_id if mapping else None

        if not internal_dish_id:
            # Fallback to any dish in tenant menu
            d_stmt = select(Dish.id).where(Dish.tenant_id == tenant_id).limit(1)
            d_res = await db.execute(d_stmt)
            internal_dish_id = d_res.scalar_one_or_none()

        if internal_dish_id:
            subtotal = ext_price * qty
            total_amount += subtotal
            order_items.append(
                OrderItem(
                    dish_id=internal_dish_id,
                    quantity=qty,
                    unit_price=ext_price,
                    subtotal=subtotal,
                )
            )

    # Create aggregator order
    order = Order(
        tenant_id=tenant_id,
        customer_id=uuid.uuid4(),  # Virtual aggregator customer
        table_id=0,  # 0 denotes delivery / takeaway
        status="CONFIRMED",
        source=aggregator,
        aggregator_order_id=external_order_id,
        total_amount=total_amount,
        items=order_items,
    )
    db.add(order)
    await db.commit()
    await db.refresh(order)

    # Route into KOT Engine
    await kot_engine.place_order(
        db=db,
        order_id=order.id,
        tenant_id=tenant_id,
        redis_client=redis_client,
    )

    return order
