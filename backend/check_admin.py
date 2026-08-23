import asyncio
from sqlalchemy import text
from app.db.session import async_session_factory

async def check():
    async with async_session_factory() as s:
        r = await s.execute(text("SELECT id, username, full_name, role FROM admins"))
        rows = r.fetchall()
        if rows:
            for row in rows:
                print(f"Admin: id={row[0]}, username={row[1]}, name={row[2]}, role={row[3]}")
        else:
            print("NO ADMINS FOUND")

asyncio.run(check())
