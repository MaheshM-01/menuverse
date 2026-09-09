# 🚀 Production Architecture Plan v4 — Enterprise Customer Identity, Multi-Diner Tracking & Anti-Prank Defense

## Executive Summary
This production architecture addresses all findings from the v1, v2, and v3 architectural audits. It delivers a battle-tested, zero-friction dining platform that enforces all security boundaries directly within the **FastAPI backend** while eliminating denial-of-service vectors, token replay vulnerabilities, and compliance gaps:
1. **Zero-DoS Table PIN Protection**: Lockout is strictly bound to `(tenant_id, table_id, client_ip, device_fingerprint)`. Malicious diners cannot lock out legitimate guests sharing the same table.
2. **Instant Token Invalidation on Turnover**: Server-issued `X-Table-PIN-Token` embeds the table's `pin_epoch` (`int(table.pin_updated_at.timestamp())`). When a table resets to `EMPTY` and rotates its PIN, all past session tokens for that table become **instantly invalid** in constant time.
3. **Dual-Path Active Bill Resumption**:
   - *Path A (Verified Diner)*: Phone + OTP lookup re-attaches open orders and active bills from PostgreSQL.
   - *Path B (Anonymous Guest)*: Orders generate a human-readable **Order Claim Code** (e.g. `TAB4-8921`) displayed on the receipt/tracking screen, enabling guest bill recovery even if local storage is completely wiped.
4. **Server-Side Smart Gate**: Orders $> ₹1500$, rapid ordering spam ($>3$ in 10 mins), and final bill settlement/split payments are verified server-side via HTTP 403 `OTP_REQUIRED`.
5. **Telecom & Regulatory Compliance**: E.164 phone normalization, TRAI DLT transactional template registration, WhatsApp Cloud API primary with SMS fallback, and DPDP Act 2023 explicit consent tracking with 90-day unverified retention cleanup.

---

## User Review Required

> [!IMPORTANT]
> **Key Architectural Guarantees in v4:**
> - **Per-IP/Device PIN Lockout**: 5 failed PIN attempts locks only that specific device/IP (`pin_attempts:{tenant}:{table}:{ip}`) for 15 minutes. Legitimate diners at Table 4 can still enter the correct PIN.
> - **Epoch-Nonce Token Invalidation**: When table turnover auto-rotates the PIN, departed diners cannot reuse their 8h tokens; any token with an older `pin_epoch` is rejected immediately.
> - **E.164 Normalization**: All phone inputs (`9876543210`, `09876543210`, `+91 98765 43210`) are normalized to `+919876543210` before DB query/insertion, guaranteeing `UniqueConstraint("tenant_id", "phone")` integrity.
> - **Zero-Bypass Degraded Mode**: If Redis is offline, Table PIN validation falls back to PostgreSQL. Security is **never** bypassed.

---

## Architecture Blueprint & Data Flow

```mermaid
flowchart TD
    subgraph Client ["Browser Tab (sessionStorage)"]
        UI["Customer Menu / Cart"]
        PinModal["Table PIN Modal"]
        OtpModal["Phone + OTP Modal"]
    end

    subgraph BackendGateway ["FastAPI Security Middleware"]
        IpLockCheck{"Is Client IP Locked?"}
        PinCheck{"Has Valid X-Table-PIN-Token (pin_epoch >= table.pin_updated_at)?"}
        StaffCheck{"Is Staff JWT?"}
        SmartGate{"Total > ₹1500 OR Rapid Orders OR Split Bill?"}
    end

    subgraph Storage ["PostgreSQL & Redis"]
        TableDB[("PostgreSQL: Table.current_pin & pin_updated_at")]
        RedisCache[("Redis: Lua Atomic Verify & Per-IP Rate Limits")]
        CRMDB[("PostgreSQL: Customer & CustomerCRM (E.164)")]
    end

    UI -->|"1. Enter 4-digit PIN"| IpLockCheck
    IpLockCheck -->|Locked (>=5 fails)| Reject429["HTTP 429 Retry-After: 900"]
    IpLockCheck -->|Allowed| TableDB
    TableDB -->|"Valid -> Issues X-Table-PIN-Token with pin_epoch"| UI

    UI -->|"2. Place Order / Settle Bill"| StaffCheck
    StaffCheck -->|Yes| OrderExec["order_service.create_order()"]
    StaffCheck -->|No| PinCheck
    PinCheck -->|No / Stale Epoch| Reject401["HTTP 401 TABLE_PIN_REQUIRED"]
    PinCheck -->|Yes| SmartGate
    
    SmartGate -->|Exceeded & Unverified| OtpGate["HTTP 403 OTP_REQUIRED"]
    SmartGate -->|Under Threshold OR Verified| OrderExec

    OtpGate --> OtpModal
    OtpModal -->|"POST /customers/otp/verify (E.164 + Lua)"| RedisCache
    RedisCache -->|"Verified -> Migrate Cart & Attach Customer"| CRMDB
    CRMDB --> OrderExec
```

---

## Proposed Changes

### Component 1: Anti-Prank Defense, Per-IP Lockout & Token Invalidation

#### [MODIFY] [models.py](file:///c:/--------projects------/4d-menukit/backend/app/db/models.py)
- In `Table` model:
  - Add `current_pin: Mapped[str] = mapped_column(String(4), nullable=False)` (initialized with random 4-digit PIN upon insert).
  - Add `pin_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())`.
- In `Customer` model:
  - Add `is_phone_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)`.
  - Add `consent_saved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)`.
  - Add `UniqueConstraint("tenant_id", "phone", name="uq_customers_tenant_phone")`.
- In `Order` model:
  - Add `claim_code: Mapped[str] = mapped_column(String(12), nullable=False, index=True)` (human-readable order recovery code: e.g. `TAB4-8921`).

#### [NEW] [pin_security.py](file:///c:/--------projects------/4d-menukit/backend/app/core/pin_security.py)
- Functions:
  - `generate_pin_token(tenant_id, table_id, session_token, pin_epoch) -> str`: Mints HMAC-SHA256 token encoding `{tenant_id, table_id, session_token, pin_epoch, exp: 8h}`.
  - `verify_pin_token(pin_token, table_id, session_token, current_pin_epoch) -> bool`:
    1. Validates HMAC signature with constant-time `hmac.compare_digest`.
    2. Validates `payload.table_id == table_id` and `payload.session_token == session_token`.
    3. Validates `payload.pin_epoch >= current_pin_epoch` (rejects stale tokens if PIN was auto-rotated!).
  - `check_and_increment_pin_ip_rate_limit(redis, tenant_id, table_id, client_ip) -> None`:
    - Tracks `pin_attempts:{tenant_id}:{table_id}:{client_ip}` (TTL 900s).
    - If attempts $\ge 5 \rightarrow$ raises HTTP 429 with `Retry-After: 900` and publishes alert to `"ws:admin/alerts"`.
  - `verify_table_pin_constant_time(db, redis, tenant_id, table_id, pin) -> bool`:
    - Compares input PIN against `Table.current_pin` using `hmac.compare_digest`.
    - Degraded mode fallback: queries PostgreSQL directly if Redis is unreachable (zero bypass).

#### [MODIFY] [table_turnover_service.py](file:///c:/--------projects------/4d-menukit/backend/app/services/table_turnover_service.py)
- When a table is reset to `EMPTY`:
  - Rotates PIN to fresh random 4 digits (`secrets.randbelow(9000) + 1000`).
  - Sets `table.pin_updated_at = datetime.now(timezone.utc)`.
  - Publishes WebSocket event `table_pin_rotated` to staff dashboard.

---

### Component 2: Server-Side Smart Gate in Order & Payment Execution

#### [MODIFY] [orders.py](file:///c:/--------projects------/4d-menukit/backend/app/api/v1/orders.py)
- In `checkout()` and `add_items()`:
  1. **PIN Token Enforcement**:
     - Check `X-Table-PIN-Token` header. Validate token with `table.pin_updated_at` epoch. If invalid/missing and not staff $\rightarrow$ HTTP 401 `TABLE_PIN_REQUIRED`.
  2. **Smart Gate Spend Threshold**:
     - If `cumulative_session_spend + new_items_total > 1500` and `not customer.is_phone_verified` $\rightarrow$ HTTP 403 `OTP_REQUIRED` (`reason="HIGH_VALUE_THRESHOLD_EXCEEDED"`).
  3. **Spam Frequency Limiter**:
     - Counter `ordcnt:{tenant_id}:{session_token}`. If $\ge 3$ within 10 mins and unverified $\rightarrow$ HTTP 403 `OTP_REQUIRED` (`reason="RAPID_ORDER_FREQUENCY"`).
  4. **Claim Code Generation**:
     - Auto-assign `order.claim_code = f"TAB{table_id}-{secrets.randbelow(9000)+1000}"`.
  5. **Staff Bypass**:
     - Staff JWT bypasses PIN token and OTP checks; tags `Order.notes = "Ordered by Staff"`.

#### [MODIFY] [payments.py](file:///c:/--------projects------/4d-menukit/backend/app/api/v1/payments.py)
- In bill settlement & split payment endpoints:
  - If `split_payment` or `whatsapp_receipt_requested` and `not customer.is_phone_verified`:
    - Requires phone verification before dispatching WhatsApp receipt or splitting bill items.

---

### Component 3: Production-Hardened OTP & Compliance Service

#### [NEW] [phone_utils.py](file:///c:/--------projects------/4d-menukit/backend/app/core/phone_utils.py)
- `normalize_phone_e164(phone: str, default_country: str = "IN") -> str`:
  - Strips spaces, hyphens, and leading zeros.
  - Prepends `+91` for Indian 10-digit mobile numbers.
  - Validates E.164 compliance (`^\+[1-9]\d{1,14}$`). Raises HTTP 400 on invalid format.

#### [NEW] [otp_service.py](file:///c:/--------projects------/4d-menukit/backend/app/services/otp_service.py)
- **6-Digit Secure OTP**: Generated via `secrets.randbelow(900000) + 100000`.
- **Hashed Storage**: Stored as SHA-256 with tenant salt in Redis.
- **Tenant-Scoped Keys**:
  - `otp:{tenant_id}:{e164_phone}`
  - `otp_cooldown:{tenant_id}:{e164_phone}` (60s cooldown)
  - `otp_ratelimit:{tenant_id}:{e164_phone}` (3 per 10m sliding window)
  - `otp_ip_limit:{tenant_id}:{client_ip}` (10 per hour — SMS pumping defense)
- **Resend Semantics**:
  - Preserves the **SAME** OTP hash until expiry.
  - Resets `attempts = 0`.
  - Does **NOT** extend TTL.
- **Atomic Lua Script**:
  - Checks attempts $< 3$, matches hash, deletes challenge on success (zero replay).
- **Channel Routing & Compliance**:
  - Priority 1: WhatsApp Cloud API using pre-approved template (`diner_otp_verification`).
  - Priority 2: SMS Gateway (MSG91 / Twilio) using TRAI DLT registered header (`MNUKIT`) and template ID.
  - DPDP Act: Records `consent_saved_at = now()` if `consent_save_contact=True`.
- **Production Safeguard**:
  - `assert not (settings.ENVIRONMENT == "production" and settings.OTP_MOCK_MODE)` on startup.

---

### Component 4: Multi-Diner Table Aggregation & Staff RBAC

#### [MODIFY] [tables.py](file:///c:/--------projects------/4d-menukit/backend/app/api/v1/tables.py)
- In `GET /api/v1/admin/tables/{id}/live`:
  - RBAC: Accessible to `owner`, `manager`, `chef`, `staff`.
  - Inactivity Filtering: Excludes idle sessions ($>30$ mins with zero orders).
  - Data Protection: `current_pin` is exposed **only to `owner` and `manager`** roles.
- In `POST /api/v1/admin/tables/{id}/rotate-pin`:
  - Restricted strictly to `owner` and `manager`.

---

### Component 5: Frontend UI & Per-Tab Isolation

#### [MODIFY] [session-store.ts](file:///c:/--------projects------/4d-menukit/frontend/src/store/session-store.ts)
- `tab_session_token`: Stored in `sessionStorage` (strictly tab-isolated).
- `table_pin_token`: Stored in `sessionStorage` and passed in `X-Table-PIN-Token` header.
- `claim_code`: Stored in `sessionStorage` and displayed on tracking screen.

#### [NEW] [TablePinModal.tsx](file:///c:/--------projects------/4d-menukit/frontend/src/components/customer/TablePinModal.tsx)
- 4-digit PIN input with instant auto-focus and auto-submit.
- Intercepts 429 lockouts: displays live countdown timer ("Too many failed attempts from this device. Please wait X seconds or ask staff for assistance").

#### [NEW] [CustomerPhoneOtpModal.tsx](file:///c:/--------projects------/4d-menukit/frontend/src/components/customer/CustomerPhoneOtpModal.tsx)
- WhatsApp primary indicator + SMS fallback link.
- 6-digit auto-advancing OTP input.
- DPDP compliance checkbox: *"Save my mobile number for order tracking, digital receipts & rewards"*.

#### [MODIFY] [CartPage.tsx](file:///c:/--------projects------/4d-menukit/frontend/src/pages/customer/CartPage.tsx)
- Intercepts 401 `TABLE_PIN_REQUIRED` $\rightarrow$ opens `TablePinModal`.
- Intercepts 403 `OTP_REQUIRED` $\rightarrow$ opens `CustomerPhoneOtpModal`.
- On completion: automatically executes checkout without requiring a second button tap.

---

### Component 6: Observability & Metrics

#### [NEW] [metrics_service.py](file:///c:/--------projects------/4d-menukit/backend/app/services/metrics_service.py)
- Tracks Prometheus / Redis counters:
  - `otp_dispatched_total{channel, tenant}`
  - `otp_verified_total{tenant}`
  - `pin_brute_force_blocked_total{table_id, client_ip}`
  - `daily_estimated_sms_spend_inr`
- Cost anomaly alert: If daily SMS spend exceeds ₹500, publishes alert webhook.

---

## Comprehensive 24-Step E2E Automated Verification Suite

We will implement [test_customer_identity_e2e.py](file:///c:/--------projects------/4d-menukit/backend/test_customer_identity_e2e.py) with 24 rigorous assertions:

```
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
```

---

## Verification Commands
```powershell
# 1. Run Complete 24-Step Production Verification Suite
& "C:\--------projects------\4d-menukit\.venv\Scripts\python.exe" backend/test_customer_identity_e2e.py

# 2. Run Existing Core Regression Suites
& "C:\--------projects------\4d-menukit\.venv\Scripts\python.exe" backend/test_session_isolation_e2e.py
& "C:\--------projects------\4d-menukit\.venv\Scripts\python.exe" backend/test_tenant_isolation_e2e.py
& "C:\--------projects------\4d-menukit\.venv\Scripts\python.exe" backend/test_e2e_journey.py

# 3. Verify Frontend Compilation
cd frontend; npm run build
```
