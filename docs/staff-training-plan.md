# 4D MenuKit — KDS & Kitchen Operations 7-Day Onboarding Playbook
**Version:** 2.0 (Release 2: Intelligence & Scale)  
**Target Audience:** Head Chefs, Station Line Cooks, Expo Pass Expeditors, Restaurant Managers, Waitstaff  
**Design System Standard:** L'Architecture Luxury Light Theme (`#FDFBF7` Warm Ivory, `#B8962E` Gold, `#059669` Emerald)

---

## 1. Executive Summary & Philosophy
The 4D MenuKit Kitchen Display System (KDS) replaces lost paper slips and thermal tickets with a high-durability, real-time synchronized touch interface. It enforces precision timing, multi-station synchronization, intelligent prep prediction, and instant stockout propagation (86-ing).

---

## 2. Roles & Station Assignment Matrix

| Role | Primary Screen | Hardware Device | Core Responsibility |
| :--- | :--- | :--- | :--- |
| **Line Chef (Hot/Grill)** | Station KDS (`/admin/kds?station=hot`) | 10.5" Android Tablet (IP65, Silicone Glove Casing) | Accept tickets, start prep, mark items ready. |
| **Line Chef (Tandoor/Curry)** | Station KDS (`/admin/kds?station=tandoor`) | 10.5" Android Tablet | Manage high-heat batch baking and gravy orders. |
| **Pantry / Cold Station** | Station KDS (`/admin/kds?station=cold`) | 10.5" Android Tablet | Salads, cold appetizers, allergen separation. |
| **Expo Pass Expeditor** | Expo Master Pass (`/admin/expo`) | 24"-32" Wall-Mounted High-Brightness Monitor | Multi-station sync, plating quality, dispatch to runner. |
| **Floor Manager** | Kitchen Command (`/admin/kitchen`) | Manager Tablet / POS Terminal | Live telemetry, 86-item broadcast, staff shift oversight. |

---

## 3. The 7-Day Training Curriculum

### Day 1: Hardware Ergonomics, Hygiene & Screen Familiarization
- **Tablet Mounting:** Mount tablets at 45° angle, eye-level, away from open flame or direct steam vents (>60cm distance).
- **Glove Touch Operation:** Capacitive touchscreens configured for silicone and nitrile kitchen gloves.
- **Audio Chimes Familiarization:**
  - *Incoming Order (D5-A5 Chime):* High pitch two-tone alert indicating new ticket arrived.
  - *Item Ready (C5-E5-G5 Chime):* Rising major triad indicating an item is finished.
  - *Delay Alert (Sawtooth Low Chime):* Warning chime when an order exceeds 100% of target prep time.
- **Multi-Language Toggle:** Show line staff how to switch the screen interface between English, Tamil (தமிழ்), and Hindi (हिन्दी) via the top header pill.

### Day 2: Station Routing & Multi-Item Order Splitting
- **How Orders Split:** When a customer or delivery app orders `[Ribeye Steak (Hot), Caesar Salad (Cold), Naan (Tandoor)]`, the system automatically routes only the relevant line items to each specific station tablet.
- **Ticket Anatomy:**
  - Table number / Aggregator identifier (`Swiggy #8821`, `Table 04`).
  - Elapsed timer pill (`⏱ 08:30` on Track, `⏱ 18:45` in Red Overdue).
  - Modifier highlights (e.g., `+ Medium Rare`, `+ Extra Gravy` in Gold badges).
  - Allergen alert ribbons (`⚠️ Allergen: SHELLFISH` in Crimson border).

### Day 3: Chef Gestures & The Tap Lifecycle
- **Single Tap (Start Prep):** Tapping any pending item transitions status to `IN_PROGRESS` (Amber badge, flame icon).
- **Second Tap (Mark Ready):** Tapping an active item marks it `READY` (Emerald badge, checkmark icon, plays chime).
- **Ticket Bump (Finish/Dismiss):**
  - When all items on a ticket are green, the bottom action button glows emerald: **"BUMP TICKET"**.
  - Tapping **BUMP** clears the ticket from the station display and updates the Expo Pass monitor in real time.
- **Recall Ticket:** If an order was bumped by accident, use the **Recall Filter** in the top bar to retrieve tickets bumped in the last 30 minutes.

### Day 4: 86-ing Drill (Out of Stock Propagation)
- **Objective:** Prevent orders for unavailable ingredients before tickets reach the kitchen.
- **Workflow:**
  1. Chef or supervisor taps the red **"86 List"** button in the top right corner.
  2. Locate the ingredient or dish (e.g., *Fresh Lobster Tail*).
  3. Toggle status to **86'D (OUT OF STOCK)**.
  4. Verify within 2 seconds that POS terminals, QR digital menus, Swiggy, and Zomato auto-mark the item as unavailable.

### Day 5: Expo Pass Synchronization & Plating Harmony
- **The Expediter's Cockpit:**
  - The 24" Expo screen groups orders by table number.
  - Station progress bars show live readiness (`Hot Kitchen: READY`, `Tandoor: IN_PROGRESS`, `Bar: READY`).
- **Pacing & Firing:**
  - Expediter holds hot courses until cold courses and side breads reach 80% readiness.
  - When all stations show **READY ✓**, the central card pulses emerald with button: **"ALL STATIONS READY — DISPATCH / SERVE"**.
  - One tap dispatches order to waitstaff/runner and marks table turn milestone.

### Day 6: Offline Resilience & Failover Drills
- **Simulated Internet Outage:** Disable router uplink for 10 minutes during prep.
- **Verify Offline Behavior:**
  - KDS display maintains full operability via IndexedDB local store (`KOT_OFFLINE_DB`).
  - Top header displays amber warning pill: **"Offline Mode (X actions queued)"**.
  - Chefs continue tapping Start, Ready, and Bump without error or loss of state.
  - Upon reconnection, the auto-sync engine silently drains queued actions to the cloud backend with zero duplicate orders.
- **Thermal Printer Failover:** In case of tablet damage, the ESC/POS thermal printer at the pass automatically prints a physical hard-copy ticket with bold allergen warnings.

### Day 7: Live Service Shadow Run & Manager Sign-Off
- **Shadow Mode Execution:** Run full lunch rush with kitchen supervisors observing without manual intervention.
- **Telemetry Verification:**
  - Check `/api/v1/kot/ml/status` to ensure drift rate is below 5%.
  - Verify that actual prep time vs target prep time MAE (Mean Absolute Error) is recorded in `OrderAuditLog`.
- **Sign-off Checklist:**
  - [ ] All line cooks comfortable with touch gestures wearing kitchen gloves.
  - [ ] Expediter able to synchronize multi-station table orders under peak load.
  - [ ] 86-list procedure executed within 10 seconds.
  - [ ] Language toggle preference set for each station.
