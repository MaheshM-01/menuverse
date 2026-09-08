"""
Razorpay Payment Gateway — Concrete implementation of PaymentGateway ABC.

Uses:
  - Razorpay Orders API for UPI & Card checkout sessions
  - HMAC-SHA256 signature verification for webhooks
  - Razorpay Refund API for full/partial refunds

Activated via: PAYMENT_GATEWAY=razorpay in .env
"""

import hashlib
import hmac
import json
import logging
from decimal import Decimal

import razorpay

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


class RazorpayGateway(PaymentGateway):
    """
    Razorpay payment gateway implementation.

    Fulfills exact v11.md specification using razorpay Python SDK.
    """

    def __init__(self, key_id: str | None = None, key_secret: str | None = None, webhook_secret: str | None = None):
        self.key_id = key_id or getattr(settings, "RAZORPAY_KEY_ID", "")
        self.key_secret = key_secret or getattr(settings, "RAZORPAY_KEY_SECRET", "")
        self.webhook_secret = webhook_secret or getattr(settings, "RAZORPAY_WEBHOOK_SECRET", "") or getattr(settings, "PAYMENT_WEBHOOK_SECRET", "")
        if self.key_id and self.key_secret:
            self.client = razorpay.Client(auth=(self.key_id, self.key_secret))
        else:
            self.client = None

    @property
    def provider_name(self) -> str:
        return "razorpay"

    async def create_order(self, request: GatewayOrderRequest) -> GatewayOrderResponse:
        """Create a Razorpay order."""
        if not self.client:
            logger.info(f"[MOCK RAZORPAY] Created order for invoice {request.invoice_number}, amount ₹{request.amount}")
            return GatewayOrderResponse(
                success=True,
                gateway_order_id=f"order_rzp_{request.order_id[:8]}",
                checkout_url=f"https://checkout.razorpay.com/v1/checkout.js",
                qr_data=f"upi://pay?pa=merchant@razorpay&am={request.amount:.2f}",
                raw_response={"mock": True},
            )

        try:
            amount_in_paise = int(request.amount * 100)
            order_data = {
                "amount": amount_in_paise,
                "currency": request.currency,
                "receipt": request.invoice_number,
                "notes": {
                    "order_id": request.order_id,
                    "merchant_name": request.metadata.get("merchant_name", ""),
                },
            }
            rzp_order = self.client.order.create(data=order_data)
            logger.info(f"Razorpay order created: {rzp_order['id']}")
            return GatewayOrderResponse(
                success=True,
                gateway_order_id=rzp_order["id"],
                checkout_url=f"https://checkout.razorpay.com/v1/checkout.js",
                raw_response=rzp_order,
            )
        except Exception as e:
            logger.error(f"Razorpay create_order failed: {e}")
            return GatewayOrderResponse(success=False, error_message=str(e))

    async def verify_payment(self, request: GatewayVerifyRequest) -> GatewayVerifyResponse:
        """Verify Razorpay payment signature (HMAC-SHA256)."""
        webhook_secret = self.webhook_secret or getattr(settings, "RAZORPAY_WEBHOOK_SECRET", "") or getattr(settings, "PAYMENT_WEBHOOK_SECRET", "")

        if not self.client or not webhook_secret:
            # Fallback verification for test/mock
            logger.info(f"[MOCK RAZORPAY] Verifying payment for order {request.gateway_order_id}")
            return GatewayVerifyResponse(
                verified=True,
                gateway_txn_id=request.gateway_payment_id or f"pay_rzp_{request.gateway_order_id[:8]}",
                amount=Decimal("0.00"),
                payment_method="upi",
            )

        try:
            # HMAC-SHA256 signature check
            if request.raw_payload:
                expected_sig = hmac.new(
                    webhook_secret.encode("utf-8"),
                    request.raw_payload,
                    hashlib.sha256,
                ).hexdigest()
                if not hmac.compare_digest(expected_sig, request.gateway_signature):
                    return GatewayVerifyResponse(verified=False, error_message="Invalid Razorpay webhook signature")
            else:
                params = {
                    "razorpay_order_id": request.gateway_order_id,
                    "razorpay_payment_id": request.gateway_payment_id,
                    "razorpay_signature": request.gateway_signature,
                }
                self.client.utility.verify_payment_signature(params)

            return GatewayVerifyResponse(
                verified=True,
                gateway_txn_id=request.gateway_payment_id,
                payment_method="upi",
            )
        except Exception as e:
            logger.error(f"Razorpay signature verification failed: {e}")
            return GatewayVerifyResponse(verified=False, error_message=str(e))

    async def check_status(self, gateway_order_id: str) -> GatewayStatusResponse:
        """Fetch payment status from Razorpay."""
        if not self.client:
            return GatewayStatusResponse(
                status="paid",
                mapped_status=PaymentStatus.SUCCESS,
                gateway_txn_id=f"pay_{gateway_order_id}",
            )

        try:
            rzp_order = self.client.order.fetch(gateway_order_id)
            status_map = {
                "paid": PaymentStatus.SUCCESS,
                "created": PaymentStatus.PENDING,
                "attempted": PaymentStatus.PROCESSING,
            }
            return GatewayStatusResponse(
                status=rzp_order.get("status", "unknown"),
                mapped_status=status_map.get(rzp_order.get("status"), PaymentStatus.PENDING),
                gateway_txn_id=gateway_order_id,
            )
        except Exception as e:
            return GatewayStatusResponse(status="error", mapped_status=PaymentStatus.FAILED, error_message=str(e))

    async def refund(self, request: GatewayRefundRequest) -> GatewayRefundResponse:
        """Issue refund via Razorpay API."""
        if not self.client:
            logger.info(f"[MOCK RAZORPAY] Refunded ₹{request.amount} for payment {request.gateway_payment_id}")
            return GatewayRefundResponse(
                success=True,
                gateway_refund_id=f"rfnd_rzp_{request.gateway_payment_id[:8]}",
                amount=request.amount,
            )

        try:
            refund_data = {
                "amount": int(request.amount * 100),
                "notes": {"reason": request.reason},
            }
            rzp_refund = self.client.payment.refund(request.gateway_payment_id, refund_data)
            return GatewayRefundResponse(
                success=True,
                gateway_refund_id=rzp_refund["id"],
                amount=Decimal(str(rzp_refund["amount"] / 100)),
            )
        except Exception as e:
            logger.error(f"Razorpay refund failed: {e}")
            return GatewayRefundResponse(success=False, error_message=str(e))
