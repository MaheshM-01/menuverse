"""
Automated E2E Test Suite for:
1. Shared Seating Collision (3 Unknown Diners at Table 5: Ramesh, Suresh, Karthik)
2. Sub-Table Tab Allocation (5-A, 5-B, 5-C)
3. Daily Sequential Token Number Generation (#001, #002, #003)
4. Same-Session Re-Order Preservation (Ramesh re-orders extra dish -> retains 5-A & Token)
5. 60-Second Grace Period Auto-Release (Non-blocking approval to kitchen)
6. Independent Split Payments (Ramesh pays -> 5-A is PAID; 5-B & 5-C remain active)
7. Floor Plan Sub-Table Breakdown API Verification
"""

import asyncio
import secrets
import uuid
from datetime import datetime, timezone, timedelta
import httpx
import asyncpg

BASE_URL = "http://localhost:8000"
DB_URL = "postgresql://postgres:mahe@localhost:5432/restaurant_ai_db"


async def run_shared_seating_e2e():
    print("\n" + "=" * 75)
    print(" [START] SHARED SEATING COLLISION & SUB-TABLE TOKEN DISPATCH E2E TEST")
    print("=" * 75)

    async with httpx.AsyncClient(base_url=BASE_URL, headers={"X-Tenant-Slug": "hot-chill-resto"}, timeout=30.0) as client:
        # [STEP 1] Login Admin
        print("\n[STEP 1] Admin Authentication...")
        admin_login = await client.post("/api/v1/admin/login", json={"username": "admin", "password": "admin123"})
        assert admin_login.status_code == 200, f"Admin login failed: {admin_login.text}"
        admin_jwt = admin_login.json()["access_token"]
        headers_admin = {"Authorization": f"Bearer {admin_jwt}"}
        print("  [OK] Admin authenticated successfully.")

        # [STEP 2] Clear Table 5 to EMPTY
        print("\n[STEP 2] Resetting Table 5 to EMPTY...")
        clear_res = await client.post("/api/v1/admin/tables/5/clear", headers=headers_admin)
        assert clear_res.status_code == 200, f"Failed to clear Table 5: {clear_res.text}"
        print("  [OK] Table 5 cleared to EMPTY.")

        # Fetch menu dishes
        menu_res = await client.get("/api/v1/menu")
        assert menu_res.status_code == 200, f"Failed to fetch menu: {menu_res.text}"
        categories = menu_res.json()["categories"]
        all_dishes = [d for c in categories for d in c["dishes"]]
        dish_1 = all_dishes[0]
        dish_2 = all_dishes[1] if len(all_dishes) > 1 else all_dishes[0]
        dish_3 = all_dishes[2] if len(all_dishes) > 2 else all_dishes[0]
        print(f"  [OK] Dishes loaded: {dish_1['name']}, {dish_2['name']}, {dish_3['name']}")

        # Fetch Table 5 PIN
        tbl_res = await client.get("/api/v1/admin/tables/5/live", headers=headers_admin)
        assert tbl_res.status_code == 200, f"Failed to get table 5 live status: {tbl_res.text}"
        t5_pin = tbl_res.json().get("current_pin")
        assert t5_pin, "Table 5 current_pin must be present"

        # [STEP 3] 3 Diners Arrive at Table 5: Ramesh, Suresh, Karthik
        print("\n[STEP 3] 3 Unknown Strangers Scan Table 5 QR Code...")
        
        # Diner 1: Ramesh
        reg_1 = await client.post("/api/v1/customers/register", json={
            "name": "Ramesh",
            "phone": f"98{secrets.randbelow(89999999) + 10000000}",
            "table_id": 5,
            "device_token": f"dev-ramesh-{secrets.token_hex(4)}",
        })
        assert reg_1.status_code == 201, f"Ramesh register failed: {reg_1.text}"
        data_1 = reg_1.json()
        cust_1_id = data_1["customer_id"]
        sess_1 = data_1["session_token"]

        # Diner 2: Suresh
        reg_2 = await client.post("/api/v1/customers/register", json={
            "name": "Suresh",
            "phone": f"98{secrets.randbelow(89999999) + 10000000}",
            "table_id": 5,
            "device_token": f"dev-suresh-{secrets.token_hex(4)}",
        })
        assert reg_2.status_code == 201, f"Suresh register failed: {reg_2.text}"
        data_2 = reg_2.json()
        cust_2_id = data_2["customer_id"]
        sess_2 = data_2["session_token"]

        # Diner 3: Karthik
        reg_3 = await client.post("/api/v1/customers/register", json={
            "name": "Karthik",
            "phone": f"98{secrets.randbelow(89999999) + 10000000}",
            "table_id": 5,
            "device_token": f"dev-karthik-{secrets.token_hex(4)}",
        })
        assert reg_3.status_code == 201, f"Karthik register failed: {reg_3.text}"
        data_3 = reg_3.json()
        cust_3_id = data_3["customer_id"]
        sess_3 = data_3["session_token"]

        print("  [OK] All 3 Diners Onboarded at Table 5:")
        print(f"       - Diner 1 (Ramesh):  ID={cust_1_id}")
        print(f"       - Diner 2 (Suresh):  ID={cust_2_id}")
        print(f"       - Diner 3 (Karthik): ID={cust_3_id}")

        # Verify Table 5 PIN for all 3
        headers_1 = {"X-Session-Token": sess_1}
        headers_2 = {"X-Session-Token": sess_2}
        headers_3 = {"X-Session-Token": sess_3}
        for s, h in [(sess_1, headers_1), (sess_2, headers_2), (sess_3, headers_3)]:
            pv = await client.post("/api/v1/customers/table/verify-pin", json={
                "table_id": 5,
                "pin": t5_pin,
                "session_token": s,
            })
            if pv.status_code == 200:
                h["X-Table-PIN-Token"] = pv.json()["pin_token"]

        # [STEP 4] Diner 1 (Ramesh) places first order -> Sub-Table 5-A & Token #1
        print("\n[STEP 4] Ramesh places order on Table 5...")
        order_1_res = await client.post(
            "/api/v1/orders/checkout",
            json={
                "customer_id": cust_1_id,
                "table_id": 5,
                "customer_name": "Ramesh",
                "customer_phone": "+919876500001",
                "items": [{"dish_id": dish_1["id"], "quantity": 1}],
                "notes": "Ramesh first order",
            },
            headers=headers_1
        )
        assert order_1_res.status_code == 201, f"Ramesh checkout failed: {order_1_res.text}"
        order_1_data = order_1_res.json()
        print(f"  [OK] Order 1 Placed: Sub-Tab={order_1_data['sub_table_tab']} | Token={order_1_data['token_display']} | Name={order_1_data['customer_name']}")
        assert order_1_data["sub_table_tab"] == "5-A", f"Expected 5-A, got {order_1_data['sub_table_tab']}"
        assert order_1_data["token_number"] is not None
        assert order_1_data["customer_name"] == "Ramesh"

        # [STEP 5] Diner 2 (Suresh) places second order -> Sub-Table 5-B & Token #2
        print("\n[STEP 5] Suresh places order on Table 5...")
        order_2_res = await client.post(
            "/api/v1/orders/checkout",
            json={
                "customer_id": cust_2_id,
                "table_id": 5,
                "customer_name": "Suresh",
                "customer_phone": "+919876500002",
                "items": [{"dish_id": dish_2["id"], "quantity": 2}],
                "notes": "Suresh second order",
            },
            headers=headers_2
        )
        assert order_2_res.status_code == 201, f"Suresh checkout failed: {order_2_res.text}"
        order_2_data = order_2_res.json()
        print(f"  [OK] Order 2 Placed: Sub-Tab={order_2_data['sub_table_tab']} | Token={order_2_data['token_display']} | Name={order_2_data['customer_name']}")
        assert order_2_data["sub_table_tab"] == "5-B", f"Expected 5-B, got {order_2_data['sub_table_tab']}"
        assert order_2_data["token_number"] > order_1_data["token_number"]
        assert order_2_data["customer_name"] == "Suresh"

        # [STEP 6] Diner 3 (Karthik) places third order -> Sub-Table 5-C & Token #3
        print("\n[STEP 6] Karthik places order on Table 5...")
        order_3_res = await client.post(
            "/api/v1/orders/checkout",
            json={
                "customer_id": cust_3_id,
                "table_id": 5,
                "customer_name": "Karthik",
                "customer_phone": "+919876500003",
                "items": [{"dish_id": dish_3["id"], "quantity": 1}],
                "notes": "Karthik third order",
            },
            headers=headers_3
        )
        assert order_3_res.status_code == 201, f"Karthik checkout failed: {order_3_res.text}"
        order_3_data = order_3_res.json()
        print(f"  [OK] Order 3 Placed: Sub-Tab={order_3_data['sub_table_tab']} | Token={order_3_data['token_display']} | Name={order_3_data['customer_name']}")
        assert order_3_data["sub_table_tab"] == "5-C", f"Expected 5-C, got {order_3_data['sub_table_tab']}"
        assert order_3_data["token_number"] > order_2_data["token_number"]
        assert order_3_data["customer_name"] == "Karthik"

        # [STEP 7] Ramesh re-orders additional dish -> Preserves 5-A & Token
        print("\n[STEP 7] Ramesh re-orders extra dish (Re-Order / Running Bill)...")
        reorder_res = await client.post(
            "/api/v1/orders/checkout",
            json={
                "customer_id": cust_1_id,
                "table_id": 5,
                "customer_name": "Ramesh",
                "items": [{"dish_id": dish_2["id"], "quantity": 1}],
            },
            headers=headers_1
        )
        assert reorder_res.status_code in (200, 201), f"Ramesh re-order failed: {reorder_res.text}"
        reorder_data = reorder_res.json()
        assert reorder_data["sub_table_tab"] == "5-A", "Re-order must retain Sub-Tab 5-A!"
        assert reorder_data["token_number"] == order_1_data["token_number"], "Re-order must retain original Token!"
        print(f"  [OK] Re-Order Consolidates into 5-A with same Token {reorder_data['token_display']}.")

        # [STEP 8] Check Floor Plan Sub-Table Breakdown
        print("\n[STEP 8] Checking Live Floor Plan Sub-Table breakdown...")
        fp_res = await client.get("/api/v1/admin/tables/floor/status", headers=headers_admin)
        assert fp_res.status_code == 200, f"Floor plan query failed: {fp_res.text}"
        floor_plan = fp_res.json()
        tbl_5 = next((t for t in floor_plan if t["id"] == 5), None)
        assert tbl_5 is not None, "Table 5 not found in floor plan"
        assert "sub_tables" in tbl_5, "sub_tables missing from floor plan response"
        sub_tabs = tbl_5["sub_tables"]
        print(f"  [OK] Floor Plan Table 5 has {len(sub_tabs)} Sub-Table Tabs:")
        for st in sub_tabs:
            print(f"       * Tab {st['sub_table_tab']}: Diner '{st['name']}' | Token {st['token_display']} | Total Rs.{st['total_amount']} | Status: {st['payment_status']}")
        assert len(sub_tabs) == 3, f"Expected 3 sub-tables, got {len(sub_tabs)}"

        # [STEP 9] 60-Second Grace Period Auto-Release Test
        print("\n[STEP 9] Testing 60-Second Grace Period Auto-Release...")
        # Artificially age Karthik's order created_at to 65 seconds ago in DB
        conn = await asyncpg.connect(DB_URL)
        await conn.execute(
            "UPDATE orders SET created_at = $1 WHERE id = $2",
            datetime.now(timezone.utc) - timedelta(seconds=65),
            uuid.UUID(order_3_data["id"])
        )
        await conn.close()

        # Query pending approvals or track order
        track_karthik = await client.get(f"/api/v1/orders/{order_3_data['id']}/track")
        assert track_karthik.status_code == 200
        k_data = track_karthik.json()
        print(f"  [OK] Karthik Order after 65s: approval_status='{k_data['approval_status']}' | status='{k_data['status']}'")
        assert k_data["approval_status"] == "APPROVED", "Order older than 60s must auto-release to APPROVED!"
        assert k_data["status"] == "COOKING", "Auto-released order must transition to COOKING!"

        # [STEP 10] Independent Split Payment Test (Ramesh pays, others remain active)
        print("\n[STEP 10] Testing Independent Split Payments...")
        # Ramesh initiates cash payment
        init_pay = await client.post(
            "/api/v1/payments/initiate",
            json={
                "order_id": order_1_data["id"],
                "customer_id": cust_1_id,
                "payment_method": "CASH",
                "amount": order_1_data["total_amount"],
            }
        )
        assert init_pay.status_code == 200, f"Initiate payment failed: {init_pay.text}"
        payment_id = init_pay.json()["id"]

        # Staff verifies cash payment
        pay_res = await client.post(
            "/api/v1/payments/verify",
            json={
                "payment_id": payment_id,
                "staff_txn_reference": "CASH_COLLECTED_AT_TABLE",
            },
            headers=headers_admin
        )
        assert pay_res.status_code == 200, f"Ramesh payment failed: {pay_res.text}"
        print("  [OK] Ramesh (5-A) bill marked PAID.")

        # Check floor plan again
        fp_res_2 = await client.get("/api/v1/admin/tables/floor/status", headers=headers_admin)
        tbl_5_updated = next((t for t in fp_res_2.json() if t["id"] == 5), None)
        st_map = {st["sub_table_tab"]: st for st in tbl_5_updated["sub_tables"]}
        assert st_map["5-A"]["payment_status"] == "PAID", "5-A must be PAID"
        assert st_map["5-B"]["payment_status"] == "PENDING", "5-B must remain PENDING"
        assert st_map["5-C"]["payment_status"] == "PENDING", "5-C must remain PENDING"
        print("  [OK] ISOLATED PAYMENT CONFIRMED:")
        print("       - Tab 5-A: PAID (Green)")
        print("       - Tab 5-B: PENDING (Blue/Amber)")
        print("       - Tab 5-C: PENDING (Blue/Amber)")

        # Table 5 must still be occupied because Suresh & Karthik haven't paid!
        assert tbl_5_updated["is_occupied"] is True, "Table 5 must stay occupied until all sub-tabs complete!"

    print("\n" + "=" * 75)
    print(" [DONE] SHARED SEATING & TOKEN DISPATCH E2E TEST PASSED (100% SUCCESS!)")
    print("=" * 75)


if __name__ == "__main__":
    asyncio.run(run_shared_seating_e2e())
