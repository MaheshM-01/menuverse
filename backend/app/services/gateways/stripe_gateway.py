"""
Stripe Payment Gateway — Concrete implementation of PaymentGateway ABC.

Uses:
  - Stripe Checkout Sessions for card/wallet payments
  - Stripe PaymentIntents for UPI (India-specific)
  - stripe.Webhook.construct_event() for webhook HMAC signature verification
  - stripe.Refund.create() for full/partial refunds

Activated via: PAYMENT_GATEWAY=stripe in .env

GitHub Student Pack: Stripe offers free credits for student developers.
"""

import logging
from decimal import Decimal

import stripe

from app.core.config import settings
from app.services.gateways import (
    PaymentGateway,
    GatewayOrderRequest,
    GatewayOrderResponse,
    GatewayVerifyRequest,
    GatewayVerifyResponse,
    GatewayRefundRequest,
    GatewayRefundResponse,
    GatewayStatusResponse,
    PaymentStatus,
)

logger = logging.getLogger(__name__)

# Configure Stripe SDK
stripe.api_key = settings.STRIPE_SECRET_KEY


class StripeGateway(PaymentGateway):
    """
    Stripe payment gateway.

    Implements the PaymentGateway ABC for Stripe Checkout Sessions,
    PaymentIntents (UPI), webhook verification, and refunds.
    """

    @property
    def provider_name(self) -> str:
        return "stripe"

    async def create_order(self, request: GatewayOrderRequest) -> GatewayOrderResponse:
        """
        Create a Stripe Checkout Session or PaymentIntent.

        - UPI payments → PaymentIntent with payment_method_types=["upi"]
        - Card/other  → Checkout Session with hosted payment page
        """
        try:
            if request.payment_method.value == "UPI":
                # PaymentIntent for UPI (India-specific)
                intent = stripe.PaymentIntent.create(
                    amount=int(request.amount * 100),  # Stripe uses paise
                    currency=request.currency.lower(),
                    payment_method_types=["upi"],
                    metadata={
                        "order_id": request.order_id,
                        "invoice_number": request.invoice_number,
                        "tenant_name": request.metadata.get("tenant_name", ""),
                    },
                )
                logger.info(f"Stripe PaymentIntent created: {intent.id}")
                return GatewayOrderResponse(
                    success=True,
                    gateway_order_id=intent.id,
                    client_secret=intent.client_secret,
                    raw_response=dict(intent),
                )
            else:
                # Checkout Session for card/wallet/other
                frontend_url = getattr(settings, "FRONTEND_URL", "http://localhost:3000")
                session = stripe.checkout.Session.create(
                    payment_method_types=["card"],
                    line_items=[{
                        "price_data": {
                            "currency": request.currency.lower(),
                            "unit_amount": int(request.amount * 100),
                            "product_data": {
                                "name": f"Bill: {request.invoice_number}",
                            },
                        },
                        "quantity": 1,
                    }],
                    mode="payment",
                    success_url=f"{frontend_url}/payment/success?session_id={{CHECKOUT_SESSION_ID}}",
                    cancel_url=f"{frontend_url}/payment/cancel",
                    metadata={
                        "order_id": request.order_id,
                        "invoice_number": request.invoice_number,
                        "tenant_name": request.metadata.get("tenant_name", ""),
                    },
                    customer_email=request.customer_email or None,
                )
                logger.info(f"Stripe Checkout Session created: {session.id}")
                return GatewayOrderResponse(
                    success=True,
                    gateway_order_id=session.id,
                    checkout_url=session.url,
                    raw_response=dict(session),
                )
        except stripe.error.StripeError as e:
            logger.error(f"Stripe create_order failed: {e}")
            return GatewayOrderResponse(success=False, error_message=str(e))

    async def verify_payment(self, request: GatewayVerifyRequest) -> GatewayVerifyResponse:
        """
        Verify Stripe webhook event signature.

        Uses stripe.Webhook.construct_event() for HMAC-SHA256 verification.
        Handles both checkout.session.completed and payment_intent.succeeded events.
        """
        try:
            event = stripe.Webhook.construct_event(
                request.raw_payload,
                request.headers.get("Stripe-Signature", ""),
                settings.STRIPE_WEBHOOK_SECRET,
            )

            if event.type == "checkout.session.completed":
                session = event.data.object
                return GatewayVerifyResponse(
                    verified=True,
                    gateway_txn_id=session.payment_intent or session.id,
                    amount=Decimal(str(session.amount_total / 100)),
                    payment_method=(
                        session.payment_method_types[0]
                        if session.payment_method_types
                        else "card"
                    ),
                    raw_response=dict(session),
                )

            elif event.type == "payment_intent.succeeded":
                intent = event.data.object
                return GatewayVerifyResponse(
                    verified=True,
                    gateway_txn_id=intent.id,
                    amount=Decimal(str(intent.amount / 100)),
                    payment_method="upi",
                    raw_response=dict(intent),
                )

            logger.warning(f"Unhandled Stripe event type: {event.type}")
            return GatewayVerifyResponse(
                verified=False,
                error_message=f"Unhandled event type: {event.type}",
            )

        except stripe.error.SignatureVerificationError as e:
            logger.error(f"Stripe webhook signature verification failed: {e}")
            return GatewayVerifyResponse(
                verified=False,
                error_message="Invalid webhook signature",
            )
        except Exception as e:
            logger.error(f"Stripe verify_payment error: {e}")
            return GatewayVerifyResponse(
                verified=False,
                error_message=str(e),
            )

    async def check_status(self, gateway_order_id: str) -> GatewayStatusResponse:
        """
        Check payment status via Stripe API.

        Handles both Checkout Session IDs (cs_...) and PaymentIntent IDs (pi_...).
        """
        try:
            if gateway_order_id.startswith("cs_"):
                session = stripe.checkout.Session.retrieve(gateway_order_id)
                status_map = {
                    "complete": PaymentStatus.SUCCESS,
                    "expired": PaymentStatus.FAILED,
                    "open": PaymentStatus.PENDING,
                }
                return GatewayStatusResponse(
                    status=session.status,
                    mapped_status=status_map.get(session.status, PaymentStatus.PENDING),
                    gateway_txn_id=session.payment_intent or "",
                )
            else:
                intent = stripe.PaymentIntent.retrieve(gateway_order_id)
                status_map = {
                    "succeeded": PaymentStatus.SUCCESS,
                    "canceled": PaymentStatus.FAILED,
                    "requires_payment_method": PaymentStatus.PENDING,
                    "requires_action": PaymentStatus.PROCESSING,
                    "processing": PaymentStatus.PROCESSING,
                }
                return GatewayStatusResponse(
                    status=intent.status,
                    mapped_status=status_map.get(intent.status, PaymentStatus.PENDING),
                    gateway_txn_id=intent.id,
                )
        except stripe.error.StripeError as e:
            logger.error(f"Stripe check_status failed: {e}")
            return GatewayStatusResponse(
                status="error",
                mapped_status=PaymentStatus.FAILED,
                error_message=str(e),
            )

    async def refund(self, request: GatewayRefundRequest) -> GatewayRefundResponse:
        """
        Initiate full or partial refund via Stripe.

        Uses stripe.Refund.create() with the payment_intent ID
        and amount in paise (₹1 = 100 paise).
        """
        try:
            refund = stripe.Refund.create(
                payment_intent=request.gateway_payment_id,
                amount=int(request.amount * 100),  # Convert to paise
                reason="requested_by_customer",
            )
            logger.info(
                f"Stripe refund created: {refund.id} for ₹{request.amount}"
            )
            return GatewayRefundResponse(
                success=True,
                gateway_refund_id=refund.id,
                amount=Decimal(str(refund.amount / 100)),
            )
        except stripe.error.StripeError as e:
            logger.error(f"Stripe refund failed: {e}")
            return GatewayRefundResponse(
                success=False,
                error_message=str(e),
            )
"""
Stripe Gateway implementation for the PaymentGateway abstraction layer.
Uses Checkout Sessions (card) and PaymentIntents (UPI).
"""
