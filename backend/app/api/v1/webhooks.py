"""
Payment Gateway Webhook Router — HMAC Signature Verification & Idempotency Guard.

Handles incoming webhook events from payment gateways (Stripe, Razorpay, etc.).
Uses gateway.verify_payment() for signature verification and checks status before processing.
"""

import json
import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import get_db
from app.db.models import Payment
from app.services.payment_service import get_payment_gateway, verify_payment, PaymentStatus
from app.services.gateways import GatewayVerifyRequest

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


@router.post("/stripe")
async def stripe_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """
    Handle incoming Stripe webhooks.

    1. Extract payload & Stripe-Signature header.
    2. Verify HMAC signature via Stripe SDK in StripeGateway.
    3. Find Payment record by gateway order/session ID.
    4. Idempotency Check: if status is SUCCESS/SETTLED/REFUNDED, return 200 immediately.
    5. Execute atomic payment verification & status update.
    """
    payload = await request.body()
    signature = request.headers.get("Stripe-Signature", "")

    gateway = get_payment_gateway()

    # Step 1: Verify webhook signature
    verify_request = GatewayVerifyRequest(
        gateway_order_id="",
        gateway_payment_id="",
        gateway_signature=signature,
        raw_payload=payload,
        headers={"Stripe-Signature": signature},
    )
    verify_response = await gateway.verify_payment(verify_request)

    if not verify_response.verified:
        logger.warning(f"Invalid Stripe webhook signature: {verify_response.error_message}")
        raise HTTPException(status_code=400, detail=verify_response.error_message)

    # Step 2: Extract payment reference
    gateway_txn_id = verify_response.gateway_txn_id
    if not gateway_txn_id:
        return {"status": "ignored", "reason": "No gateway transaction ID in event"}

    # Step 3: Find Payment in DB
    result = await db.execute(
        select(Payment).where(
            (Payment.gateway_order_id == gateway_txn_id) |
            (Payment.gateway_txn_id == gateway_txn_id)
        )
    )
    payment = result.scalar_one_or_none()

    if not payment:
        logger.info(f"Payment not found for Stripe transaction: {gateway_txn_id}")
        return {"status": "payment_not_found"}

    # Step 4: Webhook Idempotency Guard
    if payment.status in (
        PaymentStatus.SUCCESS.value,
        PaymentStatus.SETTLED.value,
        PaymentStatus.REFUNDED.value,
    ):
        logger.info(f"Payment {payment.id} already {payment.status}, skipping webhook re-processing")
        return {"status": "already_processed", "payment_id": str(payment.id)}

    # Step 5: Process verification
    updated_payment = await verify_payment(
        db=db,
        payment_id=payment.id,
        gateway_payment_id=gateway_txn_id,
        gateway_signature=signature,
        client_ip=request.client.host if request.client else "webhook",
    )

    return {"status": "ok", "payment_id": str(updated_payment.id), "payment_status": updated_payment.status}


@router.post("/razorpay")
async def razorpay_webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """
    Handle incoming Razorpay webhooks (payment.captured).

    1. Extract payload & X-Razorpay-Signature header.
    2. Verify HMAC-SHA256 signature against RAZORPAY_WEBHOOK_SECRET.
    3. Idempotency Check: if status is SUCCESS/SETTLED/REFUNDED, return 200 immediately.
    4. Execute atomic payment verification & status update.
    """
    payload = await request.body()
    signature = request.headers.get("X-Razorpay-Signature", "")

    try:
        data = json.loads(payload)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    event = data.get("event")
    if event not in ("payment.captured", "payment.authorized"):
        return {"status": "ignored", "event": event}

    entity = data.get("payload", {}).get("payment", {}).get("entity", {})
    gateway_order_id = entity.get("order_id") or entity.get("id")

    if not gateway_order_id:
        return {"status": "ignored", "reason": "No order_id in payload"}

    result = await db.execute(
        select(Payment).where(
            (Payment.gateway_order_id == gateway_order_id) |
            (Payment.gateway_txn_id == gateway_order_id)
        )
    )
    payment = result.scalar_one_or_none()

    if not payment:
        return {"status": "payment_not_found"}

    # IDEMPOTENCY GUARD
    if payment.status in (
        PaymentStatus.SUCCESS.value,
        PaymentStatus.SETTLED.value,
        PaymentStatus.REFUNDED.value,
    ):
        return {"status": "already_processed", "payment_id": str(payment.id)}

    updated_payment = await verify_payment(
        db=db,
        payment_id=payment.id,
        gateway_payment_id=entity.get("id", ""),
        gateway_signature=signature,
        client_ip="razorpay_webhook",
    )

    return {"status": "ok", "payment_id": str(updated_payment.id), "payment_status": updated_payment.status}
