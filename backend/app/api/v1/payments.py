"""Payment endpoints — Stripe intent, cash request, webhook, cash verification."""

import json
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db, get_redis
from app.db.models import Admin
from app.schemas.payment_schema import (
    CashPaymentRequest,
    CashVerifyRequest,
    PaymentIntentRequest,
    PaymentIntentResponse,
    PaymentResponse,
)
from app.services import payment_service

router = APIRouter(prefix="/payments", tags=["Payments"])


@router.post("/create-intent", response_model=PaymentIntentResponse)
async def create_payment_intent(
    body: PaymentIntentRequest,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """Create a Stripe PaymentIntent for online payment."""
    try:
        result = await payment_service.create_stripe_intent(db, body.order_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    return PaymentIntentResponse(**result)


@router.post("/request-cash", response_model=PaymentResponse)
async def request_cash(
    body: CashPaymentRequest,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
):
    """
    Customer chooses cash payment.
    Creates PENDING payment, sets table → CASH_VERIFICATION, alerts manager.
    """
    try:
        payment = await payment_service.request_cash_payment(
            db, body.order_id, body.customer_id
        )
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Alert manager
    await redis.publish("ws:admin/crowd", json.dumps({
        "event": "cash_verification_needed",
        "order_id": str(body.order_id),
        "amount": str(payment.amount),
    }))

    return payment


@router.post("/webhook")
async def stripe_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """Stripe webhook receiver — verifies signature and confirms payment."""
    payload = await request.body()
    sig_header = request.headers.get("stripe-signature", "")

    try:
        result = await payment_service.handle_stripe_webhook(db, payload, sig_header)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    return result


@router.post("/verify-cash", response_model=PaymentResponse, tags=["Admin Payments"])
async def verify_cash(
    body: CashVerifyRequest,
    db: AsyncSession = Depends(get_db),
    redis=Depends(get_redis),
    admin: Admin = Depends(get_current_admin),
):
    """Manager confirms cash received — marks payment SUCCESS, order PAID."""
    try:
        payment = await payment_service.verify_cash_payment(db, body.order_id, admin)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Notify customer
    await redis.publish(f"ws:table:{payment.order_id}", json.dumps({
        "event": "payment_verified",
        "status": "PAID",
        "method": "CASH",
    }))

    return payment
