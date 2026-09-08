"""
Unit tests for KOT Phase 4: Order Modification, 86 List enforcement, and Aggregator Webhooks.
"""

import hmac
import hashlib
import json
import time
import uuid
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from app.api.v1.aggregator_webhooks import verify_hmac, SWIGGY_SECRET, ZOMATO_SECRET
from app.services.kot_engine import KOTEngine
from app.db.kot_models import KOTTicket
from app.db.models import Order


def test_hmac_signature_verification():
    """Verify HMAC-SHA256 signature checking for Swiggy/Zomato webhooks."""
    payload = b'{"order_id": "SW-9988", "items": [{"id": "d1", "quantity": 2}]}'

    # Generate valid signature
    valid_sig = hmac.new(SWIGGY_SECRET, payload, hashlib.sha256).hexdigest()
    assert verify_hmac(payload, valid_sig, SWIGGY_SECRET) is True

    # Tampered payload
    tampered_payload = b'{"order_id": "SW-9988", "items": [{"id": "d1", "quantity": 99}]}'
    assert verify_hmac(tampered_payload, valid_sig, SWIGGY_SECRET) is False

    # Invalid secret
    assert verify_hmac(payload, valid_sig, b"wrong_secret") is False


@pytest.mark.asyncio
async def test_order_modification_version_bump():
    """Verify order modification increments order.version and ticket.version."""
    engine = KOTEngine()
    order_id = uuid.uuid4()
    tenant_id = uuid.uuid4()
    ticket_id = uuid.uuid4()

    mock_order = MagicMock()
    mock_order.id = order_id
    mock_order.tenant_id = tenant_id
    mock_order.version = 1

    mock_ticket = MagicMock()
    mock_ticket.id = ticket_id
    mock_ticket.order_id = order_id
    mock_ticket.items_json = [
        {"name": "Biryani", "qty": 1},
        {"name": "Naan", "qty": 2},
    ]
    mock_ticket.version = 1

    mock_db = AsyncMock()

    # Configure scalar_one_or_none for order query and ticket query
    mock_res_order = MagicMock()
    mock_res_order.scalar_one_or_none.return_value = mock_order

    mock_res_ticket = MagicMock()
    mock_res_ticket.scalar_one_or_none.return_value = mock_ticket

    mock_res_active = MagicMock()
    mock_res_active.scalars.return_value.all.return_value = [mock_ticket]

    mock_db.execute.side_effect = [mock_res_order, mock_res_ticket, mock_res_active]

    # Remove index 0 (Biryani)
    res = await engine.modify_order(
        db=mock_db,
        order_id=order_id,
        tenant_id=tenant_id,
        added_items=[],
        removed_indices_by_ticket={ticket_id: [0]},
        reason="Customer changed mind",
    )

    assert mock_order.version == 2
    assert mock_ticket.version == 2
    assert len(mock_ticket.items_json) == 1
    assert mock_ticket.items_json[0]["name"] == "Naan"
