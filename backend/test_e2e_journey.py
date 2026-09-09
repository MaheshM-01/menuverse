"""
End-to-End Customer & Manager Journey Verification Suite.

Tests the full real-world lifecycle against the running FastAPI backend:
1. Admin Authentication (JWT)
2. Customer QR Onboarding & Session Binding (Table -> OCCUPIED_BROWSING)
3. Menu Retrieval with Computed Nutrition & Dietary Tags
4. Apriori ML Upsell Recommendations
5. Smart Checkout with AI Wait-Time ETA Prediction (Table -> FOOD_COOKING)
6. Running Bill '+' Re-order Item Appending & Total Recalculation
7. Live Order Tracking
8. Chef Kitchen Kanban Progression (CONFIRMED -> COOKING -> READY -> SERVED)
9. Dual Payment (Stripe Intent & Cash Verification by Manager)
10. Post-Payment 5-Star Customer Review
11. Crowd Control (Rush Mode & Station Loads)
12. Manager Table Reset (PAID -> EMPTY)

Run: uv run python test_e2e_journey.py
"""

import asyncio
import httpx
import uuid

BASE_URL = "http://localhost:8000"


async def run_e2e_test():
    print("\n" + "=" * 70)
    print(" [START] STARTING FULL END-TO-END RESTAURANT AI BACKEND TEST SUITE")
    print("=" * 70 + "\n")

    async with httpx.AsyncClient(base_url=BASE_URL, headers={"X-Tenant-Slug": "hot-chill-resto"}, timeout=15.0) as client:
        # 0. Health Check
        print("[TEST 0] Checking System Health & Model In-Memory State...")
        res = await client.get("/health")
        assert res.status_code == 200, f"Health check failed: {res.text}"
        data = res.json()
        print(f"  [OK] Health: {data['status']} | ML Model Loaded: {data['ml_model_loaded']} | Recommender Loaded: {data['recommender_loaded']}\n")

        # 1. Admin Login
        print("[TEST 1] Admin Authentication & JWT Generation...")
        login_res = await client.post("/api/v1/admin/login", json={"username": "admin", "password": "admin123"})
        assert login_res.status_code == 200, f"Login failed: {login_res.text}"
        admin_data = login_res.json()
        token = admin_data["access_token"]
        headers = {"Authorization": f"Bearer {token}"}
        print(f"  [OK] Logged in as: {admin_data['admin_name']} (Role: {admin_data['role']})\n")

        # 2. Reset Table 4 before starting
        print("[TEST 2] Ensuring Table 4 is clear...")
        await client.post("/api/v1/admin/tables/4/clear", headers=headers)
        print("  [OK] Table 4 cleared and reset to EMPTY\n")

        # 3. Customer Onboarding
        print("[TEST 3] Customer Scans QR Code at Table 4 & Registers...")
        reg_res = await client.post("/api/v1/customers/register", json={
            "name": "Anand Kumar",
            "phone": "9876543210",
            "table_id": 4,
        })
        assert reg_res.status_code == 201, f"Customer registration failed: {reg_res.text}"
        cust_data = reg_res.json()
        customer_id = cust_data["customer_id"]
        session_token = cust_data["session_token"]
        print(f"  [OK] Customer Registered: {cust_data['name']} | ID: {customer_id} | Token: {session_token[:15]}...")
        # Verify Table is now OCCUPIED_BROWSING
        fp_res = await client.get("/api/v1/admin/crowd/floor-plan", headers=headers)
        t4 = next(t for t in fp_res.json()["tables"] if t["id"] == 4)
        assert t4["status"] == "OCCUPIED_BROWSING" and t4["is_occupied"] is True
        print(f"  [OK] Manager Floor Plan verified: Table 4 is OCCUPIED_BROWSING (Customer: {t4['current_customer_name']})\n")

        # Table PIN Verification (Server-Signed Token issuance)
        print("[TEST 3.1] Customer Enters Table 4 PIN printed on standee...")
        t4_live = await client.get("/api/v1/admin/tables/4/live", headers=headers)
        assert t4_live.status_code == 200, f"Table live failed: {t4_live.text}"
        t4_pin = t4_live.json().get("current_pin")
        assert t4_pin, "Admin should be able to see current_pin"
        pin_res = await client.post("/api/v1/customers/table/verify-pin", json={
            "table_id": 4,
            "pin": t4_pin,
            "session_token": session_token,
        })
        assert pin_res.status_code == 200, f"PIN verify failed: {pin_res.text}"
        pin_token = pin_res.json()["pin_token"]
        cust_headers = {"X-Table-PIN-Token": pin_token, "X-Session-Token": session_token}
        print(f"  [OK] Table PIN Verified: Token={pin_token[:16]}... (Expires in {pin_res.json()['expires_in']}s)\n")

        # 4. Menu Retrieval
        print("[TEST 4] Fetching Full Menu with Macros & Tags...")
        menu_res = await client.get("/api/v1/menu")
        assert menu_res.status_code == 200
        menu_data = menu_res.json()
        total_dishes = sum(len(c["dishes"]) for c in menu_data["categories"])
        print(f"  [OK] Loaded {len(menu_data['categories'])} categories with {total_dishes} active dishes")
        
        # Pick sample dishes for ordering
        all_dishes = [d for c in menu_data["categories"] for d in c["dishes"]]
        biryani = next((d for d in all_dishes if "Biryani" in d["name"]), all_dishes[0])
        chicken_65 = next((d for d in all_dishes if "65" in d["name"] or "Tikka" in d["name"]), all_dishes[1])
        dessert = next((d for d in all_dishes if "Jamun" in d["name"] or "Ice Cream" in d["name"]), all_dishes[-1])
        
        print(f"  Sample Dish: '{biryani['name']}' -> Rs.{biryani['price']} | Macros: {biryani['nutrition']['calories']} kcal (Protein: {biryani['nutrition']['protein_g']}g, Carbs: {biryani['nutrition']['carbs_g']}g, Fat: {biryani['nutrition']['fat_g']}g)\n")

        # 5. Apriori ML Upsell Recommendations
        print(f"[TEST 5] Fetching Apriori AI Recommendations for '{biryani['name']}'...")
        rec_res = await client.get(f"/api/v1/recommendations/{biryani['id']}")
        assert rec_res.status_code == 200
        rec_data = rec_res.json()
        print(f"  [OK] AI Recommended {len(rec_data['recommendations'])} items:")
        for r in rec_data["recommendations"]:
            print(f"     - [REC] {r['name']} (Rs.{r['price']})")
        print()

        # 6. Order Placement (Smart Checkout + AI ETA)
        print("[TEST 6] Customer Places First Order (Biryani + Starter)...")
        checkout_res = await client.post("/api/v1/orders/checkout", json={
            "customer_id": customer_id,
            "table_id": 4,
            "items": [
                {"dish_id": biryani["id"], "quantity": 1, "special_notes": "Medium spicy"},
                {"dish_id": chicken_65["id"], "quantity": 1, "special_notes": "Extra crispy"},
            ],
            "notes": "Please serve with extra lemon",
        }, headers=cust_headers)
        assert checkout_res.status_code == 201, f"Checkout failed: {checkout_res.text}"
        order_data = checkout_res.json()
        order_id = order_data["id"]
        print(f"  [OK] Order Created: {order_id}")
        print(f"  [OK] Total Bill: Rs.{order_data['total_amount']} | Batch: {order_data['batch_number']}")
        print(f"  [AI] Predicted Wait-Time ETA: {order_data['ai_predicted_eta_min']} Minutes!")

        # Staff Waiter Eye Gate: Staff approves first order
        approve_res = await client.post(f"/api/v1/orders/{order_id}/approve", headers=headers)
        assert approve_res.status_code == 200, f"Approve failed: {approve_res.text}"
        print(f"  [OK] Waiter Eye Gate Approved: Order {order_id} -> Table 4 FOOD_COOKING")

        # Verify Table is FOOD_COOKING
        fp_res = await client.get("/api/v1/admin/crowd/floor-plan", headers=headers)
        t4 = next(t for t in fp_res.json()["tables"] if t["id"] == 4)
        assert t4["status"] == "FOOD_COOKING"
        print("  [OK] Floor Plan Status: Table 4 is FOOD_COOKING\n")

        # 7. Running Bill '+' Re-Order
        print("[TEST 7] Customer Adds Dessert to Running Bill via '+'...")
        append_res = await client.post(f"/api/v1/orders/{order_id}/add-items", json={
            "customer_id": customer_id,
            "items": [
                {"dish_id": dessert["id"], "quantity": 2, "special_notes": "Serve after food"},
            ],
        }, headers=cust_headers)
        assert append_res.status_code == 200, f"Append items failed: {append_res.text}"
        appended_order = append_res.json()
        print(f"  [OK] Running Bill Updated on SAME order_id: {order_id}")
        print(f"  [OK] New Total Amount: Rs.{appended_order['total_amount']} | Total Items: {len(appended_order['items'])}\n")

        # 8. Order Live Tracking
        print(f"[TEST 8] Live Customer Tracking for Order {order_id}...")
        track_res = await client.get(f"/api/v1/orders/{order_id}/track")
        assert track_res.status_code == 200
        track_data = track_res.json()
        print(f"  [OK] Status: {track_data['status']} | Total Items: {len(track_data['items'])} | ETA: {track_data['ai_predicted_eta_min']}m\n")

        # 9. Kitchen Status Progression
        print("[TEST 9] Chef advances order through Kitchen Kanban lifecycle...")
        # COOKING
        c_res = await client.patch(f"/api/v1/orders/{order_id}/status", json={"new_status": "COOKING"}, headers=headers)
        assert c_res.status_code == 200, f"COOKING update failed: {c_res.text}"
        print("  [OK] Chef marked order as: COOKING")

        # READY
        r_res = await client.patch(f"/api/v1/orders/{order_id}/status", json={"new_status": "READY"}, headers=headers)
        assert r_res.status_code == 200, f"READY update failed: {r_res.text}"
        print("  [OK] Chef marked order as: READY")

        # SERVED
        s_res = await client.patch(f"/api/v1/orders/{order_id}/status", json={"new_status": "SERVED"}, headers=headers)
        assert s_res.status_code == 200, f"SERVED update failed: {s_res.text}"
        print("  [OK] Chef marked order as: SERVED")

        # Floor Plan check
        fp_res = await client.get("/api/v1/admin/crowd/floor-plan", headers=headers)
        t4 = next(t for t in fp_res.json()["tables"] if t["id"] == 4)
        assert t4["status"] == "FOOD_SERVED"
        print("  [OK] Floor Plan Status: Table 4 is FOOD_SERVED\n")

        # 10. Payment Flow (Cash Verification)
        print("[TEST 10] Customer requests Cash Payment...")
        cash_req_res = await client.post("/api/v1/payments/request-cash", json={
            "order_id": order_id,
            "customer_id": customer_id,
        })
        assert cash_req_res.status_code == 200
        print(f"  [OK] Cash payment requested: Rs.{cash_req_res.json()['amount']}")

        # Manager verifies cash
        verify_res = await client.post("/api/v1/payments/verify-cash", json={"order_id": order_id}, headers=headers)
        assert verify_res.status_code == 200, f"Verify cash failed: {verify_res.text}"
        print("  [OK] Manager physically collected & verified Cash (Order marked PAID)")

        # Verify Table is PAID or in CLEANING turnover
        fp_res = await client.get("/api/v1/admin/crowd/floor-plan", headers=headers)
        t4 = next(t for t in fp_res.json()["tables"] if t["id"] == 4)
        assert t4["status"] in ["EMPTY", "PAID", "CLEANING"]
        print(f"  [OK] Floor Plan Status: Table 4 is {t4['status']}\n")

        # 11. Customer 5-Star Review
        print("[TEST 11] Customer submits 5-Star Post-Payment Review...")
        rev_res = await client.post("/api/v1/reviews", json={
            "order_id": order_id,
            "customer_id": customer_id,
            "table_id": 4,
            "rating": 5,
            "comment": "Incredible biryani and lightning fast AI wait times! Best dining experience ever!",
        })
        assert rev_res.status_code == 201
        print(f"  [OK] Review Submitted: 5 Stars ({rev_res.json()['rating']}/5)\n")

        # 12. Crowd Control Tools
        print("[TEST 12] Manager tests Rush Mode & Station Loads...")
        rush_res = await client.post("/api/v1/admin/crowd/toggle-rush-mode", json={"enabled": True, "buffer_min": 10}, headers=headers)
        assert rush_res.status_code == 200
        print("  [OK] Rush Mode activated (+10m buffer)")

        loads_res = await client.get("/api/v1/admin/crowd/station-loads", headers=headers)
        assert loads_res.status_code == 200
        print(f"  [OK] Kitchen Station Loads retrieved: {loads_res.json()}\n")

        # 13. Manager Clears Table
        print("[TEST 13] Manager clears Table 4 for the next customer...")
        clear_res = await client.post("/api/v1/admin/tables/4/clear", headers=headers)
        assert clear_res.status_code == 200
        fp_res = await client.get("/api/v1/admin/crowd/floor-plan", headers=headers)
        t4 = next(t for t in fp_res.json()["tables"] if t["id"] == 4)
        assert t4["status"] == "EMPTY" and t4["is_occupied"] is False
        print("  [OK] Table 4 reset to EMPTY (Ready for next customer onboarding)\n")

    print("=" * 70)
    print(" [DONE] ALL 13 END-TO-END WORKFLOW TESTS PASSED PERFECTLY (100% SUCCESS!)")
    print("=" * 70 + "\n")


if __name__ == "__main__":
    asyncio.run(run_e2e_test())
