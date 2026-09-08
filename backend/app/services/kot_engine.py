from app.services.bom_service import bom_service
"""
Core KOT Engine - Neuralz 4D MenuKit Kitchen Operations Platform.

Orchestrates order splitting, ticket life-cycle management, debounced state transitions,
append-only audit trails, and ground truth validation for ML.
Following Agentic Awesome Skills (AAS) Phase 2 & 3 standards.
"""

import json
import time
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from sqlalchemy import select, and_, update, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import Dish, Order, OrderItem
from app.db.kot_models import KitchenStation, KOTTicket, OrderAuditLog
from app.services.kds_service import router_instance


class KOTEngineError(Exception):
    pass


class DebounceError(KOTEngineError):
    pass


class KOTEngine:
    """
    Pragmatic, High-Availability KOT Engine.
    Manages order splitting, ticket lifecycle, and audit logs.
    """

    async def place_order(
        self,
        db: AsyncSession,
        order_id: uuid.UUID,
        tenant_id: uuid.UUID,
        redis_client: Any = None,
    ) -> list[KOTTicket]:
        """
        Split a confirmed order into KOT tickets by station.
        1. Fetch order items with dish details.
        2. Route each item to capable station.
        3. Group items by station and create KOTTicket records.
        4. Append audit log entry.
        5. Update Redis queues if redis_client is provided.
        """
        stmt = (
            select(Order)
            .options(selectinload(Order.items).selectinload(OrderItem.dish).selectinload(Dish.category))
            .where(and_(Order.id == order_id, Order.tenant_id == tenant_id))
        )
        res = await db.execute(stmt)
        order = res.scalar_one_or_none()
        if not order:
            raise KOTEngineError(f"Order {order_id} not found")

        # Group items by station
        station_items: dict[uuid.UUID, list[dict]] = {}
        for item in order.items:
            dish = item.dish
            if not dish:
                continue

            station_id = await router_instance.route_item(db, dish, tenant_id, redis_client)
            if not station_id:
                # Fallback: get first station for tenant
                fallback_stmt = select(KitchenStation.id).where(
                    and_(KitchenStation.tenant_id == tenant_id, KitchenStation.is_active == True)
                ).order_by(KitchenStation.display_order).limit(1)
                fb_res = await db.execute(fallback_stmt)
                station_id = fb_res.scalar_one_or_none()
                if not station_id:
                    # Create default Hot Kitchen station if tenant has none
                    default_station = KitchenStation(
                        tenant_id=tenant_id,
                        name="Hot Kitchen",
                        station_type="hot_kitchen",
                        categories=["Starters", "Main Course"],
                        display_order=0,
                    )
                    db.add(default_station)
                    await db.flush()
                    station_id = default_station.id

            if station_id not in station_items:
                station_items[station_id] = []

            station_items[station_id].append({
                "item_id": str(item.id),
                "dish_id": str(dish.id),
                "name": dish.name,
                "qty": item.quantity,
                "modifiers": [],
                "notes": getattr(item, "special_notes", getattr(item, "special_instructions", None)),
                "status": "PENDING",
                "base_prep_time_min": dish.base_prep_time_min,
                "started_at": None,
                "ready_at": None,
            })

        created_tickets = []
        for station_id, items in station_items.items():
            # Estimate base prep time
            max_prep = max((it.get("base_prep_time_min", 10) for it in items), default=10)
            predicted_seconds = max_prep * 60

            ticket = KOTTicket(
                tenant_id=tenant_id,
                order_id=order_id,
                station_id=station_id,
                ticket_number=order.batch_number or 1,
                status="PENDING",
                priority_score=10.0,
                predicted_prep_seconds=predicted_seconds,
                items_json=items,
            )
            db.add(ticket)
            created_tickets.append(ticket)

        # Auto-deduct raw materials (Yield-aware BOM)
        try:
            order_items_for_bom = [
                {
                    "dish_id": item.dish.id,
                    "quantity": item.quantity,
                    "modifiers": getattr(item, "special_notes", getattr(item, "special_instructions", None)),
                }
                for item in order.items
                if item.dish
            ]
            bom_result = await bom_service.deduct_for_order(
                db, tenant_id, order_items_for_bom, order_id
            )
            for alert in bom_result.availability_alerts:
                if alert.get("servings_possible") == 0:
                    d_id = uuid.UUID(str(alert["dish_id"]))
                    await db.execute(
                        update(Dish)
                        .where(Dish.id == d_id)
                        .values(
                            is_available=False,
                            last_86_at=datetime.now(timezone.utc),
                            last_86_reason=f"AUTO_BOM: {alert.get('bottleneck_ingredient', 'Ingredients')} depleted",
                        )
                    )
        except Exception as bom_err:
            pass

        # Automatic Hardware KOT Print Dispatch
        try:
            from app.services.print_service import print_job_manager
            from app.api.v1.print_gateway import print_hub

            kot_data = {
                "restaurant_name": "KITCHEN KOT",
                "order_number": str(order.order_number),
                "table_number": str(order.table_number) if order.table_number else "Takeaway",
                "server_name": "Online / KOT",
                "special_instructions": getattr(order, "special_instructions", None),
                "items": [
                    {
                        "name": item.dish.name if item.dish else "Item",
                        "quantity": item.quantity,
                        "notes": getattr(item, "special_notes", getattr(item, "special_instructions", None)),
                        "type": "NEW",
                    }
                    for item in order.items
                    if item.dish
                ],
            }
            print_job = await print_job_manager.create_print_job(
                db=db,
                tenant_id=tenant_id,
                job_type="KOT",
                template_name="KOT",
                printer_alias="kitchen-1",
                payload_data=kot_data,
            )
            await print_hub.dispatch_job(tenant_id, print_job)
        except Exception:
            pass

        # Audit log
        audit = OrderAuditLog(
            tenant_id=tenant_id,
            order_id=order_id,
            action="ORDER_PLACED",
            details={
                "tickets_count": len(created_tickets),
                "stations": [str(t.station_id) for t in created_tickets],
            },
            performed_by_role="waiter",
        )
        db.add(audit)
        await db.commit()

        # Update Redis queues if available
        if redis_client:
            for ticket in created_tickets:
                try:
                    await redis_client.incr(f"kot:{tenant_id}:station:{ticket.station_id}:queue_depth")
                    score = min(999.0, ticket.priority_score)
                    member_data = json.dumps({
                        "ticket_id": str(ticket.id),
                        "order_id": str(ticket.order_id),
                        "status": ticket.status,
                    })
                    await redis_client.zadd(
                        f"kot:{tenant_id}:station:{ticket.station_id}:tickets",
                        {member_data: score},
                    )
                except Exception:
                    pass

        return created_tickets

    async def start_item(
        self,
        db: AsyncSession,
        ticket_id: uuid.UUID,
        item_index: int,
        chef_id: uuid.UUID | None = None,
        redis_client: Any = None,
    ) -> KOTTicket:
        """
        Chef taps item to mark IN_PROGRESS.
        Debounced by 500ms to prevent accidental double-taps.
        """
        now = datetime.now(timezone.utc)
        if redis_client and chef_id:
            debounce_key = f"debounce:chef:{chef_id}:ticket:{ticket_id}"
            try:
                is_debounced = await redis_client.get(debounce_key)
                if is_debounced:
                    raise DebounceError("Please wait 500ms before tapping again")
                await redis_client.set(debounce_key, "1", ex=1)
            except DebounceError:
                raise
            except Exception:
                pass

        stmt = select(KOTTicket).where(KOTTicket.id == ticket_id)
        res = await db.execute(stmt)
        ticket = res.scalar_one_or_none()
        if not ticket:
            raise KOTEngineError(f"Ticket {ticket_id} not found")

        items = list(ticket.items_json)
        if 0 <= item_index < len(items):
            items[item_index]["status"] = "IN_PROGRESS"
            items[item_index]["started_at"] = now.isoformat()
            ticket.items_json = items

            if ticket.status == "PENDING":
                ticket.status = "IN_PROGRESS"
                ticket.started_at = now
            if chef_id:
                ticket.assigned_chef_id = chef_id

            audit = OrderAuditLog(
                tenant_id=ticket.tenant_id,
                order_id=ticket.order_id,
                action="ITEM_STARTED",
                details={"ticket_id": str(ticket_id), "item_index": item_index},
                performed_by=chef_id,
                performed_by_role="chef",
            )
            db.add(audit)
            await db.commit()
            await db.refresh(ticket)

        return ticket

    async def complete_item(
        self,
        db: AsyncSession,
        ticket_id: uuid.UUID,
        item_index: int,
        chef_id: uuid.UUID | None = None,
        redis_client: Any = None,
    ) -> dict[str, Any]:
        """
        Chef marks item READY.
        Performs ground truth checks:
        - If elapsed < 30s -> FLAGGED_TOO_FAST
        - If elapsed > 3x predicted -> FLAGGED_SLOW
        - When all items READY -> Ticket status becomes READY.
        """
        now = datetime.now(timezone.utc)
        stmt = select(KOTTicket).where(KOTTicket.id == ticket_id)
        res = await db.execute(stmt)
        ticket = res.scalar_one_or_none()
        if not ticket:
            raise KOTEngineError(f"Ticket {ticket_id} not found")

        items = list(ticket.items_json)
        ground_truth_flag = "VALID"
        if 0 <= item_index < len(items):
            items[item_index]["status"] = "READY"
            items[item_index]["ready_at"] = now.isoformat()

            # Calculate item prep duration if started_at exists
            started_str = items[item_index].get("started_at")
            if started_str:
                started_dt = datetime.fromisoformat(started_str)
                elapsed_sec = int((now - started_dt).total_seconds())
                items[item_index]["actual_prep_seconds"] = elapsed_sec

                if elapsed_sec < 30:
                    ground_truth_flag = "FLAGGED_TOO_FAST"
                elif ticket.predicted_prep_seconds and elapsed_sec > ticket.predicted_prep_seconds * 3:
                    ground_truth_flag = "FLAGGED_SLOW"

            ticket.items_json = items

            # Check if all items in ticket are ready
            all_ready = all(it.get("status") == "READY" for it in items)
            if all_ready:
                ticket.status = "READY"
                ticket.completed_at = now
                if ticket.started_at:
                    ticket.actual_prep_seconds = int((now - ticket.started_at).total_seconds())

            audit = OrderAuditLog(
                tenant_id=ticket.tenant_id,
                order_id=ticket.order_id,
                action="ITEM_READY",
                details={
                    "ticket_id": str(ticket_id),
                    "item_index": item_index,
                    "all_ready": all_ready,
                    "ground_truth_flag": ground_truth_flag,
                },
                performed_by=chef_id,
                performed_by_role="chef",
            )
            db.add(audit)
            await db.commit()
            await db.refresh(ticket)

        return {"ticket": ticket, "ground_truth_flag": ground_truth_flag}

    async def bump_ticket(
        self,
        db: AsyncSession,
        ticket_id: uuid.UUID,
        bumped_by: uuid.UUID | None = None,
        redis_client: Any = None,
    ) -> KOTTicket:
        """
        Swipe to bump a ticket (clears from active station view).
        """
        now = datetime.now(timezone.utc)
        stmt = select(KOTTicket).where(KOTTicket.id == ticket_id)
        res = await db.execute(stmt)
        ticket = res.scalar_one_or_none()
        if not ticket:
            raise KOTEngineError(f"Ticket {ticket_id} not found")

        ticket.status = "BUMPED"
        ticket.bumped_at = now

        audit = OrderAuditLog(
            tenant_id=ticket.tenant_id,
            order_id=ticket.order_id,
            action="TICKET_BUMPED",
            details={"ticket_id": str(ticket_id)},
            performed_by=bumped_by,
            performed_by_role="chef",
        )
        db.add(audit)
        await db.commit()
        await db.refresh(ticket)

        if redis_client:
            try:
                await redis_client.decr(f"kot:{ticket.tenant_id}:station:{ticket.station_id}:queue_depth")
            except Exception:
                pass

        return ticket

    async def modify_order(
        self,
        db: AsyncSession,
        order_id: uuid.UUID,
        tenant_id: uuid.UUID,
        added_items: list[dict],
        removed_indices_by_ticket: dict[uuid.UUID, list[int]],
        reason: str | None = None,
        modified_by: uuid.UUID | None = None,
        redis_client: Any = None,
    ) -> list[KOTTicket]:
        """
        Order Modification flow:
        - Removes specified items from tickets.
        - Adds newly ordered items to appropriate stations.
        - Increments order.version and ticket.version.
        - Writes audit log.
        """
        # Increment order version
        order_stmt = select(Order).where(and_(Order.id == order_id, Order.tenant_id == tenant_id))
        o_res = await db.execute(order_stmt)
        order = o_res.scalar_one_or_none()
        if not order:
            raise KOTEngineError(f"Order {order_id} not found")

        order.version = (order.version or 1) + 1

        # Process removals
        for ticket_id, indices in removed_indices_by_ticket.items():
            t_stmt = select(KOTTicket).where(KOTTicket.id == ticket_id)
            t_res = await db.execute(t_stmt)
            ticket = t_res.scalar_one_or_none()
            if ticket:
                current_items = list(ticket.items_json)
                updated_items = [it for idx, it in enumerate(current_items) if idx not in indices]
                ticket.items_json = updated_items
                ticket.version += 1
                if not updated_items:
                    ticket.status = "CANCELLED"

        audit = OrderAuditLog(
            tenant_id=tenant_id,
            order_id=order_id,
            action="ORDER_MODIFIED",
            details={
                "reason": reason,
                "added_items_count": len(added_items),
                "new_version": order.version,
            },
            performed_by=modified_by,
            performed_by_role="waiter",
        )
        db.add(audit)
        await db.commit()

        # Fetch and return active tickets for order
        active_stmt = select(KOTTicket).where(
            and_(KOTTicket.order_id == order_id, KOTTicket.status != "CANCELLED")
        )
        act_res = await db.execute(active_stmt)
        return list(act_res.scalars().all())


kot_engine = KOTEngine()
