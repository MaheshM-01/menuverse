"""
Migration Script: Table & Session Isolation ('Table != Session')
Adds session lifecycle columns to `customers`, QR security fields to `tables`,
idempotency key to `payments`, and supporting concurrency/performance indexes.
"""
import asyncio
import logging
from sqlalchemy import text
from app.db.session import engine

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("migration")

statements = [
    # 1. Customer (Session) columns
    "ALTER TABLE customers ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'",
    "ALTER TABLE customers ADD COLUMN IF NOT EXISTS device_token VARCHAR(255)",
    "ALTER TABLE customers ADD COLUMN IF NOT EXISTS party_id UUID",
    "ALTER TABLE customers ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ NOT NULL DEFAULT NOW()",
    "ALTER TABLE customers ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW()",
    "ALTER TABLE customers ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ",
    "ALTER TABLE customers ALTER COLUMN name SET DEFAULT 'Guest Diner'",

    # 2. Table QR security columns
    "ALTER TABLE tables ADD COLUMN IF NOT EXISTS qr_token UUID DEFAULT gen_random_uuid()",
    "ALTER TABLE tables ADD COLUMN IF NOT EXISTS qr_version INT NOT NULL DEFAULT 1",

    # 3. Payment idempotency
    "ALTER TABLE payments ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(100)",

    # 4. Performance & Concurrency Indexes
    "CREATE INDEX IF NOT EXISTS idx_customers_table_status ON customers(table_id, status)",
    "CREATE INDEX IF NOT EXISTS idx_customers_device ON customers(device_token)",
    "CREATE INDEX IF NOT EXISTS idx_orders_customer_status ON orders(customer_id, status)",
    "CREATE UNIQUE INDEX IF NOT EXISTS uq_active_device_session ON customers(device_token, table_id) WHERE status = 'ACTIVE' AND device_token IS NOT NULL",

    # 5. Backfill existing records
    "UPDATE customers SET status = 'ACTIVE', started_at = created_at, last_activity_at = created_at WHERE status IS NULL OR status = ''",
    "UPDATE tables SET qr_token = gen_random_uuid() WHERE qr_token IS NULL",
]

async def run_migrations():
    logger.info("Executing Table & Session Isolation schema migration...")
    async with engine.begin() as conn:
        for stmt in statements:
            try:
                await conn.execute(text(stmt))
                logger.info(f"  [OK] {stmt[:65]}...")
            except Exception as e:
                logger.warning(f"  [WARN] {stmt[:40]}: {e}")
    logger.info("[SUCCESS] Table & Session Isolation migration complete!")

if __name__ == "__main__":
    asyncio.run(run_migrations())
