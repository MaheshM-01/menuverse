"""
KOT & Kitchen Display System REST API Endpoints.
Provides Station Management, KOT Tickets, Chef Gestures, and 86 List Availability.
Following Agentic Awesome Skills (AAS) Phase 2 API platform standards.
"""

import uuid
from typing import Any, List, Optional
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_

from app.db.session import async_session_factory
from app.db.kot_models import KitchenStation, KOTTicket, OrderAuditLog
from app.db.models import Dish, Order
from app.schemas.kot_schema import (
    KitchenStationCreate,
    KitchenStationUpdate,
    KitchenStationResponse,
    KOTTicketResponse,
    KOTActionRequest,
    AvailabilityToggleRequest,
    AvailabilityResponse,
    OrderModificationRequest,
)
from app.services.kot_engine import kot_engine, DebounceError
from app.api.websockets import ws_manager
from app.core.redis_client import get_redis_client

router = APIRouter(prefix="/kot", tags=["Kitchen Order Ticket (KOT)"])


async def get_db():
    async with async_session_factory() as session:
        yield session


# ---------------------------------------------------------------------------
# 1. Station Management Endpoints
# ---------------------------------------------------------------------------
@router.get("/stations", response_model=list[KitchenStationResponse])
async def list_stations(
    tenant_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """List all kitchen stations for a tenant."""
    stmt = select(KitchenStation).where(KitchenStation.tenant_id == tenant_id).order_by(KitchenStation.display_order)
    res = await db.execute(stmt)
    return list(res.scalars().all())


@router.post("/stations", response_model=KitchenStationResponse, status_code=status.HTTP_201_CREATED)
async def create_station(
    payload: KitchenStationCreate,
    tenant_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """Create a new kitchen station."""
    station = KitchenStation(
        tenant_id=tenant_id,
        name=payload.name,
        station_type=payload.station_type,
        capacity=payload.capacity,
        is_active=payload.is_active,
        display_order=payload.display_order,
        categories=payload.categories,
        language_code=payload.language_code,
        printer_ip=payload.printer_ip,
        printer_port=payload.printer_port,
    )
    db.add(station)
    await db.commit()
    await db.refresh(station)
    return station


@router.patch("/stations/{station_id}", response_model=KitchenStationResponse)
async def update_station(
    station_id: uuid.UUID,
    payload: KitchenStationUpdate,
    tenant_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """Update kitchen station configuration."""
    stmt = select(KitchenStation).where(and_(KitchenStation.id == station_id, KitchenStation.tenant_id == tenant_id))
    res = await db.execute(stmt)
    station = res.scalar_one_or_none()
    if not station:
        raise HTTPException(status_code=404, detail="Station not found")

    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(station, field, value)

    await db.commit()
    await db.refresh(station)
    return station


# ---------------------------------------------------------------------------
# 2. KOT Ticket & Chef Gesture Endpoints
# ---------------------------------------------------------------------------
@router.get("/tickets", response_model=list[KOTTicketResponse])
async def list_station_tickets(
    station_id: uuid.UUID = Query(...),
    tenant_id: uuid.UUID = Query(...),
    status_filter: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Fetch live tickets for a specific station view."""
    stmt = select(KOTTicket).where(
        and_(KOTTicket.station_id == station_id, KOTTicket.tenant_id == tenant_id)
    )
    if status_filter:
        stmt = stmt.where(KOTTicket.status == status_filter)
    else:
        stmt = stmt.where(KOTTicket.status.in_(["PENDING", "IN_PROGRESS", "READY"]))

    stmt = stmt.order_by(KOTTicket.priority_score.desc(), KOTTicket.created_at.asc())
    res = await db.execute(stmt)
    return list(res.scalars().all())


@router.post("/tickets/{ticket_id}/start")
async def start_ticket_item(
    ticket_id: uuid.UUID,
    payload: KOTActionRequest,
    db: AsyncSession = Depends(get_db),
):
    """Chef taps item: marks IN_PROGRESS (debounced by 500ms)."""
    redis = await get_redis_client()
    try:
        ticket = await kot_engine.start_item(
            db=db,
            ticket_id=ticket_id,
            item_index=payload.item_index or 0,
            chef_id=payload.chef_id,
            redis_client=redis,
        )
        # WebSocket broadcast
        room = f"ws:kds:station:{ticket.station_id}"
        await ws_manager.publish_event(
            tenant_id=str(ticket.tenant_id),
            room_name=room,
            event_type="TICKET_UPDATE",
            data={"ticket_id": str(ticket.id), "status": ticket.status, "action": "ITEM_STARTED"},
        )
        return {"status": "success", "ticket_status": ticket.status}
    except DebounceError as e:
        raise HTTPException(status_code=429, detail=str(e))


@router.post("/tickets/{ticket_id}/ready")
async def ready_ticket_item(
    ticket_id: uuid.UUID,
    payload: KOTActionRequest,
    db: AsyncSession = Depends(get_db),
):
    """Chef taps item again: marks READY, validates ground truth."""
    redis = await get_redis_client()
    res = await kot_engine.complete_item(
        db=db,
        ticket_id=ticket_id,
        item_index=payload.item_index or 0,
        chef_id=payload.chef_id,
        redis_client=redis,
    )
    ticket = res["ticket"]
    # WebSocket broadcast to station and waiter
    room = f"ws:kds:station:{ticket.station_id}"
    await ws_manager.publish_event(
        tenant_id=str(ticket.tenant_id),
        room_name=room,
        event_type="TICKET_UPDATE",
        data={
            "ticket_id": str(ticket.id),
            "status": ticket.status,
            "action": "ITEM_READY",
            "ground_truth": res["ground_truth_flag"],
        },
    )
    return {"status": "success", "ticket_status": ticket.status, "ground_truth": res["ground_truth_flag"]}


@router.post("/tickets/{ticket_id}/bump")
async def bump_ticket(
    ticket_id: uuid.UUID,
    payload: KOTActionRequest,
    db: AsyncSession = Depends(get_db),
):
    """Chef swipes ticket: BUMPED, clears from screen."""
    redis = await get_redis_client()
    ticket = await kot_engine.bump_ticket(
        db=db,
        ticket_id=ticket_id,
        bumped_by=payload.chef_id,
        redis_client=redis,
    )
    room = f"ws:kds:station:{ticket.station_id}"
    await ws_manager.publish_event(
        tenant_id=str(ticket.tenant_id),
        room_name=room,
        event_type="TICKET_BUMP",
        data={"ticket_id": str(ticket.id)},
    )
    return {"status": "success", "message": "Ticket bumped"}


# ---------------------------------------------------------------------------
# 3. 86 List (Real-Time Availability) Endpoints
# ---------------------------------------------------------------------------
@router.get("/86-list", response_model=list[AvailabilityResponse])
async def get_86_list(
    tenant_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """Get all dishes currently marked unavailable (86'd)."""
    stmt = select(Dish).where(and_(Dish.tenant_id == tenant_id, Dish.is_available == False))
    res = await db.execute(stmt)
    dishes = list(res.scalars().all())
    return [
        AvailabilityResponse(
            dish_id=d.id,
            name=d.name,
            is_available=d.is_available,
            last_86_reason=d.last_86_reason,
            last_86_at=d.last_86_at,
        )
        for d in dishes
    ]


@router.post("/86-list", response_model=AvailabilityResponse)
async def toggle_dish_availability(
    payload: AvailabilityToggleRequest,
    tenant_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """Chef marks dish available or unavailable (86 List toggle)."""
    from datetime import datetime, timezone

    stmt = select(Dish).where(and_(Dish.id == payload.dish_id, Dish.tenant_id == tenant_id))
    res = await db.execute(stmt)
    dish = res.scalar_one_or_none()
    if not dish:
        raise HTTPException(status_code=404, detail="Dish not found")

    dish.is_available = payload.is_available
    if not payload.is_available:
        dish.last_86_reason = payload.reason or "Chef marked unavailable"
        dish.last_86_at = datetime.now(timezone.utc)
    if payload.auto_86_threshold is not None:
        dish.auto_86_threshold = payload.auto_86_threshold

    await db.commit()
    await db.refresh(dish)

    # Sync to Redis hash cache
    redis = await get_redis_client()
    try:
        await redis.hset(f"menu:{tenant_id}:availability", str(dish.id), "1" if dish.is_available else "0")
    except Exception:
        pass

    # Broadcast ALERT_86 to all terminals
    await ws_manager.broadcast_room(
        f"ws:kds:manager:{tenant_id}",
        {
            "type": "ALERT_86",
            "dish_id": str(dish.id),
            "dish_name": dish.name,
            "is_available": dish.is_available,
            "reason": dish.last_86_reason,
        },
    )

    return AvailabilityResponse(
        dish_id=dish.id,
        name=dish.name,
        is_available=dish.is_available,
        last_86_reason=dish.last_86_reason,
        last_86_at=dish.last_86_at,
    )

# ---------------------------------------------------------------------------
# 4. Order Modification Endpoint (Gap Fix #5)
# ---------------------------------------------------------------------------
@router.patch("/orders/{order_id}/modify")
async def modify_order(
    order_id: uuid.UUID,
    payload: OrderModificationRequest,
    tenant_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """
    Waiter modifies order (add/remove items, update version, broadcast v2 MOD badge).
    """
    redis = await get_redis_client()
    try:
        added_dicts = [item.model_dump() for item in payload.added_items]
        # Group removals
        removed_dict: dict[uuid.UUID, list[int]] = {}
        # Fetch active tickets for this order to map indices
        t_stmt = select(KOTTicket).where(
            and_(KOTTicket.order_id == order_id, KOTTicket.tenant_id == tenant_id)
        )
        t_res = await db.execute(t_stmt)
        tickets = list(t_res.scalars().all())

        if tickets and payload.removed_item_indices:
            # Map index to first ticket for simplicity
            removed_dict[tickets[0].id] = payload.removed_item_indices

        updated_tickets = await kot_engine.modify_order(
            db=db,
            order_id=order_id,
            tenant_id=tenant_id,
            added_items=added_dicts,
            removed_indices_by_ticket=removed_dict,
            reason=payload.reason,
            redis_client=redis,
        )

        # WebSocket broadcast to station rooms
        for ticket in updated_tickets:
            room = f"ws:kds:station:{ticket.station_id}"
            await ws_manager.publish_event(
                tenant_id=str(tenant_id),
                room_name=room,
                event_type="TICKET_MODIFIED",
                data={"ticket_id": str(ticket.id), "version": ticket.version, "reason": payload.reason},
            )

        return {
            "status": "success",
            "message": "Order modified successfully",
            "active_tickets_count": len(updated_tickets),
        }
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

# ---------------------------------------------------------------------------
# 5. Printer Health & Test Print Endpoints
# ---------------------------------------------------------------------------
@router.get("/printers")
async def list_printers(
    tenant_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """List all station printers and check live TCP health."""
    from app.services.print_service import kot_printer_service

    stmt = select(KitchenStation).where(KitchenStation.tenant_id == tenant_id)
    res = await db.execute(stmt)
    stations = list(res.scalars().all())

    results = []
    for s in stations:
        is_online = False
        if s.printer_ip:
            is_online = await kot_printer_service.ping_printer(s.printer_ip, s.printer_port or 9100)
        results.append({
            "station_id": str(s.id),
            "station_name": s.name,
            "printer_ip": s.printer_ip,
            "printer_port": s.printer_port or 9100,
            "status": "online" if is_online else "offline" if s.printer_ip else "not_configured",
        })
    return results


@router.post("/printers/test")
async def test_print(
    ip: str = Query(...),
    port: int = Query(9100),
):
    """Send test print packet to thermal printer."""
    from app.services.print_service import kot_printer_service

    dummy_ticket = {
        "table_number": "TEST-01",
        "ticket_number": 999,
        "station_name": "TEST PRINT",
        "server_name": "Antigravity Engineer",
        "time_str": "Test Mode",
        "items": [
            {"name": "Neuralz 4D MenuKit KOT Test", "qty": 1},
            {"name": "Printer Communication Verified", "qty": 1},
        ],
    }
    result = await kot_printer_service.print_ticket(dummy_ticket, primary_ip=ip, primary_port=port)
    return result

# ---------------------------------------------------------------------------
# 6. Smart Alert & Table Turn Endpoints (Gap Fix #6)
# ---------------------------------------------------------------------------
@router.get("/alerts")
async def get_active_alerts(
    tenant_id: uuid.UUID = Query(...),
):
    """Get live prioritized alerts for tenant."""
    from app.services.alert_engine import alert_engine
    return alert_engine.get_active_alerts(str(tenant_id))


@router.post("/alerts/{alert_id}/dismiss")
async def dismiss_alert(
    alert_id: str,
):
    """Dismiss/acknowledge an active alert."""
    from app.services.alert_engine import alert_engine
    success = alert_engine.dismiss_alert(alert_id)
    return {"status": "dismissed" if success else "not_found"}


@router.get("/table-sessions/active")
async def get_active_table_sessions(
    tenant_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """Get live table dining turn metrics."""
    from app.services.table_turn_service import table_turn_service
    sessions = await table_turn_service.get_active_sessions(db, tenant_id)
    now = datetime.now(timezone.utc)
    return [
        {
            "id": str(s.id),
            "table_id": s.table_id,
            "seated_at": s.seated_at.isoformat(),
            "elapsed_minutes": int((now - s.seated_at).total_seconds() / 60),
            "first_order_at": s.first_order_at.isoformat() if s.first_order_at else None,
            "pax_count": s.pax_count,
        }
        for s in sessions
    ]

# ---------------------------------------------------------------------------
# 7. Analytics & Reporting Endpoints (Phase 7 - Release 1 Milestone)
# ---------------------------------------------------------------------------
@router.get("/stats/stations")
async def get_station_throughput_stats(
    tenant_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """Fetch station throughput and prep times from analytics views."""
    from app.services.kot_analytics_service import kot_analytics_service
    return await kot_analytics_service.get_station_throughput(db, tenant_id)


@router.get("/stats/ml-accuracy")
async def get_ml_ground_truth_stats(
    tenant_id: uuid.UUID = Query(...),
    db: AsyncSession = Depends(get_db),
):
    """Fetch ground truth validation and ML prediction MAE."""
    from app.services.kot_analytics_service import kot_analytics_service
    return await kot_analytics_service.get_ml_ground_truth_quality(db, tenant_id)


# ---------------------------------------------------------------------------
# 8. ML Prep Time Predictor Endpoints (Phase 9 - Release 2 Milestone)
# ---------------------------------------------------------------------------
class MLPredictRequest(BaseModel):
    dish_id: str
    category: str = "other"
    base_prep_time: float = 12.0
    quantity: int = 1
    customizations: Optional[List[str]] = None
    station_queue_depth: int = 0
    station_items_in_progress: int = 0
    kitchen_active_orders: int = 1
    source: str = "dine_in"
    active_chefs: int = 3
    rolling_delay_ratio: float = 1.0


@router.post("/ml/predict")
async def predict_dish_prep_time(payload: MLPredictRequest):
    """
    3-Stage Machine Learning Prep Time Inference.
    Supports Stage 1 (Heuristic), Stage 2 (Shadow Mode), and Stage 3 (ONNX Runtime).
    """
    from app.ml.onnx_predictor import kot_ml_predictor
    return kot_ml_predictor.predict(
        dish_id=payload.dish_id,
        category=payload.category,
        base_prep_time=payload.base_prep_time,
        quantity=payload.quantity,
        customizations=payload.customizations,
        station_queue_depth=payload.station_queue_depth,
        station_items_in_progress=payload.station_items_in_progress,
        kitchen_active_orders=payload.kitchen_active_orders,
        source=payload.source,
        active_chefs=payload.active_chefs,
        rolling_delay_ratio=payload.rolling_delay_ratio,
    )


@router.get("/ml/status")
async def get_ml_predictor_status():
    """Returns ML predictor lifecycle stage, telemetry, and drift metrics."""
    from app.ml.onnx_predictor import kot_ml_predictor
    return kot_ml_predictor.get_status()
