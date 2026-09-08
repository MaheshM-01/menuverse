"""
BOM (Bill of Materials) & Multi-Level Recipe API Endpoints.
Yield factors, sub-recipes, unit conversions, proactive availability, and food costing.
"""

import uuid
from decimal import Decimal
from typing import Any

from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, and_, delete
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db
from app.db.models import (
    Admin,
    Dish,
    Ingredient,
    RecipeIngredient,
    RecipeSubRecipeLink,
    RecipeVersion,
    SubRecipe,
    SubRecipeIngredient,
    UnitConversion,
)
from app.schemas.inventory_schema import (
    BOMIngredientCreate,
    DishAvailability,
    PrepListItem,
    PrepListRequest,
    RecipeIngredientResponse,
    RecipeIngredientUpdate,
    RecipeSubRecipeLinkCreate,
    RecipeSubRecipeLinkResponse,
    RecipeVersionResponse,
    ResolvedBOMItem,
    StockCountRequest,
    StockReconciliationItem,
    StockReconciliationResponse,
    SubRecipeCreate,
    SubRecipeResponse,
    UnitConversionCreate,
    UnitConversionResponse,
)
from app.services.bom_service import bom_service

router = APIRouter(prefix="/api/v1/bom", tags=["BOM"])


# ---------------------------------------------------------------------------
# 1. Dish Recipe BOM Resolution & Management
# ---------------------------------------------------------------------------

@router.get("/dishes/{dish_id}", response_model=list[ResolvedBOMItem])
async def get_dish_bom(
    dish_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Get full resolved multi-level BOM breakdown for a dish with yield and EP cost."""
    dish_res = await db.execute(
        select(Dish).where(and_(Dish.id == dish_id, Dish.tenant_id == admin.tenant_id))
    )
    dish = dish_res.scalar_one_or_none()
    if not dish:
        raise HTTPException(status_code=404, detail="Dish not found")

    try:
        resolved = await bom_service.resolve_dish_bom(db, dish_id)
        return resolved
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/dishes/{dish_id}/ingredients", response_model=RecipeIngredientResponse, status_code=status.HTTP_201_CREATED)
async def add_recipe_ingredient(
    dish_id: uuid.UUID,
    body: BOMIngredientCreate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Add a direct ingredient to a dish's recipe with yield percentage."""
    # Verify dish ownership
    dish_res = await db.execute(
        select(Dish).where(and_(Dish.id == dish_id, Dish.tenant_id == admin.tenant_id))
    )
    dish = dish_res.scalar_one_or_none()
    if not dish:
        raise HTTPException(status_code=404, detail="Dish not found")

    # Verify ingredient ownership
    ing_res = await db.execute(
        select(Ingredient).where(and_(Ingredient.id == body.ingredient_id, Ingredient.tenant_id == admin.tenant_id))
    )
    ing = ing_res.scalar_one_or_none()
    if not ing:
        raise HTTPException(status_code=404, detail="Ingredient not found")

    # Check for existing
    dup_res = await db.execute(
        select(RecipeIngredient).where(
            and_(RecipeIngredient.dish_id == dish_id, RecipeIngredient.ingredient_id == body.ingredient_id)
        )
    )
    existing = dup_res.scalar_one_or_none()
    if existing:
        existing.quantity_per_serving = body.quantity_per_serving
        existing.unit = body.unit
        existing.yield_percentage = body.yield_percentage
        await db.commit()
        await db.refresh(existing)
        return existing

    ri = RecipeIngredient(
        dish_id=dish_id,
        ingredient_id=body.ingredient_id,
        quantity_per_serving=body.quantity_per_serving,
        unit=body.unit,
        yield_percentage=body.yield_percentage,
    )
    db.add(ri)
    await db.commit()
    await db.refresh(ri)
    return ri


@router.put("/dishes/{dish_id}/ingredients/{ingredient_id}", response_model=RecipeIngredientResponse)
async def update_recipe_ingredient(
    dish_id: uuid.UUID,
    ingredient_id: uuid.UUID,
    body: RecipeIngredientUpdate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Update quantity, unit, or yield percentage for a dish recipe ingredient."""
    stmt = (
        select(RecipeIngredient)
        .join(Dish, RecipeIngredient.dish_id == Dish.id)
        .where(
            and_(
                RecipeIngredient.dish_id == dish_id,
                RecipeIngredient.ingredient_id == ingredient_id,
                Dish.tenant_id == admin.tenant_id,
            )
        )
    )
    res = await db.execute(stmt)
    ri = res.scalar_one_or_none()
    if not ri:
        raise HTTPException(status_code=404, detail="Recipe ingredient not found")

    if body.quantity_per_serving is not None:
        ri.quantity_per_serving = body.quantity_per_serving
    if body.unit is not None:
        ri.unit = body.unit
    if body.yield_percentage is not None:
        ri.yield_percentage = body.yield_percentage

    await db.commit()
    await db.refresh(ri)
    return ri


@router.delete("/dishes/{dish_id}/ingredients/{ingredient_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_recipe_ingredient(
    dish_id: uuid.UUID,
    ingredient_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Remove an ingredient from a dish's recipe."""
    stmt = (
        select(RecipeIngredient)
        .join(Dish, RecipeIngredient.dish_id == Dish.id)
        .where(
            and_(
                RecipeIngredient.dish_id == dish_id,
                RecipeIngredient.ingredient_id == ingredient_id,
                Dish.tenant_id == admin.tenant_id,
            )
        )
    )
    res = await db.execute(stmt)
    ri = res.scalar_one_or_none()
    if not ri:
        raise HTTPException(status_code=404, detail="Recipe ingredient not found")

    await db.delete(ri)
    await db.commit()
    return None


# ---------------------------------------------------------------------------
# 2. Sub-Recipes (Nested Multi-Level BOM)
# ---------------------------------------------------------------------------

@router.get("/sub-recipes", response_model=list[SubRecipeResponse])
async def list_sub_recipes(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """List all sub-recipes with their ingredients for the tenant."""
    stmt = (
        select(SubRecipe)
        .options(
            selectinload(SubRecipe.ingredients)
            .selectinload(SubRecipeIngredient.ingredient)
        )
        .where(and_(SubRecipe.tenant_id == admin.tenant_id, SubRecipe.is_active == True))
        .order_by(SubRecipe.name)
    )
    res = await db.execute(stmt)
    sub_recipes = list(res.scalars().all())

    out = []
    for sr in sub_recipes:
        ing_dtos = [
            {
                "id": si.id,
                "sub_recipe_id": si.sub_recipe_id,
                "ingredient_id": si.ingredient_id,
                "ingredient_name": si.ingredient.name if si.ingredient else None,
                "quantity": si.quantity,
                "unit": si.unit,
                "yield_percentage": si.yield_percentage,
            }
            for si in sr.ingredients
        ]
        out.append(
            SubRecipeResponse(
                id=sr.id,
                tenant_id=sr.tenant_id,
                name=sr.name,
                yield_quantity=sr.yield_quantity,
                yield_unit=sr.yield_unit,
                is_active=sr.is_active,
                created_at=sr.created_at,
                ingredients=ing_dtos,
            )
        )
    return out


@router.post("/sub-recipes", response_model=SubRecipeResponse, status_code=status.HTTP_201_CREATED)
async def create_sub_recipe(
    body: SubRecipeCreate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Create a new base sub-recipe (e.g., 'Butter Chicken Masala Base')."""
    sr = SubRecipe(
        tenant_id=admin.tenant_id,
        name=body.name,
        yield_quantity=body.yield_quantity,
        yield_unit=body.yield_unit,
        is_active=True,
    )
    db.add(sr)
    await db.flush()

    for ing_in in body.ingredients:
        si = SubRecipeIngredient(
            sub_recipe_id=sr.id,
            ingredient_id=ing_in.ingredient_id,
            quantity=ing_in.quantity,
            unit=ing_in.unit,
            yield_percentage=ing_in.yield_percentage,
        )
        db.add(si)

    await db.commit()

    # Re-fetch with eager loaded relationships
    refetch_stmt = (
        select(SubRecipe)
        .options(
            selectinload(SubRecipe.ingredients)
            .selectinload(SubRecipeIngredient.ingredient)
        )
        .where(SubRecipe.id == sr.id)
    )
    res = await db.execute(refetch_stmt)
    full_sr = res.scalar_one()

    ing_dtos = [
        {
            "id": si.id,
            "sub_recipe_id": si.sub_recipe_id,
            "ingredient_id": si.ingredient_id,
            "ingredient_name": si.ingredient.name if si.ingredient else None,
            "quantity": si.quantity,
            "unit": si.unit,
            "yield_percentage": si.yield_percentage,
        }
        for si in full_sr.ingredients
    ]
    return SubRecipeResponse(
        id=full_sr.id,
        tenant_id=full_sr.tenant_id,
        name=full_sr.name,
        yield_quantity=full_sr.yield_quantity,
        yield_unit=full_sr.yield_unit,
        is_active=full_sr.is_active,
        created_at=full_sr.created_at,
        ingredients=ing_dtos,
    )


@router.post("/dishes/{dish_id}/sub-recipes", response_model=RecipeSubRecipeLinkResponse, status_code=status.HTTP_201_CREATED)
async def link_sub_recipe_to_dish(
    dish_id: uuid.UUID,
    body: RecipeSubRecipeLinkCreate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Link a sub-recipe to a dish recipe (e.g. Dish uses 150g of Masala Base)."""
    dish_res = await db.execute(
        select(Dish).where(and_(Dish.id == dish_id, Dish.tenant_id == admin.tenant_id))
    )
    dish = dish_res.scalar_one_or_none()
    if not dish:
        raise HTTPException(status_code=404, detail="Dish not found")

    sr_res = await db.execute(
        select(SubRecipe).where(and_(SubRecipe.id == body.sub_recipe_id, SubRecipe.tenant_id == admin.tenant_id))
    )
    sub = sr_res.scalar_one_or_none()
    if not sub:
        raise HTTPException(status_code=404, detail="Sub-recipe not found")

    # Check for existing link
    dup_res = await db.execute(
        select(RecipeSubRecipeLink).where(
            and_(RecipeSubRecipeLink.dish_id == dish_id, RecipeSubRecipeLink.sub_recipe_id == body.sub_recipe_id)
        )
    )
    link = dup_res.scalar_one_or_none()
    if link:
        link.quantity_per_serving = body.quantity_per_serving
        link.unit = body.unit
    else:
        link = RecipeSubRecipeLink(
            dish_id=dish_id,
            sub_recipe_id=body.sub_recipe_id,
            quantity_per_serving=body.quantity_per_serving,
            unit=body.unit,
        )
        db.add(link)

    await db.commit()
    await db.refresh(link)

    return RecipeSubRecipeLinkResponse(
        id=link.id,
        dish_id=link.dish_id,
        sub_recipe_id=link.sub_recipe_id,
        sub_recipe_name=sub.name,
        quantity_per_serving=link.quantity_per_serving,
        unit=link.unit,
    )


@router.delete("/dishes/{dish_id}/sub-recipes/{sub_recipe_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unlink_sub_recipe(
    dish_id: uuid.UUID,
    sub_recipe_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Remove a sub-recipe link from a dish."""
    stmt = (
        select(RecipeSubRecipeLink)
        .join(Dish, RecipeSubRecipeLink.dish_id == Dish.id)
        .where(
            and_(
                RecipeSubRecipeLink.dish_id == dish_id,
                RecipeSubRecipeLink.sub_recipe_id == sub_recipe_id,
                Dish.tenant_id == admin.tenant_id,
            )
        )
    )
    res = await db.execute(stmt)
    link = res.scalar_one_or_none()
    if not link:
        raise HTTPException(status_code=404, detail="Sub-recipe link not found")

    await db.delete(link)
    await db.commit()
    return None


# ---------------------------------------------------------------------------
# 3. Proactive Availability & Food Cost Reports
# ---------------------------------------------------------------------------

@router.get("/availability", response_model=list[DishAvailability])
async def check_availability(
    dish_ids: str | None = Query(None, description="Comma-separated dish UUIDs"),
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Check remaining servings possible based on current stock bottlenecks."""
    parsed_ids = None
    if dish_ids:
        try:
            parsed_ids = [uuid.UUID(d.strip()) for d in dish_ids.split(",") if d.strip()]
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid dish UUID in query")

    return await bom_service.bulk_availability_check(db, admin.tenant_id, parsed_ids)


@router.get("/food-cost-report")
async def get_food_cost_report(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Yield-adjusted food cost % report across all dishes."""
    return await bom_service.calculate_food_cost(db, admin.tenant_id)


# ---------------------------------------------------------------------------
# 4. Production Prep List & Physical Stock Reconciliation
# ---------------------------------------------------------------------------

@router.post("/prep-list", response_model=list[PrepListItem])
async def generate_prep_list(
    body: PrepListRequest,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Generate ingredient prep list and shortfall based on expected order counts."""
    return await bom_service.generate_prep_list(db, admin.tenant_id, body.expected_orders)


@router.post("/stock-count", response_model=StockReconciliationResponse)
async def reconcile_stock_count(
    body: StockCountRequest,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Physical inventory audit reconciliation."""
    entries = [e.model_dump() for e in body.physical_counts]
    txns = await bom_service.reconcile_stock(
        db=db,
        tenant_id=admin.tenant_id,
        physical_counts=entries,
        recorded_by=admin.id,
    )
    await db.commit()

    # Build response items
    items_out = []
    for entry in body.physical_counts:
        ing_res = await db.execute(
            select(Ingredient).where(and_(Ingredient.id == entry.ingredient_id, Ingredient.tenant_id == admin.tenant_id))
        )
        ing = ing_res.scalar_one_or_none()
        if ing:
            items_out.append(
                StockReconciliationItem(
                    ingredient_id=ing.id,
                    ingredient_name=ing.name,
                    system_stock=ing.current_stock,
                    actual_quantity=entry.actual_quantity,
                    difference=entry.actual_quantity - ing.current_stock,
                    transaction_type="ADJUST",
                    unit=ing.unit,
                )
            )

    return StockReconciliationResponse(
        reconciled_at=datetime.now(timezone.utc),
        total_adjustments=len(txns),
        items=items_out,
    )


# ---------------------------------------------------------------------------
# 5. Recipe Snapshots & Historical Versions
# ---------------------------------------------------------------------------

@router.post("/dishes/{dish_id}/snapshot", response_model=RecipeVersionResponse, status_code=status.HTTP_201_CREATED)
async def create_recipe_snapshot(
    dish_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Freeze current recipe version for historical cost auditing."""
    dish_res = await db.execute(
        select(Dish).where(and_(Dish.id == dish_id, Dish.tenant_id == admin.tenant_id))
    )
    dish = dish_res.scalar_one_or_none()
    if not dish:
        raise HTTPException(status_code=404, detail="Dish not found")

    snapshot = await bom_service.snapshot_recipe(db, dish_id, admin.id)
    await db.commit()
    await db.refresh(snapshot)
    return snapshot


@router.get("/dishes/{dish_id}/versions", response_model=list[RecipeVersionResponse])
async def list_recipe_versions(
    dish_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """List historical recipe snapshots for a dish."""
    stmt = (
        select(RecipeVersion)
        .where(RecipeVersion.dish_id == dish_id)
        .order_by(RecipeVersion.version_number.desc())
    )
    res = await db.execute(stmt)
    return list(res.scalars().all())


# ---------------------------------------------------------------------------
# 6. Unit Conversions
# ---------------------------------------------------------------------------

@router.get("/unit-conversions", response_model=list[UnitConversionResponse])
async def list_unit_conversions(
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """List available unit conversions (global + tenant specific)."""
    stmt = (
        select(UnitConversion)
        .where(
            (UnitConversion.tenant_id == admin.tenant_id) | (UnitConversion.tenant_id.is_(None))
        )
        .order_by(UnitConversion.from_unit, UnitConversion.to_unit)
    )
    res = await db.execute(stmt)
    return list(res.scalars().all())


@router.post("/unit-conversions", response_model=UnitConversionResponse, status_code=status.HTTP_201_CREATED)
async def create_unit_conversion(
    body: UnitConversionCreate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Add tenant-specific unit conversion (e.g. crate -> 12 kg)."""
    conv = UnitConversion(
        tenant_id=admin.tenant_id,
        from_unit=body.from_unit.strip().lower(),
        to_unit=body.to_unit.strip().lower(),
        factor=body.factor,
    )
    db.add(conv)
    await db.commit()
    await db.refresh(conv)
    return conv

class BulkAdjustmentItem(BaseModel):
    ingredient_id: uuid.UUID
    actual_physical_stock: Decimal
    reason: str = "Physical Count Reconciliation"


class BulkAdjustmentRequest(BaseModel):
    adjustments: list[BulkAdjustmentItem]


@router.post("/bulk-adjust")
async def bulk_adjust_stock(
    payload: BulkAdjustmentRequest,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Atomic bulk reconciliation of physical stock counts."""
    results = []
    for item in payload.adjustments:
        res = await bom_service.record_stock_count(
            db=db,
            tenant_id=admin.tenant_id,
            ingredient_id=item.ingredient_id,
            actual_quantity=item.actual_physical_stock,
            recorded_by=admin.id,
            notes=item.reason,
        )
        results.append(res)
    await db.commit()
    return {"adjusted_count": len(results), "items": results}
