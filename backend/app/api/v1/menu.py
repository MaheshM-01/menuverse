"""Menu endpoints — public GET + admin CRUD with file upload."""

import os
import uuid
import shutil
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.dependencies import get_current_admin, get_db
from app.core.tenant import get_current_tenant
from app.db.models import Admin, Category, Dish, DishAsset, DishNutrition, Tenant
from app.ml.rule_engine import NutritionCalculator
from app.schemas.menu_schema import (
    CategoryWithDishes,
    DishCreate,
    DishResponse,
    DishUpdate,
    MenuResponse,
)

router = APIRouter(tags=["Menu"])

UPLOAD_DIR = Path(__file__).resolve().parents[3] / "public" / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

nutrition_calc = NutritionCalculator()


# ---------- Public Endpoints ----------
@router.get("/menu", response_model=MenuResponse)
async def get_menu(
    tenant: Tenant = Depends(get_current_tenant),
    db: AsyncSession = Depends(get_db),
):
    """Return all available dishes grouped by category strictly isolated to the current tenant."""
    result = await db.execute(
        select(Category)
        .options(
            selectinload(Category.dishes).selectinload(Dish.assets),
            selectinload(Category.dishes).selectinload(Dish.nutrition),
        )
        .where(Category.tenant_id == tenant.id, Category.is_active == True)
        .order_by(Category.sort_order)
    )
    categories = result.scalars().unique().all()

    cat_list = []
    for cat in categories:
        available_dishes = [d for d in cat.dishes if d.is_available and d.tenant_id == tenant.id]
        cat_list.append(CategoryWithDishes(
            id=cat.id,
            name=cat.name,
            dishes=[DishResponse.model_validate(d) for d in available_dishes],
        ))

    return MenuResponse(categories=cat_list)


@router.get("/dishes/{dish_id}/assets")
async def get_dish_assets(dish_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    """Return photo and 3D model URLs for a dish."""
    result = await db.execute(
        select(DishAsset).where(DishAsset.dish_id == dish_id)
    )
    assets = result.scalars().all()
    return [
        {"id": str(a.id), "type": a.asset_type, "url": f"/uploads/{os.path.basename(a.file_path)}"}
        for a in assets
    ]


# ---------- Admin Endpoints (JWT Protected) ----------
@router.post("/admin/menu", response_model=DishResponse, status_code=status.HTTP_201_CREATED)
@router.post("/admin/menu/dishes", response_model=DishResponse, status_code=status.HTTP_201_CREATED)
async def create_dish(
    body: DishCreate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Create a new dish with auto-calculated nutrition and tenant ownership."""
    dish = Dish(
        id=uuid.uuid4(),
        tenant_id=admin.tenant_id,
        name=body.name,
        description=body.description,
        price=body.price,
        category_id=body.category_id,
        base_prep_time_min=body.base_prep_time_min,
        ingredients_text=body.ingredients_text,
        is_veg=body.is_veg,
        spice_level=body.spice_level,
        is_available=True,
        created_by=admin.id,
    )
    db.add(dish)

    # Auto-calculate nutrition
    if body.ingredients_text:
        macros = nutrition_calc.calculate(body.ingredients_text)
        nutrition = DishNutrition(
            dish_id=dish.id,
            protein_g=macros.protein_g,
            carbs_g=macros.carbs_g,
            fat_g=macros.fat_g,
            calories=macros.calories,
            fiber_g=macros.fiber_g,
        )
        db.add(nutrition)

    await db.flush()
    # Reload with relationships
    result = await db.execute(
        select(Dish)
        .options(selectinload(Dish.nutrition), selectinload(Dish.assets))
        .where(Dish.id == dish.id, Dish.tenant_id == admin.tenant_id)
    )
    return result.scalar_one()


@router.put("/admin/menu/{dish_id}", response_model=DishResponse)
@router.put("/admin/menu/dishes/{dish_id}", response_model=DishResponse)
async def update_dish(
    dish_id: uuid.UUID,
    body: DishUpdate,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Update dish details with strict tenant ownership check."""
    result = await db.execute(
        select(Dish)
        .options(selectinload(Dish.nutrition), selectinload(Dish.assets))
        .where(Dish.id == dish_id, Dish.tenant_id == admin.tenant_id)
    )
    dish = result.scalar_one_or_none()
    if dish is None:
        raise HTTPException(status_code=404, detail="Dish not found in your restaurant")

    update_data = body.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(dish, field, value)

    # Recalculate nutrition if ingredients changed
    if "ingredients_text" in update_data and dish.ingredients_text:
        macros = nutrition_calc.calculate(dish.ingredients_text)
        if dish.nutrition:
            dish.nutrition.protein_g = macros.protein_g
            dish.nutrition.carbs_g = macros.carbs_g
            dish.nutrition.fat_g = macros.fat_g
            dish.nutrition.calories = macros.calories
            dish.nutrition.fiber_g = macros.fiber_g
        else:
            db.add(DishNutrition(
                dish_id=dish.id,
                protein_g=macros.protein_g,
                carbs_g=macros.carbs_g,
                fat_g=macros.fat_g,
                calories=macros.calories,
                fiber_g=macros.fiber_g,
            ))

    await db.flush()
    return dish


@router.delete("/admin/menu/{dish_id}", status_code=status.HTTP_204_NO_CONTENT)
@router.delete("/admin/menu/dishes/{dish_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_dish(
    dish_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Soft-delete a dish with strict tenant check (set is_available = false)."""
    result = await db.execute(select(Dish).where(Dish.id == dish_id, Dish.tenant_id == admin.tenant_id))
    dish = result.scalar_one_or_none()
    if dish is None:
        raise HTTPException(status_code=404, detail="Dish not found in your restaurant")

    dish.is_available = False
    await db.flush()


@router.post("/admin/menu/{dish_id}/upload")
async def upload_dish_asset(
    dish_id: uuid.UUID,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """Upload a .jpg/.png photo or .glb/.usdz 3D model for a dish.
    When a photo is uploaded, automatically triggers AI 3D model generation."""
    # Validate extension
    ext = file.filename.rsplit(".", 1)[-1].lower() if file.filename else ""
    if ext not in ("jpg", "jpeg", "png", "glb", "usdz"):
        raise HTTPException(status_code=400, detail=f"Unsupported file type: .{ext}")

    # Save file
    filename = f"{dish_id}_{uuid.uuid4().hex[:8]}.{ext}"
    filepath = UPLOAD_DIR / filename
    with open(filepath, "wb") as f:
        shutil.copyfileobj(file.file, f)

    asset_type = ext if ext != "jpeg" else "jpg"
    file_size = os.path.getsize(filepath) // 1024

    # If uploading a .glb file, save directly as the active 3D model for this dish!
    if ext == "glb":
        models_3d_dir = Path(__file__).resolve().parents[3] / "public" / "models_3d"
        models_3d_dir.mkdir(parents=True, exist_ok=True)
        dish_glb_path = models_3d_dir / f"{dish_id}.glb"
        shutil.copy2(filepath, dish_glb_path)

        # Also copy to frontend public directory if it exists
        frontend_models_dir = Path(__file__).resolve().parents[4] / "frontend" / "public" / "models_3d"
        if frontend_models_dir.exists():
            shutil.copy2(filepath, frontend_models_dir / f"{dish_id}.glb")

    # DB record
    asset = DishAsset(
        id=uuid.uuid4(),
        dish_id=dish_id,
        asset_type=asset_type,
        file_path=str(filepath),
        file_size_kb=file_size,
    )
    db.add(asset)
    await db.flush()

    asset_url = f"/models_3d/{dish_id}.glb" if ext == "glb" else f"/uploads/{filename}"

    response = {
        "id": str(asset.id),
        "type": asset_type,
        "url": asset_url,
        "size_kb": file_size,
        "message": "3D GLB Model uploaded & activated successfully!" if ext == "glb" else "File uploaded successfully!",
    }

    # Auto-trigger 3D model generation for photo uploads
    if ext in ("jpg", "jpeg", "png"):
        try:
            from app.services.model3d_generator import generate_3d_model

            # Get dish name
            dish_result = await db.execute(select(Dish).where(Dish.id == dish_id))
            dish = dish_result.scalar_one_or_none()
            dish_name = dish.name if dish else "Dish"

            task_id = await generate_3d_model(
                dish_id=str(dish_id),
                image_path=str(filepath),
                dish_name=dish_name,
            )
            response["model3d_task_id"] = task_id
            response["model3d_status"] = "QUEUED"
            response["message"] = "Photo uploaded & 3D model generation started!"
        except Exception as e:
            response["model3d_error"] = str(e)
            response["message"] = "Photo uploaded. 3D generation will be available later."

    return response

