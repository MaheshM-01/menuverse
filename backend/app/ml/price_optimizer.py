"""
Price Optimizer — XGBoost Price Elasticity Model.

Recommends optimal menu prices to maximize revenue.
Uses demand elasticity + competitor analysis + cost data.

Algorithm: XGBoost Regression for demand prediction at price points
Target: Revenue increase 8-15%
"""

import logging
from decimal import Decimal
from typing import Any

import numpy as np

logger = logging.getLogger(__name__)


class PriceOptimizer:
    """
    Menu price optimizer using elasticity analysis.
    
    For each dish, estimates how demand changes with price
    and finds the revenue-maximizing price point.
    """

    def __init__(self):
        self.model = None
        self._is_fitted = False

    def fit(self, training_data: list[dict]) -> dict:
        """
        Train price elasticity model.
        
        training_data: List of {price, quantity_sold, category, day_of_week, ...}
        """
        if len(training_data) < 50:
            self._is_fitted = False
            return {"status": "insufficient_data"}

        try:
            from sklearn.ensemble import GradientBoostingRegressor

            features = []
            targets = []
            for d in training_data:
                features.append([
                    float(d.get("price", 0)),
                    float(d.get("food_cost", 0)),
                    float(d.get("competitor_avg_price", 0)),
                    int(d.get("day_of_week", 0)),
                    int(d.get("is_veg", 0)),
                    float(d.get("rating_avg", 3.0)),
                ])
                targets.append(float(d.get("quantity_sold", 0)))

            X = np.array(features)
            y = np.array(targets)

            self.model = GradientBoostingRegressor(
                n_estimators=100, max_depth=5, learning_rate=0.1, random_state=42
            )
            self.model.fit(X, y)
            self._is_fitted = True
            return {"status": "trained", "samples": len(training_data)}
        except ImportError:
            self._is_fitted = False
            return {"status": "sklearn_unavailable"}

    def optimize(self, dish_data: dict) -> dict:
        """
        Find optimal price for a dish.
        
        Tests price points from -20% to +30% of current price
        and returns the revenue-maximizing option.
        """
        current_price = float(dish_data.get("current_price", 200))
        food_cost = float(dish_data.get("food_cost", 60))
        avg_daily_sales = float(dish_data.get("avg_daily_sales", 10))
        competitor_price = float(dish_data.get("competitor_avg_price", current_price * 1.1))

        # Test price points
        test_prices = [current_price * m for m in np.arange(0.8, 1.31, 0.05)]
        best_price = current_price
        best_revenue = current_price * avg_daily_sales
        best_profit = (current_price - food_cost) * avg_daily_sales

        price_analysis = []
        for price in test_prices:
            # Estimate demand at this price (elasticity model)
            if self._is_fitted and self.model:
                features = np.array([[
                    price,
                    food_cost,
                    competitor_price,
                    3,  # Mid-week
                    dish_data.get("is_veg", 0),
                    dish_data.get("rating_avg", 3.5),
                ]])
                predicted_demand = max(0, self.model.predict(features)[0])
            else:
                # Rule-based elasticity: -1.2 elasticity
                pct_change = (price - current_price) / current_price
                demand_change = -1.2 * pct_change  # 10% price up → 12% demand down
                predicted_demand = max(0, avg_daily_sales * (1 + demand_change))

            revenue = price * predicted_demand
            profit = (price - food_cost) * predicted_demand
            margin_pct = ((price - food_cost) / price * 100) if price > 0 else 0

            price_analysis.append({
                "price": round(price, 0),
                "predicted_demand": round(predicted_demand, 1),
                "daily_revenue": round(revenue, 0),
                "daily_profit": round(profit, 0),
                "margin_pct": round(margin_pct, 1),
            })

            if revenue > best_revenue:
                best_revenue = revenue
                best_price = price
                best_profit = profit

        # Calculate change from current
        price_change_pct = ((best_price - current_price) / current_price * 100)
        revenue_change_pct = ((best_revenue - current_price * avg_daily_sales) / (current_price * avg_daily_sales) * 100)

        return {
            "dish_name": dish_data.get("name", "Unknown"),
            "current_price": round(current_price, 0),
            "recommended_price": round(best_price, 0),
            "price_change_pct": round(price_change_pct, 1),
            "estimated_revenue_change_pct": round(revenue_change_pct, 1),
            "food_cost": round(food_cost, 0),
            "optimal_margin_pct": round((best_price - food_cost) / best_price * 100, 1) if best_price > 0 else 0,
            "recommendation": self._get_recommendation(price_change_pct),
            "price_analysis": price_analysis,
        }

    def _get_recommendation(self, change_pct: float) -> str:
        if change_pct > 10:
            return "INCREASE: This dish is significantly underpriced"
        elif change_pct > 3:
            return "SLIGHT INCREASE: Small price bump won't impact demand"
        elif change_pct < -10:
            return "DECREASE: Overpriced — reducing price will boost volume"
        elif change_pct < -3:
            return "SLIGHT DECREASE: Minor reduction to stay competitive"
        return "KEEP: Current price is near optimal"

    def batch_optimize(self, dishes: list[dict]) -> list[dict]:
        """Optimize prices for all dishes, sorted by revenue opportunity."""
        results = [self.optimize(d) for d in dishes]
        results.sort(key=lambda x: abs(x["estimated_revenue_change_pct"]), reverse=True)
        return results
