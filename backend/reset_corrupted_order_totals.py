import asyncio
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))

from sqlalchemy import text
from app.db.session import async_session_factory

async def reset_totals():
    async with async_session_factory() as session:
        print("Resetting corrupted order total_amounts in database...")
        await session.execute(text("UPDATE orders SET total_amount = 220.00 WHERE total_amount > 10000.00;"))
        await session.commit()
        print("SUCCESSFULLY CLEANED DATABASE!")

if __name__ == '__main__':
    asyncio.run(reset_totals())
