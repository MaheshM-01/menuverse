"""Customer registration and session endpoints."""

from decimal import Decimal
import json
import uuid

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_db, get_redis
from app.db.models import Customer, Order, Table
from app.schemas.customer_schema import CustomerRegister, CustomerResponse
from app.services import customer_service

router = APIRouter(prefix="/customers", tags=["Customers"])


@router.post("/register", response_model=CustomerResponse, status_code=status.HTTP_201_CREATED)
async def register_customer(
    body: CustomerRegister,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """
    Register a new customer session or resume an active session for the same device at this table.
    Binds to table, marks table OCCUPIED_BROWSING (if EMPTY).
    """
    try:
        customer = await customer_service.register_customer(
            db=db,
            name=body.name,
            table_id=body.table_id,
            phone=body.phone,
            order_mode=body.order_mode,
            device_token=body.device_token,
            qr_token=body.qr_token,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Cache session in Redis for fast lookup
    if redis:
        try:
            await redis.hset(
                f"customer:{customer.session_token}",
                mapping={
                    "customer_id": str(customer.id),
                    "name": customer.name,
                    "table_id": str(customer.table_id or 0),
                },
            )
            await redis.expire(f"customer:{customer.session_token}", 43200)  # 12h TTL

            # Publish table status update for manager dashboard if bound to a table
            if customer.table_id:
                await redis.publish(
                    "ws:admin/crowd",
                    json.dumps({
                        "event": "table_status",
                        "table_id": customer.table_id,
                        "status": "OCCUPIED_BROWSING",
                        "customer_name": customer.name,
                    }),
                )
        except Exception:
            pass

    return CustomerResponse(
        customer_id=customer.id,
        session_token=customer.session_token,
        name=customer.name,
        table_id=customer.table_id,
        status=customer.status,
        expires_at=customer.expires_at,
    )


@router.get("/me", response_model=CustomerResponse)
async def get_current_session(
    x_session_token: str | None = Header(None, alias="X-Session-Token"),
    session_token: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """Get caller's current session profile."""
    token = x_session_token or session_token
    if not token:
        raise HTTPException(status_code=401, detail="Session token required")

    customer = await customer_service.get_customer_by_session(db, token)
    if not customer:
        raise HTTPException(status_code=404, detail="Active customer session not found")

    await customer_service.touch_session_activity(db, token)
    return CustomerResponse(
        customer_id=customer.id,
        session_token=customer.session_token,
        name=customer.name,
        table_id=customer.table_id,
        status=customer.status,
        expires_at=customer.expires_at,
    )


@router.get("/me/bill")
async def get_session_bill(
    x_session_token: str | None = Header(None, alias="X-Session-Token"),
    session_token: str | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Get itemized running bill strictly for the current customer session (Audit Gap B4).
    Calculates subtotal, CGST (2.5%), SGST (2.5%), and total amount.
    """
    token = x_session_token or session_token
    if not token:
        raise HTTPException(status_code=401, detail="Session token required")

    customer = await customer_service.get_customer_by_session(db, token)
    if not customer:
        raise HTTPException(status_code=404, detail="Active customer session not found")

    await customer_service.touch_session_activity(db, token)

    # Fetch all active / unpaid orders belonging strictly to this customer
    stmt = (
        select(Order)
        .options(selectinload(Order.items))
        .where(
            Order.customer_id == customer.id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"]),
        )
        .order_by(Order.created_at.asc())
    )
    res = await db.execute(stmt)
    orders = res.scalars().all()

    bill_items = []
    subtotal = Decimal("0.00")

    for ord_obj in orders:
        for itm in ord_obj.items:
            subtotal += itm.subtotal
            bill_items.append({
                "order_id": str(ord_obj.id),
                "item_id": str(itm.id),
                "dish_id": str(itm.dish_id),
                "quantity": itm.quantity,
                "unit_price": float(itm.unit_price),
                "subtotal": float(itm.subtotal),
                "special_notes": itm.special_notes,
            })

    cgst = (subtotal * Decimal("0.025")).quantize(Decimal("0.01"))
    sgst = (subtotal * Decimal("0.025")).quantize(Decimal("0.01"))
    total_amount = subtotal + cgst + sgst

    table_label = None
    if customer.table_id:
        tbl_res = await db.execute(select(Table.label).where(Table.id == customer.table_id))
        table_label = tbl_res.scalar_one_or_none()

    return {
        "customer_id": str(customer.id),
        "customer_name": customer.name,
        "session_token": customer.session_token,
        "session_status": customer.status,
        "table_id": customer.table_id,
        "table_label": table_label or f"Table #{customer.table_id or 'N/A'}",
        "order_count": len(orders),
        "items": bill_items,
        "subtotal": float(subtotal),
        "cgst": float(cgst),
        "sgst": float(sgst),
        "total_amount": float(total_amount),
        "currency": "INR",
    }
