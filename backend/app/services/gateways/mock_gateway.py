"""
Mock Payment Gateway — For Development & Testing.

Simulates all payment flows without any external API calls.
Configurable success/failure rate for testing error handling.
"""

import uuid
from decimal import Decimal

from app.services.gateways import (
    GatewayOrderRequest,
    GatewayOrderResponse,
    GatewayRefundRequest,
    GatewayRefundResponse,
    GatewayStatusResponse,
    GatewayVerifyRequest,
    GatewayVerifyResponse,
    PaymentGateway,
    PaymentStatus,
)


class MockGateway(PaymentGateway):
    """
    Mock gateway for dev/testing. All payments succeed instantly.
    
    Use `force_fail=True` to simulate payment failures.
    """

    def __init__(self, force_fail: bool = False):
        self._force_fail = force_fail
        self._orders: dict[str, dict] = {}  # In-memory store

    @property
    def provider_name(self) -> str:
        return "mock"

    async def create_order(self, request: GatewayOrderRequest) -> GatewayOrderResponse:
        """Create a mock payment order — instant success."""
        gateway_order_id = f"mock_ord_{uuid.uuid4().hex[:12]}"
        client_secret = f"{gateway_order_id}_secret_{uuid.uuid4().hex[:8]}"

        if self._force_fail:
            return GatewayOrderResponse(
                success=False,
                error_message="Mock gateway: forced failure for testing",
            )

        # Store for status checks
        self._orders[gateway_order_id] = {
            "amount": request.amount,
            "status": "created",
            "method": request.payment_method.value,
            "order_id": request.order_id,
        }

        return GatewayOrderResponse(
            success=True,
            gateway_order_id=gateway_order_id,
            client_secret=client_secret,
            checkout_url=f"http://localhost:3000/mock-pay/{gateway_order_id}",
            qr_data=await self.generate_upi_qr(
                amount=request.amount,
                merchant_upi_id="mockrestaurant@upi",
                merchant_name="Mock Restaurant",
                txn_ref=gateway_order_id,
            ),
        )

    async def verify_payment(self, request: GatewayVerifyRequest) -> GatewayVerifyResponse:
        """Mock verification — always succeeds unless force_fail."""
        if self._force_fail:
            return GatewayVerifyResponse(
                verified=False,
                error_message="Mock gateway: forced verification failure",
            )

        order_data = self._orders.get(request.gateway_order_id, {})
        amount = order_data.get("amount", Decimal("0"))

        # Mark as paid
        if request.gateway_order_id in self._orders:
            self._orders[request.gateway_order_id]["status"] = "paid"

        return GatewayVerifyResponse(
            verified=True,
            gateway_txn_id=f"mock_txn_{uuid.uuid4().hex[:12]}",
            amount=amount,
            payment_method=order_data.get("method", "UPI"),
        )

    async def check_status(self, gateway_order_id: str) -> GatewayStatusResponse:
        """Check mock order status."""
        order_data = self._orders.get(gateway_order_id)
        if not order_data:
            return GatewayStatusResponse(
                status="not_found",
                mapped_status=PaymentStatus.FAILED,
                error_message=f"Mock order {gateway_order_id} not found",
            )

        status = order_data.get("status", "created")
        mapped = {
            "created": PaymentStatus.PENDING,
            "paid": PaymentStatus.SUCCESS,
            "failed": PaymentStatus.FAILED,
            "refunded": PaymentStatus.REFUNDED,
        }.get(status, PaymentStatus.PENDING)

        return GatewayStatusResponse(
            status=status,
            mapped_status=mapped,
            amount=order_data.get("amount", Decimal("0")),
            gateway_txn_id=f"mock_txn_{gateway_order_id}",
            payment_method=order_data.get("method", ""),
        )

    async def refund(self, request: GatewayRefundRequest) -> GatewayRefundResponse:
        """Mock refund — always succeeds."""
        if self._force_fail:
            return GatewayRefundResponse(
                success=False,
                error_message="Mock gateway: forced refund failure",
            )

        return GatewayRefundResponse(
            success=True,
            gateway_refund_id=f"mock_ref_{uuid.uuid4().hex[:12]}",
            amount=request.amount,
        )
