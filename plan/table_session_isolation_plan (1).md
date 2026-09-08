# Production Plan: Table & Session Isolation Architecture (MenuKit)

## Problem Statement

1. Each table needs a **unique QR code** — no shared/hardcoded table IDs.
2. Indian restaurants: **unknown persons share one table**. Orders, payments, and tracking
   must be **isolated per person**, not per table.
3. Floor plan must show **live table status**; staff must know per-table activity.
4. Payments must map to the **right person + right table + right tenant** — no cross-tenant
   or cross-person leakage.

## Core Concept: Table ≠ Session

```
Tenant ──< Table (physical space, floor plan node)
Table  ──< Session (one anonymous customer's visit)
Session ──< Order ──< OrderItem
Session ──< Payment
Session ──< Review
Optional: Party (groups multiple sessions for shared bill/split pay)
```

- `table_id` = physical locator only.
- `session_id` = business identity for ALL ordering logic.
- Table status is an **aggregate** of its sessions.

## 1. Database Schema (New/Modified)

### tables
| col | notes |
|---|---|
| id, tenant_id, table_number, label, floor_id, pos_x, pos_y | unique(tenant_id, table_number) |
| qr_token (UUID, unique) | never the raw table_number |
| qr_version | for token rotation |
| status | FREE / OCCUPIED / CLEANING (DB enum) |

### floors
| col | notes |
|---|---|
| id, tenant_id, name, layout_json | drag-drop floor plan config |

### sessions
| col | notes |
|---|---|
| id (UUID), tenant_id, table_id (nullable) | takeaway/online => null |
| device_token (hash) | anonymous identity, stored in customer device localStorage |
| party_id (nullable) | joins multiple sessions of same party |
| status | ACTIVE / BILL_REQUESTED / PAID / CLOSED / EXPIRED |
| started_at, last_activity_at, expires_at | TTL for auto-expiry |
| UNIQUE partial index: one ACTIVE session per device_token+table |

### orders
| col | notes |
|---|---|
| id, tenant_id, session_id, table_id (denorm), order_type | every query filtered by session_id |
| status state machine: PLACED → CONFIRMED → PREPARING → SERVED → COMPLETED / CANCELLED |

### payments
| col | notes |
|---|---|
| id, tenant_id, session_id, order_id, amount, method (CASH/UPI/CARD/ONLINE), status | STRICT tenant + session FK checks |

### party (optional v1.1)
| col | notes |
|---|---|
| id, tenant_id, table_id, join_code (4-digit, unique per active party) |

## 2. QR Code System

- QR payload: signed URL `/r/:slug/t/:qr_token` where `qr_token` is a **random UUID per table**
  (NOT the table number). Sign with HMAC(secret, tenant_id + table_id + qr_token).
- Tenant admin UI: "Regenerate QR" button per table → old token invalidated (qr_version++).
- QR printable PDF export with table label — for lamination on tables.

### Scan Flow
1. Customer scans QR → backend validates signature → finds table.
2. Backend creates `Session(ACTIVE, table_id)` (or reuses valid existing session for same device).
3. Response issues `session_token` (JWT: session_id + tenant_id + exp) → stored in localStorage.
4. **Every subsequent request** sends `session_token`; middleware resolves session + tenant context.

## 3. Session Isolation Rules (The Heart of the Plan)

- All customer-facing reads/writes are scoped by `session_id` from the JWT — **never by table_id**.
- Customer A at Table 5 cannot see/modify Customer B's cart, orders, or bill.
- Session TTL: `expires_at = last_activity_at + 45 min`; cleanup job closes EXPIRED sessions.
- One table, many sessions: allowed by design. No constraint blocking parallel sessions per table.
- Same device re-scans same table → session resumed (not duplicated).
- New person scans same table → new session (isolated). This is the unknown-persons scenario.

## 4. Cart & Checkout

- Cart bound to `session_id` (server-side, not localStorage-only — prevents loss on refresh).
- Checkout validation (server-side):
  - DINE_IN ⇒ session.table_id must be non-null and table status = OCCUPIED/ACTIVE.
  - Order creation copies `table_id` (denormalized) from session for reporting, but authority is session.
- Manual table entry flow (table-less sessions): customer enters table number → server verifies
  table exists in tenant → attaches table to session → then order allowed.

## 5. Payment Flows

### 5a. Pay My Bill (default)
- Bill = sum of session's items. `POST /payments` with `session_id`.
- Server validates: session belongs to request tenant (else 403) and requester (session_token match).

### 5b. Split / Party Pay (v1.1)
- Party join: first customer creates party (4-digit code) → friends join from their sessions.
- Bill view per party = union of member sessions' items.
- Each member pays their share → individual `payments` rows linked to party_id.

### 5c. Staff Cash Payment
- Cashier selects session from floor-plan table detail → records cash payment.
- Same isolation: payment always tied to `session_id`.

## 6. Table State Machine & Floor Plan

### Table states (aggregate)
```
FREE ──(any session ACTIVE)──> OCCUPIED ──(all sessions PAID/CLOSED)──> CLEANING ──> FREE
```

### Floor plan (staff UI)
- Canvas rendering `floors.layout_json` with table nodes.
- Colors: FREE=green, OCCUPIED=amber, BILL_REQUESTED=orange, CLEANING=red.
- Click table → detail drawer: active sessions count, per-session seated time,
  order status, running total (aggregate only — no PII since customers are anonymous).
- Realtime: WebSocket channel `tenant:{id}:floor` broadcasts table status deltas.
- Customer UI also gets realtime: `session:{id}:order` channel.

## 7. Backend API Changes

| Endpoint | Change |
|---|---|
| `POST /api/v1/sessions` | new — create/reuse session from QR token or manual table entry |
| `GET /api/v1/sessions/me` | new — current session + table + party info |
| `GET/POST /api/v1/cart` | scope by session_id |
| `POST /api/v1/orders` | require valid session; validate table for DINE_IN |
| `GET /api/v1/orders` | filter session_id only (never table-wide for customers) |
| `GET /api/v1/sessions/{id}/bill` | new — per-session bill |
| `POST /api/v1/payments` | strict tenant+session validation; remove all `default` fallbacks |
| `GET /api/v1/staff/floor` | new — live floor status with sessions per table |
| `POST /api/v1/tables/{id}/regenerate-qr` | new |
| `POST /api/v1/party` / `POST /api/v1/party/join` | v1.1 |

## 8. Frontend Changes

- **Scan landing**: parse `/r/:slug/t/:token` → call create-session → store `session_token` → route to menu.
- **Menu/Cart/Orders/Review**: attach session_token to every API call; UI shows "Table 5" from session, nothing hardcoded.
- **Bill page**: per-session bill with per-item detail; optional "share party code" entry.
- **Staff floor plan**: live dashboard page (new) with WebSocket updates.
- Remove ALL `|| 1`, `"grand-palace-hotel"`, `slug == "default"` fallbacks (per elimination plan).

## 9. Security & Tenant Isolation

- JWT session tokens: short-lived (2h) with refresh on activity.
- Every repository query includes `tenant_id` from context — enforced in a base query class / SQLAlchemy event listener.
- DB composite FKs: `(tenant_id, session_id)` etc. prevent cross-tenant references at the DB level.
- QR tokens are unguessable UUIDs + HMAC — table numbers never exposed in URLs.
- Rate-limit session creation per device/IP to prevent abuse.

## 10. Edge Cases

| Case | Handling |
|---|---|
| Two strangers scan same table | Two independent sessions — full isolation |
| Same person re-scans after app close | device_token resumes session |
| Customer leaves without paying | Session TTL expires → table flagged for staff review |
| Table merge (big party moves) | Staff action: move sessions table_id → old table auto-frees |
| QR reprint / old QR used | qr_version mismatch → redirect to re-scan page |
| Refresh mid-checkout | Cart server-side → nothing lost |

## 11. Verification Plan

### Automated
1. Unit: state machine transitions (invalid transitions rejected).
2. Unit: concurrent session creation per table (no false blocks, no duplicates per device).
3. Integration: A & B same table → A cannot GET B's orders/bill (403/404).
4. Integration: payment with mismatched tenant → 403.
5. E2E: full dine-in journey via QR; split-pay journey (v1.1).
6. Load: 100 parallel sessions on one table; floor WS broadcast latency < 1s.

### Manual
1. Two phones, same table QR → isolated carts, bills, payments.
2. One phone pays, other still ordering → table stays OCCUPIED.
3. Staff floor plan shows live status changes.
4. Kill app mid-order → reopen → cart intact.
5. Regenerate QR → old QR rejected.

## Rollout Order
1. Schema + session model + middleware (foundation)
2. QR token system + scan flow
3. Cart/Order isolation by session
4. Per-session bill & payments
5. Floor plan + realtime
6. Party/split pay (v1.1)
7. Legacy cleanup (default table/tenant removal) + full regression
