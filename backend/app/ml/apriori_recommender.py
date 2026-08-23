"""
Apriori Recommender — reads rules.json for "Frequently Ordered Together" suggestions.
"""

import json
import os
import logging

logger = logging.getLogger(__name__)

RULES_PATH = os.path.join(os.path.dirname(__file__), "models", "rules.json")


class Recommender:
    """Association-rule based dish recommender."""

    def __init__(self):
        self.rules: dict[str, list[str]] = {}

    def load(self) -> None:
        """Load rules.json into memory."""
        if not os.path.exists(RULES_PATH):
            logger.warning("rules.json not found at %s — recommendations disabled", RULES_PATH)
            return
        with open(RULES_PATH, "r", encoding="utf-8") as f:
            self.rules = json.load(f)
        logger.info("Apriori rules loaded: %d dish entries", len(self.rules))

    def get_recommendations(self, dish_id: str, limit: int = 3) -> list[str]:
        """
        Return recommended dish IDs for a given dish.

        Args:
            dish_id: UUID string of the dish
            limit: Max number of recommendations

        Returns:
            List of recommended dish ID strings
        """
        return self.rules.get(dish_id, [])[:limit]

    def get_recommendations_for_cart(self, dish_ids: list[str], limit: int = 5) -> list[str]:
        """
        Return recommendations based on multiple cart items.
        Deduplicates and excludes items already in cart.
        """
        seen = set(dish_ids)
        recs = []
        for did in dish_ids:
            for rec in self.rules.get(did, []):
                if rec not in seen:
                    seen.add(rec)
                    recs.append(rec)
                    if len(recs) >= limit:
                        return recs
        return recs
