"""
Inventory Service — Stock Management, Auto-Deduction, Waste Tracking, Food Costing.

Core inventory operations:
- Auto-deduct ingredients when orders are placed
- Check low stock and generate alerts
- Record wastage with cost estimation
- Calculate food cost percentages per dish
- Manage suppliers and purchase orders
"""

import uuid
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP

from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    Dish,
    Ingredient,
    PurchaseOrder,
    RecipeIngredient,
    StockTransaction,
    Supplier,
    Tenant,
    WastageLog,
)


# ---------------------------------------------------------------------------
# Ingredient CRUD
# ---------------------------------------------------------------------------
async def create_ingredient(
    db: AsyncSession, tenant_id: uuid.UUID, data: dict
) -> Ingredient:
    """Create a new ingredient in the inventory."""
    ingredient = Ingredient(tenant_id=tenant_id, **data)
    db.add(ingredient)
    await db.flush()
    return ingredient


async def get_ingredients(
    db: AsyncSession, tenant_id: uuid.UUID, active_only: bool = True
) -> list[Ingredient]:
    """Get all ingredients for a tenant."""
    query = select(Ingredient).where(Ingredient.tenant_id == tenant_id)
    if active_only:
        query = query.where(Ingredient.is_active == True)
    query = query.order_by(Ingredient.name)
    result = await db.execute(query)
    return list(result.scalars().all())


async def update_ingredient(
    db: AsyncSession, ingredient_id: uuid.UUID, data: dict
) -> Ingredient:
    """Update ingredient details."""
    result = await db.execute(
        select(Ingredient).where(Ingredient.id == ingredient_id)
    )
    ingredient = result.scalar_one_or_none()
    if not ingredient:
        raise ValueError("Ingredient not found")
    for key, value in data.items():
        if value is not None:
            setattr(ingredient, key, value)
    await db.flush()
    return ingredient


# ---------------------------------------------------------------------------
# Stock Operations
# ---------------------------------------------------------------------------
async def add_stock(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    ingredient_id: uuid.UUID,
    quantity: Decimal,
    unit_cost: Decimal = Decimal("0.00"),
    reference_type: str = "manual",
    reference_id: str | None = None,
    notes: str | None = None,
    recorded_by: uuid.UUID | None = None,
) -> StockTransaction:
    """Add stock (purchase, return, adjustment)."""
    result = await db.execute(
        select(Ingredient).where(Ingredient.id == ingredient_id)
    )
    ingredient = result.scalar_one_or_none()
    if not ingredient:
        raise ValueError("Ingredient not found")

    total_cost = (quantity * unit_cost).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )

    txn = StockTransaction(
        tenant_id=tenant_id,
        ingredient_id=ingredient_id,
        transaction_type="IN",
        quantity=quantity,
        unit_cost=unit_cost,
        total_cost=total_cost,
        reference_type=reference_type,
        reference_id=reference_id,
        notes=notes,
        recorded_by=recorded_by,
    )
    db.add(txn)

    # Update current stock
    ingredient.current_stock += quantity
    # Update cost per unit (weighted average)
    if ingredient.current_stock > 0:
        ingredient.cost_per_unit = (
            (ingredient.cost_per_unit * (ingredient.current_stock - quantity) + total_cost)
            / ingredient.current_stock
        ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

        # Auto-unlock dishes that were 86'd due to this ingredient
        dish_res = await db.execute(
            select(Dish)
            .join(RecipeIngredient, RecipeIngredient.dish_id == Dish.id)
            .where(
                RecipeIngredient.ingredient_id == ingredient.id,
                Dish.is_available == False,
                Dish.last_86_reason.ilike(f"%{ingredient.name}%"),
            )
        )
        for d in dish_res.scalars().all():
            d.is_available = True
            d.last_86_reason = None

    await db.flush()
    return txn


async def auto_deduct_for_order(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    order_id: uuid.UUID,
    items: list[dict],
) -> list[StockTransaction]:
    """
    Auto-deduct ingredients based on order items and recipes.
    
    For each ordered dish, looks up recipe_ingredients and deducts
    proportional quantities from ingredient stock.
    Auto-locks dishes to 86'd (Sold Out) when any BOM ingredient hits 0.
    """
    transactions = []

    for item in items:
        dish_id = item.get("dish_id")
        quantity = item.get("quantity", 1)

        if not dish_id:
            continue

        # Get recipe ingredients for this dish
        recipe_result = await db.execute(
            select(RecipeIngredient).where(RecipeIngredient.dish_id == dish_id)
        )
        recipe_ingredients = list(recipe_result.scalars().all())

        for ri in recipe_ingredients:
            deduct_qty = ri.quantity_per_serving * quantity

            # Get ingredient
            ing_result = await db.execute(
                select(Ingredient).where(Ingredient.id == ri.ingredient_id)
            )
            ingredient = ing_result.scalar_one_or_none()
            if not ingredient:
                continue

            # Deduct stock
            ingredient.current_stock = max(
                Decimal("0"), ingredient.current_stock - deduct_qty
            )

            # Auto-86'd lock if ingredient reached 0
            if ingredient.current_stock <= Decimal("0"):
                dish_sub_res = await db.execute(
                    select(Dish).where(Dish.id == ri.dish_id)
                )
                depleted_dish = dish_sub_res.scalar_one_or_none()
                if depleted_dish and depleted_dish.is_available:
                    depleted_dish.is_available = False
                    depleted_dish.last_86_at = datetime.now(timezone.utc)
                    depleted_dish.last_86_reason = f"Ingredient '{ingredient.name}' depleted to 0"

            txn = StockTransaction(
                tenant_id=tenant_id,
                ingredient_id=ri.ingredient_id,
                transaction_type="OUT",
                quantity=deduct_qty,
                unit_cost=ingredient.cost_per_unit,
                total_cost=(deduct_qty * ingredient.cost_per_unit).quantize(
                    Decimal("0.01"), rounding=ROUND_HALF_UP
                ),
                reference_type="order",
                reference_id=str(order_id),
            )
            db.add(txn)
            transactions.append(txn)

    await db.flush()
    return transactions


# ---------------------------------------------------------------------------
# Low Stock Alerts
# ---------------------------------------------------------------------------
async def check_low_stock(
    db: AsyncSession, tenant_id: uuid.UUID
) -> list[dict]:
    """Get all ingredients below reorder level."""
    result = await db.execute(
        select(Ingredient).where(
            Ingredient.tenant_id == tenant_id,
            Ingredient.is_active == True,
            Ingredient.current_stock <= Ingredient.reorder_level,
        )
    )
    ingredients = result.scalars().all()

    alerts = []
    for ing in ingredients:
        alerts.append({
            "ingredient_id": ing.id,
            "ingredient_name": ing.name,
            "current_stock": ing.current_stock,
            "reorder_level": ing.reorder_level,
            "unit": ing.unit,
            "deficit": ing.reorder_level - ing.current_stock,
        })
    return alerts


# ---------------------------------------------------------------------------
# Wastage Recording
# ---------------------------------------------------------------------------
async def record_waste(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    ingredient_id: uuid.UUID,
    quantity: Decimal,
    reason: str,
    notes: str | None = None,
    recorded_by: uuid.UUID | None = None,
) -> WastageLog:
    """Record food waste and deduct from inventory."""
    result = await db.execute(
        select(Ingredient).where(Ingredient.id == ingredient_id)
    )
    ingredient = result.scalar_one_or_none()
    if not ingredient:
        raise ValueError("Ingredient not found")

    estimated_cost = (quantity * ingredient.cost_per_unit).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )

    wastage = WastageLog(
        tenant_id=tenant_id,
        ingredient_id=ingredient_id,
        quantity=quantity,
        reason=reason,
        estimated_cost=estimated_cost,
        notes=notes,
        recorded_by=recorded_by,
    )
    db.add(wastage)

    # Deduct from stock
    ingredient.current_stock = max(
        Decimal("0"), ingredient.current_stock - quantity
    )

    # Also create stock transaction for audit trail
    txn = StockTransaction(
        tenant_id=tenant_id,
        ingredient_id=ingredient_id,
        transaction_type="WASTE",
        quantity=quantity,
        unit_cost=ingredient.cost_per_unit,
        total_cost=estimated_cost,
        reference_type="wastage",
        reference_id=str(wastage.id),
        notes=f"Waste: {reason}",
        recorded_by=recorded_by,
    )
    db.add(txn)

    await db.flush()
    return wastage


# ---------------------------------------------------------------------------
# Food Cost Report
# ---------------------------------------------------------------------------
async def calculate_food_cost(
    db: AsyncSession, tenant_id: uuid.UUID
) -> list[dict]:
    """
    Calculate food cost percentage for each dish.
    
    Food Cost % = (Total Ingredient Cost / Selling Price) × 100
    Target: < 30% for most dishes
    """
    # Get all dishes for tenant
    dish_result = await db.execute(
        select(Dish).where(Dish.tenant_id == tenant_id, Dish.is_available == True)
    )
    dishes = list(dish_result.scalars().all())

    report = []
    for dish in dishes:
        # Get recipe ingredients
        recipe_result = await db.execute(
            select(RecipeIngredient).where(RecipeIngredient.dish_id == dish.id)
        )
        recipe_ingredients = list(recipe_result.scalars().all())

        ingredient_cost = Decimal("0")
        for ri in recipe_ingredients:
            ing_result = await db.execute(
                select(Ingredient).where(Ingredient.id == ri.ingredient_id)
            )
            ingredient = ing_result.scalar_one_or_none()
            if ingredient:
                ingredient_cost += ri.quantity_per_serving * ingredient.cost_per_unit

        ingredient_cost = ingredient_cost.quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )
        food_cost_pct = (
            (ingredient_cost / dish.price * 100) if dish.price > 0 else Decimal("0")
        ).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)

        report.append({
            "dish_name": dish.name,
            "dish_id": dish.id,
            "ingredient_cost": ingredient_cost,
            "selling_price": dish.price,
            "food_cost_percentage": food_cost_pct,
            "margin": dish.price - ingredient_cost,
        })

    # Sort by food cost % descending (worst margins first)
    report.sort(key=lambda x: x["food_cost_percentage"], reverse=True)
    return report


# ---------------------------------------------------------------------------
# Supplier CRUD
# ---------------------------------------------------------------------------
async def create_supplier(
    db: AsyncSession, tenant_id: uuid.UUID, data: dict
) -> Supplier:
    """Create a new supplier."""
    supplier = Supplier(tenant_id=tenant_id, **data)
    db.add(supplier)
    await db.flush()
    return supplier


async def get_suppliers(
    db: AsyncSession, tenant_id: uuid.UUID
) -> list[Supplier]:
    """Get all suppliers for a tenant."""
    result = await db.execute(
        select(Supplier)
        .where(Supplier.tenant_id == tenant_id, Supplier.is_active == True)
        .order_by(Supplier.name)
    )
    return list(result.scalars().all())


# ---------------------------------------------------------------------------
# Purchase Order Operations
# ---------------------------------------------------------------------------
async def create_purchase_order(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    supplier_id: uuid.UUID,
    items: list[dict],
    notes: str | None = None,
    expected_delivery: datetime | None = None,
    created_by: uuid.UUID | None = None,
) -> PurchaseOrder:
    """Create a purchase order for a supplier."""
    # Calculate total
    total = sum(
        Decimal(str(item.get("qty", 0))) * Decimal(str(item.get("unit_cost", 0)))
        for item in items
    )

    # Generate PO number
    count_result = await db.execute(
        select(func.count(PurchaseOrder.id)).where(
            PurchaseOrder.tenant_id == tenant_id
        )
    )
    count = count_result.scalar() or 0
    po_number = f"PO-{count + 1:06d}"

    po = PurchaseOrder(
        tenant_id=tenant_id,
        supplier_id=supplier_id,
        po_number=po_number,
        items=items,
        total_amount=total,
        notes=notes,
        expected_delivery=expected_delivery,
        created_by=created_by,
        status="DRAFT",
    )
    db.add(po)
    await db.flush()
    return po


async def receive_purchase_order(
    db: AsyncSession,
    tenant_id: uuid.UUID,
    po_id: uuid.UUID,
    recorded_by: uuid.UUID | None = None,
) -> PurchaseOrder:
    """Mark PO as received and add stock for all items."""
    result = await db.execute(
        select(PurchaseOrder).where(
            PurchaseOrder.id == po_id,
            PurchaseOrder.tenant_id == tenant_id,
        )
    )
    po = result.scalar_one_or_none()
    if not po:
        raise ValueError("Purchase order not found")
    if po.status == "RECEIVED":
        raise ValueError("Purchase order already received")

    po.status = "RECEIVED"
    po.received_at = datetime.now(timezone.utc)

    # Add stock for each item
    for item in po.items:
        ingredient_id = item.get("ingredient_id")
        qty = Decimal(str(item.get("qty", 0)))
        unit_cost = Decimal(str(item.get("unit_cost", 0)))

        if ingredient_id and qty > 0:
            await add_stock(
                db=db,
                tenant_id=tenant_id,
                ingredient_id=uuid.UUID(ingredient_id) if isinstance(ingredient_id, str) else ingredient_id,
                quantity=qty,
                unit_cost=unit_cost,
                reference_type="purchase",
                reference_id=str(po_id),
                notes=f"PO: {po.po_number}",
                recorded_by=recorded_by,
            )

    await db.flush()
    return po
