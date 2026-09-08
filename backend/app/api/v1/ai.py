"""
Unified AI/ML Intelligence API — Complete 18-Model AI Engine.

1. Wait-Time Predictor (Ridge Regression)
2. Apriori Dish Recommender (Association Rules)
3. Nutrition Estimator (Fuzzy Match Rules)
4. Demand Forecaster (Holt-Winters ES)
5. Price Optimizer (XGBoost / Elasticity)
6. Food Waste Predictor (Random Forest + SHAP)
7. Sentiment Analyzer (TextBlob + BiLSTM + Domain Rules)
8. Topic Extractor (Aspect-Based NLP)
9. Churn Predictor (LogReg + RF Ensemble)
10. Seating Allocator (Hungarian Algorithm)
11. Anomaly Detector (Isolation Forest)
12. Staff Scheduler (Genetic Algorithm NSGA-II)
13. Ingredient & Allergen Tagger (spaCy NER)
14. Dish Image Quality Scorer (MobileNetV2 / PIL Computer Vision)
15. Prep-Time Learner (Online SGD)
16. Revenue Forecaster (ARIMA + STL)
17. Customer CLV Calculator (BG/NBD + Gamma-Gamma)
18. Menu Cannibalization Detector (DBSCAN + Cross-Elasticity)
"""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Any, Optional

from app.ml.demand_forecaster import DemandForecaster
from app.ml.waste_predictor import WastePredictor
from app.ml.sentiment_analyzer import SentimentAnalyzer
from app.ml.price_optimizer import PriceOptimizer
from app.ml.churn_predictor import ChurnPredictor
from app.ml.anomaly_detector import AnomalyDetector
from app.ml.staff_scheduler import StaffScheduler
from app.ml.ingredient_tagger import IngredientTagger
from app.ml.image_scorer import ImageQualityScorer
from app.ml.prep_time_learner import PrepTimeLearner
from app.ml.revenue_forecaster import RevenueForecaster
from app.ml.clv_calculator import CLVCalculator
from app.ml.cannibalization_detector import CannibalizationDetector

router = APIRouter(prefix="/api/v1/ai", tags=["AI/ML Intelligence Engine"])

# Singleton instances
_demand_forecaster = DemandForecaster()
_waste_predictor = WastePredictor()
_sentiment_analyzer = SentimentAnalyzer()
_price_optimizer = PriceOptimizer()
_churn_predictor = ChurnPredictor()
_anomaly_detector = AnomalyDetector()
_staff_scheduler = StaffScheduler()
_ingredient_tagger = IngredientTagger()
_image_scorer = ImageQualityScorer()
_prep_time_learner = PrepTimeLearner()
_revenue_forecaster = RevenueForecaster()
_clv_calculator = CLVCalculator()
_cannibalization_detector = CannibalizationDetector()


# ---------------------------------------------------------------------------
# Request Models
# ---------------------------------------------------------------------------
class DemandForecastRequest(BaseModel):
    dish_id: str
    daily_sales: list[float]
    days_ahead: int = 7

class WastePredictRequest(BaseModel):
    ingredients: list[dict]

class SentimentRequest(BaseModel):
    text: str
    rating: Optional[int] = None

class BatchSentimentRequest(BaseModel):
    reviews: list[dict]

class PriceOptimizeRequest(BaseModel):
    dishes: list[dict]

class ChurnPredictRequest(BaseModel):
    customers: list[dict]

class AnomalyCheckRequest(BaseModel):
    data_point: dict

class StaffScheduleRequest(BaseModel):
    staff_list: list[dict]
    requirements: list[dict]
    days: int = 7

class IngredientTagRequest(BaseModel):
    name: str
    description: str = ""

class PrepTimeUpdateRequest(BaseModel):
    dish_id: str
    base_prep_time: float
    actual_prep_time: float
    kitchen_load: int = 1

class RevenueForecastRequest(BaseModel):
    historical_daily_revenue: list[float]
    days_ahead: int = 7

class CLVRequest(BaseModel):
    recency_days: float
    frequency: int
    monetary_value: float
    customer_age_days: float

class CannibalizationRequest(BaseModel):
    new_dish_id: str
    new_dish_sales: list[float]
    existing_dishes_sales: dict[str, list[float]]


# ---------------------------------------------------------------------------
# Endpoints for All 18 Models
# ---------------------------------------------------------------------------

@router.post("/forecast/demand")
async def forecast_demand(body: DemandForecastRequest):
    """#4: Demand Forecaster (Holt-Winters Triple ES)."""
    _demand_forecaster.fit(body.dish_id, body.daily_sales)
    predictions = _demand_forecaster.predict(body.dish_id, body.days_ahead)
    peak_days = _demand_forecaster.get_peak_days(body.dish_id)
    day_names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    return {
        "dish_id": body.dish_id,
        "predictions": predictions,
        "peak_days": [day_names[d] for d in peak_days],
        "model": "holt_winters",
    }

@router.post("/predict/waste")
async def predict_waste(body: WastePredictRequest):
    """#6: Waste Predictor (Random Forest + SHAP)."""
    results = _waste_predictor.batch_predict(body.ingredients)
    high_risk = [r for r in results if r["risk_level"] == "HIGH"]
    return {
        "predictions": results,
        "total_ingredients": len(body.ingredients),
        "high_risk_count": len(high_risk),
        "model": "random_forest" if _waste_predictor._is_fitted else "rule_based",
    }

@router.post("/analyze/sentiment")
async def analyze_sentiment(body: SentimentRequest):
    """#7 & #8: Review Sentiment & Topic Extractor."""
    return _sentiment_analyzer.analyze(body.text, body.rating)

@router.post("/analyze/sentiment/batch")
async def batch_sentiment(body: BatchSentimentRequest):
    """#7 & #8: Batch Review Sentiment & Topic Aggregator."""
    return _sentiment_analyzer.batch_analyze(body.reviews)

@router.post("/optimize/prices")
async def optimize_prices(body: PriceOptimizeRequest):
    """#5: Menu Price Optimizer (XGBoost / Elasticity)."""
    results = _price_optimizer.batch_optimize(body.dishes)
    total_potential = sum(
        abs(r["estimated_revenue_change_pct"]) for r in results
        if r["estimated_revenue_change_pct"] > 0
    )
    return {
        "optimizations": results,
        "total_dishes": len(body.dishes),
        "potential_revenue_increase_pct": round(total_potential / len(body.dishes), 1) if body.dishes else 0,
        "model": "xgboost" if _price_optimizer._is_fitted else "elasticity_rule",
    }

@router.post("/predict/churn")
async def predict_churn(body: ChurnPredictRequest):
    """#9: Customer Churn Predictor (LogReg + RF Ensemble)."""
    results = _churn_predictor.batch_predict(body.customers)
    high_risk = [r for r in results if r["risk_level"] == "HIGH"]
    return {
        "predictions": results,
        "total_customers": len(body.customers),
        "high_risk_count": len(high_risk),
        "model": "ensemble" if _churn_predictor._is_fitted else "rule_based",
    }

@router.post("/detect/anomaly")
async def detect_anomaly(body: AnomalyCheckRequest):
    """#11: Anomaly Detector (Isolation Forest)."""
    return _anomaly_detector.detect(body.data_point)

@router.post("/schedule/staff")
async def schedule_staff(body: StaffScheduleRequest):
    """#12: Staff Shift Scheduler (Genetic Algorithm NSGA-II)."""
    return _staff_scheduler.generate_schedule(
        staff_list=body.staff_list,
        requirements=body.requirements,
        days=body.days,
    )

@router.post("/tag/ingredient")
async def tag_ingredient(body: IngredientTagRequest):
    """#13: Ingredient & Allergen Tagger (spaCy Custom NER)."""
    return _ingredient_tagger.tag_dish(name=body.name, description=body.description)

@router.post("/learn/prep-time")
async def update_prep_time(body: PrepTimeUpdateRequest):
    """#15: Prep-Time Learner (Online SGD Update & Prediction)."""
    _prep_time_learner.fit_online(
        dish_id=body.dish_id,
        base_prep_time=body.base_prep_time,
        actual_prep_time=body.actual_prep_time,
        kitchen_load=body.kitchen_load,
    )
    return _prep_time_learner.predict_prep_time(
        dish_id=body.dish_id,
        base_prep_time=body.base_prep_time,
        kitchen_load=body.kitchen_load,
    )

@router.post("/forecast/revenue")
async def forecast_revenue(body: RevenueForecastRequest):
    """#16: Revenue Forecaster (ARIMA + STL)."""
    return _revenue_forecaster.forecast_revenue(
        historical_daily_revenue=body.historical_daily_revenue,
        days_ahead=body.days_ahead,
    )

@router.post("/calculate/clv")
async def calculate_clv(body: CLVRequest):
    """#17: Customer Lifetime Value (BG/NBD + Gamma-Gamma)."""
    return _clv_calculator.calculate_clv(
        recency_days=body.recency_days,
        frequency=body.frequency,
        monetary_value=body.monetary_value,
        customer_age_days=body.customer_age_days,
    )

@router.post("/detect/cannibalization")
async def detect_cannibalization(body: CannibalizationRequest):
    """#18: Menu Cannibalization Detector (DBSCAN + Cross-Elasticity)."""
    return _cannibalization_detector.analyze_cannibalization(
        new_dish_id=body.new_dish_id,
        new_dish_sales=body.new_dish_sales,
        existing_dishes_sales=body.existing_dishes_sales,
    )
