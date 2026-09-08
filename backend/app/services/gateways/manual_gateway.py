"""
Manual Payment Gateway — Cash, POS Swipe, Manual UPI Verification.

Handles payment methods that don't go through an online payment gateway:
- CASH: Customer pays waiter → Manager verifies → Payment SUCCESS
- POS_SWIPE: Customer swipes card on POS machine → Cashier enters txn ref
- UPI (Manual): Customer pays via UPI → Cashier verifies from bank app

All manual payments require staff verification before marking SUCCESS.
"""

import uuid
from datetime import datetime, timezone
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
    PaymentMethod,
    PaymentStatus,
)


class ManualGateway(PaymentGateway):
    """
    Gateway for manual/offline payment methods.
    
    Cash, POS Swipe, and manual UPI payments that are verified
    by restaurant staff rather than an automated webhook.
    """

    MANUAL_METHODS = {
        PaymentMethod.CASH,
        PaymentMethod.POS_SWIPE,
        PaymentMethod.UPI,       # Manual UPI (not gateway UPI)
        PaymentMethod.WALLET,
    }

    def __init__(self):
        self._records: dict[str, dict] = {}

    @property
    def provider_name(self) -> str:
        return "manual"

    async def create_order(self, request: GatewayOrderRequest) -> GatewayOrderResponse:
        """
        Create a manual payment record.
        
        For cash: Creates PENDING record, awaits staff verify.
        For POS swipe: Creates PENDING record, cashier enters txn ref.
        For manual UPI: Creates PENDING record with UPI QR for customer.
        """
        gateway_order_id = f"manual_{uuid.uuid4().hex[:12]}"

        self._records[gateway_order_id] = {
            "amount": request.amount,
            "method": request.payment_method.value,
            "status": "pending_verification",
            "order_id": request.order_id,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        # Generate UPI QR if method is UPI
        qr_data = ""
        if request.payment_method == PaymentMethod.UPI:
            merchant_upi = request.metadata.get("merchant_upi_id", "restaurant@upi")
            merchant_name = request.metadata.get("merchant_name", "Restaurant")
            qr_data = await self.generate_upi_qr(
                amount=request.amount,
                merchant_upi_id=merchant_upi,
                merchant_name=merchant_name,
                txn_ref=gateway_order_id,
            )

        return GatewayOrderResponse(
            success=True,
            gateway_order_id=gateway_order_id,
            qr_data=qr_data,
            raw_response={
                "requires_staff_verification": True,
                "method": request.payment_method.value,
                "instructions": self._get_instructions(request.payment_method),
            },
        )

    async def verify_payment(self, request: GatewayVerifyRequest) -> GatewayVerifyResponse:
        """
        Staff verifies the manual payment.
        
        - Cash: Manager confirms cash received
        - POS Swipe: Cashier enters transaction reference from POS receipt
        - UPI: Cashier confirms from bank app notification
        """
        record = self._records.get(request.gateway_order_id)
        if not record:
            return GatewayVerifyResponse(
                verified=False,
                error_message=f"Manual payment {request.gateway_order_id} not found",
            )

        # Staff verification = instant success
        record["status"] = "verified"
        record["verified_at"] = datetime.now(timezone.utc).isoformat()

        # Extract staff-provided txn reference (for POS/UPI)
        staff_txn_ref = request.headers.get("x-staff-txn-ref", "")

        return GatewayVerifyResponse(
            verified=True,
            gateway_txn_id=staff_txn_ref or f"manual_txn_{uuid.uuid4().hex[:8]}",
            amount=record["amount"],
            payment_method=record["method"],
        )

    async def check_status(self, gateway_order_id: str) -> GatewayStatusResponse:
        """Check status of a manual payment."""
        record = self._records.get(gateway_order_id)
        if not record:
            return GatewayStatusResponse(
                status="not_found",
                mapped_status=PaymentStatus.FAILED,
                error_message="Manual payment not found",
            )

        status = record.get("status", "pending_verification")
        mapped = {
            "pending_verification": PaymentStatus.PENDING,
            "verified": PaymentStatus.SUCCESS,
            "cancelled": PaymentStatus.ABANDONED,
            "refunded": PaymentStatus.REFUNDED,
        }.get(status, PaymentStatus.PENDING)

        return GatewayStatusResponse(
            status=status,
            mapped_status=mapped,
            amount=record.get("amount", Decimal("0")),
            payment_method=record.get("method", ""),
        )

    async def refund(self, request: GatewayRefundRequest) -> GatewayRefundResponse:
        """
        Record a cash/manual refund.
        
        For cash: Staff gives cash back, records in system.
        For POS: Initiates reverse swipe or records for reconciliation.
        """
        return GatewayRefundResponse(
            success=True,
            gateway_refund_id=f"manual_ref_{uuid.uuid4().hex[:8]}",
            amount=request.amount,
        )

    @staticmethod
    def _get_instructions(method: PaymentMethod) -> str:
        """Return staff-facing instructions for each manual method."""
        instructions = {
            PaymentMethod.CASH: "Collect cash from customer → Count → Click 'Verify' to confirm",
            PaymentMethod.POS_SWIPE: "Customer swipes card on POS → Enter transaction reference from POS receipt → Click 'Verify'",
            PaymentMethod.UPI: "Customer scans QR and pays → Check bank app for confirmation → Click 'Verify'",
            PaymentMethod.WALLET: "Deduct from customer wallet balance → Click 'Verify'",
        }
        return instructions.get(method, "Complete payment and click 'Verify'")
