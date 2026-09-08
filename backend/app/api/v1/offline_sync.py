"""
Offline Batch Order Synchronization Endpoint.
Processes offline-queued orders with idempotency, BOM stock deduction, and conflict handling.
"""

import logging
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db
from app.db.models import Customer, Dish, Order, OrderItem, Table, Tenant
from app.services.bom_service import bom_service
from app.services.kot_engine import KOTEngine

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/sync", tags=["Offline PWA Sync"])


class OfflineOrderItemSchema(BaseModel):
    dish_id: uuid.UUID
    quantity: int = Field(..., gt=0)
    special_instructions: str | None = None


class OfflineOrderPayload(BaseModel):
    idempotency_key: uuid.UUID
    table_number: int | None = None
    customer_name: str = "Guest"
    customer_phone: str = "0000000000"
    items: list[OfflineOrderItemSchema]
    payment_method: str = "CASH"
    special_instructions: str | None = None
    offline_created_at: datetime | None = None


class BatchSyncRequest(BaseModel):
    orders: list[OfflineOrderPayload]


class SyncOrderResult(BaseModel):
    idempotency_key: uuid.UUID
    status: str  # SYNCED, ALREADY_SYNCED, CONFLICT, FAILED
    order_id: uuid.UUID | None = None
    batch_number: int | None = None
    error_message: str | None = None


class BatchSyncResponse(BaseModel):
    total_received: int
    synced_count: int
    conflict_count: int
    results: list[SyncOrderResult]


@router.post("/orders", response_model=BatchSyncResponse)
async def sync_offline_orders(
    payload: BatchSyncRequest,
    db: AsyncSession = Depends(get_db),
    x_tenant_id: uuid.UUID = Header(..., alias="X-Tenant-Id"),
):
    """
    Batch-replays orders collected while PWA / POS was offline.
    Guarantees idempotency via aggregator_order_id and verifies BOM stock availability.
    """
    tenant_id = x_tenant_id
    results: list[SyncOrderResult] = []
    synced_count = 0
    conflict_count = 0

    for item in payload.orders:
        offline_key = f"OFFLINE:{item.idempotency_key}"

        # 1. Idempotency Check: Did this order already get processed?
        stmt = select(Order).where(
            and_(
                Order.tenant_id == tenant_id,
                Order.aggregator_order_id == offline_key,
            )
        )
        res = await db.execute(stmt)
        existing = res.scalar_one_or_none()
        if existing:
            results.append(
                SyncOrderResult(
                    idempotency_key=item.idempotency_key,
                    status="ALREADY_SYNCED",
                    order_id=existing.id,
                    batch_number=existing.batch_number,
                )
            )
            synced_count += 1
            continue

        # 2. Pre-flight BOM Stock Check & Deduction
        req_items = [{"dish_id": it.dish_id, "quantity": it.quantity} for it in item.items]
        bom_res = await bom_service.deduct_for_order(
            db=db,
            tenant_id=tenant_id,
            order_items=req_items,
            order_id=item.idempotency_key,
        )

        if not bom_res.success:
            conflict_count += 1
            shortfall_names = [f"{x['name']} (short by {x['shortfall']}{x['unit']})" for x in bom_res.insufficient]
            results.append(
                SyncOrderResult(
                    idempotency_key=item.idempotency_key,
                    status="CONFLICT",
                    error_message=f"BOM Stock Depleted: {', '.join(shortfall_names)}",
                )
            )
            continue

        # 3. Resolve Customer & Table
        c_stmt = select(Customer).where(Customer.tenant_id == tenant_id).limit(1)
        c_res = await db.execute(c_stmt)
        customer = c_res.scalar_one_or_none()
        if not customer:
            customer = Customer(
                tenant_id=tenant_id,
                session_token=f"OFFLINE_{uuid.uuid4().hex[:16]}",
                name=item.customer_name,
                phone=item.customer_phone,
            )
            db.add(customer)
            await db.flush()

        tbl_stmt = select(Table).where(Table.tenant_id == tenant_id).limit(1)
        tbl_res = await db.execute(tbl_stmt)
        table = tbl_res.scalar_one_or_none()
        table_id = table.id if table else 1

        # 4. Create Order & Items
        try:
            total_amount = Decimal("0.00")
            order_items = []
            for it in item.items:
                d_stmt = select(Dish).where(Dish.id == it.dish_id)
                d_res = await db.execute(d_stmt)
                dish = d_res.scalar_one_or_none()
                unit_price = dish.price if dish else Decimal("100.00")
                subtotal = unit_price * it.quantity
                total_amount += subtotal

                order_items.append(
                    OrderItem(
                        dish_id=it.dish_id,
                        quantity=it.quantity,
                        unit_price=unit_price,
                        subtotal=subtotal,
                        special_notes=it.special_instructions,
                    )
                )

            new_order = Order(
                tenant_id=tenant_id,
                customer_id=customer.id,
                table_id=table_id,
                status="CONFIRMED",
                total_amount=total_amount,
                source="offline_pwa",
                aggregator_order_id=offline_key,
                notes=item.special_instructions,
                items=order_items,
            )
            db.add(new_order)
            await db.flush()

            # 5. Split to KOT Tickets via Engine
            engine = KOTEngine()
            await engine.place_order(db=db, order_id=new_order.id, tenant_id=tenant_id)
            await db.commit()

            results.append(
                SyncOrderResult(
                    idempotency_key=item.idempotency_key,
                    status="SYNCED",
                    order_id=new_order.id,
                    batch_number=new_order.batch_number,
                )
            )
            synced_count += 1

        except Exception as e:
            await db.rollback()
            # Reverse BOM deduction on order creation crash
            await bom_service.reverse_deduction(db, tenant_id, item.idempotency_key)
            results.append(
                SyncOrderResult(
                    idempotency_key=item.idempotency_key,
                    status="FAILED",
                    error_message=str(e),
                )
            )

    return BatchSyncResponse(
        total_received=len(payload.orders),
        synced_count=synced_count,
        conflict_count=conflict_count,
        results=results,
    )
