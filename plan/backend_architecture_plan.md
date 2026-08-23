# Phase 3: Backend Architecture Plan (Final & Complete)

This is the definitive FastAPI backend specification for the Restaurant AI MVP. Every API endpoint, WebSocket channel, database interaction, table status transition, and AI model serving path is documented with Mermaid diagrams — fully synchronized with the Frontend Architecture Plan.

---

## 1. Tech Stack & Engineering Standards

*   **Core Framework:** Python 3.11 + FastAPI (Async/ASGI native)
*   **Web Server:** Uvicorn with lifespan management
*   **Database ORM & Migrations:** SQLAlchemy 2.0 (Async Session) + Alembic
*   **Data Validation:** Pydantic v2 (Strict request/response schemas)
*   **Real-time Pub/Sub & Queue:** Redis 7 (`redis-py` async)
*   **Security & Auth:** JWT (PyJWT) + bcrypt password hashing + CORS Middleware
*   **Core AI Engine:** Scikit-Learn (Random Forest Regressor loaded in RAM)
*   **File Storage:** Local disk `/public/uploads/` (Zero-budget S3 alternative)
*   **Payments SDK:** Stripe Python SDK (Webhooks & PaymentIntents)

---

## 2. Master System Architecture & Data Flow

```mermaid
graph TD
    subgraph "External Clients"
        A1[Customer Phone App]
        A2[Admin / Manager Dashboard]
        A3[Chef Kitchen Tablet]
        A4[Stripe Payment Gateway]
    end

    subgraph "FastAPI Backend"
        B1[CORS & Auth Middleware]
        B2[REST Router Controllers]
        B3[WebSocket Manager]
        B4[Table Status Engine]
        B5[FastAPI Startup Lifecycle]
    end

    subgraph "Data & AI Layer"
        C1[(RAM: wait_time.pkl)]
        C2[(RAM: Nutrition Hashmap)]
        C3[(Redis Pub/Sub & Cache)]
        C4[(PostgreSQL Database)]
        C5[(Local Disk: /uploads)]
    end

    A1 -->|HTTPS REST| B1
    A2 -->|JWT Auth| B1
    A3 -->|HTTP PATCH| B1
    A4 -->|Webhook POST| B2

    B1 --> B2
    B2 --> B4
    A1 <-->|WS /ws/table/:id| B3
    A2 <-->|WS /ws/admin/crowd| B3
    A3 <-->|WS /ws/kitchen| B3

    B5 -->|Boot load| C1
    B5 -->|Boot load| C2

    B2 -->|CRUD| C4
    B2 -->|Save .jpg/.glb| C5
    B2 -->|Queue & Publish| C3
    B2 -->|Predict ETA| C1
    B4 -->|Update table_status| C4
    B4 -->|Broadcast status change| C3
    B3 <-->|Redis Channels| C3
```

---

## 3. Complete API Endpoint Topology

```mermaid
graph LR
    subgraph "Public Customer APIs (No Auth)"
        P1[POST /customers/register]
        P2[GET /menu]
        P3[GET /dishes/:id/assets]
        P4[POST /orders/checkout]
        P5[POST /orders/:id/add-items]
        P6[GET /orders/:id/track]
        P7[GET /recommendations/:dish_id]
        P8[POST /payments/create-intent]
        P9[POST /payments/request-cash]
        P10[POST /reviews]
    end
    
    subgraph "Protected Admin APIs (JWT)"
        M1[POST /admin/login]
        M2[POST /admin/menu]
        M3[PUT /admin/menu/:id]
        M4[DELETE /admin/menu/:id]
        M5[PATCH /orders/:id/status]
        M6[POST /admin/crowd/toggle-rush-mode]
        M7[POST /admin/crowd/pause-orders]
        M8[GET /admin/crowd/floor-plan]
        M9[GET /admin/crowd/station-loads]
        M10[POST /admin/payments/verify-cash]
        M11[POST /admin/tables/:id/clear]
    end
    
    subgraph "Webhooks & WebSockets"
        W1[POST /payments/webhook - Stripe]
        S1[WS /ws/table/:table_id]
        S2[WS /ws/kitchen]
        S3[WS /ws/admin/crowd]
    end
```

---

## 4. Directory Structure

```text
/backend
 ├── /app
 │    ├── /api
 │    │    ├── /v1
 │    │    │    ├── admin_auth.py         # JWT login & token generation
 │    │    │    ├── crowd_control.py      # Rush Mode, Order Pause, Floor Plan, Station Loads
 │    │    │    ├── menu.py               # Dish CRUD + multipart .jpg/.glb uploader
 │    │    │    ├── customers.py          # Name + Phone (optional) registration with unique ID
 │    │    │    ├── orders.py             # Checkout + Running Bill item appending via '+'
 │    │    │    ├── payments.py           # Stripe intent, webhook, cash request
 │    │    │    ├── reviews.py            # 5-star review submission
 │    │    │    ├── recommendations.py    # Apriori ML upsell rule lookup
 │    │    │    └── tables.py             # Table status lifecycle management + clear table
 │    │    └── websockets.py              # WS manager: table rooms, kitchen, floor plan
 │    ├── /core
 │    │    ├── config.py                  # Pydantic BaseSettings (env vars)
 │    │    ├── security.py                # JWT encode/decode & bcrypt
 │    │    └── dependencies.py            # get_current_admin, get_db_session, get_redis
 │    ├── /db
 │    │    ├── session.py                 # Async SQLAlchemy engine & session factory
 │    │    └── models.py                  # ORM models: CUSTOMERS, ORDERS, DISHES, TABLES, PAYMENTS, REVIEWS
 │    ├── /schemas
 │    │    ├── customer_schema.py         # CustomerRegister (name required, phone optional)
 │    │    ├── order_schema.py            # OrderCheckout, OrderAppendItems
 │    │    ├── menu_schema.py             # DishCreate, DishUpdate, DishResponse
 │    │    ├── payment_schema.py          # PaymentIntent, CashRequest, CashVerify
 │    │    ├── review_schema.py           # ReviewCreate
 │    │    ├── crowd_schema.py            # RushModeToggle, PauseOrders
 │    │    └── table_schema.py            # TableStatus, FloorPlanResponse
 │    ├── /services
 │    │    ├── customer_service.py        # Unique ID generation & session binding
 │    │    ├── order_service.py           # Running Bill appending & total recalculation
 │    │    ├── table_service.py           # Table status lifecycle state machine
 │    │    ├── crowd_service.py           # Rush buffering & order throttling
 │    │    └── payment_service.py         # Stripe SDK + Cash verification logic
 │    └── /ml
 │         ├── predictor.py               # wait_time.pkl in-memory wrapper
 │         ├── rule_engine.py             # Ingredient → Macro dictionary
 │         ├── apriori_recommender.py     # Cached rules.json reader
 │         ├── train_models.py            # Offline retraining script
 │         ├── generate_synthetic_data.py  # Cold-start data generator
 │         └── /models
 │              ├── wait_time.pkl
 │              └── rules.json
 ├── /alembic                             # DB migration scripts
 ├── /public/uploads                      # Local file storage (jpg, glb)
 ├── main.py                              # FastAPI app entrypoint
 └── requirements.txt
```

---

## 5. Backend Workflows & Sequence Diagrams

### Workflow 1: Customer Onboarding — Unique ID Generation & Table Binding

```mermaid
sequenceDiagram
    participant Phone as Customer Phone
    participant API as FastAPI /customers/register
    participant DB as PostgreSQL
    participant Redis as Redis
    participant Manager as Manager Dashboard

    Phone->>API: POST /api/v1/customers/register {name: "Anand", phone: "9876543210" (optional), table_id: 4}
    API->>API: Generate unique customer_id = "CUST-A4X7"
    API->>API: Generate session_token = "tok-xyz-abc"
    API->>DB: INSERT INTO customers (id, name, phone, table_id, session_token)
    API->>DB: UPDATE tables SET status = 'OCCUPIED_BROWSING', is_occupied = true WHERE id = 4
    API->>Redis: PUBLISH ws:admin/crowd {table_id: 4, status: "OCCUPIED_BROWSING", customer: "Anand"}
    Redis-->>Manager: Floor Plan: Table 4 turns 🔵 Blue
    API-->>Phone: {customer_id: "CUST-A4X7", session_token: "tok-xyz-abc"}
```

---

### Workflow 2: Running Bill — First Order + "+" Re-Order Appending

```mermaid
sequenceDiagram
    participant Phone as Customer Phone (Anand)
    participant API as FastAPI
    participant AI as ML Model (RAM)
    participant Redis as Redis
    participant DB as PostgreSQL
    participant Manager as Manager Dashboard

    Note over Phone: FIRST ORDER: Burger + Fries
    Phone->>API: POST /api/v1/orders/checkout {customer_id: "CUST-A4X7", table_id: 4, items: [Burger, Fries]}
    API->>Redis: GET queue:active_orders → 5
    API->>AI: predict(queue=5, avg_prep=12m, hour=13, day=5, items=2)
    AI-->>API: ETA = 18 minutes
    API->>DB: INSERT INTO orders (id="ORD-088", customer_id, table_id, status=CONFIRMED, total=₹450, eta=18)
    API->>DB: INSERT INTO order_items (order_id="ORD-088", dish_id=Burger), (order_id="ORD-088", dish_id=Fries)
    API->>DB: UPDATE tables SET status = 'FOOD_COOKING' WHERE id = 4
    API->>Redis: INCR queue:active_orders
    API->>Redis: PUBLISH ws:table:4 {status: "CONFIRMED", eta: 18, order_id: "ORD-088"}
    API->>Redis: PUBLISH ws:kitchen {new_order: "ORD-088", table: 4, items: [Burger, Fries]}
    API->>Redis: PUBLISH ws:admin/crowd {table_id: 4, status: "FOOD_COOKING"}
    Redis-->>Manager: Floor Plan: Table 4 turns 🟠 Orange
    API-->>Phone: {order_id: "ORD-088", eta: 18, total: ₹450}

    Note over Phone: 30 MINS LATER: Taps '+' FAB → Adds Ice Cream
    Phone->>API: POST /api/v1/orders/ORD-088/add-items {customer_id: "CUST-A4X7", items: [Ice Cream]}
    API->>DB: INSERT INTO order_items (order_id="ORD-088", dish_id=Ice Cream, batch=2)
    API->>DB: UPDATE orders SET total_amount = ₹550 WHERE id = "ORD-088"
    API->>Redis: PUBLISH ws:kitchen {updated_order: "ORD-088", new_items: [Ice Cream]}
    API-->>Phone: {order_id: "ORD-088", updated_total: ₹550}
    Note over Phone: Same bill updated. No new customer_id or order_id created.
```

---

### Workflow 3: Table Status Lifecycle State Machine (Backend Engine)

The backend maintains a **state machine** for each table. Status transitions happen automatically based on API events:

```mermaid
stateDiagram-v2
    [*] --> EMPTY: Manager taps 'Clear Table'
    EMPTY --> OCCUPIED_BROWSING: POST /customers/register with table_id
    OCCUPIED_BROWSING --> FOOD_COOKING: POST /orders/checkout (first order)
    FOOD_COOKING --> FOOD_SERVED: PATCH /orders/:id/status → all items SERVED
    FOOD_SERVED --> AWAITING_PAYMENT: Customer opens /pay screen
    AWAITING_PAYMENT --> CASH_VERIFICATION: POST /payments/request-cash
    AWAITING_PAYMENT --> PAID: Stripe webhook → payment_intent.succeeded
    CASH_VERIFICATION --> PAID: POST /admin/payments/verify-cash
    PAID --> EMPTY: POST /admin/tables/:id/clear

    FOOD_COOKING --> FOOD_COOKING: POST /orders/:id/add-items ('+' re-order)
    FOOD_SERVED --> FOOD_COOKING: POST /orders/:id/add-items ('+' re-order after served)
```

**Backend Implementation (`table_service.py`):**

Each status transition triggers:
1. `UPDATE tables SET status = '{new_status}' WHERE id = {table_id}` (PostgreSQL)
2. `PUBLISH ws:admin/crowd {table_id, new_status, customer_name, amount}` (Redis → Manager Floor Plan)

| API Event | Table Status Change | Floor Plan Color |
|-----------|-------------------|-----------------|
| `POST /customers/register` | EMPTY → OCCUPIED_BROWSING | ⚪ → 🔵 |
| `POST /orders/checkout` | OCCUPIED → FOOD_COOKING | 🔵 → 🟠 |
| Chef marks all items SERVED | FOOD_COOKING → FOOD_SERVED | 🟠 → 🟢 |
| Customer opens Pay screen | FOOD_SERVED → AWAITING_PAYMENT | 🟢 → 🟣 |
| `POST /payments/request-cash` | AWAITING → CASH_VERIFICATION | 🟣 → 🟡 (Flashing) |
| Stripe webhook succeeds | AWAITING → PAID | 🟣 → ✅ |
| `POST /admin/payments/verify-cash` | CASH_VERIFICATION → PAID | 🟡 → ✅ |
| `POST /admin/tables/:id/clear` | PAID → EMPTY | ✅ → ⚪ |
| `POST /orders/:id/add-items` ('+') | FOOD_SERVED → FOOD_COOKING | 🟢 → 🟠 |

---

### Workflow 4: AI Model In-Memory Startup & ETA Inference

```mermaid
sequenceDiagram
    participant App as FastAPI main.py
    participant Disk as Local Disk (.pkl)
    participant RAM as Server Memory
    participant Router as Orders Router (/checkout)
    participant Redis as Redis Queue

    Note over App, RAM: Server Startup (@app.on_event("startup"))
    App->>Disk: Load wait_time.pkl & rules.json
    Disk-->>RAM: Model stored in app.state.wait_predictor (0ms latency)

    Note over Router: Customer Confirms Order
    Router->>Redis: GET queue:active_orders → 6
    Router->>RAM: predict(queue=6, avg_prep=15m, hour=13, day=5, items=2)
    RAM-->>Router: ETA = 22 Minutes
    Router->>Redis: INCR queue:active_orders
    Router->>Redis: PUBLISH ws:table:4 {status: "CONFIRMED", eta: 22}
```

---

### Workflow 5: Kitchen Order Status Updates & Real-Time Tracking

```mermaid
sequenceDiagram
    participant Chef as Chef Tablet
    participant API as FastAPI
    participant DB as PostgreSQL
    participant Redis as Redis
    participant Phone as Customer Phone
    participant Manager as Manager Dashboard

    Chef->>API: PATCH /api/v1/orders/ORD-088/status {new_status: "COOKING"}
    API->>DB: UPDATE orders SET status='COOKING', cooking_started_at=NOW()
    API->>DB: INSERT INTO order_status_log (order_id, old_status, new_status, timestamp)
    API->>Redis: PUBLISH ws:table:4 {status: "COOKING", progress: 50%}
    Redis-->>Phone: Stepper animates to COOKING (50%)

    Chef->>API: PATCH /api/v1/orders/ORD-088/status {new_status: "READY"}
    API->>DB: UPDATE orders SET status='READY', ready_at=NOW()
    API->>Redis: PUBLISH ws:table:4 {status: "READY", progress: 100%}
    API->>Redis: PUBLISH ws:admin/crowd {table_id: 4, alert: "FOOD_READY"}
    Redis-->>Phone: "Your food is READY!" + vibration
    Redis-->>Manager: Waiter Alert: "Table 4 food ready for pickup"

    Chef->>API: PATCH /api/v1/orders/ORD-088/status {new_status: "SERVED"}
    API->>DB: UPDATE orders SET status='SERVED', served_at=NOW()
    API->>DB: UPDATE tables SET status = 'FOOD_SERVED' WHERE id = 4
    API->>Redis: DECR queue:active_orders
    API->>Redis: PUBLISH ws:admin/crowd {table_id: 4, status: "FOOD_SERVED"}
    Redis-->>Manager: Floor Plan: Table 4 turns 🟢 Green
```

---

### Workflow 6: Dual Payment — Online (Stripe) vs Cash (Manager Verify)

```mermaid
sequenceDiagram
    participant Phone as Customer Phone
    participant API as FastAPI
    participant Stripe as Stripe Gateway
    participant Redis as Redis
    participant Manager as Manager Dashboard
    participant DB as PostgreSQL

    alt Path A: Online Payment (Stripe)
        Phone->>API: POST /api/v1/payments/create-intent {order_id: "ORD-088"}
        API->>Stripe: Create PaymentIntent (₹550)
        Stripe-->>API: {client_secret: "pi_xxx"}
        API-->>Phone: {client_secret}
        Phone->>Stripe: Confirm card payment
        Stripe->>API: Webhook: payment_intent.succeeded
        API->>DB: UPDATE payments SET status='SUCCESS', UPDATE orders SET status='PAID'
        API->>DB: UPDATE tables SET status = 'PAID' WHERE id = 4
        API->>Redis: PUBLISH ws:table:4 {status: "PAID"}
        API->>Redis: PUBLISH ws:admin/crowd {table_id: 4, status: "PAID", method: "STRIPE"}
        Redis-->>Phone: "Payment Successful ✅" → Review Modal opens
        Redis-->>Manager: "Table 4 Online Payment Verified (Stripe #ch_999)"
    else Path B: Cash Payment
        Phone->>API: POST /api/v1/payments/request-cash {order_id: "ORD-088"}
        API->>DB: UPDATE tables SET status = 'CASH_VERIFICATION' WHERE id = 4
        API->>Redis: PUBLISH ws:admin/crowd {table_id: 4, status: "CASH_VERIFICATION", amount: ₹550}
        Redis-->>Manager: 🟡 Flashing Alert: "Table 4 | Anand | ₹550 — Confirm Cash?"
        API-->>Phone: "Waiting for manager to verify cash..."

        Manager->>Manager: Physically collects ₹550 from Anand
        Manager->>API: POST /api/v1/admin/payments/verify-cash {order_id: "ORD-088"}
        API->>DB: UPDATE payments SET status='SUCCESS', UPDATE orders SET status='PAID'
        API->>DB: UPDATE tables SET status = 'PAID' WHERE id = 4
        API->>Redis: PUBLISH ws:table:4 {status: "PAID"}
        Redis-->>Phone: "Payment Verified ✅" → Review Modal opens
        Redis-->>Manager: Row turns green: "Table 4 — PAID ✅ (Cash)"
    end
```

---

### Workflow 7: Crowd Control — Rush Mode & Order Throttling

```mermaid
sequenceDiagram
    participant Manager as Manager Dashboard
    participant API as FastAPI
    participant Redis as Redis
    participant AllCustomers as All Customer Phones

    Note over Manager: 15 orders in 5 mins — Peak Rush!
    Manager->>API: POST /api/v1/admin/crowd/toggle-rush-mode {enabled: true, buffer_min: 10}
    API->>Redis: SET rush_mode:active = true, eta_offset = 10
    API->>Redis: PUBLISH ws:public {rush_level: "PEAK"}
    Redis-->>AllCustomers: Headers update: "Kitchen Peak Rush (~30m)"

    Note over Manager: Grill Station bottleneck
    Manager->>API: POST /api/v1/admin/crowd/pause-orders {duration_min: 10}
    API->>Redis: SET order_throttle:active = true (TTL 10m)
    AllCustomers->>API: Tries to place new order
    API-->>AllCustomers: 429 "Kitchen preparing active orders. Resume in 8 mins."
```

---

## 6. Comprehensive API Endpoint Reference

### Public Customer Endpoints (No Auth)

| Method | Endpoint | What It Does |
|--------|----------|-------------|
| POST | `/api/v1/customers/register` | Registers Name (required) + Phone (optional), generates unique `CUST-XXXX` ID, binds to table, sets table status → OCCUPIED |
| GET | `/api/v1/menu` | Returns all dishes grouped by category with nutrition, assets, dietary tags |
| GET | `/api/v1/dishes/{id}/assets` | Serves `.glb` 3D model and `.jpg` photo URLs |
| POST | `/api/v1/orders/checkout` | Creates first order with AI ETA prediction, sets table → COOKING |
| POST | `/api/v1/orders/{id}/add-items` | Appends items to active running bill ('+' re-order), recalculates total |
| GET | `/api/v1/orders/{id}/track` | Returns live status + remaining ETA minutes |
| GET | `/api/v1/recommendations/{dish_id}` | Returns Apriori ML upsell suggestions |
| POST | `/api/v1/payments/create-intent` | Creates Stripe PaymentIntent for online payment |
| POST | `/api/v1/payments/request-cash` | Sends cash verification request to Manager, sets table → CASH_VERIFICATION |
| POST | `/api/v1/reviews` | Submits 5-star rating + comment (enabled after payment) |

### Protected Admin Endpoints (JWT Required)

| Method | Endpoint | What It Does |
|--------|----------|-------------|
| POST | `/api/v1/admin/login` | Verifies credentials, issues JWT token |
| POST | `/api/v1/admin/menu` | Creates dish + uploads `.jpg`/`.glb` + auto-calculates nutrition |
| PUT | `/api/v1/admin/menu/{id}` | Updates dish details |
| DELETE | `/api/v1/admin/menu/{id}` | Soft-deletes dish (`is_available = false`) |
| PATCH | `/api/v1/orders/{id}/status` | Chef advances: CONFIRMED → COOKING → READY → SERVED |
| POST | `/api/v1/admin/crowd/toggle-rush-mode` | Activates/deactivates +10m ETA buffer |
| POST | `/api/v1/admin/crowd/pause-orders` | Soft-pauses incoming orders for N minutes |
| GET | `/api/v1/admin/crowd/floor-plan` | Returns all 20+ tables with real-time color-coded statuses |
| GET | `/api/v1/admin/crowd/station-loads` | Returns active item count per kitchen station |
| POST | `/api/v1/admin/payments/verify-cash` | Manager confirms cash received → sets order PAID |
| POST | `/api/v1/admin/tables/{id}/clear` | Resets table to EMPTY after customer leaves |

### WebSockets & Webhooks

| Type | Endpoint | Purpose |
|------|----------|---------|
| WS | `/ws/table/{table_id}` | Isolated per-table live tracking (order status, ETA, payment) |
| WS | `/ws/kitchen` | Aggregated Kanban feed for chef (all tables' orders) |
| WS | `/ws/admin/crowd` | Real-time floor plan + table status + waiter alerts |
| POST | `/api/v1/payments/webhook` | Stripe payment confirmation webhook receiver |

---

> [!IMPORTANT]
> **Backend Architecture Guarantees (Synced with Frontend)**
> 1. **Unique Customer ID:** Generated once via `POST /customers/register`. Name required, Phone optional. Stored in DB and returned to frontend localStorage.
> 2. **Running Bill via '+':** `POST /orders/{id}/add-items` appends new items to the same order. No new customer_id or order_id ever created during same session.
> 3. **Table Status State Machine:** 8 states (EMPTY → OCCUPIED → COOKING → SERVED → AWAITING_PAYMENT → CASH_VERIFICATION → PAID → EMPTY) automatically driven by API events.
> 4. **Dual Payment:** Online auto-verified by Stripe webhook. Cash requires Manager's explicit `POST /admin/payments/verify-cash`. Both paths trigger customer Review Modal via WebSocket.
> 5. **Crowd Handling:** Rush Mode (+10m buffer), Order Pause (10m TTL), Station Load Balancing, Waiter Alert Push — all via Redis and WebSocket broadcast.
> 6. **Zero-Latency AI:** Models pre-loaded in RAM at startup. ETA predictions run in microseconds with zero disk I/O.
