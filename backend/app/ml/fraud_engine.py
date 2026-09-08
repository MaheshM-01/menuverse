"""
In-Process Rule-Based Fraud Engine — Table Velocity & Anomaly Risk Scoring.

Scores transaction risk based on amount Z-score, table velocity (3+ payments in 5 min),
staff cash spikes, and odd hours without external ML latency.
"""

import logging
from datetime import datetime
from decimal import Decimal
from typing import Any

from app.core.dependencies import get_redis

logger = logging.getLogger(__name__)


class FraudEngine:
    """In-process rule-based fraud detection engine."""

    async def score_transaction(
        self,
        payment_amount: Decimal,
        table_id: int,
        staff_id: str,
        payment_method: str,
        avg_order_amount: float = 500.0,
        std_order_amount: float = 200.0,
    ) -> dict[str, Any]:
        """
        Evaluate payment transaction against 4 fraud rules.
        Returns risk_score (0.0 to 1.0), flagged boolean, and list of triggered flags.
        """
        risk_score = 0.0
        flags = []

        # Rule 1: Amount Z-Score
        if std_order_amount > 0:
            z_score = abs(float(payment_amount) - avg_order_amount) / std_order_amount
            if z_score > 3.0:
                risk_score += 0.3
                flags.append(f"High order amount Z-score: {z_score:.1f}")

        # Rule 2: Table Velocity (3+ payments on same table within 5 minutes)
        redis_client = await get_redis()
        if redis_client and table_id:
            table_key = f"fraud:velocity:table:{table_id}"
            try:
                count = await redis_client.incr(table_key)
                if count == 1:
                    await redis_client.expire(table_key, 300)  # 5 min window
                if count >= 3:
                    risk_score += 0.25
                    flags.append(f"Table velocity spike: {count} payments on table {table_id} in 5min")
            except Exception as e:
                logger.error(f"Redis table velocity check error: {e}")

        # Rule 3: Odd hours (Midnight to 6 AM)
        hour = datetime.now().hour
        if 0 <= hour < 6:
            risk_score += 0.2
            flags.append(f"Odd hour transaction at {hour:02d}:00")

        # Rule 4: Staff Cash Spike (5+ cash verifications by same staff in 1 hour)
        if payment_method == "CASH" and staff_id and redis_client:
            cash_key = f"fraud:cash:staff:{staff_id}"
            try:
                cash_count = await redis_client.incr(cash_key)
                if cash_count == 1:
                    await redis_client.expire(cash_key, 3600)  # 1 hour window
                if cash_count >= 5:
                    risk_score += 0.25
                    flags.append(f"Staff cash spike: {cash_count} cash payments verified by {staff_id} in 1hr")
            except Exception as e:
                logger.error(f"Redis staff cash spike check error: {e}")

        final_risk = min(risk_score, 1.0)
        flagged = final_risk >= 0.7

        if flagged:
            logger.warning(f"Fraud flagged for table {table_id}, score={final_risk:.2f}: {flags}")

        return {
            "risk_score": round(final_risk, 2),
            "flagged": flagged,
            "flags": flags,
        }


fraud_engine = FraudEngine()
