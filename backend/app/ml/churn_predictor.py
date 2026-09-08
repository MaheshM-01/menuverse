"""
Churn Predictor — Logistic Regression + Random Forest Ensemble.

Predicts which customers are likely to stop visiting.
Triggers retention actions: offers, WhatsApp messages, VIP upgrades.

Algorithm: Ensemble (LogReg + RF), averaged probabilities
Target: AUC > 0.82
"""

import logging
from decimal import Decimal
from typing import Any

import numpy as np

logger = logging.getLogger(__name__)


class ChurnPredictor:
    """
    Customer churn predictor using ensemble method.
    
    Features:
    - Days since last visit
    - Visit frequency (visits per month)
    - Average bill value
    - Total lifetime spend
    - Rating trend (improving/declining)
    - Order variety (unique dishes tried)
    """

    def __init__(self):
        self.model_lr = None
        self.model_rf = None
        self._is_fitted = False
        self.feature_names = [
            "days_since_last_visit", "visits_per_month", "avg_bill_value",
            "total_spend", "avg_rating", "rating_trend",
            "unique_dishes_tried", "months_as_customer",
        ]

    def fit(self, training_data: list[dict]) -> dict:
        """Train the ensemble churn model."""
        if len(training_data) < 50:
            self._is_fitted = False
            return {"status": "insufficient_data"}

        try:
            from sklearn.linear_model import LogisticRegression
            from sklearn.ensemble import RandomForestClassifier
            from sklearn.preprocessing import StandardScaler

            X = np.array([[d.get(f, 0) for f in self.feature_names] for d in training_data])
            y = np.array([d.get("churned", 0) for d in training_data])

            self._scaler = StandardScaler()
            X_scaled = self._scaler.fit_transform(X)

            self.model_lr = LogisticRegression(random_state=42, max_iter=500)
            self.model_lr.fit(X_scaled, y)

            self.model_rf = RandomForestClassifier(
                n_estimators=100, max_depth=6, random_state=42
            )
            self.model_rf.fit(X, y)  # RF doesn't need scaling

            self._is_fitted = True
            return {"status": "trained", "samples": len(training_data)}
        except ImportError:
            self._is_fitted = False
            return {"status": "sklearn_unavailable"}

    def predict(self, customer_data: dict) -> dict:
        """
        Predict churn probability for a customer.
        
        Returns:
            {churn_probability, risk_level, factors, recommended_action}
        """
        if self._is_fitted:
            return self._predict_ml(customer_data)
        return self._predict_rules(customer_data)

    def _predict_ml(self, data: dict) -> dict:
        """ML ensemble prediction."""
        features = np.array([[data.get(f, 0) for f in self.feature_names]])

        # Logistic Regression (scaled)
        features_scaled = self._scaler.transform(features)
        prob_lr = self.model_lr.predict_proba(features_scaled)[0][1]

        # Random Forest
        prob_rf = self.model_rf.predict_proba(features)[0][1]

        # Ensemble average
        prob = (prob_lr + prob_rf) / 2

        risk = "LOW" if prob < 0.3 else "MEDIUM" if prob < 0.6 else "HIGH"
        factors = self._get_risk_factors(data)
        action = self._get_retention_action(data, risk)

        return {
            "churn_probability": round(float(prob), 3),
            "risk_level": risk,
            "risk_factors": factors,
            "recommended_action": action,
            "model_agreement": round(1 - abs(prob_lr - prob_rf), 2),
        }

    def _predict_rules(self, data: dict) -> dict:
        """Rule-based churn prediction fallback."""
        score = 0.0
        factors = []

        # Days since last visit
        days = data.get("days_since_last_visit", 0)
        if days > 60:
            score += 0.4
            factors.append(f"No visit in {days} days")
        elif days > 30:
            score += 0.2
            factors.append(f"Last visit {days} days ago")

        # Visit frequency declining
        freq = data.get("visits_per_month", 0)
        if freq < 0.5:
            score += 0.2
            factors.append("Very low visit frequency")

        # Rating trend
        trend = data.get("rating_trend", 0)
        if trend < -0.5:
            score += 0.15
            factors.append("Declining satisfaction ratings")

        # Low variety (bored customer)
        variety = data.get("unique_dishes_tried", 0)
        if variety <= 2:
            score += 0.1
            factors.append("Low menu exploration")

        # Recent bad experience
        avg_rating = data.get("avg_rating", 3.0)
        if avg_rating < 2.5:
            score += 0.15
            factors.append(f"Low average rating: {avg_rating}")

        score = min(score, 1.0)
        risk = "LOW" if score < 0.3 else "MEDIUM" if score < 0.6 else "HIGH"
        action = self._get_retention_action(data, risk)

        return {
            "churn_probability": round(score, 3),
            "risk_level": risk,
            "risk_factors": factors if factors else ["No significant risk factors"],
            "recommended_action": action,
            "model_agreement": 1.0,
        }

    def _get_risk_factors(self, data: dict) -> list[str]:
        factors = []
        if data.get("days_since_last_visit", 0) > 30:
            factors.append(f"No visit in {data['days_since_last_visit']} days")
        if data.get("visits_per_month", 0) < 1:
            factors.append("Low visit frequency")
        if data.get("rating_trend", 0) < -0.3:
            factors.append("Declining satisfaction")
        return factors if factors else ["Moderate engagement patterns"]

    def _get_retention_action(self, data: dict, risk: str) -> str:
        vip = data.get("vip_status", "NEW")
        if risk == "HIGH":
            if vip in ("VIP", "CHAMPION"):
                return "URGENT: Personal call + exclusive 20% off + free dessert"
            return "Send WhatsApp: 'We miss you!' + 15% welcome-back offer"
        elif risk == "MEDIUM":
            return "Send targeted offer matching their favorite dish"
        return "Standard loyalty program engagement"

    def batch_predict(self, customers: list[dict]) -> list[dict]:
        """Predict churn for all customers, sorted by risk."""
        results = []
        for cust in customers:
            prediction = self.predict(cust)
            prediction["customer_name"] = cust.get("name", "Unknown")
            prediction["customer_id"] = cust.get("id", "")
            results.append(prediction)
        results.sort(key=lambda x: x["churn_probability"], reverse=True)
        return results
