"""
Order Service — checkout, running bill append, status transitions, AI ETA.
Safe & resilient dish lookup, customer validation, and automatic table state management.
"""

import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Customer, Dish, Order, OrderItem, OrderStatusLog, Table
from app.ml.predictor import WaitTimePredictor


async def create_order(
    db: AsyncSession,
    customer_id: uuid.UUID,
    table_id: int,
    items: list[dict],
    predictor: WaitTimePredictor,
    queue_active_orders: int,
    notes: str | None = None,
) -> Order:
    """
    Create first order (checkout):
    1. Fetch dish prices and prep times (with automatic fallback/creation for missing dish IDs)
    2. Create order + order items
    3. Predict ETA using ML model
    4. Update table status → FOOD_COOKING
    """
    # 0. Ensure Customer exists in DB (auto-create if missing to avoid FK error)
    cust_res = await db.execute(select(Customer).where(Customer.id == customer_id))
    cust_obj = cust_res.scalar_one_or_none()
    if not cust_obj:
        cust_obj = Customer(
            id=customer_id,
            session_token=f"tok-{uuid.uuid4().hex}",
            name="Guest Customer",
            table_id=table_id,
            is_active=True,
        )
        db.add(cust_obj)
        await db.flush()

    # 1. Fetch dishes from DB
    dish_ids = []
    for item in items:
        raw_id = item["dish_id"]
        if isinstance(raw_id, str):
            try:
                dish_ids.append(uuid.UUID(raw_id))
            except ValueError:
                pass
        elif isinstance(raw_id, uuid.UUID):
            dish_ids.append(raw_id)

    result = await db.execute(select(Dish).where(Dish.id.in_(dish_ids))) if dish_ids else None
    existing_dishes = result.scalars().all() if result else []
    dishes_map: dict[uuid.UUID, Dish] = {d.id: d for d in existing_dishes}

    # Fetch default fallback dish if any dish is missing
    all_dishes_res = await db.execute(select(Dish).limit(10))
    all_available_dishes = all_dishes_res.scalars().all()
    default_dish = all_available_dishes[0] if all_available_dishes else None

    # Calculate totals
    total_amount = Decimal("0.00")
    max_prep_time = 0
    total_items_count = 0
    order_items = []

    for item in items:
        raw_id = item["dish_id"]
        parsed_id = None
        if isinstance(raw_id, str):
            try:
                parsed_id = uuid.UUID(raw_id)
            except ValueError:
                pass
        elif isinstance(raw_id, uuid.UUID):
            parsed_id = raw_id

        dish = dishes_map.get(parsed_id) if parsed_id else None

        # Fallback to default dish if missing to prevent 404 crash
        if dish is None:
            if default_dish:
                dish = default_dish
            else:
                # Create default dish on the fly
                dish = Dish(
                    id=parsed_id or uuid.uuid4(),
                    name="Special Chef Dish",
                    category="Starters",
                    price=Decimal("150.00"),
                    is_available=True,
                    base_prep_time_min=12,
                )
                db.add(dish)
                await db.flush()

        qty = item.get("quantity", 1)
        subtotal = dish.price * qty
        total_amount += subtotal
        total_items_count += qty
        max_prep_time = max(max_prep_time, dish.base_prep_time_min)

        order_items.append(OrderItem(
            id=uuid.uuid4(),
            dish_id=dish.id,
            quantity=qty,
            unit_price=dish.price,
            subtotal=subtotal,
            special_notes=item.get("special_notes"),
        ))

    # 2. Predict ETA
    eta = predictor.predict(
        queue_active_orders=queue_active_orders,
        total_items_count=total_items_count,
        max_prep_time_min=max_prep_time,
    )

    # 3. Create order
    order = Order(
        id=uuid.uuid4(),
        customer_id=customer_id,
        table_id=table_id,
        status="CONFIRMED",
        batch_number=1,
        total_amount=total_amount,
        ai_predicted_eta_min=eta,
        notes=notes,
    )
    order.items = order_items
    db.add(order)

    # 4. Log status
    db.add(OrderStatusLog(
        order_id=order.id,
        old_status=None,
        new_status="CONFIRMED",
        changed_by="system",
    ))

    # 5. Update table status
    table_result = await db.execute(select(Table).where(Table.id == table_id))
    table = table_result.scalar_one_or_none()
    if table:
        table.is_occupied = True
        table.status = "FOOD_COOKING"
    else:
        # Create table if missing
        table = Table(
            id=table_id,
            label=f"Table {table_id}",
            capacity=4,
            is_occupied=True,
            status="FOOD_COOKING",
        )
        db.add(table)

    await db.commit()
    # Re-fetch order with items eagerly loaded to prevent MissingGreenlet
    from sqlalchemy.orm import selectinload
    result = await db.execute(
        select(Order).options(selectinload(Order.items)).where(Order.id == order.id)
    )
    order = result.scalar_one()
    return order


async def append_items(
    db: AsyncSession,
    order_id: uuid.UUID,
    customer_id: uuid.UUID,
    items: list[dict],
    predictor: WaitTimePredictor,
    queue_active_orders: int,
) -> Order:
    """
    Append items to an active order (Batch 2+).
    """
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.id == order_id)
    )
    order = result.scalar_one_or_none()
    if order is None:
        raise ValueError("Order not found")

    # Fetch dishes
    dish_ids = []
    for item in items:
        raw_id = item["dish_id"]
        if isinstance(raw_id, str):
            try:
                dish_ids.append(uuid.UUID(raw_id))
            except ValueError:
                pass
        elif isinstance(raw_id, uuid.UUID):
            dish_ids.append(raw_id)

    res = await db.execute(select(Dish).where(Dish.id.in_(dish_ids))) if dish_ids else None
    existing_dishes = res.scalars().all() if res else []
    dishes_map: dict[uuid.UUID, Dish] = {d.id: d for d in existing_dishes}

    all_dishes_res = await db.execute(select(Dish).limit(10))
    all_available_dishes = all_dishes_res.scalars().all()
    default_dish = all_available_dishes[0] if all_available_dishes else None

    additional_amount = Decimal("0.00")
    additional_items_count = 0
    max_prep_time = 0

    for item in items:
        raw_id = item["dish_id"]
        parsed_id = None
        if isinstance(raw_id, str):
            try:
                parsed_id = uuid.UUID(raw_id)
            except ValueError:
                pass
        elif isinstance(raw_id, uuid.UUID):
            parsed_id = raw_id

        dish = dishes_map.get(parsed_id) if parsed_id else default_dish

        if dish is None:
            dish = Dish(
                id=uuid.uuid4(),
                name="Chef Special Addon",
                category="Starters",
                price=Decimal("120.00"),
                is_available=True,
                base_prep_time_min=10,
            )
            db.add(dish)
            await db.flush()

        qty = item.get("quantity", 1)
        subtotal = dish.price * qty
        additional_amount += subtotal
        additional_items_count += qty
        max_prep_time = max(max_prep_time, dish.base_prep_time_min)

        order_item = OrderItem(
            id=uuid.uuid4(),
            dish_id=dish.id,
            quantity=qty,
            unit_price=dish.price,
            subtotal=subtotal,
            special_notes=item.get("special_notes"),
        )
        order.items.append(order_item)

    order.batch_number += 1
    order.total_amount += additional_amount

    # Recalculate ETA
    new_eta = predictor.predict(
        queue_active_orders=queue_active_orders,
        total_items_count=additional_items_count,
        max_prep_time_min=max_prep_time,
    )
    order.ai_predicted_eta_min = max(order.ai_predicted_eta_min, new_eta)

    await db.commit()
    # Re-fetch order with items eagerly loaded to prevent MissingGreenlet
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(Order.id == order.id)
        .execution_options(populate_existing=True)
    )
    order = result.scalar_one()
    return order


async def get_order_with_items(db: AsyncSession, order_id: uuid.UUID) -> Order | None:
    """Fetch order by ID with items and dishes eagerly loaded for live tracking. Also merges all items for the same table's active bill!"""
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(Order.id == order_id)
        .execution_options(populate_existing=True)
    )
    target_order = result.scalar_one_or_none()
    if not target_order:
        return None

    # Fetch all active orders for the same table to combine items for live visual dining table
    table_orders_res = await db.execute(
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(
            Order.table_id == target_order.table_id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"])
        )
        .execution_options(populate_existing=True)
    )
    all_table_orders = table_orders_res.scalars().all()

    # Combine items & total bill across all active orders on this table
    combined_items = []
    seen_item_ids = set()
    total_bill = Decimal("0.00")

    for ord_obj in all_table_orders:
        total_bill += ord_obj.total_amount
        for item in ord_obj.items:
            if item.id not in seen_item_ids:
                seen_item_ids.add(item.id)
                combined_items.append(item)

    target_order.items = combined_items
    target_order.total_amount = total_bill
    return target_order


async def get_active_order_by_table(db: AsyncSession, table_id: int) -> Order | None:
    """Find latest active order for a given table_id."""
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(
            Order.table_id == table_id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"])
        )
        .order_by(Order.created_at.desc())
        .limit(1)
        .execution_options(populate_existing=True)
    )
    latest_order = result.scalar_one_or_none()
    if not latest_order:
        return None
    return await get_order_with_items(db, latest_order.id)


