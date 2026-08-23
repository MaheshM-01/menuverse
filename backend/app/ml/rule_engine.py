"""
Nutrition Rule Engine — zero-LLM ingredient-to-macro calculator.

Parses comma-separated ingredient text, fuzzy-matches against a local
dictionary of common South Indian restaurant ingredients, and sums macros.
"""

import re
import logging
from dataclasses import dataclass

logger = logging.getLogger(__name__)


@dataclass
class NutritionResult:
    protein_g: float = 0.0
    carbs_g: float = 0.0
    fat_g: float = 0.0
    calories: int = 0
    fiber_g: float = 0.0


# Per-serving nutrition data (approximate values per standard restaurant portion)
NUTRITION_DB: dict[str, dict] = {
    # Proteins
    "chicken": {"protein": 27, "carbs": 0, "fat": 3.5, "cal": 165, "fiber": 0},
    "chicken breast": {"protein": 31, "carbs": 0, "fat": 3.6, "cal": 165, "fiber": 0},
    "chicken thigh": {"protein": 26, "carbs": 0, "fat": 10, "cal": 209, "fiber": 0},
    "mutton": {"protein": 25, "carbs": 0, "fat": 15, "cal": 250, "fiber": 0},
    "lamb": {"protein": 25, "carbs": 0, "fat": 15, "cal": 250, "fiber": 0},
    "fish": {"protein": 22, "carbs": 0, "fat": 5, "cal": 130, "fiber": 0},
    "prawns": {"protein": 24, "carbs": 0, "fat": 1, "cal": 100, "fiber": 0},
    "shrimp": {"protein": 24, "carbs": 0, "fat": 1, "cal": 100, "fiber": 0},
    "egg": {"protein": 6, "carbs": 0.5, "fat": 5, "cal": 72, "fiber": 0},
    "paneer": {"protein": 18, "carbs": 2, "fat": 20, "cal": 265, "fiber": 0},
    "tofu": {"protein": 8, "carbs": 2, "fat": 4, "cal": 76, "fiber": 0},
    "dal": {"protein": 9, "carbs": 20, "fat": 1, "cal": 120, "fiber": 8},
    "lentils": {"protein": 9, "carbs": 20, "fat": 1, "cal": 120, "fiber": 8},
    "rajma": {"protein": 8, "carbs": 22, "fat": 0.5, "cal": 127, "fiber": 7},
    "chole": {"protein": 8, "carbs": 27, "fat": 2.5, "cal": 164, "fiber": 7},
    "chickpeas": {"protein": 8, "carbs": 27, "fat": 2.5, "cal": 164, "fiber": 7},
    # Carbs / Grains
    "rice": {"protein": 4, "carbs": 45, "fat": 0.4, "cal": 205, "fiber": 0.5},
    "basmati rice": {"protein": 4, "carbs": 45, "fat": 0.4, "cal": 205, "fiber": 0.5},
    "jasmine rice": {"protein": 4, "carbs": 45, "fat": 0.4, "cal": 205, "fiber": 0.5},
    "biryani rice": {"protein": 5, "carbs": 50, "fat": 5, "cal": 260, "fiber": 1},
    "naan": {"protein": 8, "carbs": 50, "fat": 4, "cal": 260, "fiber": 2},
    "roti": {"protein": 4, "carbs": 20, "fat": 1, "cal": 104, "fiber": 3},
    "chapati": {"protein": 4, "carbs": 20, "fat": 1, "cal": 104, "fiber": 3},
    "paratha": {"protein": 5, "carbs": 30, "fat": 10, "cal": 230, "fiber": 2},
    "dosa": {"protein": 4, "carbs": 28, "fat": 3, "cal": 155, "fiber": 1},
    "idli": {"protein": 2, "carbs": 12, "fat": 0.5, "cal": 58, "fiber": 1},
    "puri": {"protein": 3, "carbs": 18, "fat": 8, "cal": 150, "fiber": 1},
    "uttapam": {"protein": 5, "carbs": 30, "fat": 4, "cal": 175, "fiber": 2},
    "pasta": {"protein": 7, "carbs": 43, "fat": 1, "cal": 200, "fiber": 2},
    "bread": {"protein": 3, "carbs": 13, "fat": 1, "cal": 75, "fiber": 1},
    "burger bun": {"protein": 4, "carbs": 25, "fat": 2, "cal": 130, "fiber": 1},
    "fries": {"protein": 3, "carbs": 42, "fat": 15, "cal": 312, "fiber": 3},
    "potato": {"protein": 2, "carbs": 20, "fat": 0, "cal": 87, "fiber": 2},
    # Vegetables
    "onion": {"protein": 1, "carbs": 9, "fat": 0.1, "cal": 40, "fiber": 1.5},
    "tomato": {"protein": 1, "carbs": 4, "fat": 0.2, "cal": 18, "fiber": 1},
    "spinach": {"protein": 3, "carbs": 3, "fat": 0.4, "cal": 23, "fiber": 2},
    "broccoli": {"protein": 3, "carbs": 7, "fat": 0.4, "cal": 34, "fiber": 3},
    "capsicum": {"protein": 1, "carbs": 5, "fat": 0.2, "cal": 20, "fiber": 1.5},
    "mushroom": {"protein": 3, "carbs": 3, "fat": 0.3, "cal": 22, "fiber": 1},
    "corn": {"protein": 3, "carbs": 19, "fat": 1.5, "cal": 96, "fiber": 2},
    "carrot": {"protein": 1, "carbs": 10, "fat": 0.2, "cal": 41, "fiber": 3},
    "peas": {"protein": 5, "carbs": 14, "fat": 0.4, "cal": 81, "fiber": 5},
    "beans": {"protein": 2, "carbs": 7, "fat": 0.1, "cal": 31, "fiber": 3},
    "cauliflower": {"protein": 2, "carbs": 5, "fat": 0.3, "cal": 25, "fiber": 2},
    "cabbage": {"protein": 1, "carbs": 6, "fat": 0.1, "cal": 25, "fiber": 2},
    "eggplant": {"protein": 1, "carbs": 6, "fat": 0.2, "cal": 25, "fiber": 3},
    "okra": {"protein": 2, "carbs": 7, "fat": 0.1, "cal": 33, "fiber": 3},
    # Dairy & Fats
    "butter": {"protein": 0, "carbs": 0, "fat": 12, "cal": 102, "fiber": 0},
    "ghee": {"protein": 0, "carbs": 0, "fat": 15, "cal": 130, "fiber": 0},
    "cream": {"protein": 1, "carbs": 1, "fat": 10, "cal": 100, "fiber": 0},
    "cheese": {"protein": 7, "carbs": 1, "fat": 9, "cal": 113, "fiber": 0},
    "curd": {"protein": 4, "carbs": 5, "fat": 3, "cal": 60, "fiber": 0},
    "yogurt": {"protein": 4, "carbs": 5, "fat": 3, "cal": 60, "fiber": 0},
    "raita": {"protein": 3, "carbs": 5, "fat": 2, "cal": 50, "fiber": 0},
    "milk": {"protein": 3, "carbs": 5, "fat": 3, "cal": 60, "fiber": 0},
    "coconut milk": {"protein": 2, "carbs": 3, "fat": 24, "cal": 230, "fiber": 0},
    "oil": {"protein": 0, "carbs": 0, "fat": 14, "cal": 120, "fiber": 0},
    # Sauces & Condiments
    "gravy": {"protein": 2, "carbs": 8, "fat": 5, "cal": 80, "fiber": 1},
    "curry": {"protein": 3, "carbs": 10, "fat": 6, "cal": 100, "fiber": 2},
    "chutney": {"protein": 1, "carbs": 8, "fat": 1, "cal": 40, "fiber": 1},
    "sambar": {"protein": 4, "carbs": 12, "fat": 2, "cal": 80, "fiber": 3},
    "rasam": {"protein": 1, "carbs": 5, "fat": 0.5, "cal": 30, "fiber": 1},
    "pickle": {"protein": 0, "carbs": 2, "fat": 3, "cal": 35, "fiber": 0},
    "ketchup": {"protein": 0, "carbs": 7, "fat": 0, "cal": 25, "fiber": 0},
    "mayo": {"protein": 0, "carbs": 0, "fat": 10, "cal": 94, "fiber": 0},
    # Desserts & Sweets
    "gulab jamun": {"protein": 3, "carbs": 35, "fat": 8, "cal": 220, "fiber": 0},
    "ice cream": {"protein": 4, "carbs": 24, "fat": 11, "cal": 207, "fiber": 0},
    "jalebi": {"protein": 1, "carbs": 40, "fat": 10, "cal": 250, "fiber": 0},
    "halwa": {"protein": 3, "carbs": 30, "fat": 12, "cal": 240, "fiber": 1},
    "payasam": {"protein": 4, "carbs": 25, "fat": 6, "cal": 170, "fiber": 0},
    "sugar": {"protein": 0, "carbs": 13, "fat": 0, "cal": 50, "fiber": 0},
    "honey": {"protein": 0, "carbs": 17, "fat": 0, "cal": 64, "fiber": 0},
    # Beverages
    "tea": {"protein": 0, "carbs": 0, "fat": 0, "cal": 2, "fiber": 0},
    "coffee": {"protein": 0, "carbs": 0, "fat": 0, "cal": 5, "fiber": 0},
    "lassi": {"protein": 4, "carbs": 15, "fat": 3, "cal": 100, "fiber": 0},
    "buttermilk": {"protein": 3, "carbs": 5, "fat": 1, "cal": 40, "fiber": 0},
    "juice": {"protein": 0, "carbs": 14, "fat": 0, "cal": 56, "fiber": 0},
    "cola": {"protein": 0, "carbs": 11, "fat": 0, "cal": 42, "fiber": 0},
    "soda": {"protein": 0, "carbs": 11, "fat": 0, "cal": 42, "fiber": 0},
    # Spices & Garnish (small amounts)
    "ginger": {"protein": 0, "carbs": 2, "fat": 0, "cal": 8, "fiber": 0},
    "garlic": {"protein": 0, "carbs": 1, "fat": 0, "cal": 5, "fiber": 0},
    "coriander": {"protein": 0, "carbs": 1, "fat": 0, "cal": 3, "fiber": 0},
    "mint": {"protein": 0, "carbs": 1, "fat": 0, "cal": 3, "fiber": 0},
    "cumin": {"protein": 0, "carbs": 1, "fat": 0, "cal": 8, "fiber": 0},
    "turmeric": {"protein": 0, "carbs": 1, "fat": 0, "cal": 8, "fiber": 0},
    "chili": {"protein": 0, "carbs": 1, "fat": 0, "cal": 6, "fiber": 0},
    "salt": {"protein": 0, "carbs": 0, "fat": 0, "cal": 0, "fiber": 0},
    "pepper": {"protein": 0, "carbs": 1, "fat": 0, "cal": 5, "fiber": 0},
    "lemon": {"protein": 0, "carbs": 3, "fat": 0, "cal": 12, "fiber": 0},
    # Nuts
    "cashew": {"protein": 5, "carbs": 9, "fat": 12, "cal": 157, "fiber": 1},
    "almond": {"protein": 6, "carbs": 6, "fat": 14, "cal": 164, "fiber": 3},
    "peanut": {"protein": 7, "carbs": 5, "fat": 14, "cal": 161, "fiber": 2},
}


def _normalize(text: str) -> str:
    """Lowercase, strip, remove extra spaces."""
    return re.sub(r"\s+", " ", text.strip().lower())


class NutritionCalculator:
    """Calculate macros from ingredient text using a local dictionary."""

    def __init__(self):
        self.db = NUTRITION_DB

    def calculate(self, ingredients_text: str) -> NutritionResult:
        """
        Parse comma-separated ingredients and sum macros.

        Example: "chicken breast, jasmine rice, broccoli"
        Returns: NutritionResult(protein_g=38, carbs_g=52, fat_g=4.4, calories=404)
        """
        if not ingredients_text:
            return NutritionResult()

        result = NutritionResult()
        tokens = [_normalize(t) for t in ingredients_text.split(",") if t.strip()]

        for token in tokens:
            matched = False
            # Try exact match first
            if token in self.db:
                data = self.db[token]
                matched = True
            else:
                # Fuzzy: check if any key is a substring of the token or vice versa
                for key, data in self.db.items():
                    if key in token or token in key:
                        matched = True
                        break

            if matched:
                result.protein_g += data["protein"]
                result.carbs_g += data["carbs"]
                result.fat_g += data["fat"]
                result.calories += data["cal"]
                result.fiber_g += data["fiber"]
            else:
                logger.debug("Ingredient not found in DB: '%s'", token)

        # Round to 1 decimal
        result.protein_g = round(result.protein_g, 1)
        result.carbs_g = round(result.carbs_g, 1)
        result.fat_g = round(result.fat_g, 1)
        result.fiber_g = round(result.fiber_g, 1)

        return result
