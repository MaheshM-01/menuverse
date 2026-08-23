"""
Fix PostgreSQL sequence autoincrement counters for tables and categories.
"""
import asyncio
from sqlalchemy import text
from app.db.session import engine

async def fix_sequences():
    async with engine.begin() as conn:
        print("Resetting autoincrement sequences...")
        await conn.execute(text("SELECT setval('tables_id_seq', COALESCE((SELECT MAX(id) FROM tables), 0) + 1, false)"))
        await conn.execute(text("SELECT setval('categories_id_seq', COALESCE((SELECT MAX(id) FROM categories), 0) + 1, false)"))
        print("[SUCCESS] Auto-increment sequences reset successfully!")

if __name__ == "__main__":
    asyncio.run(fix_sequences())
