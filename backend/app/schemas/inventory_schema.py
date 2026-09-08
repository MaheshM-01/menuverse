"""
Inventory Schemas — Ingredients, Stock, Wastage, Suppliers, Purchase Orders.
"""

import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# Ingredients
# ---------------------------------------------------------------------------
class IngredientCreate(BaseModel):
    name: str
    category: str = "general"
    unit: str = "kg"
    cost_per_unit: Decimal = Decimal("0.00")
    current_stock: Decimal = Decimal("0.000")
    reorder_level: Decimal = Decimal("0.000")
    max_stock: Decimal | None = None
    shelf_life_days: int | None = None
    is_perishable: bool = True


class IngredientUpdate(BaseModel):
    name: str | None = None
    category: str | None = None
    unit: str | None = None
    cost_per_unit: Decimal | None = None
    reorder_level: Decimal | None = None
    max_stock: Decimal | None = None
    shelf_life_days: int | None = None
    is_perishable: bool | None = None
    is_active: bool | None = None


class IngredientResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    category: str
    unit: str
    cost_per_unit: Decimal
    current_stock: Decimal
    reorder_level: Decimal
    max_stock: Decimal | None = None
    shelf_life_days: int | None = None
    is_perishable: bool
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Recipe Ingredients
# ---------------------------------------------------------------------------
class RecipeIngredientCreate(BaseModel):
    dish_id: uuid.UUID
    ingredient_id: uuid.UUID
    quantity_per_serving: Decimal
    unit: str = "g"
    yield_percentage: Decimal = Decimal("100.00")


class RecipeIngredientUpdate(BaseModel):
    quantity_per_serving: Decimal | None = None
    unit: str | None = None
    yield_percentage: Decimal | None = None


class RecipeIngredientResponse(BaseModel):
    id: uuid.UUID
    dish_id: uuid.UUID
    ingredient_id: uuid.UUID
    quantity_per_serving: Decimal
    unit: str
    yield_percentage: Decimal

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Stock Transactions
# ---------------------------------------------------------------------------
class StockTransactionCreate(BaseModel):
    ingredient_id: uuid.UUID
    transaction_type: str = Field(..., description="IN, OUT, WASTE, ADJUST, RETURN")
    quantity: Decimal
    unit_cost: Decimal = Decimal("0.00")
    reference_type: str | None = None
    reference_id: str | None = None
    notes: str | None = None


class StockTransactionResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    ingredient_id: uuid.UUID
    transaction_type: str
    quantity: Decimal
    unit_cost: Decimal
    total_cost: Decimal
    reference_type: str | None = None
    reference_id: str | None = None
    notes: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Wastage
# ---------------------------------------------------------------------------
class WastageLogCreate(BaseModel):
    ingredient_id: uuid.UUID
    quantity: Decimal
    reason: str = Field(..., description="EXPIRED, SPOILED, OVERPRODUCTION, DAMAGED, SPILLED, OTHER")
    notes: str | None = None


class WastageLogResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    ingredient_id: uuid.UUID
    quantity: Decimal
    reason: str
    estimated_cost: Decimal
    notes: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Suppliers
# ---------------------------------------------------------------------------
class SupplierCreate(BaseModel):
    name: str
    phone: str
    contact_person: str | None = None
    email: str | None = None
    address: str | None = None
    gstin: str | None = None
    lead_time_days: int = 1


class SupplierUpdate(BaseModel):
    name: str | None = None
    phone: str | None = None
    contact_person: str | None = None
    email: str | None = None
    address: str | None = None
    gstin: str | None = None
    lead_time_days: int | None = None
    rating: Decimal | None = None
    is_active: bool | None = None


class SupplierResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    phone: str
    contact_person: str | None = None
    email: str | None = None
    address: str | None = None
    gstin: str | None = None
    lead_time_days: int
    rating: Decimal
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Purchase Orders
# ---------------------------------------------------------------------------
class PurchaseOrderCreate(BaseModel):
    supplier_id: uuid.UUID
    items: list[dict]  # [{ingredient_id, qty, unit_cost}]
    notes: str | None = None
    expected_delivery: datetime | None = None


class PurchaseOrderUpdate(BaseModel):
    status: str | None = None
    notes: str | None = None
    expected_delivery: datetime | None = None


class PurchaseOrderResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    supplier_id: uuid.UUID
    po_number: str
    status: str
    items: list[dict] | dict
    total_amount: Decimal
    notes: str | None = None
    ordered_at: datetime | None = None
    expected_delivery: datetime | None = None
    received_at: datetime | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


# ---------------------------------------------------------------------------
# Inventory Alerts
# ---------------------------------------------------------------------------
class LowStockAlert(BaseModel):
    ingredient_id: uuid.UUID
    ingredient_name: str
    current_stock: Decimal
    reorder_level: Decimal
    unit: str
    deficit: Decimal


class FoodCostReport(BaseModel):
    dish_name: str
    dish_id: uuid.UUID
    ingredient_cost: Decimal
    selling_price: Decimal
    food_cost_percentage: Decimal
    margin: Decimal


# ---------------------------------------------------------------------------
# Bill of Materials (BOM) & Multi-Level Recipe Schemas
# ---------------------------------------------------------------------------

class BOMIngredientCreate(BaseModel):
    ingredient_id: uuid.UUID
    quantity_per_serving: Decimal
    unit: str = "g"
    yield_percentage: Decimal = Decimal("100.00")


class ResolvedBOMItem(BaseModel):
    ingredient_id: uuid.UUID
    ingredient_name: str
    ep_quantity: Decimal
    yield_percentage: Decimal
    ap_quantity: Decimal
    recipe_unit: str
    stock_unit: str
    cost_per_unit: Decimal
    line_cost: Decimal


class BOMDeductionResult(BaseModel):
    success: bool
    deducted: list[dict]
    insufficient: list[dict]
    availability_alerts: list[dict]
    auto_86_dish_ids: list[uuid.UUID]
    total_cost: Decimal


class DishAvailability(BaseModel):
    dish_id: uuid.UUID
    dish_name: str
    available: bool
    servings_possible: int
    bottleneck_ingredient: str | None = None
    ingredients_detail: list[dict] = []


class SubRecipeIngredientCreate(BaseModel):
    ingredient_id: uuid.UUID
    quantity: Decimal
    unit: str = "g"
    yield_percentage: Decimal = Decimal("100.00")


class SubRecipeIngredientResponse(BaseModel):
    id: uuid.UUID
    sub_recipe_id: uuid.UUID
    ingredient_id: uuid.UUID
    ingredient_name: str | None = None
    quantity: Decimal
    unit: str
    yield_percentage: Decimal

    model_config = {"from_attributes": True}


class SubRecipeCreate(BaseModel):
    name: str
    yield_quantity: Decimal
    yield_unit: str = "g"
    ingredients: list[SubRecipeIngredientCreate] = []


class SubRecipeResponse(BaseModel):
    id: uuid.UUID
    tenant_id: uuid.UUID
    name: str
    yield_quantity: Decimal
    yield_unit: str
    is_active: bool
    created_at: datetime
    ingredients: list[SubRecipeIngredientResponse] = []

    model_config = {"from_attributes": True}


class RecipeSubRecipeLinkCreate(BaseModel):
    sub_recipe_id: uuid.UUID
    quantity_per_serving: Decimal
    unit: str = "g"


class RecipeSubRecipeLinkResponse(BaseModel):
    id: uuid.UUID
    dish_id: uuid.UUID
    sub_recipe_id: uuid.UUID
    sub_recipe_name: str | None = None
    quantity_per_serving: Decimal
    unit: str

    model_config = {"from_attributes": True}


class PrepListItem(BaseModel):
    ingredient_id: uuid.UUID
    ingredient_name: str
    total_ap_quantity: Decimal
    unit: str
    current_stock: Decimal
    shortfall: Decimal


class PrepListRequest(BaseModel):
    expected_orders: dict[str, int]


class StockCountEntry(BaseModel):
    ingredient_id: uuid.UUID
    actual_quantity: Decimal


class StockCountRequest(BaseModel):
    physical_counts: list[StockCountEntry]


class StockReconciliationItem(BaseModel):
    ingredient_id: uuid.UUID
    ingredient_name: str
    system_stock: Decimal
    actual_quantity: Decimal
    difference: Decimal
    transaction_type: str | None
    unit: str


class StockReconciliationResponse(BaseModel):
    reconciled_at: datetime
    total_adjustments: int
    items: list[StockReconciliationItem]


class RecipeVersionResponse(BaseModel):
    id: uuid.UUID
    dish_id: uuid.UUID
    version_number: int
    ingredients_snapshot: dict
    food_cost_at_snapshot: Decimal
    created_at: datetime
    created_by: uuid.UUID | None = None

    model_config = {"from_attributes": True}


class UnitConversionCreate(BaseModel):
    from_unit: str
    to_unit: str
    factor: Decimal


class UnitConversionResponse(BaseModel):
    id: int
    tenant_id: uuid.UUID | None = None
    from_unit: str
    to_unit: str
    factor: Decimal

    model_config = {"from_attributes": True}
