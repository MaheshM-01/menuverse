"""Menu / Dish CRUD request/response schemas."""

import uuid
from decimal import Decimal
from datetime import datetime
from pydantic import BaseModel, Field


# ---------- Nested sub-schemas ----------
class NutritionOut(BaseModel):
    protein_g: float = 0
    carbs_g: float = 0
    fat_g: float = 0
    calories: int = 0
    fiber_g: float | None = 0

    model_config = {"from_attributes": True}


class AssetOut(BaseModel):
    id: uuid.UUID
    asset_type: str
    file_path: str

    model_config = {"from_attributes": True}


class TagOut(BaseModel):
    tag_id: int
    tag_name: str | None = None


# ---------- Dish Create / Update ----------
class DishCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    description: str | None = None
    price: Decimal = Field(..., gt=0)
    category_id: int = Field(..., gt=0)
    base_prep_time_min: int = Field(10, gt=0)
    ingredients_text: str | None = None
    is_veg: bool = False
    spice_level: int = Field(0, ge=0, le=5)


class DishUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    price: Decimal | None = Field(None, gt=0)
    category_id: int | None = None
    base_prep_time_min: int | None = Field(None, gt=0)
    ingredients_text: str | None = None
    is_available: bool | None = None
    is_veg: bool | None = None
    spice_level: int | None = Field(None, ge=0, le=5)


# ---------- Dish Response ----------
class DishResponse(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    price: Decimal
    category_id: int
    base_prep_time_min: int
    is_available: bool
    is_veg: bool
    spice_level: int | None
    nutrition: NutritionOut | None = None
    assets: list[AssetOut] = []

    model_config = {"from_attributes": True}


class CategoryWithDishes(BaseModel):
    id: int
    name: str
    dishes: list[DishResponse] = []

    model_config = {"from_attributes": True}


class MenuResponse(BaseModel):
    categories: list[CategoryWithDishes]
