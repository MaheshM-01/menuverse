# Phase 4: Core AI/ML Architecture Plan (Complete)

This document covers the **complete AI/ML layer** mapped to all 7 core flows where AI plays a role.

---

## 1. AI/ML Tech Stack

*   **Wait-Time Prediction:** Scikit-Learn Random Forest Regressor
*   **Menu Recommendations:** Apriori Algorithm via `mlxtend` (Association Rule Mining)
*   **Nutrition Calculator:** Regex + Python Dictionary (Zero-LLM approach)
*   **Model Serving:** In-memory via FastAPI startup event (0ms latency)
*   **Model Retraining:** Offline script (`train_models.py`) triggered by nightly cron

---

## 2. AI Involvement Across All 7 Flows

| Flow | AI Component | Type |
|------|-------------|------|
| 1. Menu Management & Asset Upload | Nutrition Rule Engine | Rule-based (dictionary) |
| 2. QR Scan & Menu Load | None | N/A |
| 3. AR Experience | None (3D rendering is frontend) | N/A |
| 4. Ordering & AI Wait-Time | Wait-Time Predictor + Apriori Recommender | ML Models |
| 5. Real-Time Kitchen Tracking | ETA Recalculation (optional) | ML Model |
| 6. Payment & Reviews | Sentiment Analysis (future scope) | N/A for MVP |
| 7. Total Architecture | Model Lifecycle Management | MLOps |

---

## 3. AI/ML Folder Structure

```text
/backend/app/ml
 ├── /data                        # Raw CSVs (git-ignored)
 │    ├── synthetic_orders.csv    # Generated fake data for cold start
 │    └── real_orders.csv         # Exported from PostgreSQL for retraining
 ├── /models                      # Trained model artifacts
 │    ├── wait_time.pkl           # Random Forest model (~50KB)
 │    └── rules.json              # Apriori association rules cache
 ├── /notebooks                   # Jupyter notebooks for experimentation
 │    ├── 01_data_generation.ipynb
 │    ├── 02_wait_time_training.ipynb
 │    └── 03_apriori_analysis.ipynb
 ├── predictor.py                 # Wait-time prediction service
 ├── apriori_recommender.py       # Association rule lookup
 ├── rule_engine.py               # Ingredient → Nutrition calculator
 ├── train_models.py              # Retraining pipeline script
 └── generate_synthetic_data.py   # Cold-start data generator
```

---

## 4. Detailed AI Workflows

### Workflow 1: Nutrition Rule Engine (Flow 1 — Menu Upload)

**Goal:** Auto-calculate Protein, Carbs, Fat, Calories from an ingredient string without any LLM API costs.

**Algorithm:** Regex tokenization + FDA Nutrition Hashmap lookup.

**How it works:**
1.  Admin types ingredients: `"grilled chicken breast, jasmine rice, steamed broccoli"`
2.  `rule_engine.py` splits by comma, strips whitespace, converts to lowercase
3.  Each token is fuzzy-matched against a local dictionary of ~500 common ingredients:
    ```python
    NUTRITION_DB = {
        "chicken breast": {"protein": 31, "carbs": 0, "fat": 3.6, "cal": 165},
        "jasmine rice":   {"protein": 4,  "carbs": 45, "fat": 0.4, "cal": 205},
        "broccoli":       {"protein": 3,  "carbs": 7,  "fat": 0.4, "cal": 34},
    }
    ```
4.  Results are summed: `{protein: 38g, carbs: 52g, fat: 4.4g, calories: 404}`
5.  Saved to the `DISHES` table columns

```mermaid
graph LR
    A[Admin: 'chicken, rice, broccoli'] --> B[rule_engine.py]
    B --> C[Tokenize & Lowercase]
    C --> D[Match against NUTRITION_DB dict]
    D --> E[Sum all macros]
    E --> F[Return: protein=38g carbs=52g fat=4.4g cal=404]
    F --> G[(Save to PostgreSQL DISHES table)]
```

---

### Workflow 2: Wait-Time Predictor (Flow 4 — Ordering)

**Goal:** Predict how many minutes until the customer's food is ready.

**Algorithm:** Random Forest Regressor (Scikit-Learn).

**Features (Input to model):**
| Feature | Type | Source |
|---------|------|--------|
| `queue_length` | INT | Redis `queue:active_orders` |
| `avg_base_prep_time` | FLOAT | Average of `base_prep_time_min` from ordered dishes |
| `hour_of_day` | INT (0-23) | Current server time |
| `day_of_week` | INT (0-6) | Current server day |
| `total_items_in_order` | INT | Count of items in this order |

**Target (Output):** `predicted_wait_minutes` (FLOAT)

**Training Pipeline:**
```mermaid
graph TD
    A[generate_synthetic_data.py] -->|Creates 5000 fake orders| B[synthetic_orders.csv]
    B --> C[02_wait_time_training.ipynb]
    C --> D[Feature Engineering]
    D --> E[Train/Test Split 80/20]
    E --> F[RandomForestRegressor fit]
    F --> G[Evaluate MAE and R2]
    G --> H[joblib.dump → wait_time.pkl]
    
    I[(Real PostgreSQL orders)] -.->|Weekly cron| J[train_models.py]
    J -.->|Retrains with real data| F
```

**Serving (Real-time):**
```python
# predictor.py
class WaitTimePredictor:
    def __init__(self):
        self.model = joblib.load("app/ml/models/wait_time.pkl")
    
    def predict(self, queue_length, avg_prep_time, hour, day, num_items):
        features = [[queue_length, avg_prep_time, hour, day, num_items]]
        return round(self.model.predict(features)[0])
```

---

### Workflow 3: Association Rule Mining / Apriori (Flow 4 — Cart Recommendations)

**Goal:** Suggest add-on items when a customer adds a dish to their cart (upselling).

**Algorithm:** Apriori via `mlxtend.frequent_patterns`.

**The Truth (No Hallucination):**
*   ✅ **Works perfectly** for this use case — it's literally what Amazon uses for "Frequently Bought Together".
*   ⚠️ **Cold Start Problem:** Needs historical order data. For MVP, we generate synthetic data.
*   ✅ **Zero cost:** Runs locally on CPU, no GPU or API needed.

**Training Pipeline:**
```mermaid
graph TD
    A[(PostgreSQL ORDER_ITEMS)] -->|Export| B[Transaction Matrix]
    B -->|Each row = 1 order, columns = dishes| C[One-Hot Encoded DataFrame]
    C --> D[Apriori Algorithm: min_support=0.05]
    D --> E[Frequent Itemsets]
    E --> F[Association Rules: min_confidence=0.3]
    F --> G[Filter: lift > 1.5]
    G --> H[Save top rules to rules.json]
    H --> I[(Cache in Redis: recommendations:dish_id)]
```

**Output Example (`rules.json`):**
```json
{
  "burger_id_123": ["fries_id_456", "coke_id_789"],
  "pasta_id_111": ["garlic_bread_id_222", "wine_id_333"],
  "biryani_id_444": ["raita_id_555", "gulab_jamun_id_666"]
}
```

**Serving (Real-time):**
```python
# apriori_recommender.py
class Recommender:
    def __init__(self, redis_client):
        self.redis = redis_client
    
    async def get_recommendations(self, dish_id):
        cached = await self.redis.get(f"recommendations:{dish_id}")
        if cached:
            return json.loads(cached)
        # Fallback to rules.json
        with open("app/ml/models/rules.json") as f:
            rules = json.load(f)
        return rules.get(dish_id, [])
```

---

### Workflow 4: ETA Recalculation (Flow 5 — Kitchen Tracking)

When a chef marks an order as COOKING, the system can optionally recalculate the ETA for remaining orders using the updated queue length. This makes the customer's countdown timer more accurate over time.

---

## 5. Model Lifecycle & Retraining Strategy

```mermaid
graph TD
    A[Day 0: MVP Launch] -->|Synthetic Data| B[Initial Models Deployed]
    B --> C[Real Orders Start Coming In]
    C -->|After 500+ orders| D[train_models.py runs]
    D --> E[Retrained on REAL data]
    E --> F[New .pkl replaces old .pkl]
    F --> G[FastAPI restarts and loads new model]
    G --> H[Predictions become genuinely accurate]
    H -->|Continuous cycle| C
```

> [!TIP]
> **The Cold Start Strategy:** For the MVP demo, we generate 5,000 synthetic orders using `numpy` distributions that simulate realistic restaurant patterns (lunch rush at 12-2 PM, dinner rush at 7-9 PM, weekends are busier). This gives both the Wait-Time and Apriori models enough data to produce impressive demos for investors.
