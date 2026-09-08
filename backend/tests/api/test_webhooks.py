"""
Unit tests for Stripe Webhook router signature verification.
"""

from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.api.v1.webhooks import router
from app.core.config import settings

app = FastAPI()
app.include_router(router, prefix="/api/v1")

client = TestClient(app)


def test_stripe_webhook_missing_signature():
    # Force Stripe gateway provider setting for test
    settings.PAYMENT_GATEWAY = "stripe"
    response = client.post("/api/v1/webhooks/stripe", content=b"{}")
    assert response.status_code == 400
    assert "Invalid webhook signature" in response.json()["detail"]
