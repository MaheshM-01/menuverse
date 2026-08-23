"""Recommendations endpoint — Apriori ML upsell suggestions."""

import uuid

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.dependencies import get_db
from app.db.models import Dish

router = APIRouter(prefix="/recommendations", tags=["Recommendations"])


@router.get("/{dish_id}")
async def get_recommendations(
    dish_id: uuid.UUID,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Return Apriori ML upsell suggestions for a given dish."""
    recommender = request.app.state.recommender
    rec_ids = recommender.get_recommendations(str(dish_id))

    if not rec_ids:
        return {"dish_id": str(dish_id), "recommendations": []}

    # Fetch recommended dish details
    try:
        rec_uuids = [uuid.UUID(rid) for rid in rec_ids]
        result = await db.execute(
            select(Dish).where(Dish.id.in_(rec_uuids), Dish.is_available == True)
        )
        dishes = result.scalars().all()
    except (ValueError, Exception):
        dishes = []

    return {
        "dish_id": str(dish_id),
        "recommendations": [
            {
                "id": str(d.id),
                "name": d.name,
                "price": str(d.price),
                "is_veg": d.is_veg,
            }
            for d in dishes
        ],
    }
