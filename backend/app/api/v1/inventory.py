"""
Inventory API — Ingredients, Stock, Wastage, Suppliers, Purchase Orders, Food Costing.
"""

import uuid
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db
from app.core.tenant import get_current_tenant
from app.db.models import Admin, Tenant
from app.schemas.inventory_schema import (
    FoodCostReport,
    IngredientCreate,
    IngredientResponse,
    IngredientUpdate,
    LowStockAlert,
    PurchaseOrderCreate,
    PurchaseOrderResponse,
    PurchaseOrderUpdate,
    RecipeIngredientCreate,
    RecipeIngredientResponse,
    StockTransactionCreate,
    StockTransactionResponse,
    SupplierCreate,
    SupplierResponse,
    SupplierUpdate,
    WastageLogCreate,
    WastageLogResponse,
)
from app.services import inventory_service

router = APIRouter(prefix="/api/v1/inventory", tags=["Inventory"])


# ---------------------------------------------------------------------------
# Ingredients
# ---------------------------------------------------------------------------
@router.post("/ingredients", response_model=IngredientResponse, status_code=201)
async def create_ingredient(
    body: IngredientCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Add a new ingredient to inventory."""
    ingredient = await inventory_service.create_ingredient(
        db, tenant.id, body.model_dump()
    )
    await db.commit()
    return ingredient


@router.get("/ingredients", response_model=list[IngredientResponse])
async def list_ingredients(
    active_only: bool = True,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """List all ingredients for the restaurant."""
    return await inventory_service.get_ingredients(db, tenant.id, active_only)


@router.patch("/ingredients/{ingredient_id}", response_model=IngredientResponse)
async def update_ingredient(
    ingredient_id: uuid.UUID,
    body: IngredientUpdate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Update ingredient details."""
    try:
        ingredient = await inventory_service.update_ingredient(
            db, ingredient_id, body.model_dump(exclude_unset=True)
        )
        await db.commit()
        return ingredient
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))


# ---------------------------------------------------------------------------
# Stock Operations
# ---------------------------------------------------------------------------
@router.post("/stock/add", response_model=StockTransactionResponse, status_code=201)
async def add_stock(
    body: StockTransactionCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Add stock (purchase, return, adjustment)."""
    try:
        txn = await inventory_service.add_stock(
            db=db,
            tenant_id=tenant.id,
            ingredient_id=body.ingredient_id,
            quantity=body.quantity,
            unit_cost=body.unit_cost,
            reference_type=body.reference_type or "manual",
            reference_id=body.reference_id,
            notes=body.notes,
            recorded_by=admin.id,
        )
        await db.commit()
        return txn
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


# ---------------------------------------------------------------------------
# Low Stock Alerts
# ---------------------------------------------------------------------------
@router.get("/alerts/low-stock", response_model=list[LowStockAlert])
async def get_low_stock_alerts(
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Get ingredients below reorder level."""
    return await inventory_service.check_low_stock(db, tenant.id)


# ---------------------------------------------------------------------------
# Wastage
# ---------------------------------------------------------------------------
@router.post("/wastage", response_model=WastageLogResponse, status_code=201)
async def record_wastage(
    body: WastageLogCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Record food waste and auto-deduct from inventory."""
    try:
        wastage = await inventory_service.record_waste(
            db=db,
            tenant_id=tenant.id,
            ingredient_id=body.ingredient_id,
            quantity=body.quantity,
            reason=body.reason,
            notes=body.notes,
            recorded_by=admin.id,
        )
        await db.commit()
        return wastage
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


# ---------------------------------------------------------------------------
# Food Cost Report
# ---------------------------------------------------------------------------
@router.get("/reports/food-cost", response_model=list[FoodCostReport])
async def get_food_cost_report(
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """Calculate food cost percentage for all dishes (target < 30%)."""
    return await inventory_service.calculate_food_cost(db, tenant.id)


# ---------------------------------------------------------------------------
# Suppliers
# ---------------------------------------------------------------------------
@router.post("/suppliers", response_model=SupplierResponse, status_code=201)
async def create_supplier(
    body: SupplierCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Add a new supplier."""
    supplier = await inventory_service.create_supplier(
        db, tenant.id, body.model_dump()
    )
    await db.commit()
    return supplier


@router.get("/suppliers", response_model=list[SupplierResponse])
async def list_suppliers(
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
):
    """List all active suppliers."""
    return await inventory_service.get_suppliers(db, tenant.id)


# ---------------------------------------------------------------------------
# Purchase Orders
# ---------------------------------------------------------------------------
@router.post("/purchase-orders", response_model=PurchaseOrderResponse, status_code=201)
async def create_po(
    body: PurchaseOrderCreate,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Create a purchase order."""
    po = await inventory_service.create_purchase_order(
        db=db,
        tenant_id=tenant.id,
        supplier_id=body.supplier_id,
        items=body.items,
        notes=body.notes,
        expected_delivery=body.expected_delivery,
        created_by=admin.id,
    )
    await db.commit()
    return po


@router.post("/purchase-orders/{po_id}/receive", response_model=PurchaseOrderResponse)
async def receive_po(
    po_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    tenant: Tenant = Depends(get_current_tenant),
    admin: Admin = Depends(get_current_admin),
):
    """Mark PO as received — auto-adds stock for all items."""
    try:
        po = await inventory_service.receive_purchase_order(
            db=db,
            tenant_id=tenant.id,
            po_id=po_id,
            recorded_by=admin.id,
        )
        await db.commit()
        return po
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
