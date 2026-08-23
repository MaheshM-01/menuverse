"""
DB Migration Script — Alters existing tables (admins, tables, customers, categories, dishes, orders)
to add missing tenant_id foreign key columns and new fields.
"""
import asyncio
from sqlalchemy import text
from app.db.session import engine

statements = [
    "ALTER TABLE admins ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE",
    "ALTER TABLE tables ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE",
    "ALTER TABLE customers ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE",
    "ALTER TABLE customers ADD COLUMN IF NOT EXISTS email VARCHAR(100)",
    "ALTER TABLE customers ALTER COLUMN table_id DROP NOT NULL",
    "ALTER TABLE customers ALTER COLUMN tenant_id DROP NOT NULL",
    "ALTER TABLE categories ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE",
    "ALTER TABLE dishes ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE",
    "ALTER TABLE dishes ADD COLUMN IF NOT EXISTS is_alcohol BOOLEAN NOT NULL DEFAULT FALSE",
    "ALTER TABLE dishes ADD COLUMN IF NOT EXISTS estimated_cost NUMERIC(10, 2)",
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE",
    "ALTER TABLE orders ALTER COLUMN table_id DROP NOT NULL",
]

async def run_migrations():
    from app.db import models
    from app.db.session import Base
    async with engine.begin() as conn:
        print("Running schema updates statement by statement...")
        for stmt in statements:
            try:
                await conn.execute(text(stmt))
                print(f"  [OK] {stmt[:60]}...")
            except Exception as e:
                print(f"  [WARN] {stmt[:40]}: {e}")
        await conn.run_sync(Base.metadata.create_all)
        print("[SUCCESS] Schema migration complete!")

if __name__ == "__main__":
    asyncio.run(run_migrations())
