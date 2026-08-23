# Phase 1: Database Schema — Complete PostgreSQL Implementation

This document contains the **production-ready PostgreSQL schema** for the Restaurant AI MVP. Every table, column, constraint, index, and trigger is specified — fully synchronized with the Frontend, Backend, Dashboard, and AI/ML architecture plans.

---

## 1. Complete ER Diagram

```mermaid
erDiagram
    ADMINS ||--o{ DISHES : creates
    ADMINS ||--o{ CATEGORIES : manages
    CATEGORIES ||--o{ DISHES : contains
    DISHES ||--o{ DISH_DIETARY_TAGS : has
    DIETARY_TAGS ||--o{ DISH_DIETARY_TAGS : tagged_in
    DISHES ||--o{ DISH_ASSETS : has
    DISHES ||--o{ DISH_NUTRITION : has
    DISHES ||--o{ ORDER_ITEMS : ordered_as
    TABLES ||--o{ QR_CODES : generates
    TABLES ||--o{ ORDERS : placed_at
    CUSTOMERS ||--o{ ORDERS : places
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o{ PAYMENTS : paid_via
    ORDERS ||--o{ REVIEWS : reviewed_by
    ORDERS ||--o{ ORDER_STATUS_LOG : tracked_by
```

---

## 2. Table Status Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> EMPTY
    EMPTY --> OCCUPIED_BROWSING: Customer Scans QR
    OCCUPIED_BROWSING --> FOOD_COOKING: First Order Placed
    FOOD_COOKING --> FOOD_SERVED: All Items Served
    FOOD_SERVED --> OCCUPIED_BROWSING: Customer Taps + for Re-Order
    FOOD_SERVED --> AWAITING_PAYMENT: Customer Taps Pay
    AWAITING_PAYMENT --> CASH_VERIFICATION: Customer Chose Pay Cash
    AWAITING_PAYMENT --> PAID: Stripe Auto-Verified
    CASH_VERIFICATION --> PAID: Manager Confirms Cash
    PAID --> EMPTY: Manager Taps Clear Table
```

---

## 3. Complete Table Definitions

### 3.1 ADMINS (Restaurant Staff Authentication)

```sql
CREATE TABLE admins (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username      VARCHAR(50)  UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(100) NOT NULL,
    role          VARCHAR(20)  NOT NULL DEFAULT 'manager'
                  CHECK (role IN ('owner', 'manager', 'chef', 'staff')),
    is_active     BOOLEAN      NOT NULL DEFAULT true,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Seed default admin (password: admin123 hashed with bcrypt)
-- INSERT INTO admins (username, password_hash, full_name, role)
-- VALUES ('admin', '$2b$12$...', 'Restaurant Owner', 'owner');
```

---

### 3.2 TABLES (Physical Restaurant Tables)

```sql
CREATE TABLE tables (
    id            SERIAL PRIMARY KEY,
    label         VARCHAR(20)  NOT NULL DEFAULT 'Table',
    capacity      INT          NOT NULL DEFAULT 4 CHECK (capacity > 0),
    is_occupied   BOOLEAN      NOT NULL DEFAULT false,
    status        VARCHAR(30)  NOT NULL DEFAULT 'EMPTY'
                  CHECK (status IN (
                      'EMPTY',
                      'OCCUPIED_BROWSING',
                      'FOOD_COOKING',
                      'FOOD_SERVED',
                      'AWAITING_PAYMENT',
                      'CASH_VERIFICATION',
                      'PAID'
                  )),
    current_customer_id UUID,
    occupied_since      TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tables_status ON tables (status);
```

---

### 3.3 QR_CODES (Unique QR Per Table)

```sql
CREATE TABLE qr_codes (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    table_id   INT          NOT NULL REFERENCES tables(id) ON DELETE CASCADE,
    qr_data    TEXT         NOT NULL,
    is_active  BOOLEAN      NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (table_id)
);
```

---

### 3.4 CUSTOMERS (Mandatory Name Onboarding per Session)

```sql
CREATE TABLE customers (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_token  VARCHAR(255) UNIQUE NOT NULL,
    name           VARCHAR(100) NOT NULL,
    phone          VARCHAR(20),
    table_id       INT          NOT NULL REFERENCES tables(id),
    is_active      BOOLEAN      NOT NULL DEFAULT true,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_customers_session ON customers (session_token);
CREATE INDEX idx_customers_table   ON customers (table_id);
```

---

### 3.5 CATEGORIES (Menu Category Groups)

```sql
CREATE TABLE categories (
    id          SERIAL PRIMARY KEY,
    name        VARCHAR(100) UNIQUE NOT NULL,
    sort_order  INT          NOT NULL DEFAULT 0,
    is_active   BOOLEAN      NOT NULL DEFAULT true,
    created_by  UUID         REFERENCES admins(id),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
```

---

### 3.6 DISHES (Full Menu Items with Pricing and Prep Time)

```sql
CREATE TABLE dishes (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name              VARCHAR(200) NOT NULL,
    description       TEXT,
    price             DECIMAL(10,2) NOT NULL CHECK (price > 0),
    category_id       INT           NOT NULL REFERENCES categories(id),
    base_prep_time_min INT          NOT NULL DEFAULT 10 CHECK (base_prep_time_min > 0),
    ingredients_text  TEXT,
    is_available      BOOLEAN       NOT NULL DEFAULT true,
    is_veg            BOOLEAN       NOT NULL DEFAULT false,
    spice_level       INT           DEFAULT 0 CHECK (spice_level BETWEEN 0 AND 5),
    sort_order        INT           NOT NULL DEFAULT 0,
    created_by        UUID          REFERENCES admins(id),
    created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_dishes_category    ON dishes (category_id);
CREATE INDEX idx_dishes_available   ON dishes (is_available);
CREATE INDEX idx_dishes_name_search ON dishes USING gin (to_tsvector('english', name));
```

---

### 3.7 DISH_ASSETS (Photos and 3D AR Models)

```sql
CREATE TABLE dish_assets (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dish_id    UUID         NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    asset_type VARCHAR(10)  NOT NULL CHECK (asset_type IN ('jpg', 'png', 'glb', 'usdz')),
    file_path  VARCHAR(500) NOT NULL,
    file_size_kb INT,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_dish_assets_dish ON dish_assets (dish_id);
```

---

### 3.8 DISH_NUTRITION (Auto-Calculated Macros from Ingredient Rule Engine)

```sql
CREATE TABLE dish_nutrition (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dish_id     UUID         UNIQUE NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    protein_g   DECIMAL(6,1) NOT NULL DEFAULT 0,
    carbs_g     DECIMAL(6,1) NOT NULL DEFAULT 0,
    fat_g       DECIMAL(6,1) NOT NULL DEFAULT 0,
    calories    INT          NOT NULL DEFAULT 0,
    fiber_g     DECIMAL(6,1) DEFAULT 0,
    calculated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

### 3.9 DIETARY_TAGS and DISH_DIETARY_TAGS (Many-to-Many Tags)

```sql
CREATE TABLE dietary_tags (
    id   SERIAL PRIMARY KEY,
    name VARCHAR(50) UNIQUE NOT NULL
);

-- Seed values
INSERT INTO dietary_tags (name) VALUES
    ('Vegetarian'), ('Vegan'), ('Gluten-Free'),
    ('Nut-Free'), ('Dairy-Free'), ('Spicy'),
    ('Halal'), ('Jain'), ('Keto'), ('Sugar-Free');

CREATE TABLE dish_dietary_tags (
    dish_id UUID    NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
    tag_id  INT     NOT NULL REFERENCES dietary_tags(id) ON DELETE CASCADE,
    PRIMARY KEY (dish_id, tag_id)
);
```

---

### 3.10 ORDERS (Running Bill per Customer Session)

```sql
CREATE TABLE orders (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id           UUID         NOT NULL REFERENCES customers(id),
    table_id              INT          NOT NULL REFERENCES tables(id),
    status                VARCHAR(20)  NOT NULL DEFAULT 'CONFIRMED'
                          CHECK (status IN (
                              'CONFIRMED', 'COOKING', 'READY',
                              'SERVED', 'PAID', 'CANCELLED'
                          )),
    batch_number          INT          NOT NULL DEFAULT 1,
    total_amount          DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    ai_predicted_eta_min  INT,
    cooking_started_at    TIMESTAMPTZ,
    ready_at              TIMESTAMPTZ,
    served_at             TIMESTAMPTZ,
    actual_prep_time_min  INT,
    notes                 TEXT,
    created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_orders_customer  ON orders (customer_id);
CREATE INDEX idx_orders_table     ON orders (table_id);
CREATE INDEX idx_orders_status    ON orders (status);
CREATE INDEX idx_orders_date      ON orders (created_at);
```

---

### 3.11 ORDER_ITEMS (Individual Dishes within an Order)

```sql
CREATE TABLE order_items (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id      UUID         NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    dish_id       UUID         NOT NULL REFERENCES dishes(id),
    quantity      INT          NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price    DECIMAL(10,2) NOT NULL,
    subtotal      DECIMAL(10,2) NOT NULL,
    special_notes TEXT,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_order_items_order ON order_items (order_id);
CREATE INDEX idx_order_items_dish  ON order_items (dish_id);
```

---

### 3.12 ORDER_STATUS_LOG (Audit Trail for Kitchen Tracking)

```sql
CREATE TABLE order_status_log (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id    UUID         NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    old_status  VARCHAR(20),
    new_status  VARCHAR(20)  NOT NULL,
    changed_by  VARCHAR(50),
    changed_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_status_log_order ON order_status_log (order_id);
```

---

### 3.13 PAYMENTS (Online Stripe and Cash Verification)

```sql
CREATE TABLE payments (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id          UUID         NOT NULL REFERENCES orders(id),
    customer_id       UUID         NOT NULL REFERENCES customers(id),
    amount            DECIMAL(10,2) NOT NULL CHECK (amount > 0),
    payment_method    VARCHAR(20)  NOT NULL CHECK (payment_method IN ('STRIPE', 'CASH')),
    status            VARCHAR(20)  NOT NULL DEFAULT 'PENDING'
                      CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED')),
    stripe_payment_intent_id VARCHAR(255),
    stripe_txn_id            VARCHAR(255),
    verified_by              UUID REFERENCES admins(id),
    verified_at              TIMESTAMPTZ,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_order    ON payments (order_id);
CREATE INDEX idx_payments_status   ON payments (status);
CREATE INDEX idx_payments_method   ON payments (payment_method);
CREATE INDEX idx_payments_date     ON payments (created_at);
```

---

### 3.14 REVIEWS (Post-Payment Customer Feedback)

```sql
CREATE TABLE reviews (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id    UUID  NOT NULL REFERENCES orders(id),
    customer_id UUID  NOT NULL REFERENCES customers(id),
    table_id    INT   NOT NULL REFERENCES tables(id),
    rating      INT   NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_reviews_order ON reviews (order_id);
CREATE INDEX idx_reviews_date  ON reviews (created_at);
```

---

## 4. Auto-Update Trigger (updated_at Timestamp)

```sql
CREATE OR REPLACE FUNCTION update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_admins_updated
    BEFORE UPDATE ON admins
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER trg_dishes_updated
    BEFORE UPDATE ON dishes
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

CREATE TRIGGER trg_orders_updated
    BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();
```

---

## 5. Auto-Calculate actual_prep_time_min Trigger

```sql
CREATE OR REPLACE FUNCTION calc_actual_prep_time()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.ready_at IS NOT NULL AND NEW.cooking_started_at IS NOT NULL THEN
        NEW.actual_prep_time_min = EXTRACT(EPOCH FROM (NEW.ready_at - NEW.cooking_started_at)) / 60;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_orders_prep_time
    BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION calc_actual_prep_time();
```

---

## 6. Dashboard Analytics Views

### 6.1 Today Revenue Summary View

```sql
CREATE OR REPLACE VIEW vw_today_revenue AS
SELECT
    COUNT(DISTINCT o.id)                         AS total_orders,
    COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'SUCCESS'), 0)                           AS total_revenue,
    COALESCE(SUM(p.amount) FILTER (WHERE p.payment_method = 'CASH' AND p.status = 'SUCCESS'), 0)   AS cash_revenue,
    COALESCE(SUM(p.amount) FILTER (WHERE p.payment_method = 'STRIPE' AND p.status = 'SUCCESS'), 0) AS online_revenue,
    COALESCE(AVG(o.actual_prep_time_min) FILTER (WHERE o.actual_prep_time_min IS NOT NULL), 0)     AS avg_prep_time_min
FROM orders o
LEFT JOIN payments p ON p.order_id = o.id
WHERE DATE(o.created_at) = CURRENT_DATE;
```

### 6.2 Hourly Revenue View (For Dashboard Line Chart)

```sql
CREATE OR REPLACE VIEW vw_hourly_revenue AS
SELECT
    EXTRACT(HOUR FROM o.created_at)::INT AS hour,
    COUNT(DISTINCT o.id)                 AS order_count,
    COALESCE(SUM(p.amount) FILTER (WHERE p.status = 'SUCCESS'), 0) AS revenue
FROM orders o
LEFT JOIN payments p ON p.order_id = o.id
WHERE DATE(o.created_at) = CURRENT_DATE
GROUP BY EXTRACT(HOUR FROM o.created_at)
ORDER BY hour;
```

### 6.3 Top Dishes View (For Dashboard Bar Chart)

```sql
CREATE OR REPLACE VIEW vw_top_dishes AS
SELECT
    d.id,
    d.name,
    COUNT(oi.id)                            AS times_ordered,
    COALESCE(SUM(oi.subtotal), 0)           AS total_revenue,
    COALESCE(AVG(r.rating), 0)::NUMERIC(3,1) AS avg_rating
FROM order_items oi
JOIN dishes d ON oi.dish_id = d.id
LEFT JOIN reviews r ON r.order_id = oi.order_id
GROUP BY d.id, d.name
ORDER BY times_ordered DESC;
```

### 6.4 Peak Hours Heatmap View

```sql
CREATE OR REPLACE VIEW vw_peak_hours AS
SELECT
    EXTRACT(DOW FROM o.created_at)::INT  AS day_of_week,
    EXTRACT(HOUR FROM o.created_at)::INT AS hour_of_day,
    COUNT(*)                              AS order_count
FROM orders o
GROUP BY day_of_week, hour_of_day
ORDER BY day_of_week, hour_of_day;
```

### 6.5 Review Distribution View

```sql
CREATE OR REPLACE VIEW vw_review_distribution AS
SELECT
    rating,
    COUNT(*) AS count
FROM reviews
GROUP BY rating
ORDER BY rating DESC;
```

---

## 7. Redis Cache Keys (Multi-Table Concurrency)

| Key Pattern | Type | TTL | Purpose |
|-------------|------|-----|---------|
| `queue:active_orders` | INT | None | Active kitchen workload counter for AI ETA model |
| `ws:table:{table_id}` | Pub/Sub Channel | None | Isolated WebSocket room per table |
| `ws:kitchen` | Pub/Sub Channel | None | Master feed for Chef Kitchen Kanban |
| `ws:admin/crowd` | Pub/Sub Channel | None | Floor Plan and Crowd Control updates for Manager Dashboard |
| `customer:{session_token}` | Hash | 12h | Fast session lookup: customer_id, name, table_id |
| `rush_mode:active` | BOOL | None | Rush Mode toggle state |
| `rush_mode:buffer_min` | INT | None | Rush Mode buffer minutes (default 5) |
| `orders:paused_until` | TIMESTAMP | Auto | Order pause expiry time |

---

## 8. Seed Data Script (Initial Setup)

```sql
-- Insert default categories
INSERT INTO categories (name, sort_order) VALUES
    ('Starters',   1),
    ('Main Course', 2),
    ('Biryani',    3),
    ('Breads',     4),
    ('Desserts',   5),
    ('Beverages',  6),
    ('Combos',     7);

-- Insert 20 tables (standard restaurant setup)
INSERT INTO tables (label, capacity) VALUES
    ('Table 1',  2), ('Table 2',  2), ('Table 3',  4), ('Table 4',  4),
    ('Table 5',  4), ('Table 6',  4), ('Table 7',  6), ('Table 8',  6),
    ('Table 9',  6), ('Table 10', 6), ('Table 11', 4), ('Table 12', 4),
    ('Table 13', 4), ('Table 14', 4), ('Table 15', 8), ('Table 16', 8),
    ('Table 17', 2), ('Table 18', 2), ('Table 19', 4), ('Table 20', 4);

-- Generate QR codes for all 20 tables
INSERT INTO qr_codes (table_id, qr_data)
SELECT id, CONCAT('https://restaurant.app/menu?table=', id)
FROM tables;
```

---

## 9. Table Count Summary

| Table Name | Column Count | Purpose |
|:---|:---:|:---|
| admins | 7 | Staff authentication and roles |
| tables | 7 | Physical table state with lifecycle status |
| qr_codes | 5 | Unique QR link per table |
| customers | 7 | Session-based customer identity |
| categories | 5 | Menu category groupings |
| dishes | 13 | Full dish catalog with pricing and prep time |
| dish_assets | 6 | Photo JPG and 3D GLB file references |
| dish_nutrition | 8 | Auto-calculated protein, carbs, fat, calories |
| dietary_tags | 2 | Tag definitions (Veg, Vegan, Keto, etc.) |
| dish_dietary_tags | 2 | Many-to-many dish to tag junction |
| orders | 14 | Running bill with AI ETA and kitchen timing |
| order_items | 7 | Individual dishes within an order |
| order_status_log | 6 | Audit trail for kitchen status transitions |
| payments | 11 | Stripe online and cash verification tracking |
| reviews | 7 | Post-payment 5-star customer feedback |
| **TOTAL** | **15 Tables** | **107 Columns** |

---

## 10. Database Creation Order (Migration Dependency Graph)

```mermaid
graph TD
    A[admins] --> B[categories]
    A --> C[dishes]
    B --> C
    C --> D[dish_assets]
    C --> E[dish_nutrition]
    C --> J[dish_dietary_tags]
    K[dietary_tags] --> J
    F[tables] --> G[qr_codes]
    F --> H[customers]
    H --> I[orders]
    F --> I
    I --> L[order_items]
    C --> L
    I --> M[order_status_log]
    I --> N[payments]
    H --> N
    I --> O[reviews]
    H --> O
    F --> O
```

Execute in this order:
1. `admins` → 2. `categories` → 3. `dietary_tags` → 4. `tables`
5. `dishes` → 6. `dish_assets` → 7. `dish_nutrition` → 8. `dish_dietary_tags`
9. `qr_codes` → 10. `customers` → 11. `orders` → 12. `order_items`
13. `order_status_log` → 14. `payments` → 15. `reviews`
Then: Triggers → Views → Seed Data
