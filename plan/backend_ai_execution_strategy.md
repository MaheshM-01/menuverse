# Backend & Core AI Execution Strategy (The Senior Engineer's Guide)

*From the desk of your Senior AI/ML Engineer.* 

Since your friend is handling the Database (PostgreSQL schemas) and the Frontend is scheduled for the end, starting with the **Backend + Core AI** is the exact right move. We are building the "Brain" of the restaurant first.

Here is the absolute step-by-step, end-to-end execution strategy to build this without getting stuck.

---

## The Master Execution Flow

```mermaid
graph TD
    %% Phase A
    subgraph "Step 1: The AI Lab (Offline)"
        A[Generate Synthetic Restaurant Data] --> B[Train Scikit-Learn Wait-Time Model]
        A --> C[Train Apriori Association Rules]
        B --> D[Save wait_time.pkl]
        C --> E[Save rules.json]
    end

    %% Phase B
    subgraph "Step 2: Backend Boilerplate"
        F[Initialize FastAPI Project] --> G[Setup SQLAlchemy Models matching Friend's DB]
        G --> H[Setup Redis Connection]
    end

    %% Phase C
    subgraph "Step 3: The Integration (Live Brain)"
        D --> I[FastAPI Startup: Load Models to RAM]
        E --> I
        H --> J[Create REST API Endpoints]
        I --> J
    end

    %% Phase D
    subgraph "Step 4: Real-Time Engine"
        J --> K[Implement WebSockets]
        K --> L[Pub/Sub for Kitchen-to-Customer Tracking]
    end
```

---

## Step 1: The AI Lab (Start Here)

As an AI Engineer, you **never** start with the API. You start with the data and the math. If the models don't work, the API is useless.

**1.1 Data Generation (The Cold Start Fix)**
Since we have no real customers yet, you will write a Python script (`generate_synthetic_data.py`) using `pandas` and `numpy`.
*   Generate 5,000 fake past orders.
*   *Features:* `Time_of_Day`, `Day_of_Week`, `Active_Orders_in_Kitchen`, `Dish_Base_Prep_Time`.
*   *Target (Y):* `Actual_Wait_Time`.

**1.2 Train the Wait-Time Predictor**
*   Create a Jupyter Notebook (`wait_time_experiment.ipynb`).
*   Load the synthetic data. Use a **Random Forest Regressor** (it handles non-linear kitchen rushes well).
*   Train it. Export the trained model using `joblib` into a file named `wait_time_model.pkl`.

**1.3 Train the Recommendation Engine**
*   Using the same synthetic order data, use the `mlxtend` library to run the **Apriori Algorithm**.
*   Extract rules like: *"If cart has Burger (confidence 80%) -> Recommend Fries"*.
*   Save this output to a static `rules.json` file.

**1.4 The Nutrition Rule Engine**
*   Write `rule_engine.py`. This is just a massive Python dictionary (Hashmap) of 500 common ingredients and their Protein/Carbs/Fat per 100g. 
*   Write a function that takes a string like "Chicken, Rice" and returns `{protein: 45, carbs: 60}` using simple string matching (Regex).

---

## Step 2: The FastAPI Boilerplate

Once the "Brain" (.pkl and .json files) is ready, we build the skull (FastAPI) to hold it.

**2.1 Virtual Environment & Dependencies**
```bash
python -m venv venv
pip install fastapi uvicorn sqlalchemy psycopg2-binary redis scikit-learn pandas
```

**2.2 Folder Structure**
Create the exact structure we planned:
```text
/backend
 ├── /app
 │    ├── /api (routers)
 │    ├── /db (SQLAlchemy syncing with your friend's work)
 │    └── /ml (Put your .pkl and rules.json here)
 └── main.py
```

---

## Step 3: The AI-API Integration (The Magic)

This is where Junior developers fail. They load the ML model *every time* a user requests an ETA, which crashes the server. As a Senior Engineer, you will load it **once**.

**3.1 In-Memory Loading (`main.py`)**
Use FastAPI's lifecycle events to load the AI models into RAM the moment the server boots up.
```python
from fastapi import FastAPI
import joblib

app = FastAPI()
ml_models = {}

@app.on_event("startup")
async def startup_event():
    # Load into RAM once! 0ms latency later.
    ml_models["wait_predictor"] = joblib.load("app/ml/wait_time_model.pkl")
```

**3.2 The Smart Checkout Endpoint**
When a customer hits the `/checkout` API:
1.  Read Redis for `active_kitchen_queue_length`.
2.  Pass that number directly into `ml_models["wait_predictor"].predict()`.
3.  Return the ETA to the frontend instantly.

---

## Step 4: WebSockets & Redis (Real-Time Sync)

Finally, we wire up the nervous system.

**4.1 Redis Pub/Sub**
*   Connect FastAPI to Redis.
*   When the Chef API endpoint `/order/{id}/cooking` is hit, update the DB (which your friend designed) AND push a message to Redis: `PUBLISH ws:table:4 '{"status": "COOKING"}'`.

**4.2 WebSocket Endpoint**
*   Create `ws://localhost:8000/ws/table/{table_id}`.
*   This endpoint just listens to the Redis channel and shoots the data down to the Customer's phone so their progress bar moves.

---

> [!IMPORTANT]
> **Next Steps**
> This is the exact playbook. We will start with **Step 1: The AI Lab**. 
> Are you ready for me to write the Python code to generate the Synthetic Restaurant Data and train the `wait_time_model.pkl`?
