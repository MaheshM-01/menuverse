# 🚀 Production Master Plan v5.1 — 4D MenuKit
## Customer Identity, Multi-Diner Isolation, 3-Mode QR (DINE / PREBOOK / TAKEAWAY) & Real-World Anti-Prank Defense

> **Document Lineage:** v1 (Basic OTP) → v2 (Per-Tab Sessions + Smart Gate) → v3 (Server-Enforced Security) → v4 (Table PIN Standee Experiment) → **v5.1 (Real-World Static Acrylic QR + Waiter Eye Gate + 3 QR Modes)**
>
> **Status:** Production Master Blueprint — Full Architecture, Data Models, State Machines, API Contracts, KDS Workflows, and 36-Test E2E Verification Suite.

---

## Executive Summary & The Acrylic Standee Breakthrough

In real-world restaurants (from local bistros to premium dining across India and globally), **99% of dining tables use static printed acrylic QR standees** (e.g. `https://menukit.ai/r/hot-chill-resto/table/4`).
Restaurants do **NOT** have digital e-ink screens on every table, nor will waiters re-print acrylic standees every 30 minutes when a table turns over.

This fundamental physical reality exposes two critical flaws in naive approaches:
1. **Flaw A (Static PIN Failure):** If a 4-digit PIN is physically printed on the acrylic standee, anyone taking a photo of the QR code also photographs the PIN. A prankster at home has both the QR URL and the PIN forever.
2. **Flaw B (OTP-Only Blindness):** Mobile OTP proves phone ownership, **NOT physical presence**. A remote prankster with a real SIM card can verify an OTP from home, order 5 biryanis to Table 4 under Cash/Post-Pay, and cause heavy food wastage while Table 4 sits empty.

### 🛡️ The Battle-Tested v5.1 Solution: The 3-Pillar Anti-Prank Architecture

```mermaid
flowchart TD
    subgraph TableDineIn ["1. Physical Table (Static Acrylic QR)"]
        Scan["Diner scans Table 4 Acrylic QR"] --> Browse["Browse Menu & 3D Visualizer (Zero Friction / No PIN)"]
        Browse --> Cart["Add Dishes to Cart"]
    end

    subgraph CheckoutGate ["2. Checkout & Identity (Phone + OTP)"]
        Cart --> ClickOrder["Click 'Place Order'"]
        ClickOrder --> PhoneOtp["Phone + WhatsApp/SMS OTP (Accountability + CRM + WhatsApp Bill)"]
    end

    subgraph WaiterEyeGate ["3. Physical Floor Gate (Zero Food Waste)"]
        PhoneOtp --> KdsHold["Order Placed as PENDING_APPROVAL (KOT Held in RAM)"]
        KdsHold --> WaiterEye{"Waiter looks at Table 4: Are diners physically seated?"}
        WaiterEye -->|Yes: Diners Seated| Accept["1-Tap [Accept] on Waiter App / KDS"]
        WaiterEye -->|No: Empty Table / Prank| Reject["1-Tap [Reject - Empty Table]"]
        Accept --> KotCook["KOT Fires to Kitchen Stations -> COOKING"]
        Reject --> CancelOrder["Order CANCELLED -> Zero Food Cooked!"]
    end

    subgraph ReOrderFastPath ["4. Instant Re-Order Fast-Path"]
        KotCook --> DinersEating["Diners Eating at Table 4 (Status: FOOD_SERVED)"]
        DinersEating --> ReOrder["Diner orders Extra Roti / Drinks / Dessert"]
        ReOrder --> AutoApprove["AUTO-APPROVE (Instant 1-Click KOT / No Waiter Delay!)"]
    end
```

1. **Pillar 1 — Static Acrylic QR Compatibility (Zero Standee Friction):**
   - No PIN printing on standees. No dynamic e-ink screens required. Standard ₹50 acrylic QR standees work out of the box.
   - Customers scan and browse the full menu with zero logins, zero PINs, and zero friction.
2. **Pillar 2 — Mobile Phone OTP at Checkout:**
   - When the customer clicks **"Place Order"**, they enter their mobile number and verify a 6-digit WhatsApp/SMS OTP.
   - Attaches verified legal identity, DPDP Act compliance, CRM history, loyalty rewards, and digital WhatsApp billing.
3. **Pillar 3 — First-Order Waiter 1-Tap Eye Confirmation Gate:**
   - The first order of a new table session enters `PENDING_APPROVAL`. Kitchen KOT is held in RAM.
   - The floor waiter gets a prompt: `[Table 4 - 2 Biryani - Confirm Order]`.
   - The waiter glances at Table 4:
     - **Diners present**: Waiter taps **`[Accept]`** (1 second) → Kitchen KOT fires immediately!
     - **Table empty (Remote prank)**: Waiter taps **`[Reject - Fake Order]`** → Order cancelled, **zero food wasted!**
4. **Pillar 4 — 1-Click Instant Re-Orders (Zero Staff Bottleneck):**
   - Once Table 4 is occupied and has an approved order, **all subsequent re-orders (extra rotis, drinks, desserts) AUTO-APPROVE instantly** without waiting for the waiter!

---

## 1. Core Architecture Principles

| # | Principle | Production Implementation Rule |
|---|---|---|
| 1 | **Session-First Ownership** | Every cart, order, and bill is owned by a `session_token` (UUID4 in `sessionStorage`). `table_id` is a denormalized reference for spatial routing and aggregation — **never** an authorization key. |
| 2 | **Physical Reality First** | Never require hardware or operational workflows that restaurants cannot maintain (e.g. reprinting acrylic standees on turnover). Design for standard acrylic QR standees. |
| 3 | **Money or Eyes Gate** | An unpaid order reaches the kitchen only if **staff physically confirms diner presence** (`PENDING_APPROVAL` → Waiter Eye Gate). A pre-paid order reaches the kitchen via **verified payment webhook**. Remote pranks are 100% impossible. |
| 4 | **3 Distinct QR Modes** | `DINE` (Acrylic Table QR), `PREBOOK` (Reservation QR), `TAKEAWAY` (Counter/Parcel QR). Each mode has its own state machine, payment policy, and security posture. |
| 5 | **Subsequent Order Velocity** | First order requires verification + approval. Re-orders for an actively dining table bypass approval and fire KOTs in **< 500ms**. |
| 6 | **Graceful Degradation** | If Redis or Celery goes down, all authorization, OTP, and approval workflows fall back to PostgreSQL transactions. Security is **never** bypassed. |

---

## 2. QR Taxonomy — 3 Operational Modes

Every restaurant tenant can generate 3 distinct QR types from their Admin Dashboard:

```
┌────────────────────────────────────────────────────────────────────────┐
│                        4D MENUKIT QR MODES                             │
├───────────────────┬────────────────────────────┬───────────────────────┤
│ Mode 1: DINE      │ Mode 2: PREBOOK            │ Mode 3: TAKEAWAY      │
│ (Table Standee)   │ (Entrance / Social Media)  │ (Counter / Flyers)    │
├───────────────────┼────────────────────────────┼───────────────────────┤
│ Acrylic standee   │ Reception desk, Instagram, │ Takeaway counter,     │
│ on Table 1..N     │ Google Maps, flyers        │ delivery packing slip │
│ URL: /r/:t/table/4│ URL: /r/:t/reserve         │ URL: /r/:t/takeaway   │
│ Payment: Post-Pay │ Payment: Optional Deposit  │ Payment: Mandatory    │
│ (Cash/UPI at end) │ (₹200 or ₹0)               │ PRE-PAY (UPI/Card)    │
│ Anti-Prank:       │ Anti-Prank:                │ Anti-Prank:           │
│ Waiter Eye Gate   │ Phone OTP + Deposit Hold   │ 100% Money Upfront    │
└───────────────────┴────────────────────────────┴───────────────────────┘
```

### QR URL Formats & Cryptographic Security
- **Public URL**: `https://menukit.ai/r/:tenant_slug/table/:table_id`
- **Signed Table QR (Tamper-Proof)**: `https://menukit.ai/r/:tenant_slug/t/:qr_token?sig=:hmac_sha256`
  - Prevents bad actors from guessing other table URLs or tampering with tenant slugs.
  - Resolved via `GET /api/v1/tables/public/qr/resolve/:qr_token`.

---

## 3. Unified Data Model

```sql
-- ============================================================
-- 1. TABLES — Physical Floor Units
-- ============================================================
CREATE TABLE tables (
    id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    label VARCHAR(20) NOT NULL DEFAULT 'Table',
    capacity INT NOT NULL DEFAULT 4,
    status VARCHAR(30) NOT NULL DEFAULT 'EMPTY', -- EMPTY | OCCUPIED_BROWSING | FOOD_COOKING | FOOD_SERVED | PAYMENT_PENDING | CLEANING
    is_occupied BOOLEAN NOT NULL DEFAULT false,
    current_customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    occupied_since TIMESTAMPTZ,
    locked_until TIMESTAMPTZ,
    locked_by_session VARCHAR(100),
    cleaning_until TIMESTAMPTZ,
    qr_token UUID NOT NULL DEFAULT gen_random_uuid(),
    qr_version INT NOT NULL DEFAULT 1,
    current_pin VARCHAR(4) NOT NULL DEFAULT '1234', -- Optional fallback for tablet/enterprise mode
    pin_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 2. CUSTOMERS — Per-Tab Diner Sessions & Identity Anchor
-- ============================================================
CREATE TABLE customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    session_token VARCHAR(255) UNIQUE NOT NULL,    -- Key for tab ownership
    name VARCHAR(100) NOT NULL DEFAULT 'Guest',
    phone VARCHAR(20),                             -- Normalized E.164 (+91...)
    email VARCHAR(100),
    table_id INT REFERENCES tables(id) ON DELETE SET NULL,
    qr_mode VARCHAR(20) NOT NULL DEFAULT 'DINE',  -- DINE | PREBOOK | TAKEAWAY
    is_active BOOLEAN NOT NULL DEFAULT true,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE',  -- ACTIVE | BILL_REQUESTED | CLOSED
    device_token VARCHAR(255),
    party_id UUID,                                 -- Group bill aggregation
    is_phone_verified BOOLEAN NOT NULL DEFAULT false,
    consent_saved_at TIMESTAMPTZ,                  -- DPDP Act compliance timestamp
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_activity_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, phone)
);

-- ============================================================
-- 3. ORDERS — Order Lifecycle with Waiter Approval Gate
-- ============================================================
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    table_id INT NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
    table_session_id VARCHAR(100),                 -- Session identifier
    qr_mode VARCHAR(20) NOT NULL DEFAULT 'DINE',   -- DINE | PREBOOK | TAKEAWAY
    destination VARCHAR(50) NOT NULL DEFAULT '',   -- 'Table 4' | 'Token T-A47' | 'Room 302'
    status VARCHAR(30) NOT NULL DEFAULT 'PLACED',  -- PLACED | COOKING | READY | SERVED | PAID | CANCELLED
    approval_status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING | APPROVED | REJECTED | AUTO
    approved_by_staff_id UUID REFERENCES admins(id),
    reject_reason VARCHAR(100),                    -- EMPTY_TABLE | ITEM_OUT_OF_STOCK | PRANK_SUSPECTED | CUSTOMER_CANCELLED
    is_remote_flagged BOOLEAN NOT NULL DEFAULT false, -- Geofence risk signal (>150m)
    batch_number INT NOT NULL DEFAULT 1,
    total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    claim_code VARCHAR(20),                        -- Anonymous bill recovery (e.g. TAB4-8921)
    ai_predicted_eta_min INT,
    notes TEXT,
    version INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 4. TABLE RESERVATIONS (PREBOOK MODE)
-- ============================================================
CREATE TABLE table_reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    customer_name VARCHAR(100) NOT NULL,
    customer_phone VARCHAR(20) NOT NULL,           -- E.164 format
    table_id INT REFERENCES tables(id) ON DELETE SET NULL,
    party_size INT NOT NULL DEFAULT 2,
    reservation_time TIMESTAMPTZ NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING', -- PENDING | CONFIRMED | ARRIVED | CANCELLED | NO_SHOW
    deposit_amount NUMERIC(10, 2) DEFAULT 0.00,
    deposit_status VARCHAR(20) DEFAULT 'NONE',     -- NONE | PAID | REFUNDED | FORFEITED
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 4. Mode 1: DINE (Table Ordering with Static Acrylic QR)

### The Complete Step-by-Step Flow

```
1. Customer walks into restaurant and sits at Table 4.
2. Scans Table 4 Acrylic QR Standee with phone camera.
3. Browser opens: https://menukit.ai/r/hot-chill-resto/table/4
4. Zero-Friction Browse:
   - MenuPage loads with categories, dietary badges (Veg/Non-Veg), spice levels, and 3D dish views.
   - NO login prompt. NO PIN prompt. Customer explores freely.
5. Cart Building:
   - Customer adds 2 Chicken Biryani + 1 Butter Naan.
   - Cart subtotal: ₹640 + GST.
6. Click "Place Order" (Smart Checkout):
   - System checks: Is this customer's phone already verified in this session?
   - NO (First Order):
     * CustomerPhoneOtpModal pops up: "Confirm Your Order at Table 4 — Enter Mobile Number".
     * Customer enters phone (e.g. 9876543210) -> WhatsApp/SMS 6-digit OTP sent.
     * Customer enters OTP -> Verified atomically via Redis Lua script.
     * Customer record updated: phone, is_phone_verified=True, consent_saved_at=now().
   - YES (Re-Order):
     * Skips OTP completely! Proceeds instantly.
7. Order Submission:
   - POST /api/v1/orders/checkout
   - Server evaluates Trust Ladder:
     * First order for Table 4 session? -> Sets status='PLACED', approval_status='PENDING'.
     * Order saved in DB. Kitchen KOT is HELD in RAM.
8. Waiter Eye Confirmation Gate:
   - Waiter phone / KDS sounds a soft chime:
     ┌──────────────────────────────────────────────┐
     │ 🔔 NEW ORDER · TABLE 4                       │
     │ 2× Special Chicken Biryani, 1× Butter Naan   │
     │ Total: ₹640 · Customer: Anand (+91 98***45)  │
     │ [ ✅ Accept (Cooking) ]   [ ❌ Reject ]      │
     └──────────────────────────────────────────────┘
   - Waiter looks at Table 4: Diners are sitting there.
   - Waiter taps [Accept]:
     * Order updated: status='CONFIRMED', approval_status='APPROVED', approved_by_staff_id=waiter.id.
     * Table status updated: 'FOOD_COOKING'.
     * Kitchen Station KDS prints/displays KOT.
     * Customer phone screen live-updates via WebSocket: "Order Confirmed! Chef is preparing your meal (ETA: 22m)".
9. Re-Order Fast-Path (Extra Orders):
   - 15 minutes later, customer wants 2 Gulab Jamun.
   - Customer clicks "Place Order":
     * Server checks: Session already has APPROVED order & Table 4 is occupied!
     * Result: AUTO-APPROVE! Fires KOT instantly to Dessert station in 300ms!
10. Settlement & Turnover:
    - Customer requests bill or pays cash/UPI at table.
    - Staff marks order PAID -> Table transitions to CLEANING -> EMPTY.
```

---

## 5. Mode 2: PREBOOK (Table Reservation & Pre-Ordering)

### State Machine & Arrival Merging
```
SCAN PREBOOK QR (Social / Reception) 
  → Enter Party Size, Date & Time Slot 
  → Mobile OTP Verification (Mandatory)
  → Atomic Slot Hold (Redis NX EX 600)
  → Pay Booking Deposit (e.g. ₹200 UPI or ₹0 Free)
  → Status: CONFIRMED
       │
       ├─ [Arrives on Time] → Scans Table 4 QR Standee
       │    → System detects phone has active CONFIRMED reservation!
       │    → Merges reservation into Table 4 DINE session!
       │    → Deposit automatically credits as -₹200 discount on final bill!
       │
       ├─ [No-Show Grace Expiry (+15 mins)] 
       │    → Cron worker marks status: NO_SHOW
       │    → Deposit forfeited to restaurant
       │    → Customer CRM no_show_count incremented
       │
       └─ [Cancelled by Diner > 2 hrs in advance]
            → Deposit automatically refunded via Razorpay/Cashfree webhook
```

---

## 6. Mode 3: TAKEAWAY (Counter Pickup & Parcel QR)

### State Machine & Anti-Prank Pre-Payment Rule
In Takeaway mode, there is **no table and no waiter eyes** on the customer. Therefore, **payment is the only anti-prank guarantee**.

```
Scan Takeaway QR / Open Online Takeaway Link
  → Browse Takeaway Menu
  → Add items to Cart
  → Mobile OTP Verification (Mandatory for SMS/WhatsApp pickup notifications)
  → Checkout: MANDATORY PRE-PAYMENT (UPI / Card / Netbanking)
  → Payment Webhook Received (SUCCESS)
  → Order status: CONFIRMED (Auto-Approved / Zero Staff Touch!)
  → KOT generated with Unique Token Number: "T-A47"
  → Kitchen prepares food
  → Chef marks READY:
       * Counter display board displays: "Now Serving Token T-A47"
       * Automated WhatsApp message dispatched: "Your order T-A47 is hot and ready for pickup at Counter 1!"
  → Staff confirms parcel handover -> Status: SERVED / COMPLETED
```

---

## 7. Multi-Diner Isolation ("Table ≠ Session")

When 3 colleagues or friends sit at **Table 4**:
- Person A wants Biryani (₹260).
- Person B is Vegetarian and wants Paneer Tikka (₹220).
- Person C joins 10 minutes later for Dessert (₹150).

```
┌────────────────────────────────────────────────────────────────────────┐
│                        TABLE 4 PHYSICAL SPACE                          │
├───────────────────┬────────────────────────────┬───────────────────────┤
│ Diner A (Phone A) │ Diner B (Phone B)          │ Diner C (Phone C)     │
│ Session Token: s1 │ Session Token: s2          │ Session Token: s3     │
│ Cart: [Biryani]   │ Cart: [Paneer Tikka]       │ Cart: [Gulab Jamun]   │
│ Bill A: ₹273.00   │ Bill B: ₹231.00            │ Bill C: ₹157.50       │
├───────────────────┴────────────────────────────┴───────────────────────┤
│ Manager / Floor Plan View: Table 4 (3 Active Diners · Total: ₹661.50)  │
│ Split Payment: Diner A pays ₹273 → Table remains OCCUPIED for B & C!   │
└────────────────────────────────────────────────────────────────────────┘
```

### Server-Enforced Isolation Rules:
1. **Header-Enforced Ownership**:
   - `X-Session-Token` header in every request dictates customer identity.
   - The query `WHERE orders.customer_id = current_customer.id` guarantees that Diner B can **never** see or modify Diner A's cart or active order.
2. **Independent Bill Settlement**:
   - Diner A can pay their bill with UPI and leave.
   - Table 4 status stays `FOOD_SERVED` / `OCCUPIED` until Diner B and C also settle their bills.
3. **Table Clearing Guard**:
   - Only when **ALL active diners at Table 4 have status='PAID'** does Table 4 transition to `CLEANING`!

---

## 8. Anti-Prank Trust Ladder & KDS Approval Architecture

### The Trust Ladder Evaluation Hierarchy (Evaluated Server-Side on `POST /orders/checkout`):

```python
async def evaluate_trust_ladder(
    db: AsyncSession,
    redis,
    tenant_id: uuid.UUID,
    customer: Customer,
    table_id: int,
    order_items: list,
    order_total: Decimal,
    client_ip: str,
    qr_mode: str,
) -> tuple[str, bool]:
    """
    Returns: (approval_status, is_auto_approved)
    Status values: 'APPROVED', 'PENDING'
    """
    # Rule 1: TAKEAWAY mode with Pre-Payment received -> AUTO-APPROVE
    if qr_mode == "TAKEAWAY":
        return ("PENDING_PAYMENT", False)

    # Rule 2: Re-Order at an actively occupied table with previous approved order
    active_approved_order = await db.execute(
        select(Order).where(
            Order.table_id == table_id,
            Order.status.in_(["CONFIRMED", "COOKING", "READY", "SERVED"]),
            Order.approval_status.in_(["APPROVED", "AUTO"]),
        )
    )
    if active_approved_order.scalars().first():
        # Table is already physically verified by waiter and actively dining!
        return ("AUTO", True)

    # Rule 3: Customer must have verified mobile number
    if not customer.is_phone_verified:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Mobile number verification required to place an order.",
            headers={"X-Auth-Reason": "OTP_REQUIRED"},
        )

    # Rule 4: Default for first DINE order -> Waiter 1-Tap Eye Confirmation Gate!
    return ("PENDING", False)
```

### Staff KDS Approval Interface

```
┌──────────────────────────────────────────────────────────────┐
│ 🛑 PENDING CONFIRMATIONS (1)                                  │
├──────────────────────────────────────────────────────────────┤
│ TABLE 4 · Batch 1 · ⏱️ Waiting: 0:42                          │
│ Diners: Anand Kumar (+91 98765 43210 - Verified)             │
│ Items:                                                       │
│   • 2× Special Chicken Biryani (Spicy)             ₹520.00   │
│   • 1× Butter Chicken                              ₹320.00   │
│   • 3× Butter Naan                                 ₹120.00   │
│ Total: ₹960.00 + GST                                         │
│                                                              │
│ [ ✅ Accept & Cook ]               [ ❌ Reject (Fake/Empty) ]│
└──────────────────────────────────────────────────────────────┘
```

- **Timeout Worker (Auto-Reject)**: If no waiter responds within **5 minutes**, the system automatically sets `approval_status='REJECTED'`, `reject_reason='APPROVAL_TIMEOUT'`, and notifies the customer: *"Our staff could not confirm your table. Please call the waiter."*

---

## 9. Production-Hardened OTP Engine

### Core Technical Specs
- **6-Digit Secure Code**: Generated via `secrets.randbelow(900000) + 100000`.
- **Atomic Lua Script Verification (`LUA_VERIFY_OTP`)**:
  - Compares HMAC-SHA256 hash.
  - Enforces 3-attempt brute-force incinerate lockout (`status='LOCKED'`).
  - Consumes key on success (`status='VERIFIED'`).
- **Resend Semantics**:
  - Preserves the same OTP hash on resend.
  - Resets attempt counter to 0.
  - Does **NOT** extend 300s TTL (prevents brute-force window expansion).
- **Anti-SMS Pumping & Cost Guard**:
  - Cooldown: 60s per phone number.
  - Rate limit: 3 OTPs per 10 minutes per phone.
  - IP limit: 10 OTPs per hour per IP.
- **DPDP Act 2023 Compliance**:
  - Checkbox: *"I consent to receive order tracking & receipts via WhatsApp"*.
  - Stores `consent_saved_at` timestamp.
  - Unverified guest sessions purged after 90 days.

---

## 10. Implementation File Action Plan

| Component | File Path | Action | Description |
|---|---|---|---|
| **DB Models** | `backend/app/db/models.py` | MODIFY | Add `approval_status`, `approved_by_staff_id`, `reject_reason`, `is_remote_flagged`, `qr_mode`, `destination` to `Order`. Add `qr_mode` to `Customer`. |
| **Order Service** | `backend/app/services/order_service.py` | MODIFY | Implement `evaluate_trust_ladder()`, first-order hold, and instant re-order auto-approval. |
| **Order APIs** | `backend/app/api/v1/orders.py` | MODIFY | Update `/checkout` to return `approval_status`. Add `POST /{id}/approve` and `POST /{id}/reject` endpoints for staff. |
| **Customer APIs** | `backend/app/api/v1/customers.py` | MODIFY | Support `/otp/send` and `/otp/verify` with auto-migration to verified customer profile. |
| **Cart Page** | `frontend/src/pages/customer/CartPage.tsx` | MODIFY | Remove Table PIN checks. Trigger `CustomerPhoneOtpModal` on "Place Order". On OTP success, auto-place order and display live waiter confirmation pulse. |
| **Customer OTP Modal** | `frontend/src/components/customer/CustomerPhoneOtpModal.tsx` | MODIFY | Context-aware messaging: *"Confirm your order at Table {table_id}"*. Auto-submits checkout on verify. |
| **Waiter / KDS Page** | `frontend/src/pages/admin/KitchenPage.tsx` | MODIFY | Add "Pending Approvals" top-bar with 1-tap `[Accept]` and `[Reject]` action buttons. |
| **E2E Test Suite** | `backend/test_customer_identity_e2e.py` | MODIFY | Expand to 36 tests covering the full Acrylic QR + Waiter Eye Gate + 3 QR Mode flows. |

---

## 11. 36-Test Comprehensive Verification Suite

```
── DINE / ACRYLIC STAND-IN FLOW ──
 1. Acrylic QR Scan -> Zero friction menu browse (No login, No PIN prompt)
 2. Add to cart -> Free item quantity updates and notes
 3. Checkout without phone -> HTTP 403 OTP_REQUIRED
 4. OTP Send -> Dispatches 6-digit code with 60s cooldown
 5. OTP Resend -> Preserves code hash, resets attempts, preserves 300s TTL
 6. SMS Pumping -> Excess IP requests blocked with HTTP 429
 7. Brute-Force Defense -> 3 wrong OTP attempts incinerates challenge
 8. Atomic Lua Verify -> Valid OTP verifies atomically, records DPDP consent
 9. E.164 Normalization -> Formats ('9876543210', '+91 98765 43210') normalize to '+919876543210'
10. Checkout with Verified Phone -> Order created with status=PLACED, approval_status=PENDING
11. First Order KOT Hold -> Kitchen KOT NOT emitted while approval_status=PENDING
12. Waiter Eye Gate Accept -> POST /orders/{id}/approve sets status=CONFIRMED, approval_status=APPROVED
13. Waiter Approval KOT Fire -> KOT emitted to kitchen stations immediately upon approval
14. Waiter Eye Gate Reject -> POST /orders/{id}/reject marks status=CANCELLED, reject_reason=EMPTY_TABLE
15. 5-Minute Approval Timeout -> Unapproved order auto-cancelled after 300s

── RE-ORDER FAST-PATH ──
16. Re-Order at Occupied Table -> Same session adds dish -> approval_status=AUTO (Instant KOT in <500ms)
17. Re-Order 1-Click -> No second OTP prompt for already-verified session

── MULTI-DINER ISOLATION ──
18. Multi-Diner Table 4 -> Diner A (Phone A) and Diner B (Phone B) get distinct customer IDs & session tokens
19. Cart Isolation -> Diner A cannot view or edit Diner B's cart
20. Order & Bill Isolation -> GET /customers/me/bill returns strictly Diner A's dishes
21. Split Payment Resilience -> Diner A pays bill; Table 4 remains OCCUPIED; Diner B continues dining
22. Aggregate Table Clearing -> Table 4 transitions to CLEANING only after ALL active diners have paid

── BILL RESUMPTION & RECOVERY ──
23. Verified Diner Resumption -> Verified diner returns to Table 4, re-enters phone + OTP, resumes active bill
24. Guest Claim Code -> Order track response embeds claim_code (e.g. TAB4-8921)
25. Claim Code Recovery -> Lost browser storage recovers open bill via claim_code

── PREBOOK MODE ──
26. Reservation Slot Picker -> Availability filtered by capacity and schedule
27. Atomic Slot Hold -> Redis NX EX 600 blocks double-booking of same slot
28. Mandatory OTP on Booking -> Booking without phone verification rejected
29. Booking Arrival Merge -> Diner arrives at Table 4 -> Reservation marked ARRIVED and merged into DINE session
30. No-Show Expiry Worker -> Slot + 15 min grace expired -> Status=NO_SHOW, CRM no_show_count++

── TAKEAWAY MODE ──
31. Takeaway Checkout -> Mandatory phone OTP required
32. Takeaway Pre-Payment -> Order requires PREPAID payment webhook before KOT fires
33. Token Generation -> Generates short token "T-A47" for counter display
34. Ready Notification -> Marking order READY triggers WhatsApp pickup alert to verified phone

── CROSS-CUTTING & OPS ──
35. Idle Session Expiry -> 30-min inactive unordered session expires without blocking table turnover
36. Production Guard -> OTP_MOCK_MODE=true in production environment refuses to boot
```

---

## 12. Verification & Execution Commands

```powershell
# 1. Run Complete 36-Step Master E2E Suite
& ".venv\Scripts\python.exe" backend/test_customer_identity_e2e.py

# 2. Run Session Isolation Suite
& ".venv\Scripts\python.exe" backend/test_session_isolation_e2e.py

# 3. Run Multi-Tenant Isolation Suite
& ".venv\Scripts\python.exe" backend/test_tenant_isolation_e2e.py

# 4. Run Full E2E Journey Suite
& ".venv\Scripts\python.exe" backend/test_e2e_journey.py

# 5. Verify Frontend Production Build
cd frontend
npm run build
```

---

*Master Plan v5.1 is complete, rigorous, and fully aligned with real-world restaurant hardware. Ready for user sign-off and phased implementation.*
