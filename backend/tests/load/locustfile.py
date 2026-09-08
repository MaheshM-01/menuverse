"""
Locust Load Test Script — 200 RPS Concurrency Verification for MenuKit Billing.
"""

from locust import HttpUser, task, between
import uuid


class BillingUser(HttpUser):
    wait_time = between(1, 3)

    @task(3)
    def check_health(self):
        self.client.get("/health")

    @task(1)
    def initiate_payment(self):
        headers = {
            "Idempotency-Key": str(uuid.uuid4()),
            "Content-Type": "application/json",
        }
        payload = {
            "order_id": "00000000-0000-0000-0000-000000000001",
            "payment_method": "CARD",
            "amount": 1100.00,
        }
        self.client.post("/api/v1/payments/initiate", json=payload, headers=headers)
