# Professional Management Dashboard — Complete Implementation Plan

---

## 1. Post-Payment Session Auto-Close and Table Reset Flow

When a customer finishes payment and submits or skips their review, the system executes an automatic cleanup sequence:

```mermaid
sequenceDiagram
    participant Phone as Customer Phone
    participant App as Next.js Frontend
    participant API as FastAPI Backend
    participant DB as PostgreSQL
    participant Redis as Redis PubSub
    participant Manager as Manager Dashboard

    Note over Phone: Payment Confirmed via Stripe or Cash

    App-->>Phone: Payment Successful screen
    App-->>Phone: 5-Star Review Modal slides up

    alt Customer Submits Review
        Phone->>API: POST /reviews with rating and comment
        API->>DB: INSERT INTO reviews
        API-->>Phone: 201 Created
    else Customer Taps Skip
        Phone->>Phone: Review modal dismissed
    end

    Note over App: AUTO-CLOSE SEQUENCE STARTS

    App-->>Phone: Thank You screen with 3 second countdown
    App->>App: localStorage.clear removes all session data
    App->>App: Zustand store reset clears all state
    App->>App: Redirect to /menu with table param for blank onboarding
    Note over Phone: Phone shows fresh Welcome screen for next customer

    Note over Manager: MANAGER SIDE TABLE RESET

    API->>DB: UPDATE tables SET status PAID WHERE id is 4
    API->>Redis: PUBLISH table status PAID to admin channel
    Redis-->>Manager: Floor Plan shows Table 4 as PAID

    Note over Manager: Manager physically cleans the table

    Manager->>API: POST /admin/tables/4/clear
    API->>DB: UPDATE tables SET status EMPTY and is_occupied false
    API->>Redis: PUBLISH table status EMPTY to admin channel
    Redis-->>Manager: Floor Plan shows Table 4 as White Empty
```

**Key Points:**
- Customer side auto-closes in 3 seconds with no manual action needed
- Phone returns to blank QR onboarding state
- Table status moves to PAID automatically then EMPTY when Manager taps Clear Table

---

## 2. Dashboard Master Architecture

### What is this Dashboard?

A single-page professional admin panel that gives the restaurant owner and manager complete real-time control over every aspect of the restaurant from live table occupancy to kitchen queue management, payment verification, menu editing, and deep business analytics.

### Dashboard Route Structure

```mermaid
graph TD
    A["Manager opens browser"] --> B["Admin Login Page"]
    B --> C["POST /admin/login"]
    C --> D["JWT Token stored"]
    D --> E["Dashboard Shell"]

    E --> F["Tab 1: Overview and Live KPIs"]
    E --> G["Tab 2: Live Floor Plan"]
    E --> H["Tab 3: Kitchen Orders Kanban"]
    E --> I["Tab 4: Payment Verification Center"]
    E --> J["Tab 5: Menu and Asset Manager"]
    E --> K["Tab 6: Analytics and Reports"]
```

### Dashboard Shell Layout

```mermaid
graph LR
    subgraph "Dashboard Shell"
        A["Left Sidebar with Tab Icons"]
        B["Top Header with Restaurant Name and Logout"]
        C["Main Content Area for Active Tab"]
        D["Bottom Status Bar with WebSocket Status"]
    end
```

---

## 3. Real-Time Data Flow Architecture

```mermaid
graph TD
    subgraph "Data Sources"
        DB["PostgreSQL Database"]
        Redis["Redis Cache"]
        ML["AI Models in RAM"]
    end

    subgraph "FastAPI Backend"
        REST["REST API Endpoints"]
        WS["WebSocket Server"]
    end

    subgraph "Dashboard Frontend"
        HTTP["HTTP Fetch on Page Load"]
        WSClient["WebSocket Client"]
        State["Zustand Dashboard Store"]
        UI["React UI Components"]
    end

    DB --> REST
    Redis --> REST
    ML --> REST
    REST --> HTTP
    Redis --> WS
    WS --> WSClient

    HTTP --> State
    WSClient --> State
    State --> UI
```

**How it works:**
1. On Page Load: Dashboard calls REST APIs to fetch initial data
2. After Load: WebSocket connection stays open and pushes real-time events
3. Zustand Store merges REST data with WebSocket events and React components auto re-render

---

## 4. Tab-by-Tab Deep Specification

---

### Tab 1: Overview and Live KPIs

The first screen the manager sees after login. Provides a birds-eye view of the entire restaurant in real-time.

#### Layout

```mermaid
graph TD
    subgraph "Tab 1 Overview Layout"
        subgraph "Row 1: KPI Cards"
            K1["Tables Occupied: 12 of 20"]
            K2["Active Kitchen Orders: 8"]
            K3["Avg Wait Time: 18 min"]
            K4["Today Revenue: 24350"]
            K5["Avg Rating: 4.6 of 5"]
            K6["Rush Level: Normal"]
        end

        subgraph "Row 2: Charts"
            C1["Hourly Revenue Line Chart"]
            C2["Top 5 Popular Dishes Bar Chart"]
        end

        subgraph "Row 3: Feed and Actions"
            F1["Recent 10 Orders Live Feed"]
            F2["Quick Action Buttons"]
        end
    end
```

#### KPI Card Details

| Card | Live Data Source | Update Method | Visual |
|------|----------------|---------------|--------|
| Tables Occupied | Floor plan API count where status is not EMPTY | WebSocket push on every table status change | Progress ring 12/20 with percentage |
| Active Orders | Redis key queue:active_orders | WebSocket push on INCR and DECR | Number with fire indicator if greater than 15 |
| Avg Wait Time | AVG of last 10 orders ai_predicted_eta_min | REST refresh every 60 seconds | Minutes with up or down trend arrow vs yesterday |
| Today Revenue | SUM total_amount WHERE status is PAID and date is today | WebSocket push on every payment | Amount with mini bar showing Cash vs Online split |
| Avg Rating | AVG rating FROM reviews WHERE date is today | REST refresh every 60 seconds | Star visual with decimal score |
| Rush Level | Redis key rush_mode:active | WebSocket push on toggle | Badge Normal green or Peak Rush red pulse |

#### Hourly Revenue Chart
- **Type:** Area and line chart with gradient fill
- **X-axis:** Hours from 10 AM to 11 PM
- **Y-axis:** Revenue in rupees
- **SQL:** SELECT EXTRACT HOUR FROM created_at as hr, SUM total_amount FROM orders WHERE status is PAID AND date is today GROUP BY hr
- **Update:** REST poll every 5 minutes

#### Top 5 Popular Dishes Chart
- **Type:** Horizontal bar chart
- **SQL:** SELECT dish name, COUNT order_items as order_count JOIN dishes GROUP BY name ORDER BY count DESC LIMIT 5

#### Recent Orders Live Feed
- Scrollable list showing last 10 orders
- Each row: Table number, Customer Name, Items, Total Amount, Status Badge
- Updates in real-time via WebSocket with new orders sliding in from top

#### Quick Action Buttons
- Toggle Rush Mode with one-tap activation and confirmation modal
- Pause Orders for 10 minutes to temporarily halt incoming orders
- Add New Dish to quick jump to Tab 5

---

## 2. Live Floor Plan and Table Grid

#### Interactive Table Map

```mermaid
graph TD
    subgraph "Floor Plan Grid Row 1"
        T1["T1 EMPTY"]
        T2["T2 OCCUPIED Ravi"]
        T3["T3 COOKING 350"]
        T4["T4 SERVED 750"]
        T5["T5 EMPTY"]
    end
    subgraph "Floor Plan Grid Row 2"
        T6["T6 AWAITING PAY 420"]
        T7["T7 CASH VERIFY 550"]
        T8["T8 EMPTY"]
        T9["T9 OCCUPIED Priya"]
        T10["T10 COOKING 280"]
    end
    subgraph "Floor Plan Grid Row 3"
        T11["T11 EMPTY"]
        T12["T12 SERVED 620"]
        T13["T13 EMPTY"]
        T14["T14 COOKING 900"]
        T15["T15 EMPTY"]
    end
    subgraph "Floor Plan Grid Row 4"
        T16["T16 EMPTY"]
        T17["T17 OCCUPIED Kumar"]
        T18["T18 EMPTY"]
        T19["T19 EMPTY"]
        T20["T20 SERVED 480"]
    end
```

#### Table Tile Click Detail Popup

When the manager clicks any table tile, a detail popup appears showing:

- Table number and current status with color
- Customer name
- Customer phone number
- Time seated and duration
- Order ID and all items ordered
- Running bill total
- Action buttons: Clear Table and View Full Order

#### Table Status Color Legend (Always Visible)

| Color | Status | Description |
|-------|--------|-------------|
| White | EMPTY | Available for next customer |
| Blue | OCCUPIED BROWSING | Customer scanned QR and browsing menu |
| Orange | FOOD COOKING | At least one order item being prepared |
| Green | FOOD SERVED DINING | All items served and customer eating |
| Purple | AWAITING PAYMENT | Customer ready to pay |
| Yellow Flashing | CASH VERIFICATION | Customer tapped Pay Cash and Manager must verify |
| Checkmark | PAID | Payment complete and ready to clear |

#### Filter Bar
Buttons to filter: All, Empty Only, Occupied, Cooking, Payment Pending

#### Bulk Action
Clear All PAID Tables button to reset all PAID tables to EMPTY in one click

---

### Tab 3: Kitchen Orders Kanban

#### Kanban Board Layout

```mermaid
graph LR
    subgraph "CONFIRMED Column"
        C1["T9 Priya: Pasta Salad - 2m ago"]
        C2["T17 Kumar: Pizza - 1m ago"]
        C3["T2 Ravi: Biryani Raita - 30s ago"]
    end

    subgraph "COOKING Column"
        K1["T3 Meera: Burger Fries - 8m ago"]
        K2["T10 Ajay: Chicken - 5m ago"]
        K3["T14 Sita: Pasta Wine Bread - 12m"]
    end

    subgraph "READY Column"
        R1["T4 Anand: Burger Fries - Batch 1"]
        R2["T12 Kiran: Biryani - Pickup"]
    end

    subgraph "SERVED Column"
        S1["T4 Anand: All items served"]
        S2["T20 Deepa: All items served"]
    end
```

#### Order Card Details

Each Kanban card shows:
- Table number and Customer Name
- Items ordered abbreviated
- Time since order with color escalation: Green less than 15 min, Yellow 15 to 25 min, Red flashing greater than 25 min overdue
- Batch indicator showing Batch 1 or Batch 2 for re-orders
- AI Priority Badge: Normal, High Rush, or Overdue

#### Station Filter Tabs
All, Grill Station, Starters and Fryer, Beverages, Main Course

#### Interaction
- Drag and Drop cards between columns to update status
- Each drag triggers PATCH /orders/id/status which updates DB then WebSocket pushes to customer phone

---

### Tab 4: Payment Verification Center

#### Layout

```mermaid
graph TD
    subgraph "Payment Verification Center"
        subgraph "Section 1: Pending Cash Verifications"
            P1["Table 7 Anand 550 - 2m ago - Confirm Button"]
            P2["Table 15 Ravi 320 - 30s ago - Confirm Button"]
        end

        subgraph "Section 2: Today Revenue Summary"
            R1["Cash Total: 8200"]
            R2["Online Total: 16150"]
            R3["Grand Total: 24350 - Up 12 percent vs yesterday"]
        end

        subgraph "Section 3: Payment Transaction History"
            H1["Searchable filterable sortable table"]
            H2["Columns: Order ID, Table, Customer, Amount, Method, Txn ID, Time, Status"]
            H3["Export CSV Button"]
        end
    end
```

#### Cash Verification Flow from Manager Perspective

```mermaid
sequenceDiagram
    participant WS as WebSocket
    participant Dashboard as Payment Tab
    participant Manager as Manager
    participant API as FastAPI
    participant Redis as Redis
    participant Phone as Customer Phone

    WS-->>Dashboard: New cash request event for Table 7 amount 550
    Dashboard->>Dashboard: New row appears flashing with audio chime
    Manager->>Manager: Walks to Table 7 and collects cash
    Manager->>Dashboard: Clicks Confirm Cash Received button
    Dashboard->>API: POST /admin/payments/verify-cash with order id
    API->>API: Update payment SUCCESS and order PAID
    API->>Redis: PUBLISH table 7 status PAID
    Redis-->>Phone: Payment Verified and Review Modal opens
    API-->>Dashboard: Row turns green and moves to history
    Dashboard->>Dashboard: Revenue summary auto-updates with added amount
```

---

### Tab 5: Menu and Asset Manager

#### Dish Creation Flow

```mermaid
sequenceDiagram
    participant Manager as Manager
    participant Form as Dish Form UI
    participant API as FastAPI
    participant Disk as Upload Storage
    participant ML as Nutrition Rule Engine
    participant DB as PostgreSQL

    Manager->>Form: Fills dish details name price category prep time
    Manager->>Form: Types ingredients like rice chicken onion spices
    Manager->>Form: Drags photo JPG and 3D model GLB into upload zone
    Form->>API: POST /admin/menu with multipart form data
    API->>Disk: Save JPG and GLB to uploads directory
    API->>ML: Calculate macros from ingredients text
    ML-->>API: Returns protein carbs fat calories
    API->>DB: INSERT INTO dishes with assets and nutrition
    API-->>Form: 201 Created with full dish object
    Form-->>Manager: Success toast and Nutrition Preview Card appears
```

#### Dish Table Columns

| Column | Data |
|--------|------|
| Photo | Thumbnail from uploaded JPG |
| Name | Dish name clickable to edit |
| Price | Amount in rupees |
| Category | Starters, Mains, Desserts, or Beverages |
| Available | Toggle switch green or red |
| Orders Today | Count from order_items for today |
| Avg Rating | From reviews joined data |
| Revenue Today | Price multiplied by orders today |
| Actions | Edit, Delete, or View AR Preview |

---

### Tab 6: Analytics and Business Reports

#### Analytics Dashboard Layout

```mermaid
graph TD
    subgraph "Analytics Tab"
        subgraph "Time Controls"
            TC["Date Range: Today - Last 7 Days - Last 30 Days - Custom"]
        end

        subgraph "Revenue and Trends Row"
            CH1["Revenue Over Time Line Chart"]
            CH2["Peak Hours Heatmap Grid"]
        end

        subgraph "Food and Customer Insights Row"
            CH3["Top 10 Dishes All-Time Bar Chart"]
            CH4["Review Rating Distribution Donut Chart"]
        end

        subgraph "Operations and AI Row"
            CH5["Avg Wait Time Trend Line Chart"]
            CH6["Cash vs Online Split Stacked Bar"]
        end

        subgraph "AI Model Health Row"
            CH7["Prediction Accuracy Scatter Plot"]
        end
    end
```

#### Chart Specifications

**Revenue Over Time:**
- Line chart with gradient area fill
- X axis is dates for last 30 days, Y axis is revenue
- SQL: SELECT DATE of created_at and SUM total_amount FROM orders WHERE PAID GROUP BY date

**Peak Hours Heatmap:**
- 7 by 24 grid with days on rows and hours on columns, color intensity equals order count
- Helps manager decide staffing schedules

**Top 10 Dishes All-Time:**
- Horizontal bar chart
- SQL: SELECT dish name and COUNT order_items JOIN dishes GROUP BY name ORDER BY count DESC LIMIT 10

**Review Distribution:**
- Donut chart with 5 slices for each star rating 1 through 5
- SQL: SELECT rating and COUNT FROM reviews GROUP BY rating

**Wait Time Trend:**
- Line chart comparing predicted vs actual prep times over time
- Shows if AI model is improving

**Cash vs Online Revenue:**
- Stacked bar chart by date showing cash and online portions

**AI Model Accuracy Scatter:**
- Scatter plot with predicted ETA on X axis and actual prep time on Y axis
- Perfect accuracy shows as a diagonal line

---

## 5. WebSocket Event Architecture for Dashboard

All real-time dashboard updates flow through a single WebSocket channel.

```mermaid
graph LR
    subgraph "Events Published"
        E1["TABLE_STATUS_CHANGED"]
        E2["NEW_ORDER"]
        E3["ORDER_STATUS_UPDATED"]
        E4["CASH_PAYMENT_REQUESTED"]
        E5["PAYMENT_COMPLETED"]
        E6["RUSH_MODE_TOGGLED"]
        E7["ORDERS_PAUSED"]
    end

    subgraph "Dashboard Tabs That Listen"
        T1["Tab 1: KPI cards update"]
        T2["Tab 2: Floor plan tile changes"]
        T3["Tab 3: Kanban card moves"]
        T4["Tab 4: Cash verify row appears"]
    end

    E1 --> T1
    E1 --> T2
    E2 --> T1
    E2 --> T3
    E3 --> T3
    E4 --> T4
    E5 --> T1
    E5 --> T4
    E6 --> T1
```

---

## 6. Required New Backend APIs

### Dashboard KPI APIs

| Method | Endpoint | Returns |
|--------|----------|---------|
| GET | /api/v1/admin/dashboard/kpis | tables_occupied, active_orders, avg_wait, today_revenue, avg_rating, rush_level |
| GET | /api/v1/admin/dashboard/revenue-hourly | Array of hour and revenue pairs for today |
| GET | /api/v1/admin/dashboard/popular-dishes | Top 5 ordered dishes today with counts |
| GET | /api/v1/admin/dashboard/recent-orders | Last 10 orders with customer and table and status |

### Analytics APIs

| Method | Endpoint | Returns |
|--------|----------|---------|
| GET | /api/v1/admin/analytics/revenue-trend | Daily revenue for last 30 days |
| GET | /api/v1/admin/analytics/peak-hours | Hour-wise order count heatmap data |
| GET | /api/v1/admin/analytics/top-dishes | Top 10 dishes all-time with order counts and revenue |
| GET | /api/v1/admin/analytics/reviews-distribution | Rating distribution 1-star to 5-star counts |
| GET | /api/v1/admin/analytics/wait-time-trend | Daily avg ETA trend predicted vs actual |
| GET | /api/v1/admin/analytics/payment-split | Cash vs Online revenue breakdown |
| GET | /api/v1/admin/analytics/model-accuracy | Predicted vs actual prep time pairs |

### Payment History APIs

| Method | Endpoint | Returns |
|--------|----------|---------|
| GET | /api/v1/admin/payments/history | Paginated transaction log filterable |
| GET | /api/v1/admin/payments/export-csv | CSV file download of today transactions |

---

## 7. Required DB Schema Additions

**TABLES table — Add status column:**

| Column | Type | Default | Values |
|--------|------|---------|--------|
| status | VARCHAR(30) | EMPTY | EMPTY, OCCUPIED_BROWSING, FOOD_COOKING, FOOD_SERVED, AWAITING_PAYMENT, CASH_VERIFICATION, PAID |

**ORDERS table — Add timing columns for analytics:**

| Column | Type | Purpose |
|--------|------|---------|
| cooking_started_at | TIMESTAMP | When chef starts cooking |
| ready_at | TIMESTAMP | When food is ready |
| served_at | TIMESTAMP | When food is served to table |
| actual_prep_time_min | INT | Calculated: ready_at minus cooking_started_at |

**PAYMENTS table — Add method and Stripe tracking:**

| Column | Type | Purpose |
|--------|------|---------|
| payment_method | VARCHAR(20) | CASH or STRIPE |
| stripe_txn_id | VARCHAR(100) | Stripe transaction ID or null for cash |

---

## 8. Frontend Component Tree

```text
/frontend/src/app/admin/
  login/page.tsx                        -- JWT login form
  dashboard/
    layout.tsx                          -- Dashboard shell with sidebar and header and WebSocket provider
    page.tsx                            -- Tab 1: Overview and KPIs (default landing)
    floor-plan/page.tsx                 -- Tab 2: Interactive table grid
    kitchen/page.tsx                    -- Tab 3: Kanban board
    payments/page.tsx                   -- Tab 4: Payment verification and history
    menu/page.tsx                       -- Tab 5: Dish CRUD and asset uploader
    analytics/page.tsx                  -- Tab 6: Charts and reports

/frontend/src/components/dashboard/
    DashboardShell.tsx                  -- Sidebar and header wrapper
    KPICard.tsx                         -- Reusable metric card component
    RevenueChart.tsx                    -- Hourly revenue line chart
    PopularDishesChart.tsx              -- Top dishes bar chart
    RecentOrdersFeed.tsx                -- Live scrolling order list
    FloorPlanGrid.tsx                   -- 20-table interactive grid
    TableDetailPopup.tsx                -- Table click popup component
    KanbanBoard.tsx                     -- 4-column drag-drop board
    KanbanCard.tsx                      -- Individual order card
    PendingCashTable.tsx                -- Flashing cash verification rows
    PaymentHistoryTable.tsx             -- Filterable transaction log
    DishForm.tsx                        -- Create and edit dish form
    AssetUploader.tsx                   -- Drag-drop JPG and GLB uploader
    AnalyticsChart.tsx                  -- Reusable chart wrapper for Chart.js
    QuickActionButtons.tsx              -- Rush Mode and Pause and Add Dish buttons
```

---

## 9. Verification Plan

### Automated Tests
- Unit tests for all 11 new dashboard and analytics endpoints
- WebSocket integration test to simulate table status changes and verify dashboard receives events

### Manual Verification
- Open dashboard on tablet or desktop browser
- Simulate 5 or more concurrent table sessions
- Verify KPI cards update live as orders flow through
- Test full cash payment flow from customer request to manager confirm to customer verified
- Test Clear Table to verify tile resets to white EMPTY on floor plan
- Test CSV export downloads correctly
- Verify analytics charts render with 30-day sample data
