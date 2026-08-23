import asyncio
from sqlalchemy import text
from app.db.session import async_session_factory

async def run():
    async with async_session_factory() as s:
        res = await s.execute(text("SELECT d.id, d.name, c.name FROM dishes d JOIN categories c ON d.category_id = c.id ORDER BY c.name, d.name"))
        rows = res.fetchall()
        print(f"Total dishes: {len(rows)}")
        for r in rows:
            print(f"[{r[2]}] {r[1]} (ID: {r[0]})")

asyncio.run(run())
