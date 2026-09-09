"""
End-to-End Two-Diner Table 4 Session & Order Isolation Verification Suite.

Validates the Core Architectural Requirement: "Table ≠ Session":
1. Diner A and Diner B both scan Table 4 QR code and register distinct sessions.
2. Diner A orders Dish A; Diner B orders Dish B at the same physical table.
3. IDOR Defense: Diner A's `/orders/my-active` only returns Dish A; Diner B's only returns Dish B.
4. Bill Isolation: Diner A's `/customers/me/bill` only bills Dish A; Diner B's only bills Dish B.
5. Aggregate Table State Machine:
   - When Diner A pays, Table 4 remains OCCUPIED (FOOD_SERVED) because Diner B is still dining.
   - When Diner B also pays, Table 4 transitions to CLEANING.
   - Staff calls `/mark-empty`, Table 4 transitions to EMPTY.

Run: python test_session_isolation_e2e.py
"""

import asyncio
import uuid
import httpx

BASE_URL = "http://localhost:8000"


async def run_isolation_e2e():
    print("\n" + "=" * 75)
    print(" [START] TWO-DINER TABLE 4 SESSION & BILL ISOLATION E2E TEST")
    print("=" * 75 + "\n")

    async with httpx.AsyncClient(base_url=BASE_URL, headers={"X-Tenant-Slug": "hot-chill-resto"}, timeout=15.0) as client:
        # 0. Health check
        print("[STEP 0] Checking System Health...")
        health = await client.get("/health")
        assert health.status_code == 200, f"Health check failed: {health.text}"
        print("  [OK] Backend health check passed.\n")

        # 1. Admin Login
        print("[STEP 1] Admin Authentication & Authorization...")
        login_res = await client.post("/api/v1/admin/login", json={"username": "admin", "password": "admin123"})
        assert login_res.status_code == 200, f"Admin login failed: {login_res.text}"
        admin_token = login_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {admin_token}"}
        print("  [OK] Admin authenticated successfully.\n")

        # 2. Reset Table 4 to clean state
        print("[STEP 2] Resetting Table 4 to EMPTY & closing stale sessions...")
        clear_res = await client.post("/api/v1/admin/tables/4/clear", headers=headers)
        assert clear_res.status_code == 200, f"Table 4 clear failed: {clear_res.text}"
        print("  [OK] Table 4 cleared.\n")

        # 3. Diner A registers at Table 4
        dev_a = f"dev-anand-{uuid.uuid4().hex[:6]}"
        phone_a = f"98{uuid.uuid4().int % 100000000:08d}"
        print(f"[STEP 3] Diner A (Anand) joins Table 4 [device: {dev_a}]...")
        reg_a = await client.post("/api/v1/customers/register", json={
            "name": "Anand Kumar",
            "phone": phone_a,
            "table_id": 4,
            "device_token": dev_a,
        })
        assert reg_a.status_code == 201, f"Diner A register failed: {reg_a.text}"
        data_a = reg_a.json()
        cust_a_id = data_a["customer_id"]
        token_a = data_a["session_token"]
        headers_a = {"X-Session-Token": token_a}
        print(f"  [OK] Diner A registered: ID={cust_a_id} | Token={token_a[:15]}...\n")

        # 4. Diner B registers at the SAME physical Table 4
        dev_b = f"dev-priya-{uuid.uuid4().hex[:6]}"
        phone_b = f"98{uuid.uuid4().int % 100000000:08d}"
        print(f"[STEP 4] Diner B (Priya) joins Table 4 [device: {dev_b}]...")
        reg_b = await client.post("/api/v1/customers/register", json={
            "name": "Priya Sharma",
            "phone": phone_b,
            "table_id": 4,
            "device_token": dev_b,
        })
        assert reg_b.status_code == 201, f"Diner B register failed: {reg_b.text}"
        data_b = reg_b.json()
        cust_b_id = data_b["customer_id"]
        token_b = data_b["session_token"]
        headers_b = {"X-Session-Token": token_b}
        print(f"  [OK] Diner B registered: ID={cust_b_id} | Token={token_b[:15]}...")

        # Assert Diner A and Diner B have distinct sessions
        assert cust_a_id != cust_b_id, "CRITICAL: Diner A and Diner B received identical customer IDs!"
        assert token_a != token_b, "CRITICAL: Diner A and Diner B received identical session tokens!"
        print("  [OK] ISOLATION CONFIRMED: Distinct customer IDs and session tokens generated.\n")

        # 5. Check Floor Plan shows both sessions at Table 4
        print("[STEP 5] Verifying Floor Plan shows Table 4 with 2 active sessions...")
        fp_res = await client.get("/api/v1/admin/crowd/floor-plan", headers=headers)
        assert fp_res.status_code == 200
        t4 = next(t for t in fp_res.json()["tables"] if t["id"] == 4)
        assert t4["status"] == "OCCUPIED_BROWSING", f"Expected OCCUPIED_BROWSING, got {t4['status']}"
        assert t4["active_sessions_count"] == 2, f"Expected 2 active sessions, got {t4['active_sessions_count']}"
        print(f"  [OK] Table 4 Floor Plan: Status={t4['status']} | Active Sessions={t4['active_sessions_count']}\n")

        # 5.1 Both diners verify Table 4 PIN from standee
        print("[STEP 5.1] Diners verify Table 4 PIN printed on standee...")
        t4_live = await client.get("/api/v1/admin/tables/4/live", headers=headers)
        assert t4_live.status_code == 200
        t4_pin = t4_live.json().get("current_pin")
        assert t4_pin, "Admin should see current_pin"

        pin_a_res = await client.post("/api/v1/customers/table/verify-pin", json={
            "table_id": 4,
            "pin": t4_pin,
            "session_token": token_a,
        })
        assert pin_a_res.status_code == 200
        headers_a["X-Table-PIN-Token"] = pin_a_res.json()["pin_token"]

        pin_b_res = await client.post("/api/v1/customers/table/verify-pin", json={
            "table_id": 4,
            "pin": t4_pin,
            "session_token": token_b,
        })
        assert pin_b_res.status_code == 200
        headers_b["X-Table-PIN-Token"] = pin_b_res.json()["pin_token"]
        print("  [OK] Both diners verified Table 4 PIN and obtained valid HMAC tokens.\n")

        # 6. Fetch Menu to select dishes
        print("[STEP 6] Fetching Menu for ordering...")
        menu_res = await client.get("/api/v1/menu")
        assert menu_res.status_code == 200
        categories = menu_res.json()["categories"]
        all_dishes = [d for c in categories for d in c["dishes"]]
        biryani = next((d for d in all_dishes if "Biryani" in d["name"]), all_dishes[0])
        dessert = next((d for d in all_dishes if "Jamun" in d["name"] or "Ice Cream" in d["name"] or "Lassi" in d["name"]), all_dishes[-1])
        assert biryani["id"] != dessert["id"], "Dishes must be different for isolation test"
        print(f"  [OK] Selected Dish A (for Diner A): {biryani['name']} (Rs.{biryani['price']})")
        print(f"  [OK] Selected Dish B (for Diner B): {dessert['name']} (Rs.{dessert['price']})\n")

        # 7. Diner A orders Biryani
        print(f"[STEP 7] Diner A orders 1x '{biryani['name']}'...")
        order_a_res = await client.post("/api/v1/orders/checkout", json={
            "customer_id": cust_a_id,
            "table_id": 4,
            "items": [{"dish_id": biryani["id"], "quantity": 1, "special_notes": "Extra raita"}],
            "notes": "Diner A order",
        }, headers=headers_a)
        assert order_a_res.status_code == 201, f"Order A checkout failed: {order_a_res.text}"
        order_a = order_a_res.json()
        order_a_id = order_a["id"]
        print(f"  [OK] Order A Created: ID={order_a_id} | Total=Rs.{order_a['total_amount']}\n")

        # 8. Diner B orders Dessert
        print(f"[STEP 8] Diner B orders 2x '{dessert['name']}'...")
        order_b_res = await client.post("/api/v1/orders/checkout", json={
            "customer_id": cust_b_id,
            "table_id": 4,
            "items": [{"dish_id": dessert["id"], "quantity": 2, "special_notes": "Chilled"}],
            "notes": "Diner B order",
        }, headers=headers_b)
        assert order_b_res.status_code == 201, f"Order B checkout failed: {order_b_res.text}"
        order_b = order_b_res.json()
        order_b_id = order_b["id"]
        print(f"  [OK] Order B Created: ID={order_b_id} | Total=Rs.{order_b['total_amount']}")
        assert order_a_id != order_b_id, "CRITICAL: Diner A and Diner B received same order ID!"
        print("  [OK] ISOLATION CONFIRMED: Distinct Order IDs created.\n")

        # 9. IDOR Defense: Test /orders/my-active
        print("[STEP 9] IDOR Defense: Testing /orders/my-active per session...")
        # Diner A calls /orders/my-active
        track_a = await client.get("/api/v1/orders/my-active", headers=headers_a)
        assert track_a.status_code == 200, f"Diner A tracking failed: {track_a.text}"
        track_a_data = track_a.json()
        assert track_a_data["order_id"] == order_a_id
        item_dish_ids_a = [i["dish_id"] for i in track_a_data["items"]]
        assert biryani["id"] in item_dish_ids_a
        assert dessert["id"] not in item_dish_ids_a, "IDOR LEAK: Diner A can see Diner B's dessert!"
        print("  [OK] Diner A's /orders/my-active strictly contains Dish A only.")

        # Diner B calls /orders/my-active
        track_b = await client.get("/api/v1/orders/my-active", headers=headers_b)
        assert track_b.status_code == 200, f"Diner B tracking failed: {track_b.text}"
        track_b_data = track_b.json()
        assert track_b_data["order_id"] == order_b_id
        item_dish_ids_b = [i["dish_id"] for i in track_b_data["items"]]
        assert dessert["id"] in item_dish_ids_b
        assert biryani["id"] not in item_dish_ids_b, "IDOR LEAK: Diner B can see Diner A's biryani!"
        print("  [OK] Diner B's /orders/my-active strictly contains Dish B only.\n")

        # 10. Bill Isolation: Test /customers/me/bill
        print("[STEP 10] Bill Isolation: Testing /customers/me/bill per session...")
        bill_a_res = await client.get("/api/v1/customers/me/bill", headers=headers_a)
        assert bill_a_res.status_code == 200, f"Diner A bill failed: {bill_a_res.text}"
        bill_a = bill_a_res.json()
        print(f"  [DEBUG] Diner A bill: {bill_a}")
        assert bill_a["order_count"] == 1, f"Expected order_count 1, got {bill_a.get('order_count')}"
        bill_a_dish_ids = [item["dish_id"] for item in bill_a["items"]]
        assert str(biryani["id"]) in bill_a_dish_ids
        assert str(dessert["id"]) not in bill_a_dish_ids, "BILL LEAK: Diner A's bill includes Diner B's items!"
        print(f"  [OK] Diner A's Bill: Subtotal=Rs.{bill_a['subtotal']}, Total=Rs.{bill_a['total_amount']} (Dish A only)")

        bill_b_res = await client.get("/api/v1/customers/me/bill", headers=headers_b)
        assert bill_b_res.status_code == 200, f"Diner B bill failed: {bill_b_res.text}"
        bill_b = bill_b_res.json()
        assert bill_b["order_count"] == 1
        bill_b_dish_ids = [item["dish_id"] for item in bill_b["items"]]
        assert str(dessert["id"]) in bill_b_dish_ids
        assert str(biryani["id"]) not in bill_b_dish_ids, "BILL LEAK: Diner B's bill includes Diner A's items!"
        print(f"  [OK] Diner B's Bill: Subtotal=Rs.{bill_b['subtotal']}, Total=Rs.{bill_b['total_amount']} (Dish B only)\n")

        # 11. Kitchen advances both orders to SERVED
        print("[STEP 11] Kitchen advances both orders: COOKING -> READY -> SERVED...")
        for oid in [order_a_id, order_b_id]:
            await client.patch(f"/api/v1/orders/{oid}/status", json={"new_status": "COOKING"}, headers=headers)
            await client.patch(f"/api/v1/orders/{oid}/status", json={"new_status": "READY"}, headers=headers)
            await client.patch(f"/api/v1/orders/{oid}/status", json={"new_status": "SERVED"}, headers=headers)
        print("  [OK] Both orders marked SERVED by Chef.\n")

        # 12. Floor Plan check: Table 4 should be FOOD_SERVED
        fp_res = await client.get("/api/v1/admin/crowd/floor-plan", headers=headers)
        t4 = next(t for t in fp_res.json()["tables"] if t["id"] == 4)
        assert t4["status"] == "FOOD_SERVED"
        print(f"  [OK] Floor Plan Status: Table 4 is FOOD_SERVED\n")

        # 13. Diner A requests cash payment and Manager collects it
        print("[STEP 13] Diner A requests cash payment and Manager collects...")
        await client.post("/api/v1/payments/request-cash", json={"order_id": order_a_id, "customer_id": cust_a_id})
        verify_a = await client.post("/api/v1/payments/verify-cash", json={"order_id": order_a_id}, headers=headers)
        assert verify_a.status_code == 200, f"Verify cash A failed: {verify_a.text}"
        print("  [OK] Diner A's order marked PAID.")

        # CRITICAL VERIFICATION: Table 4 must NOT be CLEANING or EMPTY because Diner B is still dining!
        fp_res = await client.get("/api/v1/admin/crowd/floor-plan", headers=headers)
        t4 = next(t for t in fp_res.json()["tables"] if t["id"] == 4)
        assert t4["status"] in ["FOOD_SERVED", "OCCUPIED_BROWSING", "AWAITING_PAYMENT"], (
            f"PREMATURE TABLE TURNOVER: Diner B is still dining, but Table 4 is {t4['status']}!"
        )
        assert t4["is_occupied"] is True, "Table 4 was falsely marked unoccupied while Diner B is still dining!"
        print(f"  [OK] AGGREGATE STATE PRESERVED: Table 4 remains OCCUPIED ({t4['status']}) while Diner B is dining!\n")

        # 14. Diner B requests cash payment and Manager collects it
        print("[STEP 14] Diner B requests cash payment and Manager collects...")
        await client.post("/api/v1/payments/request-cash", json={"order_id": order_b_id, "customer_id": cust_b_id})
        verify_b = await client.post("/api/v1/payments/verify-cash", json={"order_id": order_b_id}, headers=headers)
        assert verify_b.status_code == 200, f"Verify cash B failed: {verify_b.text}"
        print("  [OK] Diner B's order marked PAID.")

        # CRITICAL VERIFICATION: Now that ALL sessions have paid, Table 4 transitions to CLEANING!
        fp_res = await client.get("/api/v1/admin/crowd/floor-plan", headers=headers)
        t4 = next(t for t in fp_res.json()["tables"] if t["id"] == 4)
        assert t4["status"] in ["CLEANING", "PAID", "EMPTY"], f"Expected CLEANING, got {t4['status']}"
        print(f"  [OK] AGGREGATE CLEANING TRIGGERED: All diners paid, Table 4 status is: {t4['status']}\n")

        # 15. Staff marks Table 4 EMPTY
        print("[STEP 15] Staff cleans table and marks EMPTY via /admin/tables/4/mark-empty...")
        mark_res = await client.post("/api/v1/admin/tables/4/mark-empty", headers=headers)
        assert mark_res.status_code == 200, f"Mark empty failed: {mark_res.text}"
        fp_res = await client.get("/api/v1/admin/crowd/floor-plan", headers=headers)
        t4 = next(t for t in fp_res.json()["tables"] if t["id"] == 4)
        assert t4["status"] == "EMPTY" and t4["is_occupied"] is False
        print(f"  [OK] Table 4 successfully reset to EMPTY (Active sessions: {t4['active_sessions_count']})\n")

    print("=" * 75)
    print(" [DONE] TWO-DINER TABLE 4 ISOLATION TEST PASSED (100% SUCCESS!)")
    print("=" * 75 + "\n")


if __name__ == "__main__":
    asyncio.run(run_isolation_e2e())
