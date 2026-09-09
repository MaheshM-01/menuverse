# 🚀 Production Architecture Plan — Customer Identity, Multi-Diner Table Tracking & Anti-Prank Defense

## Executive Summary
This production architecture addresses the core multi-tenant dining challenges:
1. **Multi-Diner Table Tracking ("Table ≠ Session")**: Seamlessly tracking 2–3 independent/unknown diners at the same physical table (e.g. Table 4), isolating their orders and bills, supporting split payments, and providing live table aggregation for staff.
2. **Anti-Prank 3-Layer Defense**: Preventing ghost orders without imposing a 10–25% cart abandonment tax from mandatory SMS OTP. Combines **Cryptographically Signed QR** + **4-Digit Table PIN** + **Smart Risk-Based OTP Gate**.
3. **Identity, Session Recovery & CRM**: Per-tab session tokens (`sessionStorage`) to eliminate same-device identity mixing, automatic guest-to-verified cart migration, active bill resumption on phone re-verification, and production-hardened OTP (Redis Lua atomic verify, SMS pumping defense, and tenant-scoped keys).

---

## User Review Required

> [!IMPORTANT]
> **Key Architecture Decisions Implemented:**
> - **OTP is NOT mandatory for every checkout**: 95% of diners ordering ordinary meals enter only the **4-digit Table PIN** (printed on the table tent card). Zero SMS cost, zero latency, 100% conversion rate!
> - **Smart Risk-Based OTP Gate**: OTP is triggered only when:
>   1. Order value > ₹1500 (threshold-based fraud check)
>   2. Rapid spam ordering (>3 orders in 10 minutes from same session)
>   3. High-value actions: Bill request, Split payment, Send digital receipt via WhatsApp
>   4. Voluntary loyalty opt-in ("Verify your number for 5% off & re-order tracking")
> - **Per-Tab Session Token**: Placed in `sessionStorage` (with long-lived token in httpOnly cookie / localStorage) so that two diners sharing one mobile browser never contaminate each other's cart or CRM history.
> - **Active Bill Resumption**: If a customer clears browser cache, verifying their phone + table number reattaches them to their existing active bill from PostgreSQL.

---

## Proposed Changes

### Component 1: Anti-Prank & Table PIN Governance

#### [MODIFY] [models.py](file:///c:/--------projects------/4d-menukit/backend/app/db/models.py)
- In `Table` model:
  - Add `current_pin: Mapped[str] = mapped_column(String(4), nullable=False, default="1234")` (Daily or shift-rotated 4-digit PIN printed on table standee).
  - Add `pin_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())`.

#### [MODIFY] [qr_security.py](file:///c:/--------projects------/4d-menukit/backend/app/core/qr_security.py)
- Standardize HMAC-SHA256 token payload: `{tenant_slug, table_id, qr_version, exp}`.
- Add helper `verify_table_pin(db: AsyncSession, table_id: int, pin: str) -> bool`.

#### [NEW] [table_session_service.py](file:///c:/--------projects------/4d-menukit/backend/app/services/table_session_service.py)
- Manages dining session lifecycle:
  - Validates signed QR and table PIN.
  - Issues per-tab `session_token` with 24h rolling TTL.
  - Resolves table live view: aggregates all active diner sessions, total table bill, and individual order breakdowns.

---

### Component 2: Production-Hardened OTP Service

#### [NEW] [otp_service.py](file:///c:/--------projects------/4d-menukit/backend/app/services/otp_service.py)
- **6-Digit Cryptographic OTP**: Generated via `secrets.randbelow(900000) + 100000`.
- **Hashed Storage**: SHA-256 with per-tenant salt stored in Redis (plain-text OTP is never stored in DB/cache).
- **Tenant-Scoped Redis Keys**:
  - `otp:{tenant_id}:{phone}`: JSON payload `{otp_hash, session_id, attempts, expires_at}` (TTL 300s).
  - `otp_cooldown:{tenant_id}:{phone}`: 60s resend lockout.
  - `otp_ratelimit:{tenant_id}:{phone}`: Max 3 sends per 10 minutes (sliding window).
  - `otp_ip_limit:{tenant_id}:{ip}`: Max 10 sends per hour (SMS pumping / bot defense).
  - `otp_device:{tenant_id}:{device_fingerprint}`: Max 5 sends per hour.
- **Resend Semantics**:
  - Resend returns/keeps the **SAME** OTP hash until expiry (does NOT overwrite with a new code, eliminating race conditions).
  - Resets `attempts = 0`.
  - Does **NOT** extend expiration TTL (prevents brute-force window expansion).
- **Atomic Verification via Lua Script**:
  ```lua
  -- Atomic verify: prevents concurrent race conditions
  local data = redis.call('GET', KEYS[1])
  if not data then return {err = 'EXPIRED'} end
  local obj = cjson.decode(data)
  if obj.attempts >= 3 then
      redis.call('DEL', KEYS[1]); return {err = 'LOCKED'}
  end
  if obj.otp_hash ~= ARGV[1] then
      obj.attempts = obj.attempts + 1
      redis.call('SET', KEYS[1], cjson.encode(obj), 'KEEPTTL')
      return {err = 'INVALID', attempts = obj.attempts}
  end
  redis.call('DEL', KEYS[1]) -- Immediate consume: zero replay
  return {ok = 'VERIFIED', session_id = obj.session_id}
  ```
- **Resilience & Degraded Mode**:
  - If Redis is unreachable, fallback to database-assisted token validation or allow Table PIN bypass with a warning flag logged to audit.
- **Production Safeguard**:
  - `OTP_MOCK_MODE=true` is strictly prohibited if `settings.ENVIRONMENT == "production"` (raises `RuntimeError` on startup).

---

### Component 3: Customer Auth API & Cart/Session Migration

#### [NEW] [customer_auth_schema.py](file:///c:/--------projects------/4d-menukit/backend/app/schemas/customer_auth_schema.py)
- Strict Pydantic schemas:
  - `SendOtpRequest(phone: str, table_id: int, session_token: str, device_fingerprint: str | None)`
  - `VerifyOtpRequest(phone: str, otp: str, name: str | None, table_id: int, session_token: str)`
  - `TablePinVerifyRequest(table_id: int, pin: str)`
  - `VerifyOtpResponse(customer_id: uuid.UUID, session_token: str, name: str, phone: str, table_id: int, is_verified: bool, active_order_resumed: bool, migrated_orders_count: int)`

#### [MODIFY] [customers.py](file:///c:/--------projects------/4d-menukit/backend/app/api/v1/customers.py)
- Add endpoints:
  - `POST /api/v1/customers/table/verify-pin`: Validates physical table PIN.
  - `POST /api/v1/customers/otp/send`: Rate-limited, IP-protected OTP dispatch.
  - `POST /api/v1/customers/otp/verify`: Atomic Lua verification, cart migration, and session resumption.

#### [MODIFY] [customer_service.py](file:///c:/--------projects------/4d-menukit/backend/app/services/customer_service.py)
- Implement `migrate_guest_session_to_verified_customer`:
  - Executes in a clean single transaction:
    1. Look up existing Customer by `phone` + `tenant_id` (or create new).
    2. Bind current `session_token` to this `Customer.id`.
    3. Update all existing unlinked orders (`session_token == token AND customer_id IS NULL`) $\rightarrow$ set `customer_id = customer.id`.
    4. Update `CustomerCRM` (increment visit count, update `last_visit_at`).
    5. Check for existing unpaid active orders for this phone at this table $\rightarrow$ re-attach if found (Session Recovery).

---

### Component 4: Multi-Diner Table Aggregation & Staff View

#### [MODIFY] [tables.py](file:///c:/--------projects------/4d-menukit/backend/app/api/v1/tables.py)
- Add endpoints:
  - `GET /api/v1/admin/tables/{id}/live`: Returns multi-diner live overview:
    ```json
    {
      "table_id": 4,
      "table_status": "OCCUPIED_BROWSING",
      "table_total_amount": 847.00,
      "pin": "1234",
      "active_sessions": [
        { "session_id": "sess-a", "name": "Guest", "is_verified": false, "order_status": "COOKING", "items_count": 2, "subtotal": 350.00 },
        { "session_id": "sess-b", "name": "Arun", "phone": "····45", "is_verified": true, "order_status": "SERVED", "items_count": 3, "subtotal": 497.00 }
      ]
    }
    ```
  - `POST /api/v1/admin/tables/{id}/rotate-pin`: Generates a fresh 4-digit PIN for the table standee.

---

### Component 5: Frontend UI & Smart Gate

#### [MODIFY] [session-store.ts](file:///c:/--------projects------/4d-menukit/frontend/src/store/session-store.ts)
- Separate Tab-Scoped Session:
  - `tab_session_token`: Stored in `sessionStorage` (prevents Diner A / Diner B identity collision on the same device/browser).
  - `phone_number`, `is_phone_verified`, `table_pin_verified`: Persisted per tab/session.

#### [NEW] [TablePinModal.tsx](file:///c:/--------projects------/4d-menukit/frontend/src/components/customer/TablePinModal.tsx)
- Lightweight 4-digit PIN prompt on first order placement at table.
- Direct "Enter PIN on Table Standee" prompt with auto-focus.
- Once verified, cached in `sessionStorage` for the duration of the meal.

#### [NEW] [CustomerPhoneOtpModal.tsx](file:///c:/--------projects------/4d-menukit/frontend/src/components/customer/CustomerPhoneOtpModal.tsx)
- Glassmorphic modal with:
  - WhatsApp primary indicator + SMS fallback.
  - 6-box auto-advancing OTP input.
  - 60s countdown timer with "Resend OTP" button.
  - "Skip for now" button (when triggered voluntarily for loyalty discounts).

#### [MODIFY] [CartPage.tsx](file:///c:/--------projects------/4d-menukit/frontend/src/pages/customer/CartPage.tsx)
- Smart Gate Decision:
  ```ts
  const requiresPin = !isTablePinVerified;
  const requiresOtp =
    cartTotal > 1500 ||
    orderSpamCount > 3 ||
    (voluntaryPrompt && !isPhoneVerified);
  ```
  - If PIN needed: Prompt `TablePinModal`.
  - If OTP needed: Prompt `CustomerPhoneOtpModal`.
  - Otherwise: Instant checkout with zero friction!

---

## Comprehensive E2E Verification Suite (18 Tests)

We will implement [test_customer_identity_e2e.py](file:///c:/--------projects------/4d-menukit/backend/test_customer_identity_e2e.py) with 18 automated test assertions:
1. **Table PIN Verification**: Valid PIN passes; wrong PIN returns HTTP 401.
2. **OTP Dispatch**: `POST /otp/send` returns 200 with 60s cooldown.
3. **Resend Semantics**: Second send within 60s returns HTTP 429; send after 60s keeps SAME OTP value and resets attempt counter.
4. **SMS Pumping Defense**: IP limit triggers HTTP 429 when max sends exceeded.
5. **Brute-Force Lockout**: 3 wrong OTP attempts incinerates the challenge (HTTP 423 Locked).
6. **Atomic Verification (Lua)**: Valid OTP returns authenticated session token and deletes key immediately (zero replay).
7. **Concurrent Verification Race**: Two simultaneous requests with identical OTP result in exactly 1 success and 1 replay failure.
8. **Expired OTP**: Verification after TTL expiry returns HTTP 410 Gone.
9. **Guest to Verified Cart Migration**: Unlinked guest orders are atomically linked to customer profile upon OTP verification.
10. **Active Bill Resumption**: Diner who clears cache re-enters phone + OTP at Table 4 and resumes existing open bill.
11. **Multi-Diner Table Isolation**: Diner A (Phone A) and Diner B (Phone B) at Table 4 receive strictly separated sessions and bills.
12. **Table Live Aggregation View**: `GET /admin/tables/4/live` returns both sessions and accurate combined table total.
13. **Split Payment**: Diner A pays their bill; Diner B remains active; Table 4 does NOT prematurely turn over.
14. **Table Turnover**: Once Diner B pays, Table 4 transitions to `CLEANING`.
15. **Cross-Tenant OTP Isolation**: Tenant B cannot verify an OTP generated for Tenant A.
16. **Client Table-ID Spoofing Defense**: Verifying with arbitrary table ID mismatched from session is rejected with HTTP 403.
17. **Production Mock Mode Guard**: Setting `OTP_MOCK_MODE=true` when `ENVIRONMENT=production` refuses application boot.
18. **Redis Degraded Mode**: When Redis is mocked offline, Table PIN checkout continues to function smoothly.

---

## Verification Commands
```powershell
# 1. Run Complete Customer Identity & Multi-Diner E2E Suite
& "C:\--------projects------\4d-menukit\.venv\Scripts\python.exe" backend/test_customer_identity_e2e.py

# 2. Run Regression Verification Suites
& "C:\--------projects------\4d-menukit\.venv\Scripts\python.exe" backend/test_session_isolation_e2e.py
& "C:\--------projects------\4d-menukit\.venv\Scripts\python.exe" backend/test_tenant_isolation_e2e.py
& "C:\--------projects------\4d-menukit\.venv\Scripts\python.exe" backend/test_e2e_journey.py

# 3. Verify Frontend Compilation
cd frontend; npm run build
```
