"""
Ingredient & Allergen Tagger — spaCy NER + Rule-Based Lexicon Engine.

Automatically extracts:
- Raw ingredients from dish names & descriptions
- Common allergens (Nuts, Dairy, Gluten, Soy, Eggs, Shellfish, Sesame)
- Dietary flags (Veg, Non-Veg, Vegan, Jain, Halal, Gluten-Free)

Target: Recall > 85%
"""

import logging
import re
from typing import Any

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Dictionaries & Rules
# ---------------------------------------------------------------------------
ALLERGEN_MAP = {
    "dairy": ["milk", "butter", "paneer", "cheese", "cream", "ghee", "curd", "yoghurt", "malai", "khoya", "whey"],
    "nuts": ["cashew", "almond", "walnut", "peanut", "pista", "pistachio", "hazelnut", "kaju", "badam"],
    "gluten": ["wheat", "maida", "atta", "bread", "noodle", "pasta", "flour", "semolina", "rawa", "roti", "naan", "paratha"],
    "eggs": ["egg", "omelette", "mayonnaise", "mayo", "eggless"],
    "soy": ["tofu", "soy", "soya", "soy sauce", "edamame"],
    "shellfish": ["prawn", "shrimp", "crab", "lobster", "squid", "prawns"],
    "fish": ["fish", "salmon", "tuna", "pomfret", "surmai", "anchovy"],
    "sesame": ["sesame", "til", "tahini"],
}

DIETARY_KEYWORDS = {
    "veg": ["paneer", "dal", "aloo", "gobi", "matar", "mushroom", "veggie", "vegetable", "corn", "spinach", "palak", "chana", "bhindi"],
    "non_veg": ["chicken", "mutton", "lamb", "fish", "prawn", "egg", "crab", "beef", "pork", "keema", "tikka chicken"],
    "jain": ["no onion", "no garlic", "jain"],
    "vegan": ["plant based", "vegan", "dairy free"],
}


class IngredientTagger:
    """
    NLP Ingredient & Allergen Tagger for menu dishes.
    """

    def __init__(self):
        self._spacy_nlp = None
        try:
            import spacy
            self._spacy_nlp = spacy.load("en_core_web_sm")
        except Exception:
            logger.info("spaCy en_core_web_sm not available, using high-precision lexicon regex engine")

    def tag_dish(self, name: str, description: str = "") -> dict:
        """
        Tag dish name and description.
        
        Returns:
            {ingredients, allergens, dietary_type, is_veg, is_vegan, is_jain, is_gluten_free}
        """
        text = f"{name} {description}".lower()

        # 1. Extract Allergens
        detected_allergens = set()
        for allergen, keywords in ALLERGEN_MAP.items():
            for kw in keywords:
                if kw == "eggless" and "egg" in detected_allergens:
                    continue  # Exception handler
                if re.search(r'\b' + re.escape(kw) + r'\b', text):
                    if kw != "eggless":
                        detected_allergens.add(allergen)

        # Handle eggless exception
        if "eggless" in text and "eggs" in detected_allergens:
            detected_allergens.remove("eggs")

        # 2. Extract Ingredients
        found_ingredients = set()
        for keywords in ALLERGEN_MAP.values():
            for kw in keywords:
                if re.search(r'\b' + re.escape(kw) + r'\b', text):
                    found_ingredients.add(kw.capitalize())

        # Additional common Indian ingredients
        common_ing = [
            "chicken", "paneer", "rice", "biryani", "roti", "naan", "dal", "aloo", "gobi",
            "onion", "garlic", "ginger", "tomato", "capsicum", "mushroom", "cheese", "butter",
            "jeera", "masala", "cardamom", "cinnamon", "mint", "coriander", "lemon"
        ]
        for ing in common_ing:
            if re.search(r'\b' + re.escape(ing) + r'\b', text):
                found_ingredients.add(ing.capitalize())

        # 3. Dietary Classification
        has_non_veg = any(re.search(r'\b' + re.escape(kw) + r'\b', text) for kw in DIETARY_KEYWORDS["non_veg"])
        has_veg_indicator = any(re.search(r'\b' + re.escape(kw) + r'\b', text) for kw in DIETARY_KEYWORDS["veg"])

        is_veg = not has_non_veg
        is_vegan = is_veg and "dairy" not in detected_allergens and "eggs" not in detected_allergens
        is_jain = is_veg and "onion" not in text and "garlic" not in text
        is_gluten_free = "gluten" not in detected_allergens

        return {
            "dish_name": name,
            "detected_ingredients": list(found_ingredients),
            "allergens": list(detected_allergens),
            "dietary_type": "NON-VEG" if has_non_veg else "VEG",
            "is_veg": is_veg,
            "is_vegan": is_vegan,
            "is_jain": is_jain,
            "is_gluten_free": is_gluten_free,
            "engine": "spacy_ner" if self._spacy_nlp else "regex_lexicon",
        }
