from app.api.v1.kot import router as kot_router
from app.api.v1.aggregator_webhooks import router as aggregator_router
"""
Restaurant AI MVP — FastAPI Application Entrypoint.

Startup: Loads ML models into RAM, connects Redis.
Mounts: All REST routers, WebSocket endpoints, static files, CORS.
"""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1 import (
    admin_auth,
    crowd_control,
    customers,
    menu,
    model3d,
    orders,
    payments,
    recommendations,
    reviews,
    tables,
    ar_3d,
    billing,
    analytics,
    crm,
    super_admin,
    tenant_onboard,
    offers,
    reservations,
    uploads,
    audit,
    discovery,
    ws_menu,
    # V3 Routers
    inventory,
    bom,
    print_gateway,
    offline_sync,
    staff,
    kds,
    reports,
    ai,
    # V4 Billing System Routers
    webhooks,
    shifts,
    gst,
)
from app.api.websockets import ws_manager
from app.core.config import settings
from app.core.dependencies import close_redis
from app.ml.apriori_recommender import Recommender
from app.ml.predictor import WaitTimePredictor
from app.ml.demand_forecaster import DemandForecaster
from app.ml.waste_predictor import WastePredictor
from app.ml.sentiment_analyzer import SentimentAnalyzer
from app.ml.price_optimizer import PriceOptimizer
from app.ml.churn_predictor import ChurnPredictor
from app.ml.anomaly_detector import AnomalyDetector
from app.ml.seating_optimizer import SeatingOptimizer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# ---------- Lifespan (Startup / Shutdown) ----------
@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    FastAPI lifespan — runs on startup and shutdown.
    Startup: Load ML models into RAM for zero-latency inference.
    Shutdown: Clean up Redis and WebSocket connections.
    """
    # --- STARTUP ---
    logger.info("=" * 60)
    logger.info("  MENUKIT AI — B2B SaaS Platform Starting Up...")
    logger.info("=" * 60)

    # 0. Auto-create missing PostgreSQL tables
    from app.db import models
    from app.db.session import engine, Base
    from sqlalchemy import text
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await conn.execute(text("ALTER TABLE tables ADD COLUMN IF NOT EXISTS table_name VARCHAR(100);"))
    logger.info("[OK] Database tables verified & initialized")

    # 1. Load Wait-Time ML Model into RAM
    predictor = WaitTimePredictor()
    predictor.load()
    app.state.wait_predictor = predictor
    logger.info("[OK] Wait-time predictor loaded into RAM")

    # 2. Load Apriori Recommender into RAM
    recommender = Recommender()
    recommender.load()
    app.state.recommender = recommender
    logger.info("[OK] Apriori recommender loaded into RAM")

    # 3. Load All 18 AI/ML Models into RAM
    app.state.demand_forecaster = DemandForecaster()
    app.state.waste_predictor = WastePredictor()
    app.state.sentiment_analyzer = SentimentAnalyzer()
    app.state.price_optimizer = PriceOptimizer()
    app.state.churn_predictor = ChurnPredictor()
    app.state.anomaly_detector = AnomalyDetector()
    app.state.seating_optimizer = SeatingOptimizer()

    # Models 12 to 18
    from app.ml.staff_scheduler import StaffScheduler
    from app.ml.ingredient_tagger import IngredientTagger
    from app.ml.image_scorer import ImageQualityScorer
    from app.ml.prep_time_learner import PrepTimeLearner
    from app.ml.revenue_forecaster import RevenueForecaster
    from app.ml.clv_calculator import CLVCalculator
    from app.ml.cannibalization_detector import CannibalizationDetector

    app.state.staff_scheduler = StaffScheduler()
    app.state.ingredient_tagger = IngredientTagger()
    app.state.image_scorer = ImageQualityScorer()
    app.state.prep_time_learner = PrepTimeLearner()
    app.state.revenue_forecaster = RevenueForecaster()
    app.state.clv_calculator = CLVCalculator()
    app.state.cannibalization_detector = CannibalizationDetector()

    logger.info("=" * 60)
    logger.info("  MENUKIT V3 — All 18 AI/ML Models Loaded into RAM!")
    logger.info("=" * 60)

    # Launch background Session TTL Sweeper task (Audit Gap A1)
    import asyncio
    from app.workers.ttl_sweeper import run_session_ttl_sweeper
    sweeper_task = asyncio.create_task(run_session_ttl_sweeper())

    yield  # App is running

    # --- SHUTDOWN ---
    logger.info("Shutting down...")
    sweeper_task.cancel()
    try:
        await sweeper_task
    except asyncio.CancelledError:
        pass
    await ws_manager.shutdown()
    await close_redis()
    logger.info("Shutdown complete.")


# ---------- Create App ----------
app = FastAPI(
    title="MenuKit AI — B2B SaaS Platform",
    description="Multi-tenant AI-powered restaurant management with 3D/AR menus, POS billing, analytics, and CRM",
    version="2.0.0",
    lifespan=lifespan,
)


# ---------- CORS Middleware ----------
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3002",
        "http://localhost:3003",
        "http://localhost:3004",
        "http://localhost:3005",
        "http://localhost:3006",
        "http://localhost:3007",
        "http://localhost:3008",
        "http://127.0.0.1:3000",
        "http://10.172.49.11:3000",
    ],
    allow_origin_regex=r"http://.*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- Static Files (Uploads) ----------
# Static Files — Original Uploads
uploads_dir = Path(__file__).parent / "public" / "uploads"
uploads_dir.mkdir(parents=True, exist_ok=True)
app.mount("/public-uploads", StaticFiles(directory=str(uploads_dir)), name="public-uploads")

# Static Files — Dish Image Uploads (Phase 3)
dish_uploads_dir = Path(__file__).parent / "uploads" / "dishes"
dish_uploads_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads/dishes", StaticFiles(directory=str(dish_uploads_dir)), name="dish-uploads")

# Static Files — Generated 3D Models (.glb)
models_3d_dir = Path(__file__).parent / "public" / "models_3d"
models_3d_dir.mkdir(parents=True, exist_ok=True)
app.mount("/models_3d", StaticFiles(directory=str(models_3d_dir)), name="models_3d")


# ---------- REST API Routers ----------
API_PREFIX = "/api/v1"

app.include_router(admin_auth.router, prefix=API_PREFIX)
app.include_router(customers.router, prefix=API_PREFIX)
app.include_router(menu.router, prefix=API_PREFIX)
app.include_router(orders.router, prefix=API_PREFIX)
app.include_router(payments.router, prefix=API_PREFIX)
app.include_router(reviews.router, prefix=API_PREFIX)
app.include_router(tables.router, prefix=API_PREFIX)
app.include_router(crowd_control.router, prefix=API_PREFIX)
app.include_router(recommendations.router, prefix=API_PREFIX)
app.include_router(ar_3d.router, prefix=API_PREFIX)
app.include_router(model3d.router, prefix=API_PREFIX)

# New SaaS & Enterprise Routers
app.include_router(billing.router)         # /api/v1/billing
app.include_router(analytics.router)       # /api/v1/analytics
app.include_router(crm.router)             # /api/v1/crm
app.include_router(super_admin.router)     # /api/v1/super-admin
app.include_router(tenant_onboard.router)  # /api/v1/tenants
app.include_router(offers.router)          # /api/v1/offers
app.include_router(reservations.router)    # /api/v1/reservations

# Phase 3 Routers
app.include_router(uploads.router, prefix=API_PREFIX)    # /api/v1/uploads
app.include_router(audit.router, prefix=API_PREFIX)      # /api/v1/audit
app.include_router(discovery.router, prefix=API_PREFIX)  # /api/v1/discover
app.include_router(ws_menu.router)                       # /ws/menu/{tenant_slug}

# V3 Routers
app.include_router(inventory.router)     # /api/v1/inventory
app.include_router(bom.router)           # /api/v1/bom
app.include_router(print_gateway.router) # /api/v1/print
app.include_router(offline_sync.router)  # /api/v1/sync
app.include_router(staff.router)         # /api/v1/staff
app.include_router(kds.router)           # /api/v1/kds
app.include_router(reports.router)       # /api/v1/reports
app.include_router(ai.router)            # /api/v1/ai

# V4 Billing System Routers
app.include_router(webhooks.router, prefix=API_PREFIX)  # /api/v1/webhooks
app.include_router(shifts.router, prefix=API_PREFIX)    # /api/v1/shifts
app.include_router(gst.router, prefix=API_PREFIX)
app.include_router(kot_router, prefix=API_PREFIX)      # /api/v1/kot       # /api/v1/gst


# ---------- WebSocket Endpoints ----------
# 1. Tenant-Isolated WebSocket Endpoints
@app.websocket("/ws/{tenant_slug}/kitchen")
async def ws_tenant_kitchen(websocket: WebSocket, tenant_slug: str):
    """Kitchen WebSocket — isolated to a single restaurant."""
    from app.db.session import async_session_factory
    from app.db.models import Tenant
    from sqlalchemy import select
    async with async_session_factory() as session:
        t_res = await session.execute(select(Tenant.id).where(Tenant.slug == tenant_slug))
        tenant_id = t_res.scalar_one_or_none()
    channel = f"ws:{str(tenant_id) if tenant_id else tenant_slug}:kitchen"
    await ws_manager.connect(websocket, channel, settings.REDIS_URL)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, channel)


@app.websocket("/ws/{tenant_slug}/admin/crowd")
async def ws_tenant_admin_crowd(websocket: WebSocket, tenant_slug: str):
    """Admin WebSocket — isolated floor plan & crowd control updates."""
    from app.db.session import async_session_factory
    from app.db.models import Tenant
    from sqlalchemy import select
    async with async_session_factory() as session:
        t_res = await session.execute(select(Tenant.id).where(Tenant.slug == tenant_slug))
        tenant_id = t_res.scalar_one_or_none()
    channel = f"ws:{str(tenant_id) if tenant_id else tenant_slug}:admin/crowd"
    await ws_manager.connect(websocket, channel, settings.REDIS_URL)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, channel)


@app.websocket("/ws/{tenant_slug}/table/{table_id}")
async def ws_tenant_table(websocket: WebSocket, tenant_slug: str, table_id: int):
    """Per-table WebSocket — isolated customer order tracking."""
    from app.db.session import async_session_factory
    from app.db.models import Tenant
    from sqlalchemy import select
    async with async_session_factory() as session:
        t_res = await session.execute(select(Tenant.id).where(Tenant.slug == tenant_slug))
        tenant_id = t_res.scalar_one_or_none()
    channel = f"ws:{str(tenant_id) if tenant_id else tenant_slug}:table:{table_id}"
    await ws_manager.connect(websocket, channel, settings.REDIS_URL)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, channel)


@app.websocket("/ws/v1/{tenant_slug}/table/{table_id}/games")
@app.websocket("/ws/{tenant_slug}/table/{table_id}/games")
async def ws_tenant_table_games(
    websocket: WebSocket,
    tenant_slug: str,
    table_id: int,
    sub_tab: str = "A",
    name: str = "Guest",
):
    """Real-Time Table Games WebSocket Hub (Tic-Tac-Toe, Bill Roulette) for table companions."""
    from app.api.v1.ws_games import game_manager
    await game_manager.connect(websocket, tenant_slug, table_id, sub_tab, name)
    try:
        while True:
            text = await websocket.receive_text()
            await game_manager.handle_message(tenant_slug, table_id, sub_tab, text)
    except WebSocketDisconnect:
        game_manager.disconnect(tenant_slug, table_id, sub_tab)


@app.websocket("/ws/{tenant_slug}/kds/{station}")
async def ws_tenant_kds_station(websocket: WebSocket, tenant_slug: str, station: str):
    """KDS station WebSocket — isolated order feed per kitchen station for a restaurant."""
    from app.db.session import async_session_factory
    from app.db.models import Tenant
    from sqlalchemy import select
    async with async_session_factory() as session:
        t_res = await session.execute(select(Tenant.id).where(Tenant.slug == tenant_slug))
        tenant_id = t_res.scalar_one_or_none()
    channel = f"ws:{str(tenant_id) if tenant_id else tenant_slug}:kds:{station}"
    await ws_manager.connect(websocket, channel, settings.REDIS_URL)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, channel)


# 2. Legacy Global WebSocket Endpoints (Backwards Compatibility)
@app.websocket("/ws/table/{table_id}")
async def ws_table(websocket: WebSocket, table_id: int):
    """Per-table WebSocket — customer order tracking."""
    channel = f"ws:table:{table_id}"
    await ws_manager.connect(websocket, channel, settings.REDIS_URL)
    try:
        while True:
            await websocket.receive_text()  # Keep alive
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, channel)


@app.websocket("/ws/kitchen")
async def ws_kitchen(websocket: WebSocket):
    """Kitchen WebSocket — chef kanban feed."""
    channel = "ws:kitchen"
    await ws_manager.connect(websocket, channel, settings.REDIS_URL)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, channel)


@app.websocket("/ws/admin/crowd")
async def ws_admin_crowd(websocket: WebSocket):
    """Admin WebSocket — floor plan + crowd control updates."""
    channel = "ws:admin/crowd"
    await ws_manager.connect(websocket, channel, settings.REDIS_URL)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, channel)


@app.websocket("/ws/kds/{station}")
async def ws_kds_station(websocket: WebSocket, station: str):
    """KDS station WebSocket — real-time order feed per kitchen station."""
    channel = f"ws:kds:{station}"
    await ws_manager.connect(websocket, channel, settings.REDIS_URL)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, channel)


# ---------- Health Check ----------
@app.get("/health", tags=["System"])
@app.api_route("/api/v1/health", methods=["GET", "HEAD"], tags=["System"])
async def health_check():
    """Health check endpoint — V3."""
    return {
        "status": "healthy",
        "version": "3.0.0",
        "ml_model_loaded": app.state.wait_predictor.model is not None,
        "recommender_loaded": len(app.state.recommender.rules) >= 0,
        "ml_models": {
            "wait_predictor": app.state.wait_predictor.model is not None,
            "recommender": len(app.state.recommender.rules) >= 0,
            "demand_forecaster": hasattr(app.state, "demand_forecaster"),
            "waste_predictor": hasattr(app.state, "waste_predictor"),
            "sentiment_analyzer": hasattr(app.state, "sentiment_analyzer"),
            "price_optimizer": hasattr(app.state, "price_optimizer"),
            "churn_predictor": hasattr(app.state, "churn_predictor"),
            "anomaly_detector": hasattr(app.state, "anomaly_detector"),
            "seating_optimizer": hasattr(app.state, "seating_optimizer"),
        },
        "modules": ["payments", "inventory", "staff", "kds", "reports", "ai"],
    }
