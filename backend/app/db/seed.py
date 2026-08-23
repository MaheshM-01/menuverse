"""
Seed Data Script — Populates initial categories, tables, QR codes, dietary tags,
and a default admin account.

Run: python -m app.db.seed
"""

import asyncio
import uuid

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import async_session_factory, engine, Base
from app.db.models import Admin, Category, DietaryTag, Table, QRCode


async def seed_admins(session: AsyncSession) -> None:
    """Seed default admin account (password: admin123)."""
    password_hash = "$2b$12$JrlkvblywbpbjsO/G7/uwusEDasuKKBvf3sV4vBFrGA9h71BxzFi."
    admin = Admin(
        id=uuid.uuid4(),
        username="admin",
        password_hash=password_hash,
        full_name="Restaurant Owner",
        role="owner",
    )
    session.add(admin)
    print("  ✅ Default admin seeded (username: admin, password: admin123)")


async def seed_categories(session: AsyncSession) -> None:
    """Seed default menu categories."""
    categories = [
        ("Starters", 1),
        ("Main Course", 2),
        ("Biryani", 3),
        ("Breads", 4),
        ("Desserts", 5),
        ("Beverages", 6),
        ("Combos", 7),
    ]
    for name, sort_order in categories:
        session.add(Category(name=name, sort_order=sort_order))
    print(f"  ✅ {len(categories)} categories seeded")


async def seed_dietary_tags(session: AsyncSession) -> None:
    """Seed dietary tag definitions."""
    tags = [
        "Vegetarian", "Vegan", "Gluten-Free", "Nut-Free",
        "Dairy-Free", "Spicy", "Halal", "Jain", "Keto", "Sugar-Free",
    ]
    for tag_name in tags:
        session.add(DietaryTag(name=tag_name))
    print(f"  ✅ {len(tags)} dietary tags seeded")


async def seed_tables_and_qr(session: AsyncSession) -> None:
    """Seed 20 restaurant tables with QR codes."""
    table_configs = [
        (1, 2), (2, 2), (3, 4), (4, 4), (5, 4),
        (6, 4), (7, 6), (8, 6), (9, 6), (10, 6),
        (11, 4), (12, 4), (13, 4), (14, 4), (15, 8),
        (16, 8), (17, 2), (18, 2), (19, 4), (20, 4),
    ]
    for table_num, capacity in table_configs:
        table = Table(
            id=table_num,
            label=f"Table {table_num}",
            capacity=capacity,
        )
        session.add(table)

    await session.flush()  # Flush to get table IDs before creating QR codes

    for table_num, _ in table_configs:
        qr = QRCode(
            table_id=table_num,
            qr_data=f"https://restaurant.app/menu?table={table_num}",
        )
        session.add(qr)

    print(f"  ✅ {len(table_configs)} tables + QR codes seeded")


async def run_seed() -> None:
    """Main seed runner."""
    print("\n🌱 Starting database seed...\n")

    async with async_session_factory() as session:
        async with session.begin():
            # Check if already seeded
            result = await session.execute(text("SELECT COUNT(*) FROM categories"))
            count = result.scalar()
            if count and count > 0:
                print("  ⚠️  Database already seeded. Skipping.\n")
                return

            await seed_admins(session)
            await seed_categories(session)
            await seed_dietary_tags(session)
            await seed_tables_and_qr(session)

    print("\n🎉 Seed complete!\n")


if __name__ == "__main__":
    asyncio.run(run_seed())
