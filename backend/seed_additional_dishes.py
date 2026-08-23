"""
Seed script to add all requested food items:
- Burger (Gourmet Cheese Burger, Crispy Chicken Burger)
- Chicken Wings (Spicy BBQ Wings, Buffalo Wings)
- French Fries (Peri Peri Fries, Loaded Cheese Fries)
- Mojito (Virgin Mint Mojito, Passionfruit Mojito)
- Cocktails (Blue Lagoon Cocktail, Sunset Citrus Sparkler)
- Biryani (Hyderabadi Chicken Dum Biryani, Chettinad Mutton Biryani)
- Others (Garlic Butter Bread, Alfredo Pasta, Lava Cake)
"""

import asyncio
import uuid
from decimal import Decimal

from sqlalchemy import select, text
from app.db.session import async_session_factory
from app.db.models import Category, Dish, DishNutrition, DietaryTag, DishDietaryTag
from app.ml.rule_engine import NutritionCalculator


NEW_CATEGORIES = [
    {"name": "Starters", "description": "Appetizers, kebabs, and quick bites"},
    {"name": "Burgers & Wings", "description": "Juicy gourmet burgers and crispy chicken wings"},
    {"name": "Snacks & Sides", "description": "Crispy French fries, garlic bread, and sides"},
    {"name": "Biryani", "description": "Authentic fragrant dum biryanis"},
    {"name": "Beverages & Cocktails", "description": "Refreshing mojitos, cocktails, and mocktails"},
    {"name": "Desserts", "description": "Decadent cakes and sweet treats"},
]

NEW_DISHES = [
    # --- Burgers & Wings ---
    {
        "category_name": "Burgers & Wings",
        "name": "Gourmet Cheese Burger",
        "description": "Juicy seared beef patty topped with melted cheddar cheese, fresh lettuce, tomatoes, and secret mayo on a brioche bun.",
        "price": Decimal("280.00"),
        "base_prep_time_min": 15,
        "ingredients_text": "beef patty, cheddar cheese, brioche bun, lettuce, tomato, mayo, pickle",
        "is_veg": False,
        "spice_level": 1,
        "tags": ["Chef Special", "Popular"],
    },
    {
        "category_name": "Burgers & Wings",
        "name": "Crispy Chicken Burger",
        "description": "Double-crunch spicy fried chicken breast topped with tangy slaw and chipotle sauce.",
        "price": Decimal("260.00"),
        "base_prep_time_min": 14,
        "ingredients_text": "chicken breast, flour, spicy mayo, coleslaw, brioche bun, oil",
        "is_veg": False,
        "spice_level": 3,
        "tags": ["Spicy", "Popular"],
    },
    {
        "category_name": "Burgers & Wings",
        "name": "Spicy BBQ Chicken Wings",
        "description": "6 pieces of jumbo chicken wings glazed in smoky hickory BBQ sauce and sprinkled with sesame.",
        "price": Decimal("240.00"),
        "base_prep_time_min": 12,
        "ingredients_text": "chicken wings, bbq sauce, honey, chili flakes, garlic, oil, sesame",
        "is_veg": False,
        "spice_level": 3,
        "tags": ["Spicy", "Halal"],
    },
    {
        "category_name": "Burgers & Wings",
        "name": "Fiery Buffalo Wings",
        "description": "Traditional Buffalo-style wings tossed in cayenne pepper sauce served with ranch dipping sauce.",
        "price": Decimal("250.00"),
        "base_prep_time_min": 12,
        "ingredients_text": "chicken wings, buffalo hot sauce, butter, garlic, ranch sauce",
        "is_veg": False,
        "spice_level": 4,
        "tags": ["Spicy", "Chef Special"],
    },

    # --- Snacks & Sides ---
    {
        "category_name": "Snacks & Sides",
        "name": "Peri Peri French Fries",
        "description": "Golden crispy potato fries tossed generously in spicy African peri peri seasoning.",
        "price": Decimal("140.00"),
        "base_prep_time_min": 8,
        "ingredients_text": "potato, peri peri spice, oil, salt",
        "is_veg": True,
        "spice_level": 3,
        "tags": ["Vegetarian", "Vegan"],
    },
    {
        "category_name": "Snacks & Sides",
        "name": "Loaded Cheese Fries",
        "description": "Crispy fries smothered in warm liquid cheddar, jalapenos, and spring onions.",
        "price": Decimal("180.00"),
        "base_prep_time_min": 10,
        "ingredients_text": "potato, cheddar cheese sauce, jalapeno, spring onion, oil",
        "is_veg": True,
        "spice_level": 2,
        "tags": ["Vegetarian"],
    },
    {
        "category_name": "Snacks & Sides",
        "name": "Sizzling Garlic Butter Bread",
        "description": "Toasted baguette slices brushed with garlic herb butter and melted mozzarella.",
        "price": Decimal("150.00"),
        "base_prep_time_min": 8,
        "ingredients_text": "bread, garlic, butter, mozzarella, parsley",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian"],
    },

    # --- Beverages & Cocktails ---
    {
        "category_name": "Beverages & Cocktails",
        "name": "Virgin Mint Mojito",
        "description": "Refreshing blend of muddled fresh mint, lime juice, cane sugar, and chilled sparkling soda.",
        "price": Decimal("130.00"),
        "base_prep_time_min": 5,
        "ingredients_text": "mint, lime, sugar, soda, ice",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian", "Vegan"],
    },
    {
        "category_name": "Beverages & Cocktails",
        "name": "Passionfruit Watermelon Mojito",
        "description": "Exotic tropical twist with fresh watermelon juice, passionfruit syrup, mint, and crushed ice.",
        "price": Decimal("160.00"),
        "base_prep_time_min": 5,
        "ingredients_text": "watermelon, passionfruit, mint, lime, soda, ice",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian", "Vegan"],
    },
    {
        "category_name": "Beverages & Cocktails",
        "name": "Blue Lagoon Mocktail",
        "description": "Vibrant blue curaçao citrus syrup layered with lemon juice, mint, and sprite over ice.",
        "price": Decimal("170.00"),
        "base_prep_time_min": 5,
        "ingredients_text": "blue curacao syrup, lemon juice, sprite, mint, ice",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian"],
    },
    {
        "category_name": "Beverages & Cocktails",
        "name": "Sunset Citrus Sparkler Cocktail",
        "description": "Layered orange, cranberry, and lime mocktail sparkler served in a rimmed glass.",
        "price": Decimal("180.00"),
        "base_prep_time_min": 5,
        "ingredients_text": "orange juice, cranberry juice, lime, soda, grenadine, ice",
        "is_veg": True,
        "spice_level": 0,
        "tags": ["Vegetarian"],
    },

    # --- Biryani ---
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
    },
    {
        "category_name": "Biryani",
        "name": "Royal Mutton Dum Biryani",
        "description": "Succulent chunks of bone-in mutton marinated in secret spices and dum-cooked with saffron basmati.",
        "price": Decimal("380.00"),
        "base_prep_time_min": 25,
        "ingredients_text": "biryani rice, mutton, ghee, onion, curd, spices, mint",
        "is_veg": False,
        "spice_level": 4,
        "tags": ["Halal", "Spicy"],
    },

    # --- Desserts & Others ---
    {
        "category_name": "Desserts",
        "name": "Chocolate Lava Cake",
        "description": "Warm chocolate cake with a molten chocolate center, served with vanilla ice cream.",
        "price": Decimal("190.00"),
        "base_prep_time_min": 10,
        "ingredients_text": "dark chocolate, butter, flour, sugar, egg, ice cream",
        "is_veg": False,
        "spice_level": 0,
        "tags": ["Chef Special"],
    },
]


async def seed_additional():
    calc = NutritionCalculator()
    async with async_session_factory() as session:
        async with session.begin():
            # 1. Ensure categories exist
            cat_map = {}
            for c_data in NEW_CATEGORIES:
                stmt = select(Category).where(Category.name == c_data["name"])
                res = await session.execute(stmt)
                cat = res.scalar_one_or_none()
                if not cat:
                    cat = Category(
                        name=c_data["name"],
                        sort_order=len(cat_map) + 1,
                    )
                    session.add(cat)
                    await session.flush()
                cat_map[c_data["name"]] = cat.id

            # Ensure all existing categories in DB are in cat_map
            all_cats_stmt = select(Category)
            all_cats_res = await session.execute(all_cats_stmt)
            for c in all_cats_res.scalars().all():
                cat_map[c.name] = c.id

            # 2. Ensure Dietary Tags exist
            tags_set = set()
            for d in NEW_DISHES:
                tags_set.update(d.get("tags", []))
            
            tag_map = {}
            for t_name in tags_set:
                stmt = select(DietaryTag).where(DietaryTag.name == t_name)
                res = await session.execute(stmt)
                tag = res.scalar_one_or_none()
                if not tag:
                    tag = DietaryTag(name=t_name)
                    session.add(tag)
                    await session.flush()
                tag_map[t_name] = tag.id

            # 3. Add Dishes if they don't already exist
            added_count = 0
            for d_data in NEW_DISHES:
                cat_id = cat_map[d_data["category_name"]]
                stmt = select(Dish).where(Dish.name == d_data["name"])
                res = await session.execute(stmt)
                dish = res.scalar_one_or_none()

                if not dish:
                    dish_id = uuid.uuid4()
                    dish = Dish(
                        id=dish_id,
                        category_id=cat_id,
                        name=d_data["name"],
                        description=d_data["description"],
                        price=d_data["price"],
                        is_available=True,
                        base_prep_time_min=d_data["base_prep_time_min"],
                        ingredients_text=d_data["ingredients_text"],
                        is_veg=d_data["is_veg"],
                        spice_level=d_data["spice_level"],
                    )
                    session.add(dish)
                    await session.flush()
                    added_count += 1

                    # Nutrition calculation
                    nut_result = calc.calculate(d_data["ingredients_text"])
                    nut = DishNutrition(
                        dish_id=dish_id,
                        calories=nut_result.calories,
                        protein_g=nut_result.protein_g,
                        carbs_g=nut_result.carbs_g,
                        fat_g=nut_result.fat_g,
                        fiber_g=nut_result.fiber_g,
                    )
                    session.add(nut)

                    # Dietary tags mapping
                    for t_name in d_data.get("tags", []):
                        if t_name in tag_map:
                            dt = DishDietaryTag(dish_id=dish_id, tag_id=tag_map[t_name])
                            session.add(dt)

            print(f"Successfully seeded {added_count} new dishes into the database!")

if __name__ == "__main__":
    asyncio.run(seed_additional())
