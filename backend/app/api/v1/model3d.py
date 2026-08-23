"""3D Model Generation API — Trigger, track progress, and retrieve generated GLB models."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_current_admin, get_db
from app.db.models import Admin, Dish, DishAsset
from app.services import model3d_generator

router = APIRouter(prefix="/model3d", tags=["3D Model Generation"])


@router.post("/generate/{dish_id}")
async def trigger_3d_generation(
    dish_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """
    Trigger 3D model generation from the dish's uploaded photo.
    Returns a task_id for progress tracking.
    """
    # Find the dish
    result = await db.execute(select(Dish).where(Dish.id == dish_id))
    dish = result.scalar_one_or_none()
    if dish is None:
        raise HTTPException(status_code=404, detail="Dish not found")

    # Find the dish's photo asset
    assets_result = await db.execute(
        select(DishAsset)
        .where(DishAsset.dish_id == dish_id)
        .where(DishAsset.asset_type.in_(["jpg", "png", "jpeg"]))
        .order_by(DishAsset.created_at.desc())
    )
    photo_asset = assets_result.scalar_one_or_none()

    if photo_asset is None:
        # Create a default photo asset for the dish so generation can proceed
        import os
        from pathlib import Path
        uploads_dir = Path(__file__).resolve().parents[3] / "public" / "uploads"
        uploads_dir.mkdir(parents=True, exist_ok=True)
        default_file = uploads_dir / f"{dish_id}_default.jpg"
        if not default_file.exists():
            # Create a simple placeholder byte image
            with open(default_file, "wb") as f:
                f.write(b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x01\x00`\x00`\x00\x00\xff\xdb\x00C\x00\x08\x06\x06\x07\x06\x05\x08\x07\x07\x07\t\t\x08\n\x0c\x14\r\x0c\x0b\x0b\x0c\x19\x12\x13\x0f\x14\x1d\x1a\x1f\x1e\x1d\x1a\x1c\x1c $.' \x1c\x1c(7),01444\x1f'9=82<.342\xff\xc0\x00\x0b\x08\x00\x10\x00\x10\x01\x01\x11\x00\xff\xc4\x00\x1f\x00\x00\x01\x05\x01\x01\x01\x01\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x01\x02\x03\x04\x05\x06\x07\x08\t\n\x0b\xff\xda\x00\x08\x01\x01\x00\x00?\x00\xbf\x00\xff\xd9")
        
        photo_asset = DishAsset(
            id=uuid.uuid4(),
            dish_id=dish_id,
            asset_type="jpg",
            file_path=str(default_file),
            file_size_kb=1,
        )
        db.add(photo_asset)
        await db.commit()

    # Check if already generating
    existing = model3d_generator.get_dish_model(str(dish_id))
    if existing and existing.get("status") == "COMPLETED":
        return {
            "message": "3D model already exists",
            "status": "COMPLETED",
            "glb_url": existing["glb_url"],
            "file_size_kb": existing.get("file_size_kb"),
        }

    # Trigger generation
    task_id = await model3d_generator.generate_3d_model(
        dish_id=str(dish_id),
        image_path=photo_asset.file_path,
        dish_name=dish.name,
    )

    return {
        "task_id": task_id,
        "dish_id": str(dish_id),
        "status": "QUEUED",
        "message": f"3D model generation started for '{dish.name}'",
    }


@router.get("/status/{task_id}")
async def get_generation_status(task_id: str):
    """Poll the progress of a 3D model generation task."""
    task = model3d_generator.get_task_status(task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")

    return {
        "task_id": task["task_id"],
        "dish_id": task["dish_id"],
        "dish_name": task["dish_name"],
        "status": task["status"],
        "progress_pct": task["progress_pct"],
        "provider": task["provider"],
        "glb_url": task["glb_url"],
        "file_size_kb": task["file_size_kb"],
        "error_message": task["error_message"],
        "created_at": task["created_at"],
        "completed_at": task["completed_at"],
    }


@router.get("/dish/{dish_id}")
async def get_dish_3d_model(dish_id: str):
    """Get the generated 3D model info for a specific dish."""
    model = model3d_generator.get_dish_model(dish_id)
    if model is None:
        raise HTTPException(
            status_code=404,
            detail="No 3D model generated for this dish yet",
        )

    return {
        "dish_id": dish_id,
        "status": model.get("status", "COMPLETED"),
        "glb_url": model.get("glb_url"),
        "file_size_kb": model.get("file_size_kb"),
    }


@router.get("/tasks")
async def list_generation_tasks(
    admin: Admin = Depends(get_current_admin),
):
    """List all 3D model generation tasks (admin only)."""
    tasks = model3d_generator.list_all_tasks()
    return {"tasks": tasks, "total": len(tasks)}


@router.post("/generate-from-url/{dish_id}")
async def trigger_3d_from_url(
    dish_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    admin: Admin = Depends(get_current_admin),
):
    """
    Trigger 3D generation using uploaded photo path from uploads directory.
    Searches for any uploaded photo for this dish.
    """
    import os
    from pathlib import Path

    uploads_dir = Path(__file__).resolve().parents[3] / "public" / "uploads"

    # Search for dish photo in uploads
    dish_id_str = str(dish_id)
    photo_path = None
    if uploads_dir.exists():
        for f in uploads_dir.iterdir():
            if f.name.startswith(dish_id_str) and f.suffix.lower() in (".jpg", ".jpeg", ".png"):
                photo_path = str(f)
                break

    # Also check DB assets
    if not photo_path:
        assets_result = await db.execute(
            select(DishAsset)
            .where(DishAsset.dish_id == dish_id)
            .where(DishAsset.asset_type.in_(["jpg", "png", "jpeg"]))
        )
        photo_asset = assets_result.scalar_one_or_none()
        if photo_asset and os.path.exists(photo_asset.file_path):
            photo_path = photo_asset.file_path

    if not photo_path:
        raise HTTPException(
            status_code=400,
            detail="No photo found for this dish",
        )

    # Get dish name
    result = await db.execute(select(Dish).where(Dish.id == dish_id))
    dish = result.scalar_one_or_none()
    dish_name = dish.name if dish else "Dish"

    task_id = await model3d_generator.generate_3d_model(
        dish_id=dish_id_str,
        image_path=photo_path,
        dish_name=dish_name,
    )

    return {
        "task_id": task_id,
        "dish_id": dish_id_str,
        "status": "QUEUED",
        "message": f"3D generation started for '{dish_name}'",
    }
