"""Customer registration endpoint."""

import json

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_redis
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
    Register a new customer session.
    Creates unique ID, session token, binds to table, sets table → OCCUPIED_BROWSING.
    """
    try:
        customer = await customer_service.register_customer(
            db=db,
            name=body.name,
            table_id=body.table_id,
            phone=body.phone,
            order_mode=body.order_mode,
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Cache session in Redis for fast lookup
    await redis.hset(
        f"customer:{customer.session_token}",
        mapping={
            "customer_id": str(customer.id),
            "name": customer.name,
            "table_id": str(customer.table_id),
        },
    )
    await redis.expire(f"customer:{customer.session_token}", 43200)  # 12h TTL

    # Publish table status update for manager dashboard
    await redis.publish(
        "ws:admin/crowd",
        json.dumps({
            "event": "table_status",
            "table_id": body.table_id,
            "status": "OCCUPIED_BROWSING",
            "customer_name": body.name,
        }),
    )

    return CustomerResponse(
        customer_id=customer.id,
        session_token=customer.session_token,
        name=customer.name,
        table_id=customer.table_id,
    )
