"""
Image Upload API — Upload dish photos via multipart form.
ISOLATED ROUTER — Does NOT modify any existing API routes.
"""

import uuid
from fastapi import APIRouter, Depends, File, UploadFile, HTTPException, status, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db, get_current_admin
from app.db.models import Dish, DishAsset, Tenant
from app.services.image_service import save_dish_image, delete_dish_image

router = APIRouter(prefix="/uploads", tags=["Image Uploads"])

MAX_FILE_SIZE = 5 * 1024 * 1024  # 5 MB


@router.post("/dish-image/{dish_id}")
async def upload_dish_image(
    dish_id: str,
    file: UploadFile = File(...),
    tenant_slug: str = Query(...),
    db: AsyncSession = Depends(get_db),
    admin=Depends(get_current_admin),
):
    """Upload a food photo for a dish. Converts to WebP and stores locally."""
    # Validate file type
    if file.content_type not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only JPEG, PNG, or WebP images are allowed",
        )

    # Read file bytes
    file_bytes = await file.read()
    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File too large. Max 5MB.",
        )

    # Verify dish exists
    dish_res = await db.execute(
        select(Dish).where(Dish.id == uuid.UUID(dish_id))
    )
    dish = dish_res.scalar_one_or_none()
    if not dish:
        raise HTTPException(status_code=404, detail="Dish not found")

    # Save image
    result = await save_dish_image(
        file_bytes=file_bytes,
        original_filename=file.filename or "image.jpg",
        dish_id=dish_id,
        tenant_slug=tenant_slug,
    )

    # Create DishAsset record
    asset = DishAsset(
        dish_id=uuid.UUID(dish_id),
        asset_type=result["asset_type"],
        file_path=result["file_path"],
        file_size_kb=result["file_size_kb"],
    )
    db.add(asset)
    await db.commit()
    await db.refresh(asset)

    return {
        "status": "success",
        "asset_id": str(asset.id),
        "file_path": result["file_path"],
        "file_size_kb": result["file_size_kb"],
    }


@router.delete("/dish-image/{asset_id}")
async def remove_dish_image(
    asset_id: str,
    db: AsyncSession = Depends(get_db),
    admin=Depends(get_current_admin),
):
    """Delete a dish image asset."""
    asset_res = await db.execute(
        select(DishAsset).where(DishAsset.id == uuid.UUID(asset_id))
    )
    asset = asset_res.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    await delete_dish_image(asset.file_path)
    await db.delete(asset)
    await db.commit()

    return {"status": "deleted"}
