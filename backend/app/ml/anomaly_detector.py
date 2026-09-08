"""
Anomaly Detector — Isolation Forest for Sales/Revenue Anomalies.

Detects unusual patterns in real-time:
- Sudden revenue spike/drop
- Unusually high void/cancel rates
- Suspicious refund patterns
- Inventory discrepancies

Algorithm: Isolation Forest (unsupervised)
Target: F1 > 0.85
"""

import logging
from datetime import datetime
from typing import Any

import numpy as np

logger = logging.getLogger(__name__)


class AnomalyDetector:
    """
    Isolation Forest anomaly detector for restaurant operations.
    
    Monitors multiple signals and flags unusual patterns
    that may indicate fraud, errors, or operational issues.
    """

    def __init__(self, contamination: float = 0.05):
        self.contamination = contamination
        self.model = None
        self._is_fitted = False
        self.feature_names = [
            "hourly_revenue", "order_count", "avg_order_value",
            "void_rate", "refund_rate", "discount_rate",
            "cash_ratio", "hour_of_day", "day_of_week",
        ]
        # Running statistics for z-score fallback
        self._stats: dict[str, dict] = {}

    def fit(self, training_data: list[dict]) -> dict:
        """Train the Isolation Forest on historical data."""
        if len(training_data) < 100:
            # Build statistics for z-score fallback
            for f in self.feature_names:
                values = [d.get(f, 0) for d in training_data]
                if values:
                    self._stats[f] = {
                        "mean": float(np.mean(values)),
                        "std": float(np.std(values)) or 1.0,
                    }
            self._is_fitted = False
            return {"status": "insufficient_data_using_zscore", "samples": len(training_data)}

        try:
            from sklearn.ensemble import IsolationForest

            X = np.array([[d.get(f, 0) for f in self.feature_names] for d in training_data])

            self.model = IsolationForest(
                contamination=self.contamination,
                n_estimators=200,
                max_samples="auto",
                random_state=42,
                n_jobs=-1,
            )
            self.model.fit(X)
            self._is_fitted = True

            # Also build stats for explanations
            for i, f in enumerate(self.feature_names):
                self._stats[f] = {
                    "mean": float(np.mean(X[:, i])),
                    "std": float(np.std(X[:, i])) or 1.0,
                }

            return {"status": "trained", "samples": len(training_data)}
        except ImportError:
            self._is_fitted = False
            return {"status": "sklearn_unavailable"}

    def detect(self, data_point: dict) -> dict:
        """
        Check if a data point is anomalous.
        
        Returns:
            {is_anomaly, anomaly_score, severity, anomalous_features, alert_message}
        """
        if self._is_fitted and self.model:
            return self._detect_ml(data_point)
        return self._detect_zscore(data_point)

    def _detect_ml(self, data: dict) -> dict:
        """Isolation Forest detection."""
        features = np.array([[data.get(f, 0) for f in self.feature_names]])

        prediction = self.model.predict(features)[0]  # 1=normal, -1=anomaly
        score = self.model.score_samples(features)[0]  # Lower = more anomalous

        is_anomaly = prediction == -1
        severity = self._get_severity(score)
        anomalous = self._find_anomalous_features(data)
        alert = self._generate_alert(data, anomalous, severity) if is_anomaly else ""

        return {
            "is_anomaly": is_anomaly,
            "anomaly_score": round(float(score), 4),
            "severity": severity,
            "anomalous_features": anomalous,
            "alert_message": alert,
            "timestamp": datetime.utcnow().isoformat(),
        }

    def _detect_zscore(self, data: dict) -> dict:
        """Z-score based fallback detection."""
        if not self._stats:
            return {
                "is_anomaly": False,
                "anomaly_score": 0.0,
                "severity": "NONE",
                "anomalous_features": [],
                "alert_message": "",
            }

        z_scores = {}
        for f in self.feature_names:
            if f in self._stats:
                value = data.get(f, 0)
                mean = self._stats[f]["mean"]
                std = self._stats[f]["std"]
                z = abs(value - mean) / std if std > 0 else 0
                z_scores[f] = round(z, 2)

        max_z = max(z_scores.values()) if z_scores else 0
        is_anomaly = max_z > 2.5  # > 2.5 standard deviations

        anomalous = [
            {"feature": f, "z_score": z, "value": data.get(f, 0), "expected": round(self._stats.get(f, {}).get("mean", 0), 2)}
            for f, z in z_scores.items() if z > 2.0
        ]
        anomalous.sort(key=lambda x: x["z_score"], reverse=True)

        severity = "CRITICAL" if max_z > 4 else "HIGH" if max_z > 3 else "MEDIUM" if max_z > 2.5 else "LOW"
        alert = self._generate_alert(data, anomalous, severity) if is_anomaly else ""

        return {
            "is_anomaly": is_anomaly,
            "anomaly_score": round(-max_z / 5, 4),  # Normalize to match IF scale
            "severity": severity,
            "anomalous_features": anomalous,
            "alert_message": alert,
        }

    def _get_severity(self, score: float) -> str:
        if score < -0.6:
            return "CRITICAL"
        elif score < -0.4:
            return "HIGH"
        elif score < -0.2:
            return "MEDIUM"
        return "LOW"

    def _find_anomalous_features(self, data: dict) -> list[dict]:
        """Find which features are most unusual."""
        anomalous = []
        for f in self.feature_names:
            if f in self._stats:
                value = data.get(f, 0)
                mean = self._stats[f]["mean"]
                std = self._stats[f]["std"]
                z = abs(value - mean) / std if std > 0 else 0
                if z > 2.0:
                    anomalous.append({
                        "feature": f,
                        "value": round(value, 2),
                        "expected": round(mean, 2),
                        "z_score": round(z, 2),
                    })
        anomalous.sort(key=lambda x: x["z_score"], reverse=True)
        return anomalous[:5]

    def _generate_alert(self, data: dict, anomalous: list, severity: str) -> str:
        """Generate human-readable alert message."""
        if not anomalous:
            return f"⚠️ {severity} anomaly detected — review operations"

        top = anomalous[0]
        feature = top.get("feature", "unknown")
        value = top.get("value", 0)
        expected = top.get("expected", 0)

        alerts = {
            "hourly_revenue": f"💰 Revenue anomaly: ₹{value:,.0f}/hr (expected ₹{expected:,.0f}/hr)",
            "void_rate": f"🚨 High void rate: {value:.1%} (expected {expected:.1%})",
            "refund_rate": f"⚠️ Unusual refund rate: {value:.1%} (expected {expected:.1%})",
            "discount_rate": f"🏷️ High discount rate: {value:.1%} (expected {expected:.1%})",
            "cash_ratio": f"💵 Unusual cash ratio: {value:.1%} (expected {expected:.1%})",
            "order_count": f"📊 Order count anomaly: {value:.0f} (expected {expected:.0f})",
        }
        return alerts.get(feature, f"⚠️ {severity}: {feature} = {value} (expected {expected})")
