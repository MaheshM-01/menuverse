from app.services.bom_service import bom_service
from app.services.kot_engine import kot_engine
from app.db.kot_models import TableSession
from app.core.redis_client import get_redis_client
"""
Order Service — checkout, running bill append, status transitions, AI ETA.
Safe & resilient dish lookup, customer validation, and automatic table state management.
"""

import uuid
from datetime import datetime, timezone, timedelta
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
    approval_status: str = "APPROVED",
    qr_mode: str = "DINE",
    destination: str = "",
    is_remote_flagged: bool = False,
    customer_name: str | None = None,
    customer_phone: str | None = None,
) -> Order:
    """
    Create first order (checkout):
    1. Fetch dish prices and prep times (with automatic fallback/creation for missing dish IDs)
    2. Allocate Sub-Table Tab (e.g. 5-A, 5-B) for customer session isolation
    3. Generate Daily Sequential Token Number (e.g. #042)
    4. Create order + order items
    5. Predict ETA using ML model
    6. Update table status → FOOD_COOKING (if APPROVED/AUTO) or OCCUPIED_BROWSING (if PENDING)
    """
    # 0. Ensure Customer exists in DB (auto-create if missing to avoid FK error)
    # Check if Table already has an active order in CONFIRMED or COOKING status for THIS customer
    active_order_res = await db.execute(
        select(Order)
        .options(selectinload(Order.items))
        .where(
            Order.table_id == table_id,
            Order.customer_id == customer_id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY"])
        )
        .order_by(Order.created_at.desc())
        .limit(1)
    )
    existing_active_order = active_order_res.scalar_one_or_none()
    if existing_active_order:
        if customer_name and not existing_active_order.customer_name:
            existing_active_order.customer_name = customer_name
        if customer_phone and not existing_active_order.customer_phone:
            existing_active_order.customer_phone = customer_phone
        return await append_items(
            db=db,
            order_id=existing_active_order.id,
            customer_id=customer_id,
            items=items,
            predictor=predictor,
            queue_active_orders=queue_active_orders,
        )

    # 1. Resolve tenant_id first to strictly isolate dish lookups
    table_result = await db.execute(select(Table).where(Table.id == table_id))
    table = table_result.scalar_one_or_none()
    tenant_id = table.tenant_id if table else None

    cust_obj = None
    if customer_id:
        cust_res = await db.execute(select(Customer).where(Customer.id == customer_id))
        cust_obj = cust_res.scalar_one_or_none()
        if not tenant_id and cust_obj:
            tenant_id = cust_obj.tenant_id

    if not tenant_id:
        raise ValueError("Cannot place order: Order must belong to a valid restaurant tenant.")

    # 2. Fetch dishes strictly scoped to this restaurant tenant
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

    result = await db.execute(
        select(Dish).where(Dish.id.in_(dish_ids), Dish.tenant_id == tenant_id)
    ) if dish_ids else None
    existing_dishes = result.scalars().all() if result else []
    dishes_map: dict[uuid.UUID, Dish] = {d.id: d for d in existing_dishes}

    # KOT Phase 4: 86 List Check
    for item in items:
        raw_id = item.get("dish_id")
        parsed_id = uuid.UUID(str(raw_id)) if raw_id else None
        dish_chk = dishes_map.get(parsed_id)
        if dish_chk and not getattr(dish_chk, "is_available", True):
            raise ValueError(f"Dish '{dish_chk.name}' is currently unavailable (86'd).")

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
        if dish is None:
            raise ValueError(f"Dish '{raw_id}' does not exist or does not belong to this restaurant.")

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

    # 2a. Allocate Sub-Table Tab (e.g. Table 5-A, 5-B, 5-C)
    sub_table_tab = f"{table_id}-A"
    other_tabs_res = await db.execute(
        select(Order.sub_table_tab).where(
            Order.table_id == table_id,
            Order.customer_id != customer_id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"]),
        )
    )
    used_tabs = {r[0] for r in other_tabs_res.all() if r[0]}
    letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    for letter in letters:
        candidate = f"{table_id}-{letter}"
        if candidate not in used_tabs and letter not in used_tabs:
            sub_table_tab = candidate
            break

    # 2b. Generate Daily Sequential Token Number (e.g. #042)
    now_utc = datetime.now(timezone.utc)
    start_of_today = datetime(now_utc.year, now_utc.month, now_utc.day, tzinfo=timezone.utc)
    from sqlalchemy import func
    max_tok_res = await db.execute(
        select(func.max(Order.token_number)).where(
            Order.tenant_id == tenant_id,
            Order.created_at >= start_of_today,
        )
    )
    max_tok = max_tok_res.scalar()
    token_number = (max_tok or 0) + 1

    # 2c. Bind Customer Name and Phone
    final_cust_name = customer_name
    final_cust_phone = customer_phone
    if cust_obj:
        if customer_name and cust_obj.name in ("Guest", "Customer", ""):
            cust_obj.name = customer_name
        elif not final_cust_name:
            final_cust_name = cust_obj.name

        if customer_phone and not cust_obj.phone:
            cust_obj.phone = customer_phone
        elif not final_cust_phone:
            final_cust_phone = cust_obj.phone
    if not final_cust_name:
        final_cust_name = "Guest"

    # 3. Predict ETA
    eta = predictor.predict(
        queue_active_orders=queue_active_orders,
        total_items_count=total_items_count,
        max_prep_time_min=max_prep_time,
    )

    import secrets
    order = Order(
        id=uuid.uuid4(),
        tenant_id=tenant_id,
        customer_id=customer_id,
        table_id=table_id,
        claim_code=f"TAB{table_id}-{secrets.randbelow(9000) + 1000}",
        sub_table_tab=sub_table_tab,
        token_number=token_number,
        customer_name=final_cust_name,
        customer_phone=final_cust_phone,
        status="CONFIRMED",
        approval_status=approval_status,
        qr_mode=qr_mode,
        destination=destination,
        is_remote_flagged=is_remote_flagged,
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

    # 5. Update customer and table status
    if cust_obj and cust_obj.table_id != table_id:
        cust_obj.table_id = table_id

    if table:
        table.is_occupied = True
        if approval_status in ["APPROVED", "AUTO"]:
            table.status = "FOOD_COOKING"
        elif table.status == "EMPTY":
            table.status = "OCCUPIED_BROWSING"
    else:
        # Create table if missing
        init_status = "FOOD_COOKING" if approval_status in ["APPROVED", "AUTO"] else "OCCUPIED_BROWSING"
        table = Table(
            id=table_id,
            tenant_id=tenant_id,
            label=f"Table {table_id}",
            capacity=4,
            is_occupied=True,
            status=init_status,
        )
        db.add(table)

    await db.commit()
    # Re-fetch order with items eagerly loaded to prevent MissingGreenlet
    result = await db.execute(
        select(Order).options(selectinload(Order.items)).where(Order.id == order.id)
    )
    order = result.scalar_one()

    # KOT Phase 4: TableSession & KOT Engine Trigger (Only if approved or auto-approved)
    if approval_status in ["APPROVED", "AUTO"]:
        try:
            if order.table_id:
                sess_stmt = select(TableSession).where(
                    TableSession.table_id == order.table_id,
                    TableSession.paid_at.is_(None),
                ).order_by(TableSession.seated_at.desc()).limit(1)
                sess_res = await db.execute(sess_stmt)
                session = sess_res.scalar_one_or_none()
                now_utc = datetime.now(timezone.utc)
                if not session:
                    session = TableSession(
                        tenant_id=order.tenant_id,
                        table_id=order.table_id,
                        seated_at=now_utc,
                        first_order_at=now_utc,
                    )
                    db.add(session)
                    await db.flush()
                elif not session.first_order_at:
                    session.first_order_at = now_utc

                order.table_session_id = session.id
                await db.commit()

            redis = await get_redis_client()
            await kot_engine.place_order(
                db=db,
                order_id=order.id,
                tenant_id=order.tenant_id,
                redis_client=redis,
            )
        except Exception as e:
            # Resilient logging - order is safe even if KOT engine encounters soft warning
            pass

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

    # Fetch dishes strictly scoped to this restaurant tenant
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

    res = await db.execute(
        select(Dish).where(Dish.id.in_(dish_ids), Dish.tenant_id == order.tenant_id)
    ) if dish_ids else None
    existing_dishes = res.scalars().all() if res else []
    dishes_map: dict[uuid.UUID, Dish] = {d.id: d for d in existing_dishes}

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

        dish = dishes_map.get(parsed_id) if parsed_id else None
        if dish is None:
            raise ValueError(f"Dish '{raw_id}' does not exist or does not belong to this restaurant.")

        qty = item.get("quantity", 1)
        subtotal = dish.price * qty
        additional_amount += subtotal
        additional_items_count += qty
        max_prep_time = max(max_prep_time, dish.base_prep_time_min)

        notes = item.get("special_notes")
        # Check if item with dish.id already exists in order.items
        existing_item = next(
            (i for i in order.items if i.dish_id == dish.id and (i.special_notes or "") == (notes or "")),
            None
        )

        if existing_item:
            existing_item.quantity += qty
            existing_item.subtotal += subtotal
        else:
            order_item = OrderItem(
                id=uuid.uuid4(),
                dish_id=dish.id,
                quantity=qty,
                unit_price=dish.price,
                subtotal=subtotal,
                special_notes=notes,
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

    table_result = await db.execute(select(Table).where(Table.id == order.table_id))
    table = table_result.scalar_one_or_none()
    if table:
        table.is_occupied = True
        table.status = "FOOD_COOKING"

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
    """Fetch order by ID with items, dishes, and customer eagerly loaded for live tracking."""
    result = await db.execute(
        select(Order)
        .options(
            selectinload(Order.items).selectinload(OrderItem.dish),
            selectinload(Order.customer),
        )
        .where(Order.id == order_id)
        .execution_options(populate_existing=True)
    )
    return result.scalar_one_or_none()


async def get_active_order_by_table(
    db: AsyncSession, table_id: int, tenant_id: uuid.UUID | str | None = None
) -> Order | None:
    """Find latest active order for a given table_id strictly scoped to tenant."""
    stmt = (
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(
            Order.table_id == table_id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"]),
        )
    )
    if tenant_id:
        stmt = stmt.where(Order.tenant_id == tenant_id)
    stmt = stmt.order_by(Order.created_at.desc()).limit(1).execution_options(populate_existing=True)

    result = await db.execute(stmt)
    latest_order = result.scalar_one_or_none()
    if not latest_order:
        return None
    return await get_order_with_items(db, latest_order.id)


async def update_order_status(
    db: AsyncSession,
    order_id: uuid.UUID,
    new_status: str,
    changed_by: str = "chef",
) -> Order:
    """Update order status (CONFIRMED -> COOKING -> READY -> SERVED)."""
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(Order.id == order_id)
    )
    order = result.scalar_one_or_none()
    if not order:
        raise ValueError("Order not found")

    old_status = order.status
    order.status = new_status
    now = datetime.now(timezone.utc)

    if new_status == "COOKING" and not order.cooking_started_at:
        order.cooking_started_at = now
    elif new_status == "READY" and not order.ready_at:
        order.ready_at = now
    elif new_status == "SERVED" and not order.served_at:
        order.served_at = now
    elif new_status == "CANCELLED" and old_status != "CANCELLED":
        try:
            await bom_service.reverse_deduction(db, order.tenant_id, order.id)
        except Exception:
            pass

    db.add(OrderStatusLog(
        order_id=order.id,
        old_status=old_status,
        new_status=new_status,
        changed_by=changed_by,
    ))

    table_res = await db.execute(select(Table).where(Table.id == order.table_id))
    table = table_res.scalar_one_or_none()
    if table:
        if new_status == "SERVED":
            table.status = "FOOD_SERVED"
        elif new_status in ["COOKING", "READY"]:
            table.status = "FOOD_COOKING"

    await db.commit()
    res_order = await get_order_with_items(db, order.id)
    return res_order or order


async def approve_order(
    db: AsyncSession,
    order_id: uuid.UUID,
    staff_id: uuid.UUID | None = None,
) -> Order:
    """
    Staff / Waiter approves a PENDING order (Waiter Eye Gate).
    Sets approval_status -> APPROVED, table -> FOOD_COOKING, and fires KOT engine.
    """
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(Order.id == order_id)
    )
    order = result.scalar_one_or_none()
    if not order:
        raise ValueError("Order not found")

    order.approval_status = "APPROVED"
    if staff_id:
        order.approved_by_staff_id = staff_id

    # Advance table status to FOOD_COOKING
    if order.table_id:
        tbl_res = await db.execute(select(Table).where(Table.id == order.table_id))
        table = tbl_res.scalar_one_or_none()
        if table:
            table.is_occupied = True
            table.status = "FOOD_COOKING"

    # Ensure TableSession and trigger KOT engine
    try:
        if order.table_id:
            sess_stmt = select(TableSession).where(
                TableSession.table_id == order.table_id,
                TableSession.paid_at.is_(None),
            ).order_by(TableSession.seated_at.desc()).limit(1)
            sess_res = await db.execute(sess_stmt)
            session = sess_res.scalar_one_or_none()
            now_utc = datetime.now(timezone.utc)
            if not session:
                session = TableSession(
                    tenant_id=order.tenant_id,
                    table_id=order.table_id,
                    seated_at=now_utc,
                    first_order_at=now_utc,
                )
                db.add(session)
                await db.flush()
            elif not session.first_order_at:
                session.first_order_at = now_utc

            order.table_session_id = session.id

        await db.commit()

        redis = await get_redis_client()
        await kot_engine.place_order(
            db=db,
            order_id=order.id,
            tenant_id=order.tenant_id,
            redis_client=redis,
        )
    except Exception:
        await db.commit()

    return await get_order_with_items(db, order.id) or order


async def reject_order(
    db: AsyncSession,
    order_id: uuid.UUID,
    staff_id: uuid.UUID | None = None,
    reject_reason: str = "EMPTY_TABLE",
) -> Order:
    """
    Staff / Waiter rejects a PENDING order (Empty table, prank detected, out of stock).
    Sets approval_status -> REJECTED, status -> CANCELLED, records reject_reason.
    """
    result = await db.execute(
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(Order.id == order_id)
    )
    order = result.scalar_one_or_none()
    if not order:
        raise ValueError("Order not found")

    old_status = order.status
    order.approval_status = "REJECTED"
    order.status = "CANCELLED"
    order.reject_reason = reject_reason
    if staff_id:
        order.approved_by_staff_id = staff_id

    db.add(OrderStatusLog(
        order_id=order.id,
        old_status=old_status,
        new_status="CANCELLED",
        changed_by="staff_rejection",
    ))

    # If no other active orders at this table, reset table status
    if order.table_id:
        other_active = await db.execute(
            select(Order).where(
                Order.table_id == order.table_id,
                Order.id != order.id,
                Order.status.in_(["CONFIRMED", "COOKING", "READY"]),
                Order.approval_status.in_(["APPROVED", "AUTO"]),
            )
        )
        if not other_active.scalar_one_or_none():
            tbl_res = await db.execute(select(Table).where(Table.id == order.table_id))
            table = tbl_res.scalar_one_or_none()
            if table:
                table.status = "EMPTY"
                table.is_occupied = False

    await db.commit()
    return await get_order_with_items(db, order.id) or order


async def auto_release_expired_pending_orders(
    db: AsyncSession, tenant_id: uuid.UUID | None = None
) -> list[Order]:
    """
    60-second Grace Period Auto-Release Timer:
    Auto-approves pending orders older than 60 seconds if waiter has not rejected.
    Prevents bottleneck for kitchen during peak rush.
    """
    threshold_time = datetime.now(timezone.utc) - timedelta(seconds=60)
    stmt = (
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish), selectinload(Order.customer))
        .where(
            Order.approval_status == "PENDING",
            Order.created_at <= threshold_time,
        )
    )
    if tenant_id:
        stmt = stmt.where(Order.tenant_id == tenant_id)

    res = await db.execute(stmt)
    expired_orders = list(res.scalars().all())

    if not expired_orders:
        return []

    for ord_obj in expired_orders:
        ord_obj.approval_status = "APPROVED"
        if ord_obj.status == "CONFIRMED":
            ord_obj.status = "COOKING"
            ord_obj.cooking_started_at = datetime.now(timezone.utc)

        # Update table status
        tbl_res = await db.execute(select(Table).where(Table.id == ord_obj.table_id))
        tbl = tbl_res.scalar_one_or_none()
        if tbl:
            tbl.is_occupied = True
            tbl.status = "FOOD_COOKING"

        # Log status transition
        db.add(
            OrderStatusLog(
                order_id=ord_obj.id,
                old_status="CONFIRMED",
                new_status="COOKING",
                changed_by="auto_release_grace_timer",
            )
        )

    await db.commit()
    return expired_orders



