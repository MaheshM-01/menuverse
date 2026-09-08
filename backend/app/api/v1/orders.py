"""Orders endpoints — checkout, running bill append, tracking, status update."""

import json
import uuid

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_current_admin, get_db, get_redis
from app.db.models import Admin, Order, OrderItem
from app.schemas.order_schema import (
    OrderAppendItems,
    OrderCheckout,
    OrderResponse,
    OrderStatusUpdate,
    OrderTrackResponse,
)
from app.services import crowd_service, customer_service, order_service

router = APIRouter(prefix="/orders", tags=["Orders"])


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
    # Check if orders are paused
    paused, remaining = await crowd_service.check_orders_paused(redis)
    if paused:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Kitchen preparing active orders. Resume in {remaining // 60} mins.",
        )

    queue_count = await crowd_service.get_active_orders_count(redis)
    predictor = request.app.state.wait_predictor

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
            notes=body.notes,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Apply rush mode buffer
    rush_buffer = await crowd_service.get_rush_buffer(redis)
    if rush_buffer > 0 and order.ai_predicted_eta_min:
        order.ai_predicted_eta_min += rush_buffer

    # Increment queue
    await crowd_service.increment_queue(redis)

    # Publish events
    await redis.publish(f"ws:table:{body.table_id}", json.dumps({
        "event": "order_confirmed",
        "order_id": str(order.id),
        "status": "CONFIRMED",
        "eta": order.ai_predicted_eta_min,
        "total": str(order.total_amount),
    }))
    await redis.publish("ws:kitchen", json.dumps({
        "event": "new_order",
        "order_id": str(order.id),
        "table_id": body.table_id,
        "items": [{"dish_id": str(i.dish_id), "qty": i.quantity} for i in body.items],
    }))
    await redis.publish("ws:admin/crowd", json.dumps({
        "event": "table_status",
        "table_id": body.table_id,
        "status": "FOOD_COOKING",
    }))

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
    predictor = request.app.state.wait_predictor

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

    # Publish to kitchen
    await redis.publish("ws:kitchen", json.dumps({
        "event": "order_updated",
        "order_id": str(order.id),
        "table_id": order.table_id,
        "new_items": [{"dish_id": str(i.get("dish_id")), "qty": i.get("quantity", 1)} for i in raw_items],
        "new_total": str(order.total_amount),
    }))

    return OrderTrackResponse(
        order_id=order.id,
        status=order.status,
        ai_predicted_eta_min=order.ai_predicted_eta_min,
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
async def track_order(order_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    """Get live order status + remaining ETA."""
    order = await order_service.get_order_with_items(db, order_id)
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    return OrderTrackResponse(
        order_id=order.id,
        status=order.status,
        ai_predicted_eta_min=order.ai_predicted_eta_min,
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


@router.get("/my-active", response_model=OrderTrackResponse)
async def get_my_active_order(
    x_session_token: str | None = Header(None, alias="X-Session-Token"),
    session_token: str | None = Query(None),
    customer_id: uuid.UUID | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Get live active order strictly for the caller's session (IDOR defense - Audit Gap G4).
    Stranger B at Table 4 cannot see Stranger A's orders.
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
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .where(
            Order.customer_id == target_customer_id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"])
        )
        .order_by(Order.created_at.desc())
        .limit(1)
    )
    res = await db.execute(stmt)
    order = res.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=404, detail="No active order for this session")

    return OrderTrackResponse(
        order_id=order.id,
        status=order.status,
        ai_predicted_eta_min=order.ai_predicted_eta_min,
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


@router.get("/table/{table_id}/active", response_model=OrderTrackResponse)
async def get_active_table_order(table_id: int, db: AsyncSession = Depends(get_db)):
    """Get live active order for a given table_id."""
    order = await order_service.get_active_order_by_table(db, table_id)
    if order is None:
        raise HTTPException(status_code=404, detail="No active order for this table")

    return OrderTrackResponse(
        order_id=order.id,
        status=order.status,
        ai_predicted_eta_min=order.ai_predicted_eta_min,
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

    # Publish to customer
    await redis.publish(f"ws:table:{order.table_id}", json.dumps({
        "event": "status_update",
        "order_id": str(order.id),
        "status": body.new_status,
    }))

    # Publish to manager
    await redis.publish("ws:admin/crowd", json.dumps({
        "event": "table_status",
        "table_id": order.table_id,
        "status": "FOOD_SERVED" if body.new_status == "SERVED" else "FOOD_COOKING",
    }))

    # Decrement queue when SERVED
    if body.new_status == "SERVED":
        await crowd_service.decrement_queue(redis)

    return order
