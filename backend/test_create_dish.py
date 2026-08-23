import asyncio
from app.schemas.menu_schema import DishCreate
from app.api.v1.menu import create_dish
from app.db.session import async_session_factory
from app.db.models import Admin
from sqlalchemy import select

async def test_create():
    async with async_session_factory() as session:
        # Get admin user
        admin_res = await session.execute(select(Admin).where(Admin.username == "admin"))
        admin = admin_res.scalar_one_or_none()
        if not admin:
            print("No admin found!")
            return
            
        dish_data = DishCreate(
            name="Mutton Biryani Test",
            description="Fragrant mutton dum biryani",
            price=399.0,
            category_id=2,
            base_prep_time_min=15,
            ingredients_text="mutton, rice, ghee, spices",
            is_veg=False,
            spice_level=3
        )
        
        try:
            res = await create_dish(body=dish_data, db=session, admin=admin)
            print("CREATED DISH SUCCESSFULLY! ID:", res.id, "Name:", res.name)
        except Exception as e:
            print("Create Dish Failed:", e)

if __name__ == "__main__":
    asyncio.run(test_create())
