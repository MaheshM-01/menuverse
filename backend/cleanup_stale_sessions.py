import asyncio
from datetime import datetime, timedelta, timezone
from app.db.session import async_session_factory
from sqlalchemy import update
from app.db.models import Customer

async def main():
    cutoff = datetime.now(timezone.utc) - timedelta(hours=1)
    async with async_session_factory() as db:
        stmt = (
            update(Customer)
            .where(
                Customer.created_at < cutoff,
                Customer.status.in_(["ACTIVE", "BILL_REQUESTED"])
            )
            .values(status="EXPIRED")
        )
        res = await db.execute(stmt)
        await db.commit()
        print(f"Cleaned up {res.rowcount} stale sessions.")

if __name__ == "__main__":
    asyncio.run(main())
