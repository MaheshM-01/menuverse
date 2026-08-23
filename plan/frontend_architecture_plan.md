# Phase 2: Frontend Architecture Plan (Final & Complete)

This is the definitive frontend specification for the Restaurant AI MVP. Every user interaction, button tap, screen transition, and edge case is documented with Mermaid diagrams.

---

## 1. Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 14 (App Router) |
| 3D / AR | Three.js + `@google/model-viewer` (WebXR) |
| State Management | Zustand (persisted to localStorage) |
| Real-time | Native WebSocket API → Redis Pub/Sub |
| Animations | Framer Motion |
| Styling | Tailwind CSS (Dark Mode + Glassmorphism) |

---

## 2. Multi-Table Concurrency & WebSocket Architecture

A busy restaurant has 20+ tables operating simultaneously. Every table is fully isolated:

```mermaid
graph TD
    subgraph "Table 1"
        T1[Customer Phone T1] <-->|ws:table:1| WS1[WebSocket Room 1]
    end
    subgraph "Table 4"
        T4[Customer Phone T4] <-->|ws:table:4| WS4[WebSocket Room 4]
    end
    subgraph "Table 12"
        T12[Customer Phone T12] <-->|ws:table:12| WS12[WebSocket Room 12]
    end

    subgraph "Kitchen & Management"
        Chef[Chef Tablet] <-->|ws:kitchen| WSK[Kitchen Master Feed]
        Manager[Manager Dashboard] <-->|ws:admin/crowd| WSM[Floor Plan + Crowd Control]
    end

    WS1 --> Redis[(Redis Pub/Sub)]
    WS4 --> Redis
    WS12 --> Redis
    WSK --> Redis
    WSM --> Redis
```

**Key Isolation Rules:**
* Each table subscribes ONLY to `ws:table:{its_own_table_id}` — Table 4 never receives Table 1's notifications
* Kitchen feed (`ws:kitchen`) aggregates ALL tables' orders into one Kanban stream
* Management feed (`ws:admin/crowd`) receives real-time table status updates for the floor plan grid

---

## 3. Complete Customer Journey (End-to-End)

### The Full Customer Lifecycle:

```mermaid
graph TD
    A[Customer sits at Table 4] --> B[Scans QR Code on Table]
    B --> C[App Opens: /menu?table=4]
    C --> D[Onboarding Screen: Enter Name + Phone Optional]
    D -->|Taps 'Start Dining'| E[Backend creates Customer with Unique ID]
    E --> F[Customer Personal Tab Opens]

    F --> G[Browse Menu by Category]
    G --> H[Tap any Dish Card]
    H --> I{Choose Action}
    I -->|View in AR| J[AR Experience: See 3D dish on real table]
    I -->|Add to Cart| K[Item added to Cart with running total]
    J -->|Add to Cart from AR| K

    K --> L[Cart Page: Review items + See AI Recommendations]
    L -->|Tap 'Place Order'| M[Order Confirmed + AI ETA shown]
    M --> N[Live Order Tracking: CONFIRMED → COOKING → READY → SERVED]

    N -->|Want more food?| O[Tap '+' Button: Back to Menu]
    O --> G
    Note1[New items append to SAME bill - No new ID created]

    N -->|Food Ready/Served| P{When to Pay?}
    P -->|Pay Before Food Arrives| Q[Payment Screen]
    P -->|Pay After Food Served| Q

    Q --> R{Payment Method}
    R -->|Online: Stripe/UPI| S[Enter Card Details → Auto Verified]
    R -->|Cash at Table| T[Request sent to Manager → Wait for Approval]
    S --> U[Order Status: PAID]
    T -->|Manager taps 'Confirm Cash'| U

    U --> V[5-Star Review Modal Pops Up]
    V --> W[Customer submits rating + comment]
    W --> X[Thank You Screen + Session Ends]
```

---

## 4. Screen-by-Screen Breakdown

### Screen 1: QR Scan Landing & Customer Onboarding (`/menu?table=4`)

**What happens:**
When the customer scans the QR code sticker on their physical table, their phone browser opens `https://menu.restaurant.com/menu?table=4`.

**UI Elements:**
* **Welcome Splash:** Full-screen glassmorphism card with restaurant logo and "Welcome to Neural.AI Restaurant"
* **Name Input Field:** (REQUIRED) — e.g., "Anand"
* **Phone Input Field:** (OPTIONAL) — e.g., "+91 9876543210"
* **"Start Dining" Button:** Submits registration

**What happens on submit:**
1. Calls `POST /api/v1/customers/register {name: "Anand", phone: "9876543210", table_id: 4}`
2. Backend creates a `CUSTOMERS` row and returns `{customer_id: "CUST-A4X7", session_token: "tok-xyz"}`
3. The `customer_id`, `session_token`, and `name` are saved in browser `localStorage`
4. Page transitions (Framer Motion slide) into the Customer Personal Tab

```mermaid
sequenceDiagram
    participant Phone as Customer Phone
    participant App as Next.js App
    participant API as FastAPI Backend
    participant DB as PostgreSQL

    Phone->>App: Scans QR Code → Opens /menu?table=4
    App->>App: Check localStorage for existing session
    alt No Session Found
        App->>Phone: Show Onboarding Screen (Name + Phone)
        Phone->>App: Enters "Anand" + Phone (optional) → Taps "Start Dining"
        App->>API: POST /api/v1/customers/register {name, phone, table_id}
        API->>DB: INSERT INTO customers → Generate unique CUST-A4X7
        API-->>App: {customer_id: "CUST-A4X7", session_token: "tok-xyz"}
        App->>App: Save to localStorage
    else Session Exists
        App->>App: Load existing session from localStorage
    end
    App->>Phone: Show Personalized Customer Tab ("Welcome, Anand!")
```

---

### Screen 2: Customer Personal Tab / Portal (Main Hub)

**Route:** `/customer/{customer_id}`

This is the customer's personal home screen after onboarding. It acts as a central hub.

**UI Elements:**
* **Header Banner:** `"Anand | Table #4 | Bill: ₹0 | Kitchen: Normal (~15m)"`
* **Bottom Navigation Bar (5 tabs):**

| Tab | Icon | Route | Function |
|-----|------|-------|----------|
| 🍽️ Menu | Fork+Knife | `/menu` | Browse dishes, View AR, Add to Cart |
| 🛒 Cart | Shopping Bag | `/cart` | View running bill, AI recommendations |
| 📦 Orders | Box | `/orders` | Track active orders live |
| 💳 Pay | Credit Card | `/pay` | Pay anytime (before or after food) |
| ⭐ Review | Star | `/review` | Submit review (enabled after payment) |

* **Floating "+" Button (FAB):** Always visible. Tapping it takes the customer directly back to `/menu` to add more dishes to the same bill.

---

### Screen 3: Menu Grid & Dish Browsing (`/menu`)

**UI Elements:**
* **CategoryTabs:** Sticky horizontal scrollable bar — `Starters | Mains | Desserts | Beverages`
* **DishCard (per item):**
  * Dish photo thumbnail
  * Name, Price (₹), Dietary badges (🟢 Veg, 🔴 Non-Veg, GF, Vegan)
  * **"View in AR" button** (camera icon)
  * **"Add +" button** (adds directly to cart)
* **FuzzySearchBar:** Top search to filter dishes by name/ingredient/tag
* **Kitchen Rush Indicator:** Subtle chip showing "Normal Rush" or "Peak Rush ~30m"

---

### Screen 4: AR Experience — "View on Your Table" (`/menu/ar/{dish_id}`)

**UI Elements:**
* **ARCanvas (`<model-viewer>`):** WebXR viewport. Taps "Place on Table" → phone camera opens → 3D dish model projected on real table surface at actual scale.
* **Fallback 3D Viewer:** For phones without AR support → rotatable Three.js OrbitControls canvas.
* **Controls:** Pinch to zoom, one-finger rotate, scale slider, reset button.
* **Floating Action Button:** `"Add to Bill — ₹450"` — adds dish to cart directly from AR view.

```mermaid
sequenceDiagram
    participant Phone as Customer Phone
    participant App as Next.js
    participant API as FastAPI

    Phone->>App: Taps "View in AR" on Chicken Biryani card
    App->>API: GET /api/v1/dishes/{id}/assets?type=GLB_3D_MODEL
    API-->>App: {glb_url: "/uploads/dishes/biryani.glb"}
    App->>App: Load model-viewer component with .glb URL
    App-->>Phone: 3D Biryani model renders on screen
    Phone->>Phone: Taps "Place on Table" → Camera opens → AR projection
    Phone->>App: Taps "Add to Bill — ₹350"
    App->>App: Zustand store: cart.push(biryani) → Running total updates
```

---

### Screen 5: Cart & Running Bill (`/cart`)

**UI Elements:**
* **BillHeader:** `"Anand's Running Bill | Table #4 | Total: ₹750"`
* **ItemList:** Each item shows:
  * Dish name, unit price, quantity (with +/- buttons), special instructions input
  * Swipe-left to remove
* **Order Batches:** Items grouped by submission batch:
  * `Batch #1 (12:30 PM) — Served ✅`
  * `Batch #2 (1:05 PM) — Cooking 🔥`
* **AI Recommendation Widget:** `"Frequently Bought Together: Add Garlic Bread? ₹120"` (powered by Apriori rules from `rules.json`)
* **"Place Order" Button:** Submits current cart items to active order
* **"+ Add More Dishes" Button:** Goes back to Menu (items stay in cart)

**Multi-Order Appending Logic:**

```mermaid
sequenceDiagram
    participant Phone as Anand's Phone
    participant App as Next.js App
    participant API as FastAPI
    participant DB as PostgreSQL

    Note over Phone: First Order: Burger + Fries
    Phone->>App: Taps "Place Order"
    App->>API: POST /api/v1/orders/checkout {customer_id: "CUST-A4X7", table_id: 4, items: [Burger, Fries]}
    API->>DB: Create Order ORD-088 (Status: CONFIRMED, Total: ₹450)
    API-->>App: {order_id: "ORD-088", eta: 18}
    App->>App: Save active_order_id = "ORD-088" to localStorage

    Note over Phone: 30 mins later: Taps '+' FAB → Orders Ice Cream
    Phone->>App: Adds Ice Cream to cart → Taps "Place Order"
    App->>App: Detects active_order_id "ORD-088" in localStorage
    App->>API: POST /api/v1/orders/ORD-088/add-items {items: [Ice Cream]}
    API->>DB: Append Ice Cream to ORD-088 ORDER_ITEMS (Total: ₹550)
    API-->>App: {order_id: "ORD-088", updated_total: ₹550}
    Note over Phone: Same bill updated. No new Customer ID or Order ID created.
```

---

### Screen 6: Live Order Tracking (`/orders`)

**UI Elements:**
* **VerticalStepper (Framer Motion animated):**
  * ⬜ `CONFIRMED` — "Order received by kitchen"
  * 🟧 `COOKING` — "Chef is preparing your food"
  * 🟩 `READY` — "Your food is ready! Heading to your table"
  * ✅ `SERVED` — "Enjoy your meal!"
* **AI Countdown Timer:** Circular animated timer showing remaining minutes (e.g., "~14 min left")
* **Haptic Vibration:** Phone vibrates when status changes to `READY`
* **Order Batches:** If multiple batches, each batch has its own stepper

```mermaid
sequenceDiagram
    participant Chef as Chef Tablet
    participant API as FastAPI
    participant Redis as Redis Pub/Sub
    participant Phone as Anand's Phone

    Chef->>API: PATCH /api/v1/orders/ORD-088/status {new_status: "COOKING"}
    API->>Redis: PUBLISH ws:table:4 {status: "COOKING", progress: 50%}
    Redis-->>Phone: WebSocket push
    Phone->>Phone: Stepper animates to COOKING (50%)

    Chef->>API: PATCH /api/v1/orders/ORD-088/status {new_status: "READY"}
    API->>Redis: PUBLISH ws:table:4 {status: "READY", progress: 100%}
    Redis-->>Phone: WebSocket push
    Phone->>Phone: "Your food is READY!" + Vibration alert
```

---

### Screen 7: Payment — Before OR After Food (`/pay`)

The customer can access this screen anytime — before food arrives (advance payment) or after eating (post-meal payment).

**UI Elements:**
* **BillSummary:** Complete itemized bill with tax breakdown
* **PaymentMethodSelector:**
  * 💳 **"Pay Online (Card / UPI)"** — Opens Stripe Elements embedded form
  * 💵 **"Pay Cash at Table"** — Sends verification request to Manager

**Two Payment Flow Paths:**

```mermaid
sequenceDiagram
    participant Phone as Customer Phone
    participant App as Next.js App
    participant API as FastAPI
    participant Stripe as Stripe Gateway
    participant Redis as Redis
    participant Manager as Manager Dashboard

    alt Path A: Online Payment (Stripe)
        Phone->>App: Taps "Pay Online"
        App->>API: POST /api/v1/payments/create-intent {order_id: "ORD-088"}
        API->>Stripe: Create PaymentIntent (₹550)
        Stripe-->>API: {client_secret: "pi_xxx_secret_yyy"}
        API-->>App: {client_secret}
        App->>App: Render Stripe Elements card form
        Phone->>Stripe: Enters card details → Confirms payment
        Stripe->>API: Webhook: payment_intent.succeeded
        API->>API: Update PAYMENTS → SUCCESS, ORDERS → PAID
        API->>Redis: PUBLISH ws:table:4 {status: "PAID"}
        Redis-->>Phone: WebSocket: Order PAID
        App-->>Phone: Show "Payment Successful ✅" → Open Review Modal
    else Path B: Cash Payment
        Phone->>App: Taps "Pay Cash"
        App->>API: POST /api/v1/payments/request-cash {order_id: "ORD-088"}
        API->>Redis: PUBLISH ws:admin/crowd {event: "CASH_REQUEST", table: 4, amount: ₹550}
        Redis-->>Manager: 🔔 Alert: "Table 4 Cash Payment ₹550 — Verify?"
        App-->>Phone: Show "Waiting for Manager to confirm cash..."
        Manager->>Manager: Collects ₹550 cash from Anand
        Manager->>API: POST /api/v1/admin/payments/verify-cash {order_id: "ORD-088"}
        API->>API: Update PAYMENTS → SUCCESS, ORDERS → PAID
        API->>Redis: PUBLISH ws:table:4 {status: "PAID"}
        Redis-->>Phone: WebSocket: Payment Verified!
        App-->>Phone: Show "Payment Successful ✅" → Open Review Modal
    end
```

---

### Screen 8: 5-Star Review Modal

**Trigger:** Automatically pops up after payment is confirmed (via WebSocket).

**UI Elements:**
* **Star Rating:** 5 animated stars (Framer Motion scale bounce on tap)
* **Comment TextArea:** Optional feedback text
* **"Submit Review" Button**
* **"Skip" Link:** Dismisses without submitting

---

## 5. Management Dashboard (Admin Side)

### Admin Route Map:

```mermaid
graph TD
    A[Admin Login /admin/login] -->|JWT Token| B[Admin Dashboard /admin]
    B --> C[Menu & Asset Manager /admin/menu]
    B --> D[Kitchen Orders Kanban /admin/kitchen]
    B --> E[Payment Verification Panel /admin/payments]
    B --> F[Crowd Control & Floor Plan /admin/crowd]
```

---

### Admin View 1: Menu & Asset Manager (`/admin/menu`)

**UI Elements:**
* **DishForm:** Name, Description, Price, Category (dropdown), Base Prep Time, Ingredients text
* **AssetUploader:** Drag-and-drop zone for `.jpg` and `.glb` files with progress bar
* **NutritionPreview:** After save, auto-shows calculated Protein/Carbs/Fat/Calories (from rule engine)
* **DishTable:** Sortable, filterable table with Toggle Availability switch, Edit/Delete buttons

---

### Admin View 2: Kitchen Orders Kanban (`/admin/kitchen`)

**UI Elements:**
* **KanbanBoard:** 4 columns — `CONFIRMED | COOKING | READY | SERVED`
* **OrderCard:** Shows Table #, Customer Name, Items, ETA countdown
* **Drag & Drop:** Chef drags card from CONFIRMED → COOKING → READY
* **AI Priority Badges:** 🟢 Normal | 🟡 High Rush | 🔴 Overdue (flashing)
* **Station Filter Tabs:** Grill | Starters | Beverages | Mains

---

### Admin View 3: Payment Verification Panel (`/admin/payments`)

**UI Elements:**
* **PendingCashTable:** Real-time flashing rows for tables requesting cash verification
  * Columns: Table #, Customer Name, Amount Due, Time Elapsed
  * Green **"✅ Confirm Cash Received"** button per row
* **OnlinePaymentsFeed:** Auto-verified Stripe transactions with Txn IDs
* **DailyRevenueSummary:** Total Cash + Total Online = Grand Total

```mermaid
sequenceDiagram
    participant Manager as Manager Dashboard
    participant API as FastAPI
    participant Redis as Redis
    participant Phone as Customer Phone

    Note over Manager: Table 4 Cash Payment Request Arrives
    Redis-->>Manager: Alert row flashes: "Table 4 | Anand | ₹550"
    Manager->>Manager: Physically collects ₹550 cash from Anand
    Manager->>API: POST /api/v1/admin/payments/verify-cash {order_id: "ORD-088"}
    API->>API: PAYMENTS.status = SUCCESS, ORDERS.status = PAID
    API->>Redis: PUBLISH ws:table:4 {status: "PAID"}
    Redis-->>Phone: Anand's phone shows "Payment Verified ✅"
    Phone->>Phone: Review Modal auto-opens
    API-->>Manager: Row turns green: "Table 4 — PAID ✅ (Cash)"
```

---

### Admin View 4: Crowd Control, Live Floor Plan & Table Status Lifecycle (`/admin/crowd`)

**Interactive Visual Floor Plan Map (20+ Tables):**

Each table on the floor plan grid is a clickable tile that changes color automatically based on real-time status updates from the backend WebSocket (`ws:admin/crowd`):

| Color | Status | Meaning | Triggered By |
|-------|--------|---------|-------------|
| ⚪ White | **EMPTY** | Table is clean and available for next customer | Manager marks table as cleaned after customer leaves |
| 🔵 Blue | **OCCUPIED / BROWSING** | Customer has scanned QR and is browsing menu | Auto: When `POST /customers/register` is called with `table_id` |
| 🟠 Orange | **FOOD COOKING** | At least one order item is being prepared in kitchen | Auto: When chef moves any order to `COOKING` status |
| 🟢 Green | **FOOD SERVED / DINING** | All items served, customer is eating | Auto: When all order batches reach `SERVED` status |
| 🟣 Purple | **AWAITING PAYMENT** | Customer has finished eating and is ready to pay | Auto: When customer opens Payment screen OR all items served for 10+ mins |
| 🟡 Yellow (Flashing) | **CASH VERIFICATION REQUESTED** | Customer tapped "Pay Cash" — Manager must physically verify | Auto: When `POST /payments/request-cash` is called |

**Table Status Lifecycle State Machine:**

```mermaid
stateDiagram-v2
    [*] --> EMPTY: Table cleaned
    EMPTY --> OCCUPIED_BROWSING: Customer scans QR & registers
    OCCUPIED_BROWSING --> FOOD_COOKING: First order placed
    FOOD_COOKING --> FOOD_SERVED: All items marked SERVED by chef
    FOOD_SERVED --> AWAITING_PAYMENT: Customer opens Pay screen
    AWAITING_PAYMENT --> CASH_VERIFICATION: Customer selects "Pay Cash"
    AWAITING_PAYMENT --> PAID: Online payment auto-verified (Stripe)
    CASH_VERIFICATION --> PAID: Manager taps "Confirm Cash Received"
    PAID --> EMPTY: Manager taps "Clear Table" (reset for next customer)

    FOOD_COOKING --> FOOD_COOKING: Customer adds more items via '+' button
    FOOD_SERVED --> FOOD_COOKING: Customer re-orders via '+' button (new batch starts cooking)
```

**Management Crowd Control Sequence:**

```mermaid
sequenceDiagram
    participant WS as WebSocket ws:admin/crowd
    participant Manager as Manager Dashboard
    participant API as FastAPI Backend
    participant Redis as Redis Cache
    participant Customers as All Customer Phones

    Note over WS, Manager: 20+ Table Floor Plan Live Updates
    WS-->>Manager: Table 4 status: OCCUPIED (Blue)
    WS-->>Manager: Table 7 status: COOKING (Orange)
    WS-->>Manager: Table 12 status: CASH_VERIFY (Yellow Flashing)

    Note over Manager: Peak Rush Detected (15 orders in 5 mins)
    Manager->>API: POST /admin/crowd/toggle-rush-mode {enabled: true, buffer: 10}
    API->>Redis: SET rush_mode:active = true
    API->>Redis: PUBLISH ws:public {rush_level: "PEAK"}
    Redis-->>Customers: All customer headers update: "Kitchen Peak Rush (~30m)"

    Note over Manager: Grill Station Overloaded
    Manager->>API: POST /admin/crowd/pause-orders {duration_min: 10}
    API->>Redis: SET order_throttle:active = true (TTL 10m)
    Customers->>API: Tries to place order
    API-->>Customers: "Kitchen is preparing active orders. Resume in 8 mins."
```

**Additional Crowd Control UI Elements:**
* **Rush Mode Toggle:** Switch to activate "+10 min ETA buffer" for all customers during peak hours
* **Order Pause Button:** Temporarily halt new incoming orders for 10 min during kitchen overload
* **Station Load Dashboard:** Live item count per station (Grill: 14, Starters: 5, Bar: 2)
* **Waiter Alert System:** Audio chime + toast notification when Table food is READY or cash verification is requested
* **"Clear Table" Button:** After customer pays and leaves, Manager taps this to reset table to ⚪ EMPTY for the next customer

---

## 6. State Management Architecture (Zustand Store)

```mermaid
graph TD
    subgraph "Zustand Global Store (Persisted to localStorage)"
        A[sessionState] -->|customer_id| B[CUST-A4X7]
        A -->|session_token| C[tok-xyz]
        A -->|name| D[Anand]
        A -->|table_id| E[4]
        A -->|active_order_id| F[ORD-088]
        
        G[cartState] -->|items array| H[Burger, Fries, Ice Cream]
        G -->|running_total| I[₹550]
        
        J[orderState] -->|status| K[COOKING]
        J -->|eta_remaining| L[14 min]
        J -->|batches| M[Batch 1: Served, Batch 2: Cooking]
    end
```

**Key Rule:** When the customer taps the `+` FAB button, the app reads `active_order_id` from Zustand. If it exists, new items are APPENDED to that order. A new `customer_id` or `order_id` is NEVER created during the same table session.

---

> [!IMPORTANT]
> **Summary of All Logic Guarantees**
> 1. **Unique Customer ID:** Created once on QR scan onboarding (Name required, Phone optional). Stored in localStorage. Never duplicated.
> 2. **"+" Re-Order Flow:** Floating Action Button always visible. Tapping it takes customer back to Menu. New items append to the SAME active bill (same `order_id`).
> 3. **Payment Flexibility:** Customer can pay BEFORE food arrives (advance) or AFTER food is served (post-meal). Both paths lead to the same Review Modal.
> 4. **Dual Payment Verification:** Online = Auto-verified by Stripe webhook. Cash = Manager must tap "Confirm Cash Received" in Admin Panel → triggers customer's "Payment Verified" screen.
> 5. **Crowd Handling:** Rush Mode (+10m buffer), Order Pause (10m halt), Station Load Filtering, Waiter Alert Push system.
