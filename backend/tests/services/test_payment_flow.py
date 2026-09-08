"""
Unit tests for atomic payment verification and status lifecycle flow.
"""

from decimal import Decimal
import pytest
from app.services.gateways.mock_gateway import MockGateway
from app.services.gateways import GatewayOrderRequest, PaymentMethod


@pytest.mark.asyncio
async def test_mock_gateway_create_order():
    gateway = MockGateway()
    req = GatewayOrderRequest(
        amount=Decimal("1500.00"),
        order_id="ord-test-1",
        invoice_number="INV-TEST-001",
        payment_method=PaymentMethod.CARD,
    )
    res = await gateway.create_order(req)
    assert res.success is True
    assert res.gateway_order_id.startswith("mock_ord_")
