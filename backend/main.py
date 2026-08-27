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
)
from app.api.websockets import ws_manager
from app.core.config import settings
from app.core.dependencies import close_redis
from app.ml.apriori_recommender import Recommender
from app.ml.predictor import WaitTimePredictor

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
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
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

    logger.info("=" * 60)
    logger.info("  SERVER READY — All models loaded!")
    logger.info("=" * 60)

    yield  # App is running

    # --- SHUTDOWN ---
    logger.info("Shutting down...")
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


# ---------- WebSocket Endpoints ----------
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
    """Kitchen WebSocket — chef kanban feed (all tables)."""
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


# ---------- Health Check ----------
@app.get("/health", tags=["System"])
async def health_check():
    """Health check endpoint."""
    return {
        "status": "healthy",
        "ml_model_loaded": app.state.wait_predictor.model is not None,
        "recommender_loaded": len(app.state.recommender.rules) >= 0,
    }
