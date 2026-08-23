"""
Seed Menu Script — Populates ~25 realistic dishes with categories,
auto-calculated nutrition macros, prices, base prep times, and dietary tags.

Run: uv run python -m app.db.seed_menu
"""

import asyncio
import uuid
from decimal import Decimal

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import async_session_factory
from app.db.models import Category, Dish, DishNutrition, DietaryTag, DishDietaryTag, Admin, DishAsset, Tenant
from app.ml.rule_engine import NutritionCalculator


SAMPLE_DISHES = [
    # --- Starters (Category 1) ---
    {
        "category_name": "Starters",
        "name": "Chicken 65",
        "description": "Crispy, deep-fried spicy chicken bites seasoned with curry leaves and red chili paste.",
        "price": Decimal("220.00"),
        "base_prep_time_min": 12,
        "ingredients_text": "chicken, oil, chili, ginger, garlic, curd",
        "is_veg": False,
        "spice_level": 4,
        "tags": ["Spicy", "Halal"],
        "image_url": "https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Starters",
        "name": "Paneer Tikka",
        "description": "Marinated cubes of fresh cottage cheese grilled in a clay oven with onions and bell peppers.",
        "price": Decimal("200.00"),
        "base_prep_time_min": 14,
        "ingredients_text": "paneer, capsicum, onion, yogurt, butter, spices",
        "is_veg": True,
        "spice_level": 2,
        "tags": ["Vegetarian", "Gluten-Free"],
        "image_url": "https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Starters",
        "name": "Gobi Manchurian",
        "description": "Crispy cauliflower florets tossed in a savory Indo-Chinese garlic soy sauce.",
        "price": Decimal("160.00"),
        "base_prep_time_min": 10,
        "ingredients_text": "cauliflower, onion, garlic, oil, chili",
        "is_veg": True,
        "spice_level": 3,
        "tags": ["Vegetarian", "Vegan"],
        "image_url": "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Starters",
        "name": "Chicken Lollipop",
        "description": "Crispy & juicy spiced chicken lollipops served with garlic chili dip and fresh herbs.",
        "price": Decimal("240.00"),
        "base_prep_time_min": 14,
        "ingredients_text": "chicken wings, cornflour, ginger, garlic, red chili, soy sauce, oil",
        "is_veg": False,
        "spice_level": 3,
        "tags": ["Spicy", "Chef Special"],
        "image_url": "/assets/dishes/chicken_lollipop.png",
    },
    {
        "category_name": "Beverages",
        "name": "Fresh Tropical Fruit Juice",
        "description": "Refreshing ice-cold blend of fresh seasonal tropical fruits.",
        "price": Decimal("90.00"),
        "base_prep_time_min": 5,
        "ingredients_text": "fresh orange, watermelon, mint, ice, honey",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian", "Vegan"],
        "image_url": "https://images.unsplash.com/photo-1613478223719-2ab802602423?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Biryani",
        "name": "Special Chicken Biryani",
        "description": "Aromatic long-grain basmati dum biryani layered with spiced tender chicken and herbs.",
        "price": Decimal("260.00"),
        "base_prep_time_min": 18,
        "ingredients_text": "basmati rice, chicken, ghee, onion, saffron, mint, cloves",
        "is_veg": False,
        "spice_level": 3,
        "tags": ["Halal", "Spicy", "Popular"],
        "image_url": "/assets/dishes/chicken_biryani.png",
    },
    {
        "category_name": "Main Course",
        "name": "Traditional Chicken Rice",
        "description": "Tender poached chicken served over fragrant savory rice with ginger garlic broth.",
        "price": Decimal("210.00"),
        "base_prep_time_min": 15,
        "ingredients_text": "chicken, jasmine rice, chicken broth, ginger, garlic, chili dip",
        "is_veg": False,
        "spice_level": 2,
        "tags": ["Halal"],
        "image_url": "/assets/dishes/chicken_rice.png",
    },
    {
        "category_name": "Desserts",
        "name": "Belgian Waffle with Ice Cream",
        "description": "Crispy golden Belgian waffle topped with vanilla ice cream, fresh berries & maple drizzle.",
        "price": Decimal("180.00"),
        "base_prep_time_min": 10,
        "ingredients_text": "flour, butter, milk, eggs, vanilla ice cream, strawberries, maple syrup",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian", "Dessert"],
        "image_url": "/assets/dishes/waffle.png",
    },
    {
        "category_name": "Burgers & Wings",
        "name": "Gourmet Cheese Burger",
        "description": "Juicy seared patty topped with melted cheddar cheese, crisp lettuce & house burger sauce.",
        "price": Decimal("230.00"),
        "base_prep_time_min": 12,
        "ingredients_text": "beef/chicken patty, cheddar cheese, burger bun, lettuce, tomato, special sauce",
        "is_veg": False,
        "spice_level": 1,
        "tags": ["Popular"],
        "image_url": "https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800&auto=format&fit=crop&q=80",
    },

    # --- Biryani (Category 3) ---
    {
        "category_name": "Biryani",
        "name": "Hyderabadi Chicken Dum Biryani",
        "description": "Authentic long-grain basmati rice layered with spiced tender chicken and slow-cooked on dum.",
        "price": Decimal("290.00"),
        "base_prep_time_min": 20,
        "ingredients_text": "biryani rice, chicken, ghee, onion, curd, spices, mint, coriander",
        "is_veg": False,
        "spice_level": 3,
        "tags": ["Halal", "Spicy"],
        "image_url": "/assets/dishes/chicken_biryani.png",
    },
    {
        "category_name": "Biryani",
        "name": "Royal Mutton Dum Biryani",
        "description": "Succulent chunks of bone-in mutton marinated in secret spices and dum-cooked with fragrant basmati.",
        "price": Decimal("380.00"),
        "base_prep_time_min": 25,
        "ingredients_text": "biryani rice, mutton, ghee, onion, curd, spices, mint",
        "is_veg": False,
        "spice_level": 4,
        "tags": ["Halal", "Spicy"],
        "image_url": "https://images.unsplash.com/photo-1633945274405-b6c8069047b0?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Biryani",
        "name": "Special Paneer Biryani",
        "description": "Char-grilled spiced paneer cubes layered with saffron basmati rice and caramelized onions.",
        "price": Decimal("240.00"),
        "base_prep_time_min": 16,
        "ingredients_text": "biryani rice, paneer, ghee, onion, spices, mint",
        "is_veg": True,
        "spice_level": 2,
        "tags": ["Vegetarian", "Gluten-Free"],
        "image_url": "/assets/dishes/chicken_biryani.png",
    },
    {
        "category_name": "Biryani",
        "name": "Egg Dum Biryani",
        "description": "Fragrant dum biryani paired with golden fried boiled eggs and spiced masala.",
        "price": Decimal("210.00"),
        "base_prep_time_min": 14,
        "ingredients_text": "biryani rice, egg, onion, ghee, spices, mint",
        "is_veg": False,
        "spice_level": 2,
        "tags": ["Gluten-Free"],
        "image_url": "https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=800&auto=format&fit=crop&q=80",
    },

    # --- Main Course (Category 2) ---
    {
        "category_name": "Main Course",
        "name": "Butter Chicken Masala",
        "description": "Smoked tandoori chicken cooked in a rich, velvety tomato and cashew butter gravy.",
        "price": Decimal("280.00"),
        "base_prep_time_min": 15,
        "ingredients_text": "chicken, butter, cream, tomato, cashew, onion, ginger, garlic",
        "is_veg": False,
        "spice_level": 1,
        "tags": ["Halal"],
        "image_url": "https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Main Course",
        "name": "Paneer Butter Masala",
        "description": "Soft malai paneer cubes simmered in a mildly sweet and creamy tomato cashew makhani gravy.",
        "price": Decimal("240.00"),
        "base_prep_time_min": 14,
        "ingredients_text": "paneer, butter, cream, tomato, cashew, onion",
        "is_veg": True,
        "spice_level": 1,
        "tags": ["Vegetarian", "Gluten-Free"],
        "image_url": "https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Main Course",
        "name": "Dal Makhani",
        "description": "Whole black lentils and kidney beans slow-cooked overnight with white butter and fresh cream.",
        "price": Decimal("190.00"),
        "base_prep_time_min": 12,
        "ingredients_text": "dal, rajma, butter, cream, tomato, ginger, garlic",
        "is_veg": True,
        "spice_level": 1,
        "tags": ["Vegetarian", "Gluten-Free"],
        "image_url": "https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Main Course",
        "name": "Chettinad Chicken Curry",
        "description": "Fiery South Indian village style chicken curry spiced with roasted coconut, black pepper, and fennel.",
        "price": Decimal("270.00"),
        "base_prep_time_min": 18,
        "ingredients_text": "chicken, onion, tomato, coconut milk, pepper, chili, ginger, garlic",
        "is_veg": False,
        "spice_level": 5,
        "tags": ["Halal", "Spicy", "Gluten-Free", "Dairy-Free"],
        "image_url": "https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=800&auto=format&fit=crop&q=80",
    },

    # --- Breads (Category 4) ---
    {
        "category_name": "Breads",
        "name": "Butter Naan",
        "description": "Traditional tandoor-baked leavened flatbread brushed with melted butter.",
        "price": Decimal("45.00"),
        "base_prep_time_min": 5,
        "ingredients_text": "naan, butter",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian"],
        "image_url": "https://images.unsplash.com/photo-1610057099431-d73a1c9d2f2f?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Breads",
        "name": "Garlic Butter Naan",
        "description": "Tandoor baked bread topped with minced roasted garlic and fresh coriander leaves.",
        "price": Decimal("55.00"),
        "base_prep_time_min": 6,
        "ingredients_text": "naan, garlic, butter, coriander",
        "is_veg": True,
        "spice_level": 1,
        "tags": ["Vegetarian"],
        "image_url": "https://images.unsplash.com/photo-1610057099431-d73a1c9d2f2f?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Breads",
        "name": "Tandoori Roti",
        "description": "Wholesome 100% whole-wheat flatbread roasted to perfection in clay oven.",
        "price": Decimal("30.00"),
        "base_prep_time_min": 4,
        "ingredients_text": "roti",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian", "Vegan", "Dairy-Free"],
        "image_url": "https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Breads",
        "name": "Malabar Kerala Parotta",
        "description": "Flaky, layered, crisp South Indian flatbread cooked on griddle with ghee.",
        "price": Decimal("40.00"),
        "base_prep_time_min": 8,
        "ingredients_text": "paratha, ghee",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian"],
        "image_url": "https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=800&auto=format&fit=crop&q=80",
    },

    # --- Desserts (Category 5) ---
    {
        "category_name": "Desserts",
        "name": "Gulab Jamun (2 pcs)",
        "description": "Warm, melt-in-mouth milk dumplings soaked in cardamom infused sugar syrup.",
        "price": Decimal("80.00"),
        "base_prep_time_min": 3,
        "ingredients_text": "gulab jamun, sugar",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian"],
        "image_url": "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Desserts",
        "name": "Vanilla Ice Cream with Hot Fudge",
        "description": "Creamy premium vanilla bean ice cream drizzled with warm Belgian chocolate sauce.",
        "price": Decimal("95.00"),
        "base_prep_time_min": 3,
        "ingredients_text": "ice cream, sugar, milk",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian", "Gluten-Free"],
        "image_url": "https://images.unsplash.com/photo-1563805042-7684c019e1cb?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Desserts",
        "name": "Carrot Halwa",
        "description": "Slow-cooked grated Delhi red carrots in milk, ghee, khoya, topped with roasted cashews.",
        "price": Decimal("110.00"),
        "base_prep_time_min": 4,
        "ingredients_text": "carrot, milk, ghee, sugar, cashew",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian", "Gluten-Free"],
        "image_url": "https://images.unsplash.com/photo-1541781774459-bb2af2f05b55?w=800&auto=format&fit=crop&q=80",
    },

    # --- Beverages (Category 6) ---
    {
        "category_name": "Beverages",
        "name": "Punjabi Sweet Lassi",
        "description": "Thick churned fresh curd drink flavored with fragrant cardamom and rose essence.",
        "price": Decimal("70.00"),
        "base_prep_time_min": 4,
        "ingredients_text": "lassi, curd, sugar",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian", "Gluten-Free"],
        "image_url": "https://images.unsplash.com/photo-1546173159-315724a31696?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Beverages",
        "name": "South Indian Filter Coffee",
        "description": "Traditional chicory blend brewed decoction frothed with boiling whole milk.",
        "price": Decimal("45.00"),
        "base_prep_time_min": 4,
        "ingredients_text": "coffee, milk, sugar",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian", "Gluten-Free"],
        "image_url": "https://images.unsplash.com/photo-1517701604599-bb29b565090c?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Beverages",
        "name": "Fresh Mint Lime Soda",
        "description": "Refreshing sparkling club soda with freshly squeezed lime juice and crushed garden mint.",
        "price": Decimal("55.00"),
        "base_prep_time_min": 3,
        "ingredients_text": "soda, lemon, mint, sugar",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian", "Vegan", "Gluten-Free", "Dairy-Free"],
        "image_url": "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=800&auto=format&fit=crop&q=80",
    },

    # --- Combos (Category 7) ---
    {
        "category_name": "Combos",
        "name": "Biryani Feast Combo",
        "description": "Chicken Dum Biryani + 3 pcs Chicken 65 + Mirchi Ka Salan + Sweet Lassi.",
        "price": Decimal("420.00"),
        "base_prep_time_min": 22,
        "ingredients_text": "biryani rice, chicken, oil, curd, sugar, lassi, spices",
        "is_veg": False,
        "spice_level": 3,
        "tags": ["Halal", "Spicy"],
        "image_url": "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&auto=format&fit=crop&q=80",
    },
    {
        "category_name": "Combos",
        "name": "Paneer Makhani & Naan Box",
        "description": "Paneer Butter Masala + 2 Butter Naans + Gulab Jamun (1 pc).",
        "price": Decimal("320.00"),
        "base_prep_time_min": 15,
        "ingredients_text": "paneer, butter, cream, tomato, naan, gulab jamun, sugar",
        "is_veg": True,
        "spice_level": 1,
        "tags": ["Vegetarian"],
        "image_url": "https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=800&auto=format&fit=crop&q=80",
    },
]


async def seed_menu():
    """Populate full menu dishes with computed nutrition and tags."""
    print("[*] Starting rich menu dishes seed...\n")

    calculator = NutritionCalculator()

    async with async_session_factory() as session:
        async with session.begin():
            # Get tenant ID & admin ID
            tenant_res = await session.execute(select(Tenant).limit(1))
            tenant = tenant_res.scalar_one_or_none()
            if not tenant:
                print("  [!] No tenant found. Please run seed script first.")
                return
            tenant_id = tenant.id

            admin_res = await session.execute(select(Admin).limit(1))
            admin = admin_res.scalar_one_or_none()
            admin_id = admin.id if admin else None

            # Map categories
            cat_res = await session.execute(select(Category))
            categories = {c.name: c.id for c in cat_res.scalars().all()}

            # Map tags
            tag_res = await session.execute(select(DietaryTag))
            tags_map = {t.name: t.id for t in tag_res.scalars().all()}

            # Clear dishes if already seeded
            count_res = await session.execute(text("SELECT COUNT(*) FROM dishes"))
            if count_res.scalar() > 0:
                print("  [!] Dishes already seeded. Clearing existing dishes...")
                await session.execute(text("TRUNCATE TABLE dishes CASCADE"))

            dishes_added = 0
            for item in SAMPLE_DISHES:
                cat_id = categories.get(item["category_name"])
                if not cat_id:
                    print(f"  [WARN] Category {item['category_name']} not found, skipping")
                    continue

                dish_id = uuid.uuid4()
                dish = Dish(
                    id=dish_id,
                    tenant_id=tenant_id,
                    name=item["name"],
                    description=item["description"],
                    price=item["price"],
                    category_id=cat_id,
                    base_prep_time_min=item["base_prep_time_min"],
                    ingredients_text=item["ingredients_text"],
                    is_available=True,
                    is_veg=item["is_veg"],
                    spice_level=item["spice_level"],
                    created_by=admin_id,
                )
                session.add(dish)

                # Auto-calculate Nutrition
                macros = calculator.calculate(item["ingredients_text"])
                nutrition = DishNutrition(
                    dish_id=dish_id,
                    protein_g=macros.protein_g,
                    carbs_g=macros.carbs_g,
                    fat_g=macros.fat_g,
                    calories=macros.calories,
                    fiber_g=macros.fiber_g,
                )
                session.add(nutrition)

                # Dietary Tags
                for tag_name in item.get("tags", []):
                    t_id = tags_map.get(tag_name)
                    if t_id:
                        session.add(DishDietaryTag(dish_id=dish_id, tag_id=t_id))

                # Image Asset
                if item.get("image_url"):
                    session.add(DishAsset(
                        id=uuid.uuid4(),
                        dish_id=dish_id,
                        asset_type="png",
                        file_path=item["image_url"],
                    ))

                dishes_added += 1

            print(f"  [OK] Successfully seeded {dishes_added} menu dishes with nutrition & tags!")

    print("\n[DONE] Menu seeding complete!\n")


if __name__ == "__main__":
    asyncio.run(seed_menu())
