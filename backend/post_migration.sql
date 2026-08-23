-- ============================================================
-- POST-MIGRATION: Triggers & Analytics Views
-- Run: psql -U postgres -d restaurant_ai_db -f post_migration.sql
-- ============================================================

-- 1. Auto-update updated_at timestamp trigger function
CREATE OR REPLACE FUNCTION update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to admins
DROP TRIGGER IF EXISTS trg_admins_updated ON admins;
CREATE TRIGGER trg_admins_updated
    BEFORE UPDATE ON admins
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

-- Apply to dishes
DROP TRIGGER IF EXISTS trg_dishes_updated ON dishes;
CREATE TRIGGER trg_dishes_updated
    BEFORE UPDATE ON dishes
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

-- Apply to orders
DROP TRIGGER IF EXISTS trg_orders_updated ON orders;
CREATE TRIGGER trg_orders_updated
    BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();

-- 2. Auto-calculate actual_prep_time_min when ready_at is set
CREATE OR REPLACE FUNCTION calc_actual_prep_time()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.ready_at IS NOT NULL AND NEW.cooking_started_at IS NOT NULL THEN
        NEW.actual_prep_time_min = EXTRACT(EPOCH FROM (NEW.ready_at - NEW.cooking_started_at)) / 60;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_orders_prep_time ON orders;
CREATE TRIGGER trg_orders_prep_time
    BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION calc_actual_prep_time();

-- ============================================================
-- ANALYTICS VIEWS (Dashboard)
-- ============================================================

-- 3. Today Revenue Summary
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

-- 4. Hourly Revenue (Dashboard Line Chart)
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

-- 5. Top Dishes (Dashboard Bar Chart)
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

-- 6. Peak Hours Heatmap
CREATE OR REPLACE VIEW vw_peak_hours AS
SELECT
    EXTRACT(DOW FROM o.created_at)::INT  AS day_of_week,
    EXTRACT(HOUR FROM o.created_at)::INT AS hour_of_day,
    COUNT(*)                              AS order_count
FROM orders o
GROUP BY day_of_week, hour_of_day
ORDER BY day_of_week, hour_of_day;

-- 7. Review Distribution
CREATE OR REPLACE VIEW vw_review_distribution AS
SELECT
    rating,
    COUNT(*) AS count
FROM reviews
GROUP BY rating
ORDER BY rating DESC;

-- ============================================================
-- SEED DATA
-- ============================================================

-- Default admin (password: admin123 — bcrypt hashed)
INSERT INTO admins (id, username, password_hash, full_name, role, is_active)
VALUES (gen_random_uuid(), 'admin', '$2b$12$LJ3m4ys3GZ0eKMHPHiKtYOVaAEXAiMobvx1J7R9H1WJjFrqkXqxHu', 'Restaurant Owner', 'owner', true)
ON CONFLICT (username) DO NOTHING;

-- Default categories
INSERT INTO categories (name, sort_order, is_active) VALUES
    ('Starters',    1, true),
    ('Main Course', 2, true),
    ('Biryani',     3, true),
    ('Breads',      4, true),
    ('Desserts',    5, true),
    ('Beverages',   6, true),
    ('Combos',      7, true)
ON CONFLICT (name) DO NOTHING;

-- Dietary tags
INSERT INTO dietary_tags (name) VALUES
    ('Vegetarian'), ('Vegan'), ('Gluten-Free'), ('Nut-Free'),
    ('Dairy-Free'), ('Spicy'), ('Halal'), ('Jain'), ('Keto'), ('Sugar-Free')
ON CONFLICT (name) DO NOTHING;

-- 20 restaurant tables
INSERT INTO tables (id, label, capacity, is_occupied, status) VALUES
    (1,  'Table 1',  2, false, 'EMPTY'), (2,  'Table 2',  2, false, 'EMPTY'),
    (3,  'Table 3',  4, false, 'EMPTY'), (4,  'Table 4',  4, false, 'EMPTY'),
    (5,  'Table 5',  4, false, 'EMPTY'), (6,  'Table 6',  4, false, 'EMPTY'),
    (7,  'Table 7',  6, false, 'EMPTY'), (8,  'Table 8',  6, false, 'EMPTY'),
    (9,  'Table 9',  6, false, 'EMPTY'), (10, 'Table 10', 6, false, 'EMPTY'),
    (11, 'Table 11', 4, false, 'EMPTY'), (12, 'Table 12', 4, false, 'EMPTY'),
    (13, 'Table 13', 4, false, 'EMPTY'), (14, 'Table 14', 4, false, 'EMPTY'),
    (15, 'Table 15', 8, false, 'EMPTY'), (16, 'Table 16', 8, false, 'EMPTY'),
    (17, 'Table 17', 2, false, 'EMPTY'), (18, 'Table 18', 2, false, 'EMPTY'),
    (19, 'Table 19', 4, false, 'EMPTY'), (20, 'Table 20', 4, false, 'EMPTY')
ON CONFLICT (id) DO NOTHING;

-- QR codes for all 20 tables
INSERT INTO qr_codes (id, table_id, qr_data, is_active)
SELECT gen_random_uuid(), t.id, CONCAT('https://restaurant.app/menu?table=', t.id), true
FROM tables t
WHERE NOT EXISTS (SELECT 1 FROM qr_codes q WHERE q.table_id = t.id);

-- Done
SELECT 'POST-MIGRATION COMPLETE: 4 triggers, 5 views, seed data loaded' AS result;
