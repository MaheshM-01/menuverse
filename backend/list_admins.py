import asyncio
from sqlalchemy import select
from app.db.session import engine
from app.db.models import Admin, Tenant, SuperAdmin

async def main():
    async with engine.begin() as conn:
        res = await conn.execute(
            select(Admin.username, Admin.full_name, Tenant.name, Tenant.slug)
            .join(Tenant, Admin.tenant_id == Tenant.id, isouter=True)
        )
        admins = res.fetchall()
        print("=== HOTEL ADMINS ===")
        for a in admins:
            print(f"Username: {a[0]} | Name: {a[1]} | Hotel: {a[2]} (slug: {a[3]})")

        super_res = await conn.execute(select(SuperAdmin.email))
        super_admins = super_res.fetchall()
        print("\n=== SUPER ADMINS ===")
        for sa in super_admins:
            print(f"Email: {sa[0]}")

if __name__ == "__main__":
    asyncio.run(main())
