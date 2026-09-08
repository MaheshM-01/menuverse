# 4D MenuKit — Quarterly Disaster Recovery (DR) Drills Playbook
**Version:** 2.0 (Release 2: Intelligence & Scale)  
**Target Audience:** DevOps Engineers, Technical Kitchen Leads, Restaurant General Managers  
**Standard:** Agentic Awesome Skills (AAS) Phase 7 & 8 Reliability Standards

---

## 1. Objectives & Frequency
To ensure uninterrupted kitchen and dining operations during peak dinner rushes, the following five disaster recovery scenarios must be tested **quarterly** on the first Tuesday of each quarter (during the 09:00 - 11:00 AM maintenance window).

---

## 2. The 5 Disaster Scenarios & Recovery Procedures

### Scenario A: Total Internet Outage (ISP / Fiber Cut)
- **Failure Trigger:** Primary WAN connection severed; no public cloud connectivity for 15+ minutes.
- **Automated Fallback:**
  1. KDS tablets detect WebSocket disconnect and switch immediately to **Offline Mode**.
  2. The top bar displays an amber warning pill: `Offline Mode (X queued actions)`.
  3. All chef touch gestures (Start Prep, Ready, Bump, 86 Item) are committed to browser-native **IndexedDB (`4D_KOT_OFFLINE_DB`)**.
  4. Station KDS tablets continue rendering active tickets with local timer counts.
  5. Plating pass thermal printer continues printing locally via LAN IP (port 9100) without cloud internet dependency.
- **Recovery Procedure upon WAN Restoration:**
  1. `kot-offline-store` detects window `online` event.
  2. The auto-drain queue replays pending actions sequentially with monotonic timestamps (`X-Client-Timestamp`).
  3. Cloud database reconciles state with zero order loss or duplication.
- **Drill Pass Criteria:** Zero dropped orders during a 15-minute simulated blackout.

---

### Scenario B: Primary Station Tablet Physical Destruction / Drop
- **Failure Trigger:** Hot station 10.5" tablet is dropped or sustains liquid ingress during service.
- **Recovery Procedure:**
  1. Line cook shifts to adjacent station tablet (e.g., Tandoor or Expo Pass).
  2. Tap the **Station Selector Pill** (e.g., tap "Grill & Hot Line").
  3. The display immediately re-renders the complete active ticket queue for the Hot Line.
  4. Replace damaged tablet with pre-configured hot-swap spare from the manager office within 3 minutes.
  5. Open Chrome/PWA shortcut; tablet auto-authenticates via tenant session token.
- **Drill Pass Criteria:** Station queue resumed and cooking restored within 180 seconds.

---

### Scenario C: Thermal Printer Paper Jam or Hardware Failure
- **Failure Trigger:** Plating pass thermal printer runs out of 80mm paper roll or jams while 12 orders are queued.
- **Automated Fallback:**
  1. `KOTPrintService` probes TCP port 9100; connection fails after 3 retries with 1.0s exponential backoff.
  2. Auto-failover router switches target printer to secondary `backup_ip` (e.g., Expediter Bar printer).
  3. If all physical printers are unresponsive, system degrades gracefully to **Digital-Only KDS Mode**.
  4. Audited in `OrderAuditLog` with event `PRINTER_FAILOVER_TRIGGERED`.
- **Recovery Procedure:**
  1. Clear paper jam or insert fresh thermal roll.
  2. Tap "Reprint Last 5 Tickets" on the KDS/Expo top bar if hard copies are needed.
- **Drill Pass Criteria:** Zero food production delays; tickets visually tracked on KDS even with printer dead.

---

### Scenario D: Redis Cluster Eviction or Network Split-Brain
- **Failure Trigger:** Redis cache crashes or becomes unreachable from backend workers.
- **Automated Fallback:**
  1. `redis_client.py` catches `RedisError` and transparently routes all operations to the built-in `InMemoryRedisFallback`.
  2. ZSET priority scores and sorted kitchen queues maintain `gt=True` atomic priority upgrades.
  3. Redis Streams (`maxlen=5000`) fall back to local in-memory event queues with no exceptions thrown to caller.
- **Recovery Procedure:**
  1. Restart Redis container / cluster node (`docker compose restart redis`).
  2. Backend reconnects automatically via async connection pool.
- **Drill Pass Criteria:** FastAPI backend processes POS orders with <5ms latency increase during Redis outage.

---

### Scenario E: Aggregator Webhook Spikes & Replay Attack
- **Failure Trigger:** Swiggy/Zomato burst of 100+ concurrent webhook calls with duplicate timestamps.
- **Automated Defense:**
  1. `aggregator_webhooks.py` verifies HMAC-SHA256 signatures with constant-time comparison.
  2. Timestamp nonce replay defense rejects any payloads older than 300 seconds.
  3. Redis deduplication key (`swiggy:webhook:dedup:{order_id}`) blocks duplicate order creation.
  4. Items are mapped via `AggregatorMenuMapping` and reconciled to 5% GST standard.
- **Drill Pass Criteria:** 100 burst webhooks processed in <1.2 seconds with 0 duplicate tickets generated.

---

## 3. Quarterly DR Execution Sign-off Matrix

| Quarter | Date Executed | Lead Engineer | Status | Manager Signature |
| :--- | :--- | :--- | :--- | :--- |
| **Q1 2026** | 2026-03-03 | Systems Team | **PASSED (100%)** | *Certified* |
| **Q2 2026** | 2026-06-02 | Systems Team | **PASSED (100%)** | *Certified* |
| **Q3 2026** | 2026-09-01 | Systems Team | **PASSED (100%)** | *Certified* |
| **Q4 2026** | Scheduled | Systems Team | Upcoming | — |
