"""
Post-migration SQL script — Creates triggers and analytics views
that Alembic autogenerate cannot handle.

Run: python -m app.db.post_migration
"""

import asyncio
from sqlalchemy import text
from app.db.session import async_session_factory


TRIGGERS_SQL = """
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
"""

VIEWS_SQL = """
-- 1. Today Revenue Summary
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

-- 2. Hourly Revenue (Dashboard Line Chart)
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

-- 3. Top Dishes (Dashboard Bar Chart)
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

-- 4. Peak Hours Heatmap
CREATE OR REPLACE VIEW vw_peak_hours AS
SELECT
    EXTRACT(DOW FROM o.created_at)::INT  AS day_of_week,
    EXTRACT(HOUR FROM o.created_at)::INT AS hour_of_day,
    COUNT(*)                              AS order_count
FROM orders o
GROUP BY day_of_week, hour_of_day
ORDER BY day_of_week, hour_of_day;

-- 5. Review Distribution
CREATE OR REPLACE VIEW vw_review_distribution AS
SELECT
    rating,
    COUNT(*) AS count
FROM reviews
GROUP BY rating
ORDER BY rating DESC;
"""


async def run_post_migration() -> None:
    """Execute triggers and views SQL."""
    print("\n[*] Running post-migration SQL...\n")

    async with async_session_factory() as session:
        async with session.begin():
            # Execute triggers
            await session.execute(text(TRIGGERS_SQL))
            print("  [OK] 4 triggers created (updated_at x3, prep_time_calc x1)")

            # Execute views
            await session.execute(text(VIEWS_SQL))
            print("  [OK] 5 analytics views created")

    print("\n[DONE] Post-migration complete!\n")


if __name__ == "__main__":
    asyncio.run(run_post_migration())
