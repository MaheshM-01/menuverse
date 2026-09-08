-- ===========================================================================
-- PostgreSQL Materialized Views for Kitchen Order Ticket (KOT) Analytics
-- Neuralz 4D MenuKit Platform (KOT v3 Architecture)
-- ===========================================================================

-- 1. Station Throughput & P95 Latency (Refreshed every 5 min)
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_station_throughput AS
SELECT
    kt.station_id,
    ks.name AS station_name,
    kt.tenant_id,
    DATE(kt.created_at) AS day,
    EXTRACT(HOUR FROM kt.created_at)::int AS hour,
    COUNT(*) AS tickets_completed,
    AVG(kt.actual_prep_seconds) AS avg_prep_seconds,
    PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY kt.actual_prep_seconds) AS p95_prep_seconds,
    COUNT(*) FILTER (WHERE kt.actual_prep_seconds > kt.predicted_prep_seconds * 1.5) AS delayed_count
FROM kot_tickets kt
JOIN kitchen_stations ks ON kt.station_id = ks.id
WHERE kt.status = 'BUMPED' AND kt.actual_prep_seconds IS NOT NULL
GROUP BY kt.station_id, ks.name, kt.tenant_id, day, hour;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_station_throughput ON mv_station_throughput (station_id, day, hour);


-- 2. Table Turn Times & Dining Velocity (Refreshed every 15 min)
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_table_turns AS
SELECT
    tenant_id,
    DATE(seated_at) AS day,
    AVG(total_turn_minutes) AS avg_turn_min,
    PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY total_turn_minutes) AS median_turn_min,
    MIN(total_turn_minutes) AS fastest_turn,
    MAX(total_turn_minutes) AS slowest_turn,
    COUNT(*) AS total_sessions,
    AVG(pax_count) AS avg_pax
FROM table_sessions
WHERE paid_at IS NOT NULL
GROUP BY tenant_id, day;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_table_turns ON mv_table_turns (tenant_id, day);


-- 3. ML Ground Truth Quality & MAE Tracking (Refreshed hourly)
CREATE MATERIALIZED VIEW IF NOT EXISTS mv_ml_ground_truth AS
SELECT
    tenant_id,
    DATE(created_at) AS day,
    COUNT(*) AS total_tickets,
    COUNT(*) FILTER (WHERE actual_prep_seconds IS NOT NULL) AS with_ground_truth,
    COUNT(*) FILTER (WHERE actual_prep_seconds < 30) AS flagged_too_fast,
    COUNT(*) FILTER (WHERE actual_prep_seconds > predicted_prep_seconds * 3) AS flagged_too_slow,
    AVG(ABS(actual_prep_seconds - predicted_prep_seconds)) AS mae_seconds,
    AVG(ABS(actual_prep_seconds - predicted_prep_seconds)::float / NULLIF(actual_prep_seconds, 0) * 100) AS mape_pct
FROM kot_tickets
WHERE status = 'BUMPED' AND predicted_prep_seconds IS NOT NULL AND actual_prep_seconds IS NOT NULL
GROUP BY tenant_id, day;

CREATE UNIQUE INDEX IF NOT EXISTS idx_mv_ml_ground_truth ON mv_ml_ground_truth (tenant_id, day);


-- Refresh Schedule (pg_cron)
-- SELECT cron.schedule('refresh_station_throughput', '*/5 * * * *', 'REFRESH MATERIALIZED VIEW CONCURRENTLY mv_station_throughput');
-- SELECT cron.schedule('refresh_table_turns', '*/15 * * * *', 'REFRESH MATERIALIZED VIEW CONCURRENTLY mv_table_turns');
-- SELECT cron.schedule('refresh_ml_ground_truth', '0 * * * *', 'REFRESH MATERIALIZED VIEW CONCURRENTLY mv_ml_ground_truth');
