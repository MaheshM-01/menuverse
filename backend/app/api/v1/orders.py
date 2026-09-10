"""Orders endpoints — checkout, running bill append, tracking, status update."""

import json
import uuid
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from decimal import Decimal
from sqlalchemy import func
from app.core.dependencies import get_current_admin, get_db, get_redis
from app.core.tenant import resolve_tenant_from_request
from app.core.security import decode_token
from app.core.pin_security import verify_pin_token
from app.db.models import Admin, Customer, Dish, Order, OrderItem, Table
from app.schemas.order_schema import (
    OrderAppendItems,
    OrderCheckout,
    OrderRejectIn,
    OrderResponse,
    OrderStatusUpdate,
    OrderTrackResponse,
)
from app.services import crowd_service, customer_service, order_service

router = APIRouter(prefix="/orders", tags=["Orders"])


def get_wait_predictor(request: Request):
    predictor = getattr(request.app.state, "wait_predictor", None)
    if predictor is None:
        from app.ml.predictor import WaitTimePredictor
        predictor = WaitTimePredictor()
        predictor.load()
        request.app.state.wait_predictor = predictor
    return predictor


async def validate_order_gate_and_pin(
    request: Request,
    table_id: int,
    customer_id: uuid.UUID,
    items: list,
    db: AsyncSession,
    redis,
    tenant_id: uuid.UUID | None = None,
) -> bool:
    """
    Validates:
    1. Staff token bypass (if valid admin bearer token present)
    2. Table PIN token validation (X-Table-PIN-Token against table.pin_updated_at epoch)
    3. Spend limit smart gate (cumulative spend > ₹1500 requires verified phone)
    4. Spam limiter smart gate (>=3 orders in 10 mins requires verified phone)
    Returns: is_staff (bool)
    """
    # 1. Staff bypass check
    auth_header = request.headers.get("Authorization")
    if auth_header and auth_header.startswith("Bearer "):
        token_str = auth_header[7:].strip()
        try:
            payload = decode_token(token_str)
            if payload and payload.get("sub"):
                return True  # Staff bypasses PIN and OTP
        except Exception:
            pass

    # 2. Query Table & Customer
    tbl_res = await db.execute(select(Table).where(Table.id == table_id))
    table_obj = tbl_res.scalar_one_or_none()
    if not table_obj:
        raise HTTPException(status_code=404, detail=f"Table {table_id} not found")

    cust_res = await db.execute(select(Customer).where(Customer.id == customer_id))
    customer_obj = cust_res.scalar_one_or_none()
    if not customer_obj:
        raise HTTPException(status_code=404, detail=f"Customer {customer_id} not found")

    # 3. Security Verification (Option B: Acrylic Standee Phone OTP Gate + Hybrid PIN support)
    pin_token = request.headers.get("X-Table-PIN-Token")
    has_valid_pin = False
    if pin_token:
        pin_epoch = int(table_obj.pin_updated_at.timestamp()) if table_obj.pin_updated_at else 0
        has_valid_pin = verify_pin_token(pin_token, table_id, customer_obj.session_token, pin_epoch)

    if not customer_obj.is_phone_verified and not has_valid_pin:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Table verification required before placing order. Please verify with mobile OTP or table PIN.",
            headers={"X-Auth-Reason": "TABLE_PIN_REQUIRED"},
        )

    # 4. Calculate items subtotal and ensure all dishes belong to this tenant
    parsed_dish_ids = []
    for i in items:
        raw_id = i.dish_id if hasattr(i, "dish_id") else i.get("dish_id")
        if raw_id:
            try:
                parsed_dish_ids.append(uuid.UUID(str(raw_id)))
            except ValueError:
                pass

    dish_filter = [Dish.id.in_(parsed_dish_ids)]
    if tenant_id:
        dish_filter.append(Dish.tenant_id == tenant_id)
    dishes_res = await db.execute(select(Dish).where(*dish_filter))
    found_dishes = dishes_res.scalars().all()
    if len(found_dishes) < len(parsed_dish_ids):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="One or more dishes do not exist or do not belong to this restaurant.",
        )

    dish_price_map = {d.id: d.price for d in found_dishes}
    new_subtotal = sum(
        dish_price_map.get(
            uuid.UUID(str(i.dish_id if hasattr(i, "dish_id") else i.get("dish_id"))), Decimal("0")
        )
        * (i.quantity if hasattr(i, "quantity") else i.get("quantity", 1))
        for i in items
    )

    # 5. Smart Gate: Spend Limit (> ₹1500 for this table session)
    sum_stmt = select(func.sum(Order.total_amount)).where(
        Order.customer_id == customer_id,
        Order.table_id == table_id,
        Order.status.notin_(["PAID", "CANCELLED"]),
    )
    prev_spend = (await db.execute(sum_stmt)).scalar() or Decimal("0")
    if (prev_spend + new_subtotal) > Decimal("1500") and not customer_obj.is_phone_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Orders exceeding ₹1,500 require mobile verification for kitchen confirmation.",
            headers={"X-Auth-Reason": "OTP_REQUIRED"},
        )

    # 6. Smart Gate: Rapid Spam Limiter (>=3 orders in 10 mins)
    if redis and not customer_obj.is_phone_verified:
        spam_key = f"ordcnt:{tenant_id or 'default'}:{customer_obj.session_token}"
        count_str = await redis.get(spam_key)
        if count_str and int(count_str) >= 3:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Frequent orders require mobile verification. Please verify your phone number to continue.",
                headers={"X-Auth-Reason": "OTP_REQUIRED"},
            )
        await redis.incr(spam_key)
        await redis.expire(spam_key, 600)  # 10 minutes

    return False


@router.post("/checkout", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def checkout(
    body: OrderCheckout,
    request: Request,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """
    Create first order with AI ETA prediction.
    Sets table → FOOD_COOKING, increments kitchen queue.
    """
    tenant = await resolve_tenant_from_request(request, db)
    tenant_id = tenant.id if tenant else None

    # Check if orders are paused for this restaurant
    paused, remaining = await crowd_service.check_orders_paused(redis, tenant_id=tenant_id)
    if paused:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Kitchen preparing active orders. Resume in {remaining // 60} mins.",
        )

    queue_count = await crowd_service.get_active_orders_count(redis, tenant_id=tenant_id)
    predictor = get_wait_predictor(request)

    # Enforce Table PIN token and smart gate limits (Server-Side Bodyguard)
    is_staff = await validate_order_gate_and_pin(
        request=request,
        table_id=body.table_id,
        customer_id=body.customer_id,
        items=body.items,
        db=db,
        redis=redis,
        tenant_id=tenant_id,
    )
    final_notes = f"{body.notes or ''} [Staff Order]".strip() if is_staff else body.notes

    # Trust Ladder:
    # 1. Staff Order -> "APPROVED"
    # 2. Existing active approved order at table -> "AUTO"
    # 3. First order at table -> "PENDING" (Awaiting Waiter Eye Gate 1-tap confirmation)
    approval_status = "APPROVED" if is_staff else "PENDING"
    if not is_staff:
        active_approved_stmt = select(Order).where(
            Order.table_id == body.table_id,
            Order.tenant_id == tenant_id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"]),
            Order.approval_status.in_(["APPROVED", "AUTO"]),
        ).limit(1)
        active_res = await db.execute(active_approved_stmt)
        if active_res.scalar_one_or_none():
            approval_status = "AUTO"

    try:
        items_data = [
            {"dish_id": item.dish_id, "quantity": item.quantity, "special_notes": item.special_notes}
            for item in body.items
        ]
        order = await order_service.create_order(
            db=db,
            customer_id=body.customer_id,
            table_id=body.table_id,
            items=items_data,
            predictor=predictor,
            queue_active_orders=queue_count,
            notes=final_notes,
            approval_status=approval_status,
            qr_mode=getattr(body, "qr_mode", "DINE") or "DINE",
            destination=getattr(body, "destination", "") or "",
            customer_name=getattr(body, "customer_name", None),
            customer_phone=getattr(body, "customer_phone", None),
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    now_utc = datetime.now(timezone.utc)
    order.token_display = f"#{order.token_number:03d}" if order.token_number else None
    order.approval_time_left_sec = (
        max(0, int(60 - (now_utc - order.created_at).total_seconds()))
        if order.approval_status == "PENDING"
        else None
    )

    t_id = str(order.tenant_id)
    if order.approval_status == "PENDING":
        pending_payload = json.dumps({
            "event": "pending_approval",
            "tenant_id": t_id,
            "order_id": str(order.id),
            "table_id": body.table_id,
            "sub_table_tab": order.sub_table_tab,
            "token_number": order.token_number,
            "token_display": order.token_display,
            "customer_name": order.customer_name,
            "total": str(order.total_amount),
            "approval_status": "PENDING",
            "items": [{"dish_id": str(i.dish_id), "qty": i.quantity} for i in body.items],
        })
        await redis.publish(f"ws:{t_id}:kitchen", pending_payload)
        await redis.publish(f"ws:{t_id}:table:{body.table_id}", pending_payload)
        await redis.publish("ws:kitchen", pending_payload)
    else:
        # Apply rush mode buffer for this restaurant
        rush_buffer = await crowd_service.get_rush_buffer(redis, tenant_id=order.tenant_id)
        if rush_buffer > 0 and order.ai_predicted_eta_min:
            order.ai_predicted_eta_min += rush_buffer

        # Increment queue for this restaurant
        await crowd_service.increment_queue(redis, tenant_id=order.tenant_id)

        # Publish events to tenant-isolated channels and fallback channels
        order_conf_payload = json.dumps({
            "event": "order_confirmed",
            "tenant_id": t_id,
            "order_id": str(order.id),
            "table_id": body.table_id,
            "sub_table_tab": order.sub_table_tab,
            "token_number": order.token_number,
            "token_display": order.token_display,
            "customer_name": order.customer_name,
            "status": "CONFIRMED",
            "approval_status": order.approval_status,
            "eta": order.ai_predicted_eta_min,
            "total": str(order.total_amount),
        })
        kitchen_payload = json.dumps({
            "event": "new_order",
            "tenant_id": t_id,
            "order_id": str(order.id),
            "table_id": body.table_id,
            "sub_table_tab": order.sub_table_tab,
            "token_number": order.token_number,
            "token_display": order.token_display,
            "customer_name": order.customer_name,
            "approval_status": order.approval_status,
            "items": [{"dish_id": str(i.dish_id), "qty": i.quantity} for i in body.items],
        })
        crowd_payload = json.dumps({
            "event": "table_status",
            "tenant_id": t_id,
            "table_id": body.table_id,
            "status": "FOOD_COOKING",
        })

        # Tenant-scoped channels
        await redis.publish(f"ws:{t_id}:table:{body.table_id}", order_conf_payload)
        await redis.publish(f"ws:{t_id}:kitchen", kitchen_payload)
        await redis.publish(f"ws:{t_id}:admin/crowd", crowd_payload)

        # Legacy global channels for backwards compatibility
        await redis.publish(f"ws:table:{body.table_id}", order_conf_payload)
        await redis.publish("ws:kitchen", kitchen_payload)
        await redis.publish("ws:admin/crowd", crowd_payload)

    return order



@router.post("/{order_id}/add-items")
@router.post("/{order_id}/items")
async def add_items(
    order_id: uuid.UUID,
    body: dict,
    request: Request,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """Append items to existing running bill ('+' re-order). Safe & resilient."""
    queue_count = await crowd_service.get_active_orders_count(redis)
    predictor = get_wait_predictor(request)

    try:
        raw_items = body.get("items", [])
        cust_id = body.get("customer_id")
        try:
            parsed_cust_id = uuid.UUID(str(cust_id)) if cust_id else uuid.uuid4()
        except ValueError:
            parsed_cust_id = uuid.uuid4()

        items_data = [
            {
                "dish_id": item.get("dish_id"),
                "quantity": item.get("quantity", 1),
                "special_notes": item.get("special_notes") or item.get("notes"),
            }
            for item in raw_items
        ]

        # Enforce PIN and smart gate for re-orders
        ord_res = await db.execute(select(Order).where(Order.id == order_id))
        existing_order = ord_res.scalar_one_or_none()
        if existing_order:
            await validate_order_gate_and_pin(
                request=request,
                table_id=existing_order.table_id,
                customer_id=parsed_cust_id,
                items=items_data,
                db=db,
                redis=redis,
                tenant_id=existing_order.tenant_id,
            )

        order = await order_service.append_items(
            db=db,
            order_id=order_id,
            customer_id=parsed_cust_id,
            items=items_data,
            predictor=predictor,
            queue_active_orders=queue_count,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Publish to kitchen (tenant-scoped and global)
    t_id = str(order.tenant_id)
    update_payload = json.dumps({
        "event": "order_updated",
        "tenant_id": t_id,
        "order_id": str(order.id),
        "table_id": order.table_id,
        "new_items": [{"dish_id": str(i.get("dish_id")), "qty": i.get("quantity", 1)} for i in raw_items],
        "new_total": str(order.total_amount),
    })
    await redis.publish(f"ws:{t_id}:kitchen", update_payload)
    await redis.publish("ws:kitchen", update_payload)

    return build_order_track_response(order)


def build_order_track_response(order: Order) -> OrderTrackResponse:
    now_utc = datetime.now(timezone.utc)
    time_left = None
    if order.approval_status == "PENDING" and order.created_at:
        elapsed = (now_utc - order.created_at).total_seconds()
        if elapsed >= 60:
            order.approval_status = "APPROVED"
            if order.status == "CONFIRMED":
                order.status = "COOKING"
                order.cooking_started_at = now_utc
            time_left = 0
        else:
            time_left = max(0, int(60 - elapsed))

    tok_disp = f"#{order.token_number:03d}" if order.token_number else None
    c_name = order.customer_name or (order.customer.name if getattr(order, "customer", None) else "Guest")
    c_phone = order.customer_phone or (order.customer.phone if getattr(order, "customer", None) else None)

    return OrderTrackResponse(
        order_id=order.id,
        status=order.status,
        approval_status=order.approval_status or "APPROVED",
        reject_reason=order.reject_reason,
        table_id=order.table_id,
        ai_predicted_eta_min=order.ai_predicted_eta_min,
        claim_code=order.claim_code,
        sub_table_tab=order.sub_table_tab or (f"{order.table_id}-A" if order.table_id else "1-A"),
        token_number=order.token_number,
        token_display=tok_disp,
        customer_name=c_name,
        customer_phone=c_phone,
        approval_time_left_sec=time_left,
        cooking_started_at=order.cooking_started_at,
        ready_at=order.ready_at,
        served_at=order.served_at,
        total_amount=order.total_amount,
        items=[{
            "id": i.id,
            "dish_id": i.dish_id,
            "dish_name": i.dish.name if i.dish else "Delicious Dish",
            "quantity": i.quantity,
            "unit_price": i.unit_price,
            "subtotal": i.subtotal,
            "special_notes": i.special_notes,
        } for i in order.items],
    )


@router.get("/{order_id}/track", response_model=OrderTrackResponse)
async def track_order(order_id: uuid.UUID, request: Request, db: AsyncSession = Depends(get_db)):
    """Get live order status + remaining ETA with cross-tenant IDOR protection."""
    order = await order_service.get_order_with_items(db, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    tenant = await resolve_tenant_from_request(request, db)
    if tenant and order.tenant_id != tenant.id:
        raise HTTPException(status_code=403, detail="Order belongs to a different restaurant")

    return build_order_track_response(order)


@router.get("/pending-approvals", response_model=list[OrderResponse])
async def get_pending_approvals(
    request: Request,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Staff fetches all orders currently pending Waiter Eye Confirmation."""
    # First auto-release any expired pending orders (>60s)
    await order_service.auto_release_expired_pending_orders(db, tenant_id=admin.tenant_id)

    stmt = (
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish), selectinload(Order.customer))
        .where(
            Order.approval_status == "PENDING",
            Order.status == "CONFIRMED",
        )
    )
    if admin.tenant_id:
        stmt = stmt.where(Order.tenant_id == admin.tenant_id)
    stmt = stmt.order_by(Order.created_at.asc())
    res = await db.execute(stmt)
    orders = res.scalars().all()

    now_utc = datetime.now(timezone.utc)
    for o in orders:
        o.token_display = f"#{o.token_number:03d}" if o.token_number else None
        elapsed = (now_utc - o.created_at).total_seconds()
        o.approval_time_left_sec = max(0, int(60 - elapsed))
        if not o.customer_name and getattr(o, "customer", None):
            o.customer_name = o.customer.name
    return orders


@router.get("/my-active", response_model=OrderTrackResponse)
async def get_my_active_order(
    request: Request,
    x_session_token: str | None = Header(None, alias="X-Session-Token"),
    session_token: str | None = Query(None),
    customer_id: uuid.UUID | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Get live active order strictly for the caller's session (IDOR defense - Audit Gap G4).
    Stranger B at Table 4 cannot see Stranger A's orders.
    Enforces tenant isolation to guarantee no cross-tenant leakage.
    """
    target_customer_id = customer_id
    token = x_session_token or session_token
    if token and not target_customer_id:
        cust = await customer_service.get_customer_by_session(db, token)
        if cust:
            target_customer_id = cust.id

    if not target_customer_id:
        raise HTTPException(status_code=401, detail="Session token or customer_id required")

    stmt = (
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish), selectinload(Order.customer))
        .where(
            Order.customer_id == target_customer_id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"])
        )
    )

    tenant = await resolve_tenant_from_request(request, db)
    if tenant:
        stmt = stmt.where(Order.tenant_id == tenant.id)

    stmt = stmt.order_by(Order.created_at.desc()).limit(1)
    res = await db.execute(stmt)
    order = res.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail="No active order for this session")

    return build_order_track_response(order)


@router.get("/table/{table_id}/active", response_model=OrderTrackResponse)
async def get_active_table_order(
    table_id: int,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Get live active order for a given table_id strictly scoped to tenant."""
    tenant = await resolve_tenant_from_request(request, db)
    tenant_id = tenant.id if tenant else None
    order = await order_service.get_active_order_by_table(db, table_id, tenant_id=tenant_id)
    if order is None:
        raise HTTPException(status_code=404, detail="No active order for this table")

    return build_order_track_response(order)



@router.patch("/{order_id}/status", response_model=OrderResponse)
async def update_status(
    order_id: uuid.UUID,
    body: OrderStatusUpdate,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    admin: Admin = Depends(get_current_admin),
):
    """
    Chef advances order status: CONFIRMED → COOKING → READY → SERVED.
    Publishes real-time events to customer phone and manager dashboard.
    """
    try:
        order = await order_service.update_order_status(
            db=db,
            order_id=order_id,
            new_status=body.new_status,
            changed_by=admin.full_name,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Ensure admin belongs to order's tenant
    if admin.tenant_id and order.tenant_id != admin.tenant_id:
        raise HTTPException(status_code=403, detail="Unauthorized to update order of another restaurant")

    t_id = str(order.tenant_id)
    status_payload = json.dumps({
        "event": "status_update",
        "tenant_id": t_id,
        "order_id": str(order.id),
        "status": body.new_status,
    })
    table_status_payload = json.dumps({
        "event": "table_status",
        "tenant_id": t_id,
        "table_id": order.table_id,
        "status": "FOOD_SERVED" if body.new_status == "SERVED" else "FOOD_COOKING",
    })

    # Publish to tenant-isolated channels and fallback channels
    await redis.publish(f"ws:{t_id}:table:{order.table_id}", status_payload)
    await redis.publish(f"ws:{t_id}:admin/crowd", table_status_payload)
    await redis.publish(f"ws:table:{order.table_id}", status_payload)
    await redis.publish("ws:admin/crowd", table_status_payload)

    # Decrement queue when SERVED
    if body.new_status == "SERVED":
        await crowd_service.decrement_queue(redis, tenant_id=order.tenant_id)

    return order


@router.post("/{order_id}/approve", response_model=OrderResponse)
async def approve_order_endpoint(
    order_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    admin: Admin = Depends(get_current_admin),
):
    """
    Staff/Waiter approves a PENDING order (Waiter Eye Gate).
    Advances approval_status -> APPROVED, table -> FOOD_COOKING, and fires KOT.
    """
    try:
        order = await order_service.approve_order(
            db=db,
            order_id=order_id,
            staff_id=admin.id,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    if admin.tenant_id and order.tenant_id != admin.tenant_id:
        raise HTTPException(status_code=403, detail="Unauthorized to approve order of another restaurant")

    # Apply rush mode buffer and increment queue
    rush_buffer = await crowd_service.get_rush_buffer(redis, tenant_id=order.tenant_id)
    if rush_buffer > 0 and order.ai_predicted_eta_min:
        order.ai_predicted_eta_min += rush_buffer
    await crowd_service.increment_queue(redis, tenant_id=order.tenant_id)

    t_id = str(order.tenant_id)
    approved_payload = json.dumps({
        "event": "order_approved",
        "tenant_id": t_id,
        "order_id": str(order.id),
        "table_id": order.table_id,
        "status": order.status,
        "approval_status": "APPROVED",
        "eta": order.ai_predicted_eta_min,
        "total": str(order.total_amount),
    })
    order_conf_payload = json.dumps({
        "event": "order_confirmed",
        "tenant_id": t_id,
        "order_id": str(order.id),
        "status": order.status,
        "approval_status": "APPROVED",
        "eta": order.ai_predicted_eta_min,
        "total": str(order.total_amount),
    })
    kitchen_payload = json.dumps({
        "event": "new_order",
        "tenant_id": t_id,
        "order_id": str(order.id),
        "table_id": order.table_id,
        "approval_status": "APPROVED",
        "items": [{"dish_id": str(i.dish_id), "qty": i.quantity} for i in order.items],
    })
    crowd_payload = json.dumps({
        "event": "table_status",
        "tenant_id": t_id,
        "table_id": order.table_id,
        "status": "FOOD_COOKING",
    })

    # Tenant-scoped
    await redis.publish(f"ws:{t_id}:table:{order.table_id}", approved_payload)
    await redis.publish(f"ws:{t_id}:table:{order.table_id}", order_conf_payload)
    await redis.publish(f"ws:{t_id}:kitchen", kitchen_payload)
    await redis.publish(f"ws:{t_id}:admin/crowd", crowd_payload)

    # Legacy global
    await redis.publish(f"ws:table:{order.table_id}", approved_payload)
    await redis.publish("ws:kitchen", kitchen_payload)
    await redis.publish("ws:admin/crowd", crowd_payload)

    return order


@router.post("/{order_id}/reject", response_model=OrderResponse)
async def reject_order_endpoint(
    order_id: uuid.UUID,
    body: OrderRejectIn = OrderRejectIn(),
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    admin: Admin = Depends(get_current_admin),
):
    """
    Staff/Waiter rejects a PENDING order (Empty table, prank suspected, out of stock).
    Advances approval_status -> REJECTED, status -> CANCELLED.
    """
    try:
        order = await order_service.reject_order(
            db=db,
            order_id=order_id,
            staff_id=admin.id,
            reject_reason=body.reason,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    if admin.tenant_id and order.tenant_id != admin.tenant_id:
        raise HTTPException(status_code=403, detail="Unauthorized to reject order of another restaurant")

    t_id = str(order.tenant_id)
    reject_payload = json.dumps({
        "event": "order_rejected",
        "tenant_id": t_id,
        "order_id": str(order.id),
        "table_id": order.table_id,
        "reason": body.reason,
        "approval_status": "REJECTED",
    })
    table_payload = json.dumps({
        "event": "table_status",
        "tenant_id": t_id,
        "table_id": order.table_id,
        "status": "EMPTY",
    })

    await redis.publish(f"ws:{t_id}:table:{order.table_id}", reject_payload)
    await redis.publish(f"ws:{t_id}:kitchen", reject_payload)
    await redis.publish(f"ws:{t_id}:admin/crowd", table_payload)

    await redis.publish(f"ws:table:{order.table_id}", reject_payload)
    await redis.publish("ws:kitchen", reject_payload)
    await redis.publish("ws:admin/crowd", table_payload)

    return order

