import asyncio
from sqlalchemy import text
from app.db.session import async_session_factory
from app.core.security import hash_password

async def reset():
    h = hash_password("admin123")
    print(f"Generated bcrypt hash: {h}")
    async with async_session_factory() as session:
        async with session.begin():
            await session.execute(
                text("UPDATE admins SET password_hash = :h WHERE username = 'admin'"),
                {"h": h},
            )
    print("Admin password hash updated successfully!")

if __name__ == "__main__":
    asyncio.run(reset())
