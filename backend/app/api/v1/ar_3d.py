"""
3D & AR Model API Router for Neural Bites.
GET /api/v1/ar/dishes/{dish_id}/config → returns 3D volumetric model config & WebXR links
"""

from fastapi import APIRouter, HTTPException
from app.services.ar_3d_service import ar_3d_service

router = APIRouter(prefix="/ar", tags=["Augmented Reality 3D"])


@router.get("/dishes/{dish_id}/config")
async def get_dish_3d_config(dish_id: str, dish_name: str = "Dish", is_veg: bool = False):
    """
    Fetch 3D volumetric model configuration, WebXR assets, and PBR materials for a dish.
    """
    config = ar_3d_service.get_dish_3d_config(dish_id, dish_name, is_veg)
    return config
