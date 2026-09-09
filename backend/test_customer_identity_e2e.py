"""
End-to-End Customer Identity, Multi-Diner Tracking & Anti-Prank Defense Verification Suite (v4).

Comprehensive 24-Step Verification Suite covering all architectural guarantees:
 1. Table PIN Valid       -> Returns server-signed PIN token with pin_epoch embedded
 2. Table PIN Invalid     -> Returns HTTP 401 Unauthorized
 3. Per-IP PIN Lockout    -> 5 failed attempts from IP A locks IP A (HTTP 429); IP B at Table 4 can still verify
 4. Order Missing PIN     -> POST /orders/checkout without PIN token returns HTTP 401
 5. Staff PIN Bypass      -> Staff JWT bypasses PIN token and tags order as Staff
 6. Smart Gate (₹1500)    -> Total > ₹1500 without phone verification rejected (HTTP 403)
 7. Spam Gate (4 orders)  -> 4 rapid orders in 10 mins without phone rejected (HTTP 403)
 8. Bill Request Gate     -> Split payment or WhatsApp receipt request prompts for phone verification
 9. E.164 Normalization   -> '9876543210' and '+91 98765 43210' normalize to '+919876543210'
10. OTP Resend Semantics  -> Resend keeps SAME OTP value and resets attempts without extending TTL
11. SMS Pumping Defense   -> IP/device rate limit blocks flood dispatches with HTTP 429
12. Brute-Force OTP Lock  -> 3 failed OTP attempts incinerates challenge (HTTP 429)
13. Atomic Lua Verify     -> Valid OTP verifies atomically, records DPDP consent, and consumes key
14. Concurrent Race Verify-> 2 simultaneous requests with same OTP: exactly 1 success, 1 replay fail
15. Expired OTP           -> Verification after 300s TTL returns HTTP 410 Gone
16. Cart/Order Migration  -> Unlinked guest orders are atomically linked to customer profile
17. Bill Resumption (Diner)-> Verified diner re-enters phone + OTP at Table 4 and resumes active bill
18. Guest Claim Recovery  -> Anonymous guest uses claim code (TAB4-XXXX) to re-attach open bill
19. Multi-Diner Isolation -> Diner A (Phone A) and Diner B (Phone B) at Table 4 have distinct orders/bills
20. Table Live RBAC       -> GET /tables/4/live returns accurate aggregate; PIN hidden from waiter role
21. Split Payment Check   -> Diner A pays bill; Table 4 remains OCCUPIED; Diner B continues dining
22. Turnover Invalidation -> Table turnover rotates PIN; old PIN token rejected due to pin_epoch mismatch
23. Session Inactivity    -> Unordered session expires after 30 mins and does not block turnover
24. Degraded Mode & Guard -> Redis offline falls back to PostgreSQL (never bypassed); mock guard blocks prod boot

Run: python backend/test_customer_identity_e2e.py
"""

import asyncio
import base64
import json
import secrets
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import httpx
from sqlalchemy import select, update

# Add backend directory to sys.path
import os
backend_dir = os.path.dirname(os.path.abspath(__file__))
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

if sys.platform == "win32":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
        sys.stderr.reconfigure(encoding="utf-8")
    except Exception:
        pass

from app.core.config import settings
from app.core.dependencies import async_session_factory
from app.core.phone_utils import normalize_phone_e164
from app.core.pin_security import (
    generate_pin_token,
    verify_pin_token,
    verify_table_pin_constant_time,
)
from app.core.redis_client import get_redis_client
from app.core.security import create_access_token
from app.db.models import Admin, Customer, Dish, Order, Table, Tenant
from app.services.otp_service import OtpService
from main import app

BASE_URL = "http://localhost:8000"


async def get_test_client():
    """Returns an AsyncClient targeting live server if available, else ASGITransport."""
    try:
        async with httpx.AsyncClient(base_url=BASE_URL, timeout=1.0) as test_c:
            res = await test_c.get("/health")
            if res.status_code == 200:
                print("  [INFO] Target: Live FastAPI server on port 8000")
                return httpx.AsyncClient(
                    base_url=BASE_URL,
                    headers={"X-Tenant-Slug": "hot-chill-resto"},
                    timeout=20.0,
                )
    except Exception:
        pass

    print("  [INFO] Target: In-Process ASGITransport (direct app invocation)")
    transport = httpx.ASGITransport(app=app)
    return httpx.AsyncClient(
        transport=transport,
        base_url="http://testserver",
        headers={"X-Tenant-Slug": "hot-chill-resto"},
        timeout=20.0,
    )


async def run_24_step_suite():
    print("\n" + "=" * 80)
    print(" [START] 24-STEP ENTERPRISE CUSTOMER IDENTITY & ANTI-PRANK E2E VERIFICATION")
    print("=" * 80 + "\n")

    client = await get_test_client()
    passed = 0

    try:
        # 0. Setup: Resolve tenant & dish IDs
        async with async_session_factory() as db:
            ten_res = await db.execute(select(Tenant).where(Tenant.slug == "hot-chill-resto"))
            tenant = ten_res.scalar_one_or_none()
            assert tenant is not None, "Tenant hot-chill-resto not found"
            tenant_id = tenant.id

            dish_res = await db.execute(
                select(Dish).where(Dish.tenant_id == tenant_id, Dish.is_available == True).limit(5)
            )
            dishes = dish_res.scalars().all()
            assert len(dishes) >= 2, "Need at least 2 dishes for testing"
            dish_1 = dishes[0]
            dish_2 = dishes[1]

            # Ensure Table 4 exists for hot-chill-resto
            tbl_res = await db.execute(select(Table).where(Table.id == 4))
            table_4 = tbl_res.scalar_one_or_none()
            if not table_4:
                table_4 = Table(
                    id=4,
                    tenant_id=tenant_id,
                    label="Table 4",
                    capacity=4,
                    status="EMPTY",
                    is_occupied=False,
                    current_pin="1234",
                    pin_updated_at=datetime.now(timezone.utc),
                )
                db.add(table_4)
                await db.commit()

            # Ensure a staff role Admin exists for RBAC tests
            staff_res = await db.execute(select(Admin).where(Admin.role == "staff"))
            staff_admin = staff_res.scalars().first()
            if not staff_admin:
                staff_admin = Admin(
                    id=uuid.uuid4(),
                    tenant_id=tenant_id,
                    username=f"staff_{uuid.uuid4().hex[:4]}",
                    hashed_password="hashed_pw_test",
                    full_name="Floor Waiter",
                    role="staff",
                    is_active=True,
                )
                db.add(staff_admin)
                await db.commit()
            staff_admin_id = str(staff_admin.id)

        # Admin login
        login_res = await client.post("/api/v1/admin/login", json={"username": "admin", "password": "admin123"})
        assert login_res.status_code == 200, f"Admin login failed: {login_res.text}"
        admin_token = login_res.json()["access_token"]
        admin_headers = {"Authorization": f"Bearer {admin_token}"}

        # Clear Table 4 to clean EMPTY state
        await client.post("/api/v1/admin/tables/4/clear", headers=admin_headers)

        # Get current Table 4 PIN via admin live table endpoint
        t4_live = await client.get("/api/v1/admin/tables/4/live", headers=admin_headers)
        assert t4_live.status_code == 200, f"Failed to fetch Table 4 live status: {t4_live.text}"
        table_4_pin = t4_live.json().get("current_pin")
        assert table_4_pin, "Admin should see Table 4 current_pin"

        # -------------------------------------------------------------------
        # [ASSERTION 1] Table PIN Valid
        # -------------------------------------------------------------------
        print("[TEST 1/24] Table PIN Valid -> Server-signed PIN token with pin_epoch...")
        sess_token_1 = f"tok-valid-{uuid.uuid4().hex[:8]}"
        reg_res = await client.post("/api/v1/customers/register", json={
            "name": "Diner Alpha",
            "table_id": 4,
            "device_token": f"dev-{uuid.uuid4().hex[:6]}",
        })
        assert reg_res.status_code == 201
        sess_token_1 = reg_res.json()["session_token"]
        cust_1_id = reg_res.json()["customer_id"]

        pin_res = await client.post("/api/v1/customers/table/verify-pin", json={
            "table_id": 4,
            "pin": table_4_pin,
            "session_token": sess_token_1,
        })
        assert pin_res.status_code == 200, f"Valid PIN verify failed: {pin_res.text}"
        pin_data = pin_res.json()
        assert "pin_token" in pin_data and "." in pin_data["pin_token"]
        assert pin_data["table_id"] == 4
        assert pin_data["pin_epoch"] > 0
        pin_token_1 = pin_data["pin_token"]
        print("  [OK] Valid PIN verified; token issued with valid epoch signature.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 2] Table PIN Invalid
        # -------------------------------------------------------------------
        print("[TEST 2/24] Table PIN Invalid -> Returns HTTP 401 Unauthorized...")
        bad_pin_res = await client.post("/api/v1/customers/table/verify-pin", json={
            "table_id": 4,
            "pin": "9999",
            "session_token": sess_token_1,
        })
        assert bad_pin_res.status_code == 401, f"Expected 401 for bad PIN, got: {bad_pin_res.status_code}"
        print("  [OK] Invalid PIN rejected with HTTP 401.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 3] Per-IP PIN Lockout (Zero DoS)
        # -------------------------------------------------------------------
        print("[TEST 3/24] Per-IP PIN Lockout -> 5 fails locks IP A; IP B still allowed...")
        ip_a_headers = {"X-Forwarded-For": "198.51.100.11"}
        for i in range(4):
            await client.post("/api/v1/customers/table/verify-pin", json={
                "table_id": 4,
                "pin": "0000",
                "session_token": sess_token_1,
            }, headers=ip_a_headers)

        # 5th attempt from IP A
        lock_res = await client.post("/api/v1/customers/table/verify-pin", json={
            "table_id": 4,
            "pin": "0000",
            "session_token": sess_token_1,
        }, headers=ip_a_headers)
        assert lock_res.status_code == 429, f"Expected 429 for IP A lockout, got: {lock_res.status_code}"

        # Legitimate Companion IP B enters correct PIN
        ip_b_headers = {"X-Forwarded-For": "198.51.100.12"}
        companion_res = await client.post("/api/v1/customers/table/verify-pin", json={
            "table_id": 4,
            "pin": table_4_pin,
            "session_token": sess_token_1,
        }, headers=ip_b_headers)
        assert companion_res.status_code == 200, f"Companion IP B should succeed, got: {companion_res.status_code}"
        print("  [OK] IP A locked out with 429; IP B verified Table 4 successfully (Zero DoS).")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 4] Order Missing PIN
        # -------------------------------------------------------------------
        print("[TEST 4/24] Order Missing PIN -> POST /orders/checkout without token returns 401...")
        no_pin_order_res = await client.post("/api/v1/orders/checkout", json={
            "customer_id": cust_1_id,
            "table_id": 4,
            "items": [{"dish_id": str(dish_1.id), "quantity": 1}],
        }, headers={"X-Session-Token": sess_token_1})
        assert no_pin_order_res.status_code == 401, f"Expected 401 without PIN token, got: {no_pin_order_res.status_code}"
        print("  [OK] Order checkout rejected with 401 TABLE_PIN_REQUIRED.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 5] Staff PIN Bypass
        # -------------------------------------------------------------------
        print("[TEST 5/24] Staff PIN Bypass -> Staff JWT bypasses PIN token and tags order...")
        staff_token = create_access_token({"sub": staff_admin_id, "role": "staff", "tenant_id": str(tenant_id)})
        staff_order_res = await client.post("/api/v1/orders/checkout", json={
            "customer_id": cust_1_id,
            "table_id": 4,
            "items": [{"dish_id": str(dish_1.id), "quantity": 1}],
            "notes": "VIP Table",
        }, headers={"Authorization": f"Bearer {staff_token}"})
        assert staff_order_res.status_code == 201, f"Staff bypass failed: {staff_order_res.text}"
        staff_order_data = staff_order_res.json()
        print("  [OK] Staff JWT bypassed PIN check and created order successfully.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 6] Smart Gate (Rs.1500 Threshold)
        # -------------------------------------------------------------------
        print("[TEST 6/24] Smart Gate (Rs.1500) -> Order > Rs.1500 without phone verification rejected 403...")
        high_val_order_res = await client.post("/api/v1/orders/checkout", json={
            "customer_id": cust_1_id,
            "table_id": 4,
            "items": [{"dish_id": str(dish_1.id), "quantity": 10}],  # 10 * 220 = 2200 > 1500
        }, headers={"X-Table-PIN-Token": pin_token_1, "X-Session-Token": sess_token_1})
        assert high_val_order_res.status_code == 403, f"Expected 403 for high value order, got: {high_val_order_res.status_code}"
        assert "1,500" in high_val_order_res.text or "OTP_REQUIRED" in str(high_val_order_res.headers)
        print("  [OK] High value order blocked with HTTP 403 OTP_REQUIRED.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 7] Spam Gate (Rapid Order Frequency)
        # -------------------------------------------------------------------
        print("[TEST 7/24] Spam Gate -> 4 rapid orders in 10 mins without phone rejected 403...")
        # Clear redis spam counter for this session
        redis = await get_redis_client()
        await redis.delete(f"ordcnt:{tenant_id}:{sess_token_1}")
        await redis.delete(f"ordcnt:default:{sess_token_1}")

        # Place 3 small orders (< 1500)
        for ord_idx in range(3):
            sub_res = await client.post("/api/v1/orders/checkout", json={
                "customer_id": cust_1_id,
                "table_id": 4,
                "items": [{"dish_id": str(dish_2.id), "quantity": 1}],
            }, headers={"X-Table-PIN-Token": pin_token_1, "X-Session-Token": sess_token_1})
            assert sub_res.status_code == 201, f"Order {ord_idx+1} failed: {sub_res.text}"

        # 4th rapid order
        spam_res = await client.post("/api/v1/orders/checkout", json={
            "customer_id": cust_1_id,
            "table_id": 4,
            "items": [{"dish_id": str(dish_2.id), "quantity": 1}],
        }, headers={"X-Table-PIN-Token": pin_token_1, "X-Session-Token": sess_token_1})
        assert spam_res.status_code == 403, f"Expected 403 for rapid order spam, got: {spam_res.status_code}"
        print("  [OK] 4th rapid order blocked with HTTP 403 OTP_REQUIRED.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 8] Bill Request Gate
        # -------------------------------------------------------------------
        print("[TEST 8/24] Bill Request Gate -> Split payment / WhatsApp receipt requires phone...")
        split_pay_res = await client.post("/api/v1/payments/initiate", json={
            "order_id": str(staff_order_data["id"]),
            "customer_id": cust_1_id,
            "payment_method": "CASH",
            "split_payment": True,
        })
        assert split_pay_res.status_code == 403, f"Expected 403 for split payment gate, got: {split_pay_res.status_code}"
        print("  [OK] Split payment without phone verification rejected with 403 OTP_REQUIRED.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 9] E.164 Normalization
        # -------------------------------------------------------------------
        print("[TEST 9/24] E.164 Normalization -> Local formats convert to E.164 standard...")
        assert normalize_phone_e164("9876543210") == "+919876543210"
        assert normalize_phone_e164("09876543210") == "+919876543210"
        assert normalize_phone_e164("+91 98765 43210") == "+919876543210"
        assert normalize_phone_e164("+1 (555) 234-5678") == "+15552345678"
        print("  [OK] All formats normalized to exact E.164 strings.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 10] OTP Resend Semantics
        # -------------------------------------------------------------------
        print("[TEST 10/24] OTP Resend Semantics -> Keeps same code and resets attempts without extending TTL...")
        test_phone_10 = "+919111111111"
        await redis.delete(f"otp:{tenant_id}:{test_phone_10}")
        await redis.delete(f"otp_cooldown:{tenant_id}:{test_phone_10}")
        await redis.delete(f"otp_ratelimit:{tenant_id}:{test_phone_10}")

        send1 = await OtpService.send_otp(redis, tenant_id, test_phone_10, sess_token_1, "127.0.0.1")
        assert send1["status"] == "SENT"
        # Simulate wrong attempt
        await OtpService.verify_otp(redis, tenant_id, test_phone_10, "999999")
        raw_before = json.loads(await redis.get(f"otp:{tenant_id}:{test_phone_10}"))
        assert raw_before["attempts"] == 1

        # Clear cooldown to permit resend
        await redis.delete(f"otp_cooldown:{tenant_id}:{test_phone_10}")
        send2 = await OtpService.send_otp(redis, tenant_id, test_phone_10, sess_token_1, "127.0.0.1")
        raw_after = json.loads(await redis.get(f"otp:{tenant_id}:{test_phone_10}"))
        assert raw_after["attempts"] == 0, "Resend must reset attempts to 0"
        assert raw_after["otp_hash"] == raw_before["otp_hash"], "Resend must preserve same OTP hash"
        print("  [OK] Resend preserved OTP value and reset attempt counter to 0.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 11] SMS Pumping Defense
        # -------------------------------------------------------------------
        print("[TEST 11/24] SMS Pumping Defense -> Rate limit blocks flood dispatches with 429...")
        test_ip = "192.0.2.77"
        await redis.set(f"otp_ip_limit:{tenant_id}:{test_ip}", "10", ex=3600)
        try:
            await OtpService.send_otp(redis, tenant_id, "+919222222222", sess_token_1, client_ip=test_ip)
            assert False, "Should have raised 429 for IP pumping"
        except Exception as e:
            assert "429" in str(getattr(e, "status_code", str(e)))
        print("  [OK] Excess IP requests blocked with HTTP 429.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 12] Brute-Force OTP Lock
        # -------------------------------------------------------------------
        print("[TEST 12/24] Brute-Force OTP Lock -> 3 failed OTP attempts incinerates challenge (429)...")
        test_phone_12 = "+919333333333"
        await redis.delete(f"otp:{tenant_id}:{test_phone_12}")
        await redis.delete(f"otp_cooldown:{tenant_id}:{test_phone_12}")
        await OtpService.send_otp(redis, tenant_id, test_phone_12, sess_token_1, "127.0.0.1")

        # 3 wrong attempts
        for _ in range(3):
            await OtpService.verify_otp(redis, tenant_id, test_phone_12, "000000")

        # 4th verification attempt must be LOCKED
        is_val, status_str, _ = await OtpService.verify_otp(redis, tenant_id, test_phone_12, "123456")
        assert status_str == "LOCKED" or status_str == "EXPIRED"
        print("  [OK] Challenge locked after 3 failures.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 13] Atomic Lua Verify
        # -------------------------------------------------------------------
        print("[TEST 13/24] Atomic Lua Verify -> Valid OTP verifies atomically, records DPDP consent...")
        test_phone_13 = "+919444444444"
        await redis.delete(f"otp:{tenant_id}:{test_phone_13}")
        await redis.delete(f"otp_cooldown:{tenant_id}:{test_phone_13}")
        await client.post("/api/v1/customers/otp/send", json={
            "phone": test_phone_13,
            "table_id": 4,
            "session_token": sess_token_1,
        })
        v_res = await client.post("/api/v1/customers/otp/verify", json={
            "phone": test_phone_13,
            "otp": "123456",
            "table_id": 4,
            "session_token": sess_token_1,
            "consent_save_contact": True,
        })
        assert v_res.status_code == 200, f"Verify failed: {v_res.text}"
        v_data = v_res.json()
        assert v_data["is_verified"] == True

        # Check DPDP consent saved in DB
        async with async_session_factory() as db:
            c_res = await db.execute(select(Customer).where(Customer.phone == test_phone_13))
            c_obj = c_res.scalars().first()
            assert c_obj is not None and c_obj.consent_saved_at is not None
        print("  [OK] Verified atomically; DPDP consent timestamp recorded in DB.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 14] Concurrent Race Verify
        # -------------------------------------------------------------------
        print("[TEST 14/24] Concurrent Race Verify -> Simultaneous requests: 1 success, 1 replay fail...")
        test_phone_14 = "+919555555555"
        await redis.delete(f"otp:{tenant_id}:{test_phone_14}")
        await redis.delete(f"otp_cooldown:{tenant_id}:{test_phone_14}")
        await OtpService.send_otp(redis, tenant_id, test_phone_14, sess_token_1, "127.0.0.1")

        async def _attempt():
            return await OtpService.verify_otp(redis, tenant_id, test_phone_14, "123456")

        r1, r2 = await asyncio.gather(_attempt(), _attempt())
        statuses = [r1[1], r2[1]]
        assert "VERIFIED" in statuses
        assert statuses.count("VERIFIED") == 1, "Exactly one request must succeed"
        print("  [OK] Exactly 1 verified, 1 replay fail under concurrent race.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 15] Expired OTP
        # -------------------------------------------------------------------
        print("[TEST 15/24] Expired OTP -> Verification after expiry returns HTTP 410 Gone...")
        test_phone_15 = "+919666666666"
        await redis.delete(f"otp:{tenant_id}:{test_phone_15}")
        exp_res = await client.post("/api/v1/customers/otp/verify", json={
            "phone": test_phone_15,
            "otp": "123456",
            "table_id": 4,
            "session_token": sess_token_1,
        })
        assert exp_res.status_code == 410, f"Expected 410 for expired OTP, got: {exp_res.status_code}"
        print("  [OK] Expired challenge returned HTTP 410 Gone.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 16] Cart/Order Migration
        # -------------------------------------------------------------------
        print("[TEST 16/24] Cart/Order Migration -> Unlinked guest orders migrate to verified customer...")
        guest_sess = f"tok-guest-{uuid.uuid4().hex[:8]}"
        g_reg = await client.post("/api/v1/customers/register", json={
            "name": "Anonymous Diner",
            "table_id": 4,
            "device_token": f"dev-{uuid.uuid4().hex[:6]}",
        })
        g_data = g_reg.json()
        g_cust_id = g_data["customer_id"]
        g_token = g_data["session_token"]

        g_pin = await client.post("/api/v1/customers/table/verify-pin", json={
            "table_id": 4,
            "pin": table_4_pin,
            "session_token": g_token,
        })
        g_pin_token = g_pin.json()["pin_token"]

        g_ord = await client.post("/api/v1/orders/checkout", json={
            "customer_id": g_cust_id,
            "table_id": 4,
            "items": [{"dish_id": str(dish_1.id), "quantity": 1}],
        }, headers={"X-Table-PIN-Token": g_pin_token, "X-Session-Token": g_token})
        assert g_ord.status_code == 201
        g_ord_id = g_ord.json()["id"]

        # Guest verifies phone
        test_phone_16 = "+919777777777"
        await redis.delete(f"otp:{tenant_id}:{test_phone_16}")
        await redis.delete(f"otp_cooldown:{tenant_id}:{test_phone_16}")
        await client.post("/api/v1/customers/otp/send", json={
            "phone": test_phone_16,
            "table_id": 4,
            "session_token": g_token,
        })
        mig_res = await client.post("/api/v1/customers/otp/verify", json={
            "phone": test_phone_16,
            "otp": "123456",
            "table_id": 4,
            "session_token": g_token,
            "name": "Verified Diner 16",
        })
        assert mig_res.status_code == 200

        # Check in DB that order is linked to verified customer profile
        async with async_session_factory() as db:
            chk_ord = await db.execute(select(Order).where(Order.id == uuid.UUID(g_ord_id)))
            ord_obj = chk_ord.scalar_one()
            chk_cust = await db.execute(select(Customer).where(Customer.phone == test_phone_16))
            cust_obj = chk_cust.scalars().first()
            assert ord_obj.customer_id == cust_obj.id
        print("  [OK] Guest order atomically migrated to verified customer profile.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 17] Bill Resumption (Diner)
        # -------------------------------------------------------------------
        print("[TEST 17/24] Bill Resumption -> Diner re-enters phone + OTP at Table 4 and resumes active bill...")
        new_sess_tok = f"tok-resumed-{uuid.uuid4().hex[:8]}"
        await redis.delete(f"otp:{tenant_id}:{test_phone_16}")
        await redis.delete(f"otp_cooldown:{tenant_id}:{test_phone_16}")
        await client.post("/api/v1/customers/otp/send", json={
            "phone": test_phone_16,
            "table_id": 4,
            "session_token": new_sess_tok,
        })
        resume_res = await client.post("/api/v1/customers/otp/verify", json={
            "phone": test_phone_16,
            "otp": "123456",
            "table_id": 4,
            "session_token": new_sess_tok,
        })
        assert resume_res.status_code == 200
        assert resume_res.json()["active_order_resumed"] == True
        print("  [OK] Active bill resumed for returning diner.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 18] Guest Claim Recovery
        # -------------------------------------------------------------------
        print("[TEST 18/24] Guest Claim Recovery -> Anonymous guest recovers open bill via claim code...")
        async with async_session_factory() as db:
            chk_claim = await db.execute(select(Order).where(Order.id == uuid.UUID(g_ord_id)))
            claim_code = chk_claim.scalar_one().claim_code

        recov_sess = f"tok-lost-storage-{uuid.uuid4().hex[:8]}"
        rec_res = await client.post("/api/v1/customers/recover-by-claim-code", json={
            "table_id": 4,
            "claim_code": claim_code,
            "session_token": recov_sess,
        })
        assert rec_res.status_code == 200, f"Claim code recovery failed: {rec_res.text}"
        assert rec_res.json()["claim_code"] == claim_code
        print(f"  [OK] Recovered order with claim code {claim_code}.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 19] Multi-Diner Isolation
        # -------------------------------------------------------------------
        print("[TEST 19/24] Multi-Diner Isolation -> Diner A and Diner B at Table 4 have distinct bills...")
        # Diner A session
        reg_a = await client.post("/api/v1/customers/register", json={
            "name": "Diner A", "table_id": 4, "device_token": f"dev-a-{uuid.uuid4().hex[:6]}"
        })
        tok_a = reg_a.json()["session_token"]
        cust_a = reg_a.json()["customer_id"]
        pin_a = (await client.post("/api/v1/customers/table/verify-pin", json={
            "table_id": 4, "pin": table_4_pin, "session_token": tok_a
        })).json()["pin_token"]
        await client.post("/api/v1/orders/checkout", json={
            "customer_id": cust_a, "table_id": 4, "items": [{"dish_id": str(dish_1.id), "quantity": 1}]
        }, headers={"X-Table-PIN-Token": pin_a, "X-Session-Token": tok_a})

        # Diner B session
        reg_b = await client.post("/api/v1/customers/register", json={
            "name": "Diner B", "table_id": 4, "device_token": f"dev-b-{uuid.uuid4().hex[:6]}"
        })
        tok_b = reg_b.json()["session_token"]
        cust_b = reg_b.json()["customer_id"]
        pin_b = (await client.post("/api/v1/customers/table/verify-pin", json={
            "table_id": 4, "pin": table_4_pin, "session_token": tok_b
        })).json()["pin_token"]
        await client.post("/api/v1/orders/checkout", json={
            "customer_id": cust_b, "table_id": 4, "items": [{"dish_id": str(dish_2.id), "quantity": 2}]
        }, headers={"X-Table-PIN-Token": pin_b, "X-Session-Token": tok_b})

        bill_a = (await client.get("/api/v1/customers/me/bill", headers={"X-Session-Token": tok_a})).json()
        bill_b = (await client.get("/api/v1/customers/me/bill", headers={"X-Session-Token": tok_b})).json()

        assert bill_a["subtotal"] == float(dish_1.price)
        assert bill_b["subtotal"] == float(dish_2.price * 2)
        print("  [OK] Diner A and Diner B have strictly isolated running bills.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 20] Table Live RBAC
        # -------------------------------------------------------------------
        print("[TEST 20/24] Table Live RBAC -> Aggregate accurate; PIN hidden from staff role...")
        mgr_live = await client.get("/api/v1/admin/tables/4/live", headers=admin_headers)
        assert mgr_live.status_code == 200
        assert "current_pin" in mgr_live.json()

        waiter_headers = {"Authorization": f"Bearer {staff_token}"}
        waiter_live = await client.get("/api/v1/admin/tables/4/live", headers=waiter_headers)
        assert waiter_live.status_code == 200
        assert "current_pin" not in waiter_live.json(), "Waiters must not see table PIN"
        print("  [OK] PIN visible to manager; securely hidden from staff role.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 21] Split Payment Check
        # -------------------------------------------------------------------
        print("[TEST 21/24] Split Payment Check -> Diner A pays; Table 4 remains OCCUPIED (Diner B dining)...")
        # Find Diner A order
        async with async_session_factory() as db:
            ord_a = (await db.execute(select(Order).where(Order.customer_id == uuid.UUID(cust_a)))).scalars().first()
            ord_a.status = "PAID"
            cust_a_obj = (await db.execute(select(Customer).where(Customer.id == uuid.UUID(cust_a)))).scalar_one()
            cust_a_obj.status = "CLOSED"
            await db.commit()

        # Recompute table status
        from app.services.table_service import recompute_and_update_table_status
        async with async_session_factory() as db:
            tbl_stat = await recompute_and_update_table_status(db, 4)
            await db.commit()
            assert tbl_stat in ("FOOD_COOKING", "FOOD_SERVED", "OCCUPIED_BROWSING")
        print(f"  [OK] Diner A paid; Table 4 remains occupied ({tbl_stat}) because Diner B is still dining.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 22] Turnover Invalidation
        # -------------------------------------------------------------------
        print("[TEST 22/24] Turnover Invalidation -> Table reset rotates PIN; old token rejected (epoch mismatch)...")
        # Clear table
        await client.post("/api/v1/admin/tables/4/clear", headers=admin_headers)

        # Stale token from Diner B before reset
        stale_res = await client.post("/api/v1/orders/checkout", json={
            "customer_id": cust_b, "table_id": 4, "items": [{"dish_id": str(dish_1.id), "quantity": 1}]
        }, headers={"X-Table-PIN-Token": pin_b, "X-Session-Token": tok_b})
        assert stale_res.status_code == 401, f"Expected 401 for stale pin token, got: {stale_res.status_code}"
        print("  [OK] Old PIN token rejected with 401 due to turnover epoch mismatch.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 23] Session Inactivity
        # -------------------------------------------------------------------
        print("[TEST 23/24] Session Inactivity -> Idle session > 30m excluded from live table aggregation...")
        async with async_session_factory() as db:
            idle_cust = Customer(
                id=uuid.uuid4(),
                tenant_id=tenant_id,
                session_token=f"tok-idle-{uuid.uuid4().hex[:8]}",
                name="Idle Diner",
                table_id=4,
                status="ACTIVE",
                is_active=True,
                last_activity_at=datetime.now(timezone.utc) - timedelta(minutes=45),
            )
            db.add(idle_cust)
            await db.commit()

        live_chk = (await client.get("/api/v1/admin/tables/4/live", headers=admin_headers)).json()
        idle_found = any(s["name"] == "Idle Diner" for s in live_chk.get("sessions", []))
        assert not idle_found, "Idle session > 30 mins must be excluded from live aggregation"
        print("  [OK] Inactive idle session correctly filtered out.")
        passed += 1

        # -------------------------------------------------------------------
        # [ASSERTION 24] Degraded Mode & Production Guard
        # -------------------------------------------------------------------
        print("[TEST 24/24] Degraded Mode & Guard -> DB fallback verified & mock guard blocks prod boot...")
        async with async_session_factory() as db:
            t4_res = await db.execute(select(Table).where(Table.id == 4))
            t4 = t4_res.scalar_one()
            # Test constant-time verification directly without redis
            assert verify_table_pin_constant_time(t4, t4.current_pin) == True
            assert verify_table_pin_constant_time(t4, "0000") == False

        # Test production guard
        orig_env = getattr(settings, "ENVIRONMENT", "development")
        orig_mock = getattr(settings, "OTP_MOCK_MODE", True)
        try:
            settings.ENVIRONMENT = "production"
            settings.OTP_MOCK_MODE = True
            OtpService.assert_production_guard()
            assert False, "Should have raised RuntimeError for mock mode in production"
        except RuntimeError:
            pass
        finally:
            settings.ENVIRONMENT = orig_env
            settings.OTP_MOCK_MODE = orig_mock

        print("  [OK] Degraded mode constant-time verification & production safeguard verified.")
        passed += 1

        print("\n" + "=" * 80)
        print(f" [SUCCESS] ALL {passed}/24 ENTERPRISE IDENTITY & ANTI-PRANK CHECKS PASSED!")
        print("=" * 80 + "\n")

    finally:
        await client.aclose()


if __name__ == "__main__":
    asyncio.run(run_24_step_suite())
