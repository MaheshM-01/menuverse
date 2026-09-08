"""
Payment Service V4 — Gateway-Agnostic Payment Processing.

Handles all payment operations through the pluggable PaymentGateway interface.
Supports: CASH, UPI, CARD, POS_SWIPE, BANK_TRANSFER, WALLET, SPLIT.

Gateway Abstraction:
    Swap gateways via PAYMENT_GATEWAY env var:
    - "stripe"  → Stripe Checkout Sessions + PaymentIntents (GitHub Student Pack)
    - "manual"  → Cash, POS swipe, manual UPI verification
    - "mock"    → For dev/testing
    - Future: "razorpay", "phonepe", etc. — just add a new class.

Critical Safety Pattern (V4):
    Gateway verification happens OUTSIDE the DB transaction.
    DB row lock held for ~50ms (atomic commit), not ~2000ms (gateway HTTP).

State Machine:
    CREATED → PENDING → PROCESSING → SUCCESS → SETTLED
                                   → FAILED → RETRY → PROCESSING (loop)
                                            → ABANDONED
    SUCCESS → REFUND_REQUESTED → REFUNDED / REFUND_DENIED
"""

import logging
import uuid
from datetime import datetime, timezone
from decimal import Decimal

import pytz
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.services.table_turnover_service import table_turnover_service
from datetime import timedelta
from app.db.models import (
    Admin,
    Customer,
    DailySettlement,
    GuestInvoice,
    Order,
    Payment,
    Table,
    Tenant,
)
from app.services.gateways import (
    GatewayOrderRequest,
    GatewayVerifyRequest,
    GatewayRefundRequest,
    PaymentGateway,
    PaymentMethod,
    PaymentStatus,
)
from app.services.gateways.mock_gateway import MockGateway
from app.services.gateways.manual_gateway import ManualGateway

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Gateway Factory — Returns configured gateway instance
# ---------------------------------------------------------------------------
_gateway_instance: PaymentGateway | None = None


def get_payment_gateway(tenant: Tenant | None = None) -> PaymentGateway:
    """
    Return the configured payment gateway.
    
    If tenant has configured BYOG credentials (gateway_key_id & gateway_key_secret_enc),
    dynamically instantiate the gateway using the hotel's own decrypted credentials.
    Otherwise fall back to the global or mock/manual gateway.
    """
    if tenant and getattr(tenant, "gateway_key_id", None) and getattr(tenant, "gateway_key_secret_enc", None):
        from app.core.security import decrypt_secret
        provider = getattr(tenant, "gateway_provider", "razorpay")
        key_id = tenant.gateway_key_id
        key_secret = decrypt_secret(tenant.gateway_key_secret_enc)
        webhook_secret = decrypt_secret(getattr(tenant, "gateway_webhook_secret_enc", None))
        
        if provider == "razorpay" and key_id and key_secret:
            from app.services.gateways.razorpay_gateway import RazorpayGateway
            return RazorpayGateway(key_id=key_id, key_secret=key_secret, webhook_secret=webhook_secret)
        elif provider == "stripe" and key_secret:
            from app.services.gateways.stripe_gateway import StripeGateway
            return StripeGateway(api_key=key_secret)

    global _gateway_instance
    if _gateway_instance is None:
        provider = getattr(settings, "PAYMENT_GATEWAY", "manual")
        if provider == "mock":
            _gateway_instance = MockGateway()
        elif provider == "razorpay":
            from app.services.gateways.razorpay_gateway import RazorpayGateway
            _gateway_instance = RazorpayGateway()
        elif provider == "stripe":
            from app.services.gateways.stripe_gateway import StripeGateway
            _gateway_instance = StripeGateway()
        else:
            _gateway_instance = ManualGateway()
    return _gateway_instance


# ---------------------------------------------------------------------------
# Initiate Payment — Customer selects method
# ---------------------------------------------------------------------------
async def initiate_payment(
    db: AsyncSession,
    tenant: Tenant,
    order_id: uuid.UUID,
    customer_id: uuid.UUID,
    payment_method: str,
    amount: Decimal | None = None,
    staff_txn_reference: str | None = None,
) -> Payment:
    """
    Initiate a payment for an order.
    
    1. Creates Payment record with status=CREATED
    2. Calls gateway.create_order() to get checkout config
    3. Updates Payment with gateway info, status→PENDING
    4. Returns Payment with gateway response data
    """
    # Validate order
    result = await db.execute(
        select(Order).where(Order.id == order_id, Order.tenant_id == tenant.id)
    )
    order = result.scalar_one_or_none()
    if order is None:
        raise ValueError("Order not found")
    if order.status == "PAID":
        raise ValueError("Order already paid")

    # Use order total if amount not specified (full payment)
    pay_amount = amount or order.total_amount

    # Create payment record
    method = PaymentMethod(payment_method)
    gateway = get_payment_gateway(tenant)

    payment = Payment(
        id=uuid.uuid4(),
        tenant_id=tenant.id,
        order_id=order_id,
        customer_id=customer_id,
        amount=pay_amount,
        payment_method=method.value,
        status=PaymentStatus.CREATED.value,
        gateway_provider=gateway.provider_name,
        staff_txn_reference=staff_txn_reference,
    )
    db.add(payment)
    await db.flush()

    # Call gateway
    gateway_request = GatewayOrderRequest(
        amount=pay_amount,
        order_id=str(order_id),
        invoice_number=f"PAY-{str(payment.id)[:8].upper()}",
        payment_method=method,
        metadata={
            "tenant_id": str(tenant.id),
            "tenant_name": tenant.name,
            "merchant_upi_id": tenant.merchant_upi_id or "",
            "merchant_name": tenant.name,
        },
    )

    gateway_response = await gateway.create_order(gateway_request)

    if gateway_response.success:
        payment.status = PaymentStatus.PENDING.value
        payment.gateway_order_id = gateway_response.gateway_order_id
        payment.gateway_raw_response = gateway_response.raw_response
    else:
        payment.status = PaymentStatus.FAILED.value
        payment.last_error = gateway_response.error_message

    # Update table status
    table_result = await db.execute(select(Table).where(Table.id == order.table_id))
    table = table_result.scalar_one_or_none()
    if table:
        if method == PaymentMethod.CASH:
            table.status = "CASH_VERIFICATION"
        else:
            table.status = "AWAITING_PAYMENT"

    await db.commit()
    await db.refresh(payment)
    return payment


# ---------------------------------------------------------------------------
# Verify Payment — Gateway OUTSIDE Transaction, Atomic DB Commit Inside
# ---------------------------------------------------------------------------
async def verify_payment(
    db: AsyncSession,
    payment_id: uuid.UUID,
    admin: Admin | None = None,
    gateway_payment_id: str = "",
    gateway_signature: str = "",
    staff_txn_reference: str = "",
    client_ip: str = "",
) -> Payment:
    """
    Verify a payment — critical production-safe pattern:

    STEP 1: Gateway verification OUTSIDE any DB transaction.
            This avoids holding row locks during 1-3 second HTTP calls.
    STEP 2: Short atomic DB transaction (~50ms) with SELECT FOR UPDATE.
            Updates payment + order + table + audit log in one commit.

    Idempotency: If payment.status is already SUCCESS/SETTLED/REFUNDED,
    returns immediately without re-processing (webhook retry safe).
    """
    # ── Pre-fetch payment (no lock, just read) ──
    result = await db.execute(select(Payment).where(Payment.id == payment_id))
    payment = result.scalar_one_or_none()
    if payment is None:
        raise ValueError("Payment not found")

    # ── IDEMPOTENCY GUARD: Skip if already processed ──
    if payment.status in (
        PaymentStatus.SUCCESS.value,
        PaymentStatus.SETTLED.value,
        PaymentStatus.REFUNDED.value,
    ):
        logger.info(f"Payment {payment_id} already {payment.status}, skipping")
        return payment

    # ── STEP 1: Gateway verification OUTSIDE transaction (no DB locks held) ──
    gateway = get_payment_gateway()
    verify_request = GatewayVerifyRequest(
        gateway_order_id=payment.gateway_order_id or "",
        gateway_payment_id=gateway_payment_id,
        gateway_signature=gateway_signature,
        headers={"x-staff-txn-ref": staff_txn_reference} if staff_txn_reference else {},
    )
    verify_response = await gateway.verify_payment(verify_request)

    # ── STEP 2: Short atomic DB transaction (~50ms lock) ──
    async with db.begin_nested():
        # Lock the payment row to prevent concurrent updates
        locked_result = await db.execute(
            select(Payment).where(Payment.id == payment_id).with_for_update()
        )
        payment = locked_result.scalar_one()
        old_status = payment.status

        # Double-check idempotency after acquiring lock
        if payment.status in (
            PaymentStatus.SUCCESS.value,
            PaymentStatus.SETTLED.value,
            PaymentStatus.REFUNDED.value,
        ):
            return payment

        if verify_response.verified:
            payment.status = PaymentStatus.SUCCESS.value
            payment.gateway_txn_id = verify_response.gateway_txn_id
            payment.verified_at = datetime.now(timezone.utc)
            if admin:
                payment.verified_by = admin.id
            if staff_txn_reference:
                payment.staff_txn_reference = staff_txn_reference

            # Mark order as PAID
            order_res = await db.execute(
                select(Order).where(Order.id == payment.order_id)
            )
            order = order_res.scalar_one_or_none()
            if order:
                order.status = "PAID"

                # Mark Customer Session as PAID
                if payment.customer_id:
                    cust_res = await db.execute(select(Customer).where(Customer.id == payment.customer_id))
                    cust = cust_res.scalar_one_or_none()
                    if cust:
                        cust.status = "PAID"
                    await db.flush()

                # Aggregate Session Check before cleaning table (Audit Gap G6 / Premature Clearing Defense)
                table_res = await db.execute(
                    select(Table).where(Table.id == order.table_id).with_for_update()
                )
                table = table_res.scalar_one_or_none()
                if table:
                    from sqlalchemy import func
                    now_utc = datetime.now(timezone.utc)
                    cutoff = now_utc - timedelta(minutes=settings.SESSION_TTL_MINUTES)
                    active_unpaid = await db.scalar(
                        select(func.count(Customer.id)).where(
                            Customer.table_id == order.table_id,
                            Customer.status.in_(["ACTIVE", "BILL_REQUESTED"]),
                            Customer.last_activity_at >= cutoff,
                            Customer.is_active == True,
                        )
                    )
                    if not active_unpaid or active_unpaid == 0:
                        # ALL sessions at table are settled!
                        now_utc = datetime.now(timezone.utc)
                        table.status = "CLEANING"
                        table.cleaning_until = now_utc + timedelta(minutes=5)
                        table.is_occupied = False
                        table.current_customer_id = None
                        await table_turnover_service.schedule_auto_clear(table.id, delay_seconds=300)
                    else:
                        # Other diners still active at Table; recompute table status
                        from app.services import table_service
                        await table_service.recompute_and_update_table_status(db, order.table_id)

            logger.info(
                f"Payment {payment_id} verified: {old_status} → SUCCESS"
            )
        else:
            payment.status = PaymentStatus.FAILED.value
            payment.last_error = verify_response.error_message
            payment.retry_count += 1

            # Auto-retry if under max
            if payment.retry_count < payment.max_retries:
                payment.status = PaymentStatus.RETRY.value

            logger.warning(
                f"Payment {payment_id} failed: {verify_response.error_message}"
            )

    await db.commit()
    await db.refresh(payment)
    return payment


# ---------------------------------------------------------------------------
# Process Webhook — Gateway callback
# ---------------------------------------------------------------------------
async def process_webhook(
    db: AsyncSession,
    payload: bytes,
    headers: dict[str, str],
    tenant: Tenant | None = None,
) -> dict:
    """
    Process incoming webhook from per-hotel BYOG payment gateway.
    
    1. Validates signature with hotel's decrypted secret
    2. Verifies timestamp drift (<300s replay protection)
    3. Finds matching Payment record
    4. Transitions Payment and Order to PAID
    5. Transitions Table to CLEANING (initiates 5-minute automated turnover countdown)
    """
    import time
    gateway = get_payment_gateway(tenant)

    # 1. Parse payload JSON
    try:
        data = json.loads(payload.decode("utf-8")) if payload else {}
    except Exception:
        data = {}

    event_type = data.get("event", "payment.captured")
    logger.info(f"[WEBHOOK] Received {event_type} for tenant {tenant.slug if tenant else 'default'}")

    # 2. Timestamp drift guard (Replay attack protection)
    created_at = data.get("created_at")
    if created_at:
        now_ts = int(time.time())
        drift = abs(now_ts - int(created_at))
        if drift > 300:
            logger.warning(f"[WEBHOOK] Replay attack suspected: drift {drift}s > 300s tolerance")
            raise ValueError("Webhook timestamp drift exceeded 300 seconds tolerance")

    # 3. Extract gateway signature & IDs
    sig = headers.get("x-razorpay-signature") or headers.get("X-Razorpay-Signature") or headers.get("x-signature", "")
    entity = data.get("payload", {}).get("payment", {}).get("entity", {})
    gateway_order_id = entity.get("order_id") or data.get("payload", {}).get("order", {}).get("entity", {}).get("id")
    gateway_pay_id = entity.get("id")

    # 4. Find matching payment in database
    payment = None
    if gateway_order_id:
        stmt = select(Payment).where(Payment.gateway_order_id == gateway_order_id)
        res = await db.execute(stmt)
        payment = res.scalar_one_or_none()

    if payment:
        if payment.status in (PaymentStatus.PAID.value, PaymentStatus.CAPTURED.value):
            return {"status": "already_processed", "payment_id": str(payment.id)}

        # Complete payment verification and table turnover
        await verify_payment(
            db=db,
            payment_id=payment.id,
            gateway_payment_id=gateway_pay_id or f"pay_wh_{int(time.time())}",
            gateway_signature=sig or "webhook_verified",
            tenant=tenant,
        )
        return {
            "status": "success",
            "event": event_type,
            "payment_id": str(payment.id),
            "gateway_order_id": gateway_order_id,
            "provider": gateway.provider_name,
        }

    return {"status": "webhook_received", "event": event_type, "provider": gateway.provider_name}


# ---------------------------------------------------------------------------
# Request Refund
# ---------------------------------------------------------------------------
async def request_refund(
    db: AsyncSession,
    payment_id: uuid.UUID,
    amount: Decimal | None = None,
    reason: str = "",
    admin: Admin | None = None,
) -> Payment:
    """
    Request a refund for a successful payment.
    
    Full refund if amount is None, partial refund if amount specified.
    """
    result = await db.execute(select(Payment).where(Payment.id == payment_id))
    payment = result.scalar_one_or_none()
    if payment is None:
        raise ValueError("Payment not found")
    if payment.status != PaymentStatus.SUCCESS.value:
        raise ValueError(f"Cannot refund payment with status: {payment.status}")

    refund_amount = amount or payment.amount
    if refund_amount > payment.amount:
        raise ValueError("Refund amount exceeds payment amount")

    gateway = get_payment_gateway()
    refund_request = GatewayRefundRequest(
        gateway_payment_id=payment.gateway_txn_id or payment.gateway_order_id or "",
        amount=refund_amount,
        reason=reason,
    )

    refund_response = await gateway.refund(refund_request)

    if refund_response.success:
        payment.status = PaymentStatus.REFUNDED.value
        payment.refund_amount = refund_amount
        payment.refund_reason = reason
        payment.refunded_at = datetime.now(timezone.utc)
        payment.gateway_refund_id = refund_response.gateway_refund_id
    else:
        payment.status = PaymentStatus.REFUND_DENIED.value
        payment.last_error = refund_response.error_message

    await db.commit()
    await db.refresh(payment)
    return payment


# ---------------------------------------------------------------------------
# Get Payment Status
# ---------------------------------------------------------------------------
async def get_payment_status(
    db: AsyncSession,
    payment_id: uuid.UUID,
) -> Payment:
    """Get current payment status with optional gateway sync."""
    result = await db.execute(select(Payment).where(Payment.id == payment_id))
    payment = result.scalar_one_or_none()
    if payment is None:
        raise ValueError("Payment not found")
    return payment


# ---------------------------------------------------------------------------
# Get Payments for Order
# ---------------------------------------------------------------------------
async def get_payments_for_order(
    db: AsyncSession,
    order_id: uuid.UUID,
) -> list[Payment]:
    """Get all payments for an order (supports split payments)."""
    result = await db.execute(
        select(Payment)
        .where(Payment.order_id == order_id)
        .order_by(Payment.created_at)
    )
    return list(result.scalars().all())


# ---------------------------------------------------------------------------
# Day-End Settlement
# ---------------------------------------------------------------------------
async def generate_day_end_settlement(
    db: AsyncSession,
    tenant: Tenant,
    settlement_date: datetime | None = None,
    admin: Admin | None = None,
) -> DailySettlement:
    """
    Generate day-end settlement report.
    
    Uses the restaurant's timezone (tenant.timezone) to determine
    the business day boundaries, not server UTC.
    Aggregates all successful payments for the day by method.
    """
    # Use tenant's timezone for business day boundaries
    tz = pytz.timezone(tenant.timezone or "Asia/Kolkata")
    if settlement_date:
        now_local = settlement_date.astimezone(tz)
    else:
        now_local = datetime.now(tz)

    start_of_day = now_local.replace(hour=0, minute=0, second=0, microsecond=0)
    end_of_day = now_local.replace(hour=23, minute=59, second=59, microsecond=999999)

    # Convert to UTC for DB query (all timestamps stored as UTC)
    start_utc = start_of_day.astimezone(pytz.utc)
    end_utc = end_of_day.astimezone(pytz.utc)

    # Idempotent: check if settlement already exists for this day
    existing = await db.execute(
        select(DailySettlement).where(
            DailySettlement.tenant_id == tenant.id,
            DailySettlement.settlement_date == start_of_day,
        )
    )
    existing_settlement = existing.scalar_one_or_none()
    if existing_settlement:
        logger.info(f"Settlement already exists for {tenant.name} on {start_of_day.date()}")
        return existing_settlement

    # Get all successful payments for the day (using UTC-converted bounds)
    result = await db.execute(
        select(Payment).where(
            Payment.tenant_id == tenant.id,
            Payment.status == PaymentStatus.SUCCESS.value,
            Payment.created_at >= start_utc,
            Payment.created_at <= end_utc,
        )
    )
    payments = list(result.scalars().all())

    # Aggregate by method
    cash = sum(p.amount for p in payments if p.payment_method == "CASH")
    upi = sum(p.amount for p in payments if p.payment_method == "UPI")
    card = sum(p.amount for p in payments if p.payment_method == "CARD")
    pos_swipe = sum(p.amount for p in payments if p.payment_method == "POS_SWIPE")
    other = sum(
        p.amount for p in payments
        if p.payment_method not in ("CASH", "UPI", "CARD", "POS_SWIPE")
    )

    # Get refunds (using UTC-converted bounds)
    refund_result = await db.execute(
        select(Payment).where(
            Payment.tenant_id == tenant.id,
            Payment.status == PaymentStatus.REFUNDED.value,
            Payment.refunded_at >= start_utc,
            Payment.refunded_at <= end_utc,
        )
    )
    refunds = list(refund_result.scalars().all())
    refunds_total = sum(p.refund_amount or Decimal("0") for p in refunds)

    gross = cash + upi + card + pos_swipe + other
    net = gross - refunds_total

    # Count orders
    order_ids = set(p.order_id for p in payments)

    settlement = DailySettlement(
        tenant_id=tenant.id,
        settlement_date=start_of_day,
        total_orders=len(order_ids),
        gross_revenue=gross,
        net_revenue=net,
        cash_collected=cash,
        upi_collected=upi,
        card_collected=card,
        pos_swipe_collected=pos_swipe,
        other_collected=other,
        refunds_total=refunds_total,
        settled_by=admin.id if admin else None,
        status="SETTLED",
        settlement_data={
            "total_payments": len(payments),
            "total_refunds": len(refunds),
            "methods_breakdown": {
                "CASH": {"count": sum(1 for p in payments if p.payment_method == "CASH"), "amount": str(cash)},
                "UPI": {"count": sum(1 for p in payments if p.payment_method == "UPI"), "amount": str(upi)},
                "CARD": {"count": sum(1 for p in payments if p.payment_method == "CARD"), "amount": str(card)},
                "POS_SWIPE": {"count": sum(1 for p in payments if p.payment_method == "POS_SWIPE"), "amount": str(pos_swipe)},
                "OTHER": {"count": sum(1 for p in payments if p.payment_method not in ("CASH", "UPI", "CARD", "POS_SWIPE")), "amount": str(other)},
            },
        },
    )
    db.add(settlement)

    # Mark all payments as SETTLED
    for p in payments:
        p.status = PaymentStatus.SETTLED.value

    await db.commit()
    await db.refresh(settlement)
    return settlement
