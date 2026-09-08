# Audit Report: Master Architecture & Implementation Plan — Table & Session Isolation

## Verdict: STRONG plan (7.5/10) — architecturally sound, production-ready in design,
## but has ~10 implementation-level gaps that will cause bugs if not fixed before coding.

---

## ✅ PROS (Genuinely Good Decisions)

1. **G1 Harmonized Session Model** — Best decision in the plan. Reusing `Customer` as the
   session entity instead of a new `sessions` table avoids FK breakage and entity duplication.
   Backward-compatible with the 13 existing E2E tests.

2. **G2 Constraint-Safe State Machine** — Not fighting the existing Postgres check constraint
   (`ck_tables_status`). Computing table state as an **aggregate of sessions** is the correct
   domain model. Table = physical space, status = derived, not stored-truth.

3. **G3 Dual Route Support** — Signed QR route + legacy `/table/:tableId` coexistence means
   zero breaking change for existing printed QRs and manual testing. Pragmatic.

4. **G4 Session-Scoped Order Endpoint** (`/orders/my-active`) — Correctly kills the IDOR leak
   (Stranger A seeing Stranger B's orders). Keeping table-level lookup staff-only is right.

5. **G6 Premature Table Clearing Mitigation** — `active_unpaid == 0` gate before CLEANING
   handles the "A pays, B still eating dessert" case. This is the #1 real-world bug class
   in table-tracking systems and they nailed it.

6. **Risk Register** — Zombie session locks, E2E regression, premature clearing are
   explicitly identified with mitigations. Most plans skip this entirely.

7. **Dedicated Isolation E2E Test** (`test_session_isolation_e2e.py`) — Two-diner Table 4
   scenario with per-step assertions. Exactly the right test.

---

## ❌ GAPS & MISSING ITEMS (by severity)

### 🔴 CRITICAL — Will cause bugs/data corruption if ignored

**A1. Session TTL expiry is declared but NEVER implemented**
- Plan says "Session TTL (45 mins idle timeout). Background / on-demand sweep marks idle
  sessions EXPIRED."
- But NO phase implements this. No background task, no cron, no sweep endpoint, no
  `expires_at` setter anywhere in Phases 2–6. `expires_at` column is added (Phase 2) but
  nothing ever writes to it.
- **Fix**: Add to Phase 3 or 4: a startup `asyncio` background task (or APScheduler job)
  that runs every 5 min: `UPDATE customers SET status='EXPIRED' WHERE status='ACTIVE'
  AND last_activity_at < now() - interval '45 minutes'`. Also touch `last_activity_at`
  on every authenticated request via middleware.

**A2. No DB migration strategy**
- Phase 2 modifies `models.py` (new columns, defaults) but mentions zero Alembic migration.
  If the project uses `Base.metadata.create_all` (common in these SaaS starter projects),
  existing rows won't get `started_at`, `status`, etc. cleanly; if Alembic exists, no
  revision script = deployment failure.
- **Fix**: Explicit Phase 2 step: generate Alembic revision with `server_default` values and
  backfill `UPDATE customers SET status='ACTIVE' WHERE is_active=true`.

**A3. Race conditions not addressed anywhere**
- Two simultaneous scans from same device → duplicate sessions (the "resume" check in
  Phase 3 is read-then-write, not atomic).
- Aggregate table state check in Phase 4 (`active_unpaid == 0` then `table.status = ...`)
  is also read-then-write — two diners paying concurrently can both pass the check, or
  interleave and skip the CLEANING transition.
- **Fix**: `SELECT ... FOR UPDATE` on the customer row during session create/resume;
  row lock on `tables` row (or a per-table advisory lock via `pg_advisory_xact_lock`) during
  the aggregate transition. Also a **partial unique index**:
  `CREATE UNIQUE INDEX one_active_session_per_device ON customers (device_token)
  WHERE status='ACTIVE'` — DB-level backstop.

**A4. HMAC signature verification is inconsistent**
- Pros section says "Signed HMAC QR tokens prevent spoofing" and G3 says signed route.
  But Phase 3's `GET /api/v1/qr/resolve/{qr_token}` only does a token **lookup** —
  no signature verification step is specified anywhere.
- **Fix**: Either (a) drop the HMAC claim and rely on unguessable UUID tokens (acceptable),
  or (b) payload = `table_id.qr_version.signature`, resolve endpoint verifies HMAC before
  lookup. Pick one and make the doc consistent.

### 🟠 MAJOR — Incomplete features / design debt

**B1. "Real-time floor plan" has zero realtime implementation**
- Phase 5 says "Real-Time Aggregate Table State" and the manual verification implies live
  floor updates, but no WebSocket/SSE channel, no broadcast trigger points, no reconnect
  strategy, no subscription auth. It will ship as a poll-if-lucky page.
- **Fix**: Specify channel `tenant:{id}:floor`, broadcast on every session/order/payment
  state change in Phase 4 services, SSE endpoint for staff (simpler than WS for one-way).

**B2. `party_id` column added but party feature never built**
- Phase 2 adds `party_id` (and it's flagged v1.1), but no phase builds it. Dead column +
  schema drift. Either remove it from Phase 2 or add an explicit deferred-phase note with
  a tracking ticket reference.

**B3. Cash payment flow incomplete — `CASH_VERIFICATION` state orphaned**
- The table state enum includes `CASH_VERIFICATION` but the plan never describes the flow:
  customer requests cash bill → table → `AWAITING_PAYMENT`? → staff verifies cash →
  `CASH_VERIFICATION` → confirmed → session `PAID`. The state exists in DB but no transition
  writes it.
- **Fix**: Write the 5-step cash flow as a numbered sequence in Phase 4, mapping each step
  to session status + table status + staff endpoint.

**B4. Missing per-session bill endpoint**
- G6 fixes payment isolation, and manual steps say "request cash bill" — but the API table
  has no `GET /api/v1/sessions/me/bill`. Frontend ReviewPage/CartPage need it.
- **Fix**: Add `GET /api/v1/customers/me/bill` (session-scoped, sum of unpaid order items)
  to Phase 4 API table.

**B5. `CLEANING → EMPTY` transition unspecified**
- Plan covers everything up to `CLEANING`. Who marks it `EMPTY`? Staff tap? Auto after
  cleaning timer? Without this, tables stay red forever after first party leaves.
- **Fix**: One line in Phase 5: `POST /api/v1/staff/tables/{id}/mark-empty` (staff role
  required).

**B6. Payment idempotency not addressed**
- `request_cash_payment` + refresh/double-tap can create duplicate payment requests.
- **Fix**: Idempotency key (client-generated UUID) on payment POSTs, unique constraint on
  `(order_id, idempotency_key)`; duplicate returns the original record.

### 🟡 MINOR — Polish / consistency

**C1. Cart still localStorage-based** — G5 keys cart by `(tenant_slug, session_token)` which
  is good, but cart loss on device switch remains, and cross-tab sync needs a `storage`
  event listener. Acceptable for v1; note it as a known limitation.

**C2. "Guest Diner" default name collision** — when 3 anonymous diners occupy Table 4,
  staff drawer shows three identical "Guest Diner" rows. Add lightweight session alias:
  `Guest-7f3a` (last 4 of session UUID) for staff display.

**C3. No index strategy** — `customers(table_id, status)`, `customers(device_token)`,
  `orders(customer_id, status)` will be hot query paths on the floor-plan aggregate and
  isolation endpoints. Add explicit index list to Phase 2.

**C4. Manual table entry validation underspecified** — CartPage prompts for table number,
  but server-side: verify table exists in tenant AND is not `LOCKED`/`CLEANING`? Business
  rule needed (entering a dirty table shouldn't be allowed).

**C5. Kitchen KOT view unclear** — orders are session-isolated for customers, but the
  kitchen sees tickets. Per table or per session? Phase 4 mentions "KOT dispatches" but
  doesn't define grouping. Minor design decision left implicit.

**C6. No rollback/feature-flag strategy** — 9 phases deployed monolithically. A
  `SESSION_ISOLATION` feature flag with fallback to old table-scoped queries would de-risk
  the cutover. Worth one paragraph in Phase 9.

**C7. Test coverage skew** — heavy on E2E, zero unit tests for the aggregate state machine
  (most bug-prone logic: 9-state enum × session statuses). Add ~6 unit tests for
  `compute_table_status(sessions)`.

**C8. Rollback of `register_customer` contract** — changing its signature (device_token,
  qr_token, table_id) may break existing callers (online discovery flow creates customers
  without tables). Caller audit list missing from Phase 3.

---

## 📊 Gap Summary Table

| # | Severity | Gap | Phase to fix |
|---|---|---|---|
| A1 | 🔴 Critical | TTL sweep job never implemented | Phase 3/4 |
| A2 | 🔴 Critical | No Alembic migration/backfill | Phase 2 |
| A3 | 🔴 Critical | No locking/unique index for concurrent sessions & aggregate transitions | Phase 3/4 |
| A4 | 🔴 Critical | HMAC claim vs plain lookup inconsistency | Phase 3 |
| B1 | 🟠 Major | Realtime floor plan has no transport spec | Phase 5 |
| B2 | 🟠 Major | party_id dead column | Phase 2 |
| B3 | 🟠 Major | CASH_VERIFICATION flow undefined | Phase 4 |
| B4 | 🟠 Major | Session bill endpoint missing | Phase 4 |
| B5 | 🟠 Major | CLEANING→EMPTY transition owner undefined | Phase 5 |
| B6 | 🟠 Major | Payment idempotency missing | Phase 4 |
| C1–C8 | 🟡 Minor | cart sync, guest aliases, indexes, rollback flag, unit tests | various |

---

## Bottom Line

**Architecture: 9/10.** The Table≠Session model, aggregate state machine, and reuse of
`Customer` as session are all correct and battle-tested patterns for this exact
Indian-restaurant scenario.

**Implementation completeness: 6/10.** The four critical gaps (A1–A4) are all "small code,
huge impact" items — a missing sweep job means zombie tables within a week; missing locks
means duplicate sessions on day one; missing migration means deploy failure. Fix A1–A4
before writing any code, and this plan becomes genuinely production-grade.
