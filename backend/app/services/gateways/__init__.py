"""
Payment Gateway Abstraction Layer — Pluggable Interface.

Defines the abstract base class that ALL payment gateways must implement.
This allows swapping between Mock, Manual, Razorpay, Stripe, or any
future startup partner gateway with ZERO code changes elsewhere.

Architecture:
    PaymentGateway (ABC)
    ├── MockGateway        → For dev/testing
    ├── ManualGateway      → Cash, POS swipe, manual UPI verification
    └── [FuturePartner]    → Your startup partner drops in here

Usage:
    gateway = get_payment_gateway()  # Returns configured implementation
    result = await gateway.create_order(amount=1309.00, metadata={...})
"""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from decimal import Decimal
from enum import Enum
from typing import Any
import uuid


# ---------------------------------------------------------------------------
# Payment Method Enum — All supported methods
# ---------------------------------------------------------------------------
class PaymentMethod(str, Enum):
    CASH = "CASH"
    UPI = "UPI"
    CARD = "CARD"
    POS_SWIPE = "POS_SWIPE"
    BANK_TRANSFER = "BANK_TRANSFER"
    WALLET = "WALLET"
    SPLIT = "SPLIT"


# ---------------------------------------------------------------------------
# Payment Status — Full State Machine
# ---------------------------------------------------------------------------
class PaymentStatus(str, Enum):
    CREATED = "CREATED"           # Invoice generated, no method chosen yet
    PENDING = "PENDING"           # Method selected, awaiting action
    PROCESSING = "PROCESSING"     # Gateway contacted, awaiting confirmation
    SUCCESS = "SUCCESS"           # Payment confirmed
    FAILED = "FAILED"             # Gateway rejected
    RETRY = "RETRY"               # Auto-retry in progress
    ABANDONED = "ABANDONED"       # Max retries exhausted
    REFUND_REQUESTED = "REFUND_REQUESTED"
    REFUNDED = "REFUNDED"
    REFUND_DENIED = "REFUND_DENIED"
    SETTLED = "SETTLED"           # Day-end settlement completed


# ---------------------------------------------------------------------------
# Data Classes — Gateway Request/Response
# ---------------------------------------------------------------------------
@dataclass
class GatewayOrderRequest:
    """Request to create a payment order with a gateway."""
    amount: Decimal
    currency: str = "INR"
    order_id: str = ""                    # Our internal order ID
    invoice_number: str = ""
    customer_name: str = ""
    customer_phone: str = ""
    customer_email: str = ""
    payment_method: PaymentMethod = PaymentMethod.UPI
    metadata: dict[str, Any] = field(default_factory=dict)

    def __post_init__(self):
        if not self.order_id:
            self.order_id = str(uuid.uuid4())


@dataclass
class GatewayOrderResponse:
    """Response from gateway after creating a payment order."""
    success: bool
    gateway_order_id: str = ""           # Gateway's order/transaction ID
    checkout_url: str = ""               # Redirect URL for online payment
    qr_data: str = ""                    # UPI QR string if applicable
    client_secret: str = ""              # For JS SDK integration
    error_message: str = ""
    raw_response: dict[str, Any] = field(default_factory=dict)


@dataclass
class GatewayVerifyRequest:
    """Request to verify a payment with the gateway."""
    gateway_order_id: str
    gateway_payment_id: str = ""
    gateway_signature: str = ""
    raw_payload: bytes = b""
    headers: dict[str, str] = field(default_factory=dict)


@dataclass
class GatewayVerifyResponse:
    """Response after verifying a payment."""
    verified: bool
    gateway_txn_id: str = ""
    amount: Decimal = Decimal("0")
    payment_method: str = ""
    error_message: str = ""
    raw_response: dict[str, Any] = field(default_factory=dict)


@dataclass
class GatewayRefundRequest:
    """Request to refund a payment."""
    gateway_payment_id: str
    amount: Decimal                       # Full or partial refund
    reason: str = ""


@dataclass
class GatewayRefundResponse:
    """Response from refund request."""
    success: bool
    gateway_refund_id: str = ""
    amount: Decimal = Decimal("0")
    error_message: str = ""


@dataclass
class GatewayStatusResponse:
    """Response for checking payment status."""
    status: str                           # Gateway-specific status string
    mapped_status: PaymentStatus          # Our internal status
    amount: Decimal = Decimal("0")
    gateway_txn_id: str = ""
    payment_method: str = ""
    error_message: str = ""


# ---------------------------------------------------------------------------
# Abstract Base Class — All gateways implement this
# ---------------------------------------------------------------------------
class PaymentGateway(ABC):
    """
    Abstract Payment Gateway Interface.
    
    Every gateway (Mock, Manual, Razorpay, Stripe, YourStartupPartner)
    MUST implement these 5 methods. Everything else in the codebase
    only talks to this interface — never directly to a gateway SDK.
    """

    @property
    @abstractmethod
    def provider_name(self) -> str:
        """Return the gateway provider name (e.g., 'mock', 'manual', 'razorpay')."""
        ...

    @abstractmethod
    async def create_order(self, request: GatewayOrderRequest) -> GatewayOrderResponse:
        """
        Create a payment order/intent with the gateway.
        
        For online gateways: Creates a checkout session and returns URL/SDK config.
        For manual gateways: Returns success with status PENDING for staff verification.
        """
        ...

    @abstractmethod
    async def verify_payment(self, request: GatewayVerifyRequest) -> GatewayVerifyResponse:
        """
        Verify a payment (webhook signature check or manual verification).
        
        For online gateways: Verifies webhook signature + payment status.
        For manual gateways: Staff marks payment as verified.
        """
        ...

    @abstractmethod
    async def check_status(self, gateway_order_id: str) -> GatewayStatusResponse:
        """
        Check current status of a payment order with the gateway.
        
        Used for polling or reconciliation.
        """
        ...

    @abstractmethod
    async def refund(self, request: GatewayRefundRequest) -> GatewayRefundResponse:
        """
        Request a refund for a completed payment.
        
        For online gateways: Initiates refund via gateway API.
        For manual gateways: Records refund for cash return tracking.
        """
        ...

    async def generate_upi_qr(
        self,
        amount: Decimal,
        merchant_upi_id: str,
        merchant_name: str,
        txn_ref: str = "",
    ) -> str:
        """
        Generate UPI QR string (optional, default implementation).
        
        Override in gateways that provide dynamic QR (e.g., Razorpay).
        Default: Static UPI deep-link string.
        """
        ref = txn_ref or f"MK-{uuid.uuid4().hex[:8].upper()}"
        return (
            f"upi://pay?"
            f"pa={merchant_upi_id}"
            f"&pn={merchant_name.replace(' ', '%20')}"
            f"&am={amount:.2f}"
            f"&cu=INR"
            f"&tn=MenuKit%20Bill"
            f"&tr={ref}"
        )
