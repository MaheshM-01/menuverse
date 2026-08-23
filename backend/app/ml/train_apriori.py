"""
Train Apriori Association Rules Model — Market Basket Analysis for Dish Recommendations.

Generates realistic order transaction histories, runs Apriori algorithm via mlxtend,
and exports top association rules to app/ml/models/rules.json.

Run: uv run python -m app.ml.train_apriori
"""

import asyncio
import json
import os
import random
from collections import defaultdict

import pandas as pd
from mlxtend.frequent_patterns import apriori, association_rules
from mlxtend.preprocessing import TransactionEncoder
from sqlalchemy import select

from app.db.session import async_session_factory
from app.db.models import Dish


async def fetch_dishes():
    """Fetch dishes dictionary {name: str(uuid)}."""
    async with async_session_factory() as session:
        result = await session.execute(select(Dish.id, Dish.name))
        dishes = {name: str(did) for did, name in result.all()}
        return dishes


def generate_synthetic_baskets(dish_map: dict[str, str], num_orders: int = 5000) -> list[list[str]]:
    """
    Generate realistic multi-item restaurant transactions with strong culinary affinities:
      - Biryani lovers: Hyderabadi Chicken Dum Biryani + Chicken 65 + Punjabi Sweet Lassi
      - Mutton Biryani + Sweet Lassi + Gulab Jamun
      - Paneer Biryani + Crispy Pepper Sweet Corn + Mint Lime Soda
      - Butter Chicken Masala + Garlic Butter Naan + Sweet Lassi
      - Paneer Butter Masala + Butter Naan + Gulab Jamun
      - Dal Makhani + Tandoori Roti + South Indian Filter Coffee
      - Chettinad Chicken Curry + Malabar Kerala Parotta + Fresh Mint Lime Soda
      - Starters + Drinks: Gobi Manchurian + Fresh Mint Lime Soda
    """
    patterns = [
        (["Hyderabadi Chicken Dum Biryani", "Chicken 65", "Punjabi Sweet Lassi"], 0.25),
        (["Hyderabadi Chicken Dum Biryani", "Chicken 65"], 0.15),
        (["Royal Mutton Dum Biryani", "Punjabi Sweet Lassi", "Gulab Jamun (2 pcs)"], 0.12),
        (["Special Paneer Biryani", "Crispy Pepper Sweet Corn", "Fresh Mint Lime Soda"], 0.10),
        (["Butter Chicken Masala", "Garlic Butter Naan", "Punjabi Sweet Lassi"], 0.20),
        (["Butter Chicken Masala", "Garlic Butter Naan", "Gulab Jamun (2 pcs)"], 0.12),
        (["Paneer Butter Masala", "Butter Naan", "Gulab Jamun (2 pcs)"], 0.18),
        (["Paneer Butter Masala", "Garlic Butter Naan", "Fresh Mint Lime Soda"], 0.14),
        (["Dal Makhani", "Tandoori Roti", "South Indian Filter Coffee"], 0.12),
        (["Chettinad Chicken Curry", "Malabar Kerala Parotta", "Fresh Mint Lime Soda"], 0.16),
        (["Paneer Tikka", "Fresh Mint Lime Soda"], 0.10),
        (["Gobi Manchurian", "Fresh Mint Lime Soda"], 0.08),
        (["Vanilla Ice Cream with Hot Fudge", "Carrot Halwa"], 0.06),
        (["Biryani Feast Combo", "Vanilla Ice Cream with Hot Fudge"], 0.08),
    ]

    all_dish_names = list(dish_map.keys())
    baskets = []

    for _ in range(num_orders):
        basket = set()
        # Pick 1-2 core affinity patterns
        for pattern_dishes, prob in patterns:
            if random.random() < prob:
                for d in pattern_dishes:
                    if d in dish_map:
                        basket.add(dish_map[d])

        # Random extra item (noise / exploration)
        if random.random() < 0.15:
            extra = random.choice(all_dish_names)
            basket.add(dish_map[extra])

        if len(basket) >= 2:
            baskets.append(list(basket))

    print(f"[*] Generated {len(baskets)} valid multi-item transactions")
    return baskets


def train_association_rules(baskets: list[list[str]]):
    """Run Apriori & build rules dictionary."""
    te = TransactionEncoder()
    te_ary = te.fit(baskets).transform(baskets)
    df = pd.DataFrame(te_ary, columns=te.columns_)

    # 1. Frequent Itemsets
    frequent_itemsets = apriori(df, min_support=0.03, use_colnames=True)
    print(f"[*] Found {len(frequent_itemsets)} frequent itemsets (min_support=0.03)")

    if len(frequent_itemsets) == 0:
        print("[!] No frequent itemsets found. Lowering min_support to 0.01")
        frequent_itemsets = apriori(df, min_support=0.01, use_colnames=True)

    # 2. Association Rules
    rules = association_rules(frequent_itemsets, metric="lift", min_threshold=1.1)
    rules = rules.sort_values(by=["lift", "confidence"], ascending=False)
    print(f"[*] Extracted {len(rules)} association rules")

    # 3. Format into rules.json: { antecedent_dish_id: [consequent_dish_id, ...] }
    rules_map: dict[str, list[str]] = defaultdict(list)
    for _, row in rules.iterrows():
        antecedents = list(row["antecedents"])
        consequents = list(row["consequents"])

        if len(antecedents) == 1 and len(consequents) == 1:
            ant = antecedents[0]
            con = consequents[0]
            if con not in rules_map[ant]:
                rules_map[ant].append(con)

    output_path = os.path.join(os.path.dirname(__file__), "models", "rules.json")
    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(rules_map, f, indent=2)

    print(f"\n[OK] Saved {len(rules_map)} dish recommendation rules to {output_path}!")
    return rules_map


async def main():
    print("[*] Fetching dishes from PostgreSQL...")
    dish_map = await fetch_dishes()
    if not dish_map:
        print("[!] No dishes found in database. Run seed_menu.py first.")
        return

    print(f"[*] Found {len(dish_map)} menu dishes")
    baskets = generate_synthetic_baskets(dish_map, num_orders=6000)
    rules_map = train_association_rules(baskets)
    print("\nSample Recommendation Rules:")
    rev_map = {v: k for k, v in dish_map.items()}
    for ant, recs in list(rules_map.items())[:5]:
        ant_name = rev_map.get(ant, ant)
        rec_names = [rev_map.get(r, r) for r in recs[:3]]
        print(f"  - [{ant_name}] -> Recommends: {rec_names}")


if __name__ == "__main__":
    asyncio.run(main())
