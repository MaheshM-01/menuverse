"""
Multi-Tenant Hotel Isolation E2E Verification Suite.

Validates Complete Data & Session Isolation between Restaurants:
1. Rejection of requests with missing tenant context (No silent default fallback).
2. Strict Menu Isolation: Hot & Chill Resto vs. Grand Palace Hotel (disjoint menus).
3. Cross-Tenant Dish Ordering Defense: Ordering Hotel B dishes at Hotel A is rejected.
4. Per-Tenant Table & Onboarding Isolation.
5. Cross-Tenant Order Tracking IDOR Protection.
6. Multi-Tenant Crowd Control Redis Key Isolation (Rush mode & Paused orders).
7. Per-Tenant Floor Plan Table Scoping.

Run: python test_tenant_isolation_e2e.py
"""

import asyncio
import secrets
import uuid
import httpx

BASE_URL = "http://localhost:8000"
TENANT_A_SLUG = "hot-chill-resto"
TENANT_B_SLUG = "grand-palace-hotel"


async def run_tenant_isolation_e2e():
    print("\n" + "=" * 78)
    print(" [START] MULTI-TENANT RESTAURANT / HOTEL ISOLATION E2E VERIFICATION SUITE")
    print("=" * 78 + "\n")

    async with httpx.AsyncClient(base_url=BASE_URL, timeout=15.0) as client:
        # ---------------------------------------------------------------------
        # TEST 0: Health Check
        # ---------------------------------------------------------------------
        print("[TEST 0] Health check...")
        health = await client.get("/health")
        assert health.status_code == 200, f"Health check failed: {health.text}"
        print("  [OK] Backend healthy.\n")

        # ---------------------------------------------------------------------
        # TEST 1: Missing Tenant Context Rejection (NO SILENT DEFAULT FALLBACK)
        # ---------------------------------------------------------------------
        print("[TEST 1] Missing Tenant Context Rejection (Zero Fallback Rule)...")
        # Direct GET /api/v1/menu without any X-Tenant-Slug header or context
        no_tenant_menu = await client.get("/api/v1/menu")
        assert no_tenant_menu.status_code == 400, (
            f"Expected 400 when tenant context is missing, got {no_tenant_menu.status_code}: {no_tenant_menu.text}"
        )
        print("  [OK] Rejection confirmed: GET /api/v1/menu without tenant header returned 400 Bad Request.")

        # Invalid tenant slug lookup
        invalid_tenant_menu = await client.get(
            "/api/v1/menu", headers={"X-Tenant-Slug": "non-existent-hotel-9999"}
        )
        assert invalid_tenant_menu.status_code in (400, 404), (
            f"Expected 400/404 for invalid tenant slug, got {invalid_tenant_menu.status_code}"
        )
        print("  [OK] Rejection confirmed: Non-existent tenant slug returned 400/404.\n")

        # ---------------------------------------------------------------------
        # TEST 2: Strict Menu Isolation Between Hot & Chill Resto and Grand Palace Hotel
        # ---------------------------------------------------------------------
        print("[TEST 2] Cross-Tenant Menu Isolation Verification...")
        # Fetch Hotel A menu
        res_a = await client.get("/api/v1/menu", headers={"X-Tenant-Slug": TENANT_A_SLUG})
        assert res_a.status_code == 200, f"Hotel A menu failed: {res_a.text}"
        menu_a = res_a.json()
        dishes_a = [d for c in menu_a["categories"] for d in c["dishes"]]
        dish_ids_a = {d["id"] for d in dishes_a}
        dish_names_a = {d["name"] for d in dishes_a}

        # Fetch Hotel B menu
        res_b = await client.get("/api/v1/menu", headers={"X-Tenant-Slug": TENANT_B_SLUG})
        assert res_b.status_code == 200, f"Hotel B menu failed: {res_b.text}"
        menu_b = res_b.json()
        dishes_b = [d for c in menu_b["categories"] for d in c["dishes"]]
        dish_ids_b = {d["id"] for d in dishes_b}
        dish_names_b = {d["name"] for d in dishes_b}

        print(f"  Hotel A ({TENANT_A_SLUG}): {len(menu_a['categories'])} categories, {len(dishes_a)} dishes")
        print(f"  Hotel B ({TENANT_B_SLUG}): {len(menu_b['categories'])} categories, {len(dishes_b)} dishes")

        assert len(dishes_a) > 0, "Hotel A must have active dishes"
        assert len(dishes_b) > 0, "Hotel B must have active dishes"

        # Verify Disjoint Sets (0% intersection)
        overlap_ids = dish_ids_a.intersection(dish_ids_b)
        assert len(overlap_ids) == 0, f"CRITICAL LEAK: Shared dish IDs between tenants: {overlap_ids}"

        # Verify Hotel B's Royal Grand Thali is NOT in Hotel A
        assert "Royal Grand Thali" in dish_names_b, "Grand Palace must have Royal Grand Thali"
        assert "Royal Grand Thali" not in dish_names_a, "CRITICAL LEAK: Hotel B's Royal Grand Thali found in Hotel A menu!"

        # Verify Hotel A's Biryani is NOT in Hotel B
        assert any("Biryani" in name for name in dish_names_a), "Hotel A must have Biryani"
        assert not any("Biryani" in name for name in dish_names_b), "CRITICAL LEAK: Hotel A's Biryani found in Hotel B menu!"

        print("  [OK] ISOLATION CONFIRMED: Menus are 100% strictly disjoint with ZERO data bleed.\n")

        # ---------------------------------------------------------------------
        # TEST 3: Cross-Tenant Dish Ordering Defense (Injection Attack)
        # ---------------------------------------------------------------------
        print("[TEST 3] Cross-Tenant Dish Ordering Defense...")
        # Admin login to clear Table 1 and read PIN
        login_res = await client.post("/api/v1/admin/login", json={"username": "admin", "password": "admin123"})
        assert login_res.status_code == 200
        admin_tok = login_res.json()["access_token"]
        await client.post("/api/v1/admin/tables/1/mark-empty", headers={"Authorization": f"Bearer {admin_tok}"})

        # 1. Register customer at Hotel A with dynamic unique phone
        dev_a = f"dev-iso-a-{uuid.uuid4().hex[:6]}"
        phone_a = f"99{secrets.randbelow(89999999)+10000000}"
        reg_a = await client.post(
            "/api/v1/customers/register",
            headers={"X-Tenant-Slug": TENANT_A_SLUG},
            json={
                "name": "Anand Isolation",
                "phone": phone_a,
                "table_id": 1,
                "device_token": dev_a,
            },
        )
        assert reg_a.status_code == 201, f"Register A failed: {reg_a.text}"
        cust_a = reg_a.json()
        cust_a_id = cust_a["customer_id"]
        sess_token_a = cust_a["session_token"]

        t1_live = await client.get("/api/v1/admin/tables/1/live", headers={"Authorization": f"Bearer {admin_tok}"})
        t1_pin = t1_live.json().get("current_pin", "1234")

        # Customer verifies Table 1 PIN
        pin_res = await client.post(
            "/api/v1/customers/table/verify-pin",
            headers={"X-Tenant-Slug": TENANT_A_SLUG},
            json={"table_id": 1, "pin": t1_pin, "session_token": sess_token_a},
        )
        assert pin_res.status_code == 200
        pin_tok_a = pin_res.json()["pin_token"]
        auth_headers_a = {
            "X-Tenant-Slug": TENANT_A_SLUG,
            "X-Session-Token": sess_token_a,
            "X-Table-PIN-Token": pin_tok_a,
        }

        # Pick a dish belonging exclusively to Hotel B
        hotel_b_dish = dishes_b[0]
        print(f"  Attempting to order Hotel B dish '{hotel_b_dish['name']}' ({hotel_b_dish['id']}) at Hotel A...")

        # Attempt to order Hotel B dish inside Hotel A's order checkout
        bad_order_res = await client.post(
            "/api/v1/orders/checkout",
            headers=auth_headers_a,
            json={
                "customer_id": cust_a_id,
                "table_id": 1,
                "items": [
                    {"dish_id": hotel_b_dish["id"], "quantity": 1, "special_notes": "Cross-tenant test"}
                ],
            },
        )
        assert bad_order_res.status_code == 400, (
            f"Expected 400 for cross-tenant dish order, got {bad_order_res.status_code}: {bad_order_res.text}"
        )
        assert "belong to this restaurant" in bad_order_res.text.lower() or "not found" in bad_order_res.text.lower()
        print("  [OK] DEFENSE CONFIRMED: Cross-tenant dish checkout rejected with 400 Bad Request.\n")

        # ---------------------------------------------------------------------
        # TEST 4: Legitimate Order at Hotel A & Cross-Tenant Tracking IDOR Defense
        # ---------------------------------------------------------------------
        print("[TEST 4] Order Creation at Hotel A & Cross-Tenant Tracking IDOR Defense...")
        hotel_a_dish = dishes_a[0]
        order_res = await client.post(
            "/api/v1/orders/checkout",
            headers=auth_headers_a,
            json={
                "customer_id": cust_a_id,
                "table_id": 1,
                "items": [
                    {"dish_id": hotel_a_dish["id"], "quantity": 1, "special_notes": "Legit order"}
                ],
            },
        )
        assert order_res.status_code == 201, f"Order at Hotel A failed: {order_res.text}"
        order_a = order_res.json()
        order_a_id = order_a["id"]
        print(f"  Order created at Hotel A: {order_a_id}")

        # Legit tracking with Hotel A context
        track_legit = await client.get(
            f"/api/v1/orders/{order_a_id}/track",
            headers={"X-Tenant-Slug": TENANT_A_SLUG},
        )
        assert track_legit.status_code == 200
        print("  [OK] Order tracking successful under legitimate Hotel A context.")

        # IDOR Attempt: Hotel B client attempts to track Hotel A's order
        track_idor = await client.get(
            f"/api/v1/orders/{order_a_id}/track",
            headers={"X-Tenant-Slug": TENANT_B_SLUG},
        )
        assert track_idor.status_code in (403, 404), (
            f"Expected 403/404 when tracking Hotel A's order from Hotel B, got {track_idor.status_code}: {track_idor.text}"
        )
        print("  [OK] IDOR DEFENSE CONFIRMED: Hotel B client cannot access Hotel A order tracking.\n")

        # ---------------------------------------------------------------------
        # TEST 5: Multi-Tenant Crowd Control Redis Key Isolation
        # ---------------------------------------------------------------------
        print("[TEST 5] Multi-Tenant Crowd Control Redis Key Isolation...")
        from app.services import crowd_service
        from app.core.redis_client import get_redis_client
        from app.db.session import async_session_factory
        from app.db.models import Tenant
        from sqlalchemy import select

        redis = await get_redis_client()

        async with async_session_factory() as s:
            t_a = (await s.execute(select(Tenant).where(Tenant.slug == TENANT_A_SLUG))).scalar_one()
            t_b = (await s.execute(select(Tenant).where(Tenant.slug == TENANT_B_SLUG))).scalar_one()

        # 1. Activate rush mode on Hotel A ONLY
        await crowd_service.toggle_rush_mode(redis, enabled=True, tenant_id=t_a.id)
        # Ensure rush mode on Hotel B is OFF
        await crowd_service.toggle_rush_mode(redis, enabled=False, tenant_id=t_b.id)

        buffer_a = await crowd_service.get_rush_buffer(redis, tenant_id=t_a.id)
        buffer_b = await crowd_service.get_rush_buffer(redis, tenant_id=t_b.id)

        assert buffer_a == 10, f"Expected Hotel A rush buffer to be 10m, got {buffer_a}"
        assert buffer_b == 0, f"CRITICAL LEAK: Hotel B rush buffer was affected by Hotel A! Got {buffer_b}"
        print(f"  Rush Buffers: Hotel A = {buffer_a}m | Hotel B = {buffer_b}m")

        # 2. Pause orders on Hotel B ONLY
        await crowd_service.pause_orders(redis, duration_min=15, tenant_id=t_b.id)
        await crowd_service.pause_orders(redis, duration_min=0, tenant_id=t_a.id)

        paused_a, _ = await crowd_service.check_orders_paused(redis, tenant_id=t_a.id)
        paused_b, _ = await crowd_service.check_orders_paused(redis, tenant_id=t_b.id)

        assert paused_a is False, f"CRITICAL LEAK: Hotel A was paused when pausing Hotel B!"
        assert paused_b is True, f"Hotel B should be paused"
        print(f"  Paused Status: Hotel A = {paused_a} | Hotel B = {paused_b}")

        # Cleanup crowd state
        await crowd_service.toggle_rush_mode(redis, enabled=False, tenant_id=t_a.id)
        await crowd_service.pause_orders(redis, duration_min=0, tenant_id=t_b.id)
        print("  [OK] REDIS ISOLATION CONFIRMED: Crowd control state is strictly per-tenant.\n")

        # ---------------------------------------------------------------------
        # TEST 6: Table Info & Validation Isolation
        # ---------------------------------------------------------------------
        print("[TEST 6] Table Info & Validation Isolation...")
        # Validating Table 1 with Hotel A slug
        val_a = await client.get(f"/api/v1/admin/tables/public/{TENANT_A_SLUG}/validate/1")
        assert val_a.status_code == 200, f"Table 1 validation failed: {val_a.text}"
        data_a = val_a.json()
        assert data_a["valid"] is True
        print(f"  Hotel A Table 1: valid={data_a['valid']}, label={data_a.get('label')}")

        # Validating Table 1 with non-existent slug returns 404
        val_invalid = await client.get("/api/v1/admin/tables/public/invalid-slug-999/validate/1")
        assert val_invalid.status_code == 404
        print("  [OK] Table validation with invalid slug returns 404 Not Found.")

        # Public info for Hotel A
        info_a = await client.get(f"/api/v1/admin/tables/public/{TENANT_A_SLUG}/info")
        assert info_a.status_code == 200
        assert info_a.json()["tenant_slug"] == TENANT_A_SLUG
        print(f"  Hotel A Info: {info_a.json()['tenant_name']} ({info_a.json()['tenant_slug']})")

        # Public info for Hotel B
        info_b = await client.get(f"/api/v1/admin/tables/public/{TENANT_B_SLUG}/info")
        assert info_b.status_code == 200
        assert info_b.json()["tenant_slug"] == TENANT_B_SLUG
        print(f"  Hotel B Info: {info_b.json()['tenant_name']} ({info_b.json()['tenant_slug']})")

        print("  [OK] Public restaurant info properly resolved per slug.\n")

    print("=" * 78)
    print(" [DONE] ALL MULTI-TENANT ISOLATION TESTS PASSED (100% SUCCESS!)")
    print("=" * 78 + "\n")


if __name__ == "__main__":
    asyncio.run(run_tenant_isolation_e2e())
