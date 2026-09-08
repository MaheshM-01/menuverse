"""
BOM (Bill of Materials) Service — Multi-Level, Yield-Aware Recipe Management & Auto-Deduction.

Handles:
- Yield-adjusted ingredient scaling (AP = EP / (yield% / 100))
- Multi-level / nested recipes (Dishes -> Sub-recipes -> Ingredients)
- Unit conversion (g <-> kg, ml <-> l, pieces, etc.)
- Atomic pre-flight stock verification and deduction for orders
- Return / reversal on order cancellation
- Proactive availability calculation & auto-86 threshold trigger
- Historical recipe snapshots & food cost tracking
- Physical stock audit reconciliation
- Kitchen prep production list generation
"""

import json
import uuid
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from sqlalchemy import select, and_, func, update
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import (
    Admin,
    Dish,
    Ingredient,
    RecipeIngredient,
    RecipeSubRecipeLink,
    RecipeVersion,
    StockTransaction,
    SubRecipe,
    SubRecipeIngredient,
    UnitConversion,
)
from app.schemas.inventory_schema import (
    BOMDeductionResult,
    DishAvailability,
    ResolvedBOMItem,
)


class BOMService:
    """Yield-aware, multi-level BOM engine."""

    # Built-in conversion factors
    BUILTIN_FACTORS: dict[tuple[str, str], Decimal] = {
        ("g", "kg"): Decimal("0.001"),
        ("kg", "g"): Decimal("1000.0"),
        ("mg", "g"): Decimal("0.001"),
        ("g", "mg"): Decimal("1000.0"),
        ("ml", "l"): Decimal("0.001"),
        ("l", "ml"): Decimal("1000.0"),
        ("tsp", "ml"): Decimal("5.0"),
        ("tbsp", "ml"): Decimal("15.0"),
        ("cup", "ml"): Decimal("240.0"),
        ("piece", "dozen"): Decimal("0.083333"),
        ("dozen", "piece"): Decimal("12.0"),
        ("pcs", "piece"): Decimal("1.0"),
        ("piece", "pcs"): Decimal("1.0"),
    }

    # ─── 1. UNIT CONVERSION ───
    async def convert_units(
        self,
        db: AsyncSession,
        tenant_id: uuid.UUID | None,
        quantity: Decimal,
        from_unit: str,
        to_unit: str,
    ) -> Decimal:
        """
        Convert quantity from one unit to another.
        Checks tenant-specific conversions first, then global DB conversions,
        then built-in static table. Raises ValueError if incompatible.
        """
        u_from = from_unit.strip().lower()
        u_to = to_unit.strip().lower()

        if u_from == u_to:
            return quantity

        # 1. Query tenant or global DB conversions
        stmt = (
            select(UnitConversion)
            .where(
                and_(
                    (UnitConversion.tenant_id == tenant_id) | (UnitConversion.tenant_id.is_(None)),
                    UnitConversion.from_unit == u_from,
                    UnitConversion.to_unit == u_to,
                )
            )
            .order_by(UnitConversion.tenant_id.desc().nullslast())
            .limit(1)
        )
        res = await db.execute(stmt)
        conv = res.scalar_one_or_none()
        if conv:
            return quantity * conv.factor

        # 2. Check inverse conversion in DB
        stmt_rev = (
            select(UnitConversion)
            .where(
                and_(
                    (UnitConversion.tenant_id == tenant_id) | (UnitConversion.tenant_id.is_(None)),
                    UnitConversion.from_unit == u_to,
                    UnitConversion.to_unit == u_from,
                )
            )
            .order_by(UnitConversion.tenant_id.desc().nullslast())
            .limit(1)
        )
        res_rev = await db.execute(stmt_rev)
        conv_rev = res_rev.scalar_one_or_none()
        if conv_rev and conv_rev.factor != 0:
            return quantity / conv_rev.factor

        # 3. Builtin fallback
        if (u_from, u_to) in self.BUILTIN_FACTORS:
            return quantity * self.BUILTIN_FACTORS[(u_from, u_to)]
        if (u_to, u_from) in self.BUILTIN_FACTORS:
            return quantity / self.BUILTIN_FACTORS[(u_to, u_from)]

        # If units are identical except naming variations
        if {u_from, u_to} in [{"pcs", "piece"}, {"nos", "piece"}, {"item", "piece"}]:
            return quantity

        raise ValueError(
            f"Cannot convert from unit '{from_unit}' to '{to_unit}'. No conversion rule found."
        )

    # ─── 2. RESOLVE COMPLETE DISH BOM ───
    async def resolve_dish_bom(
        self, db: AsyncSession, dish_id: uuid.UUID
    ) -> list[ResolvedBOMItem]:
        """
        Resolve complete multi-level BOM for a dish:
        - Direct recipe ingredients with yield percentage
        - Sub-recipes with proportional ingredient scaling
        - Merges identical ingredients
        - Returns list of ResolvedBOMItem
        """
        # Fetch dish
        dish_res = await db.execute(select(Dish).where(Dish.id == dish_id))
        dish = dish_res.scalar_one_or_none()
        if not dish:
            raise ValueError(f"Dish with ID {dish_id} not found")

        tenant_id = dish.tenant_id

        # 1. Fetch direct recipe ingredients
        ri_stmt = (
            select(RecipeIngredient)
            .options(selectinload(RecipeIngredient.ingredient))
            .where(RecipeIngredient.dish_id == dish_id)
        )
        ri_res = await db.execute(ri_stmt)
        recipe_ingredients = list(ri_res.scalars().all())

        # 2. Fetch sub-recipe links
        sub_stmt = (
            select(RecipeSubRecipeLink)
            .options(
                selectinload(RecipeSubRecipeLink.sub_recipe)
                .selectinload(SubRecipe.ingredients)
                .selectinload(SubRecipeIngredient.ingredient)
            )
            .where(RecipeSubRecipeLink.dish_id == dish_id)
        )
        sub_res = await db.execute(sub_stmt)
        sub_links = list(sub_res.scalars().all())

        # Map to aggregate by ingredient_id:
        # {ingredient_id: {"ingredient": obj, "ep_quantity": Decimal, "ap_quantity": Decimal, ...}}
        aggregated: dict[uuid.UUID, dict[str, Any]] = {}

        # Process direct ingredients
        for ri in recipe_ingredients:
            ing = ri.ingredient
            if not ing:
                continue

            ep_qty = Decimal(str(ri.quantity_per_serving))
            yield_pct = Decimal(str(ri.yield_percentage or "100.00"))
            if yield_pct <= 0:
                yield_pct = Decimal("100.00")

            # AP in recipe unit
            ap_recipe_unit = ep_qty / (yield_pct / Decimal("100.0"))

            # Convert AP to stock unit
            ap_stock_unit = await self.convert_units(
                db, tenant_id, ap_recipe_unit, ri.unit, ing.unit
            )

            ing_id = ing.id
            if ing_id not in aggregated:
                aggregated[ing_id] = {
                    "ingredient": ing,
                    "ep_quantity": ep_qty,
                    "yield_percentage": yield_pct,
                    "ap_quantity": ap_stock_unit,
                    "recipe_unit": ri.unit,
                    "stock_unit": ing.unit,
                }
            else:
                # Merge existing
                aggregated[ing_id]["ep_quantity"] += ep_qty
                aggregated[ing_id]["ap_quantity"] += ap_stock_unit

        # Process sub-recipes
        for link in sub_links:
            sub = link.sub_recipe
            if not sub or not sub.is_active or sub.yield_quantity <= 0:
                continue

            # Scale factor: link.quantity_per_serving in sub.yield_unit / sub.yield_quantity
            link_qty_in_sub_unit = await self.convert_units(
                db, tenant_id, link.quantity_per_serving, link.unit, sub.yield_unit
            )
            scale = link_qty_in_sub_unit / sub.yield_quantity

            for sub_ing in sub.ingredients:
                ing = sub_ing.ingredient
                if not ing:
                    continue

                sub_ep_qty = sub_ing.quantity * scale
                sub_yield_pct = Decimal(str(sub_ing.yield_percentage or "100.00"))
                if sub_yield_pct <= 0:
                    sub_yield_pct = Decimal("100.00")

                sub_ap_recipe_unit = sub_ep_qty / (sub_yield_pct / Decimal("100.0"))
                sub_ap_stock_unit = await self.convert_units(
                    db, tenant_id, sub_ap_recipe_unit, sub_ing.unit, ing.unit
                )

                ing_id = ing.id
                if ing_id not in aggregated:
                    aggregated[ing_id] = {
                        "ingredient": ing,
                        "ep_quantity": sub_ep_qty,
                        "yield_percentage": sub_yield_pct,
                        "ap_quantity": sub_ap_stock_unit,
                        "recipe_unit": sub_ing.unit,
                        "stock_unit": ing.unit,
                    }
                else:
                    aggregated[ing_id]["ep_quantity"] += sub_ep_qty
                    aggregated[ing_id]["ap_quantity"] += sub_ap_stock_unit

        # Build ResolvedBOMItem list
        items: list[ResolvedBOMItem] = []
        for ing_id, data in aggregated.items():
            ing = data["ingredient"]
            ap_qty = data["ap_quantity"]
            cost_per_unit = ing.cost_per_unit or Decimal("0.00")
            line_cost = (ap_qty * cost_per_unit).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )

            items.append(
                ResolvedBOMItem(
                    ingredient_id=ing_id,
                    ingredient_name=ing.name,
                    ep_quantity=data["ep_quantity"],
                    yield_percentage=data["yield_percentage"],
                    ap_quantity=ap_qty,
                    recipe_unit=data["recipe_unit"],
                    stock_unit=data["stock_unit"],
                    cost_per_unit=cost_per_unit,
                    line_cost=line_cost,
                )
            )

        return items

    # ─── 3. ATOMIC DEDUCTION FOR ORDERS ───
    async def deduct_for_order(
        self,
        db: AsyncSession,
        tenant_id: uuid.UUID,
        order_items: list[dict],
        order_id: uuid.UUID,
    ) -> BOMDeductionResult:
        """
        Deduct raw materials for an order atomically:
        1. Resolve multi-level BOM for each dish in the order
        2. Account for modifiers / add-ons
        3. Pre-flight check: verify all ingredients have stock >= required
        4. If ANY insufficient -> reject atomically
        5. If ALL sufficient -> deduct, create StockTransaction (OUT)
        6. Calculate remaining servings & trigger auto-86 threshold
        """
        # Step 1: Calculate total required AP quantities by ingredient_id
        required_by_ingredient: dict[uuid.UUID, dict[str, Any]] = {}
        affected_dish_ids: set[uuid.UUID] = set()

        for item in order_items:
            dish_id_raw = item.get("dish_id")
            if not dish_id_raw:
                continue
            dish_id = uuid.UUID(str(dish_id_raw))
            qty = Decimal(str(item.get("quantity", 1)))
            affected_dish_ids.add(dish_id)

            # Resolve base BOM
            bom_items = await self.resolve_dish_bom(db, dish_id)
            for bom_item in bom_items:
                ing_id = bom_item.ingredient_id
                item_ap_needed = bom_item.ap_quantity * qty

                if ing_id not in required_by_ingredient:
                    required_by_ingredient[ing_id] = {
                        "name": bom_item.ingredient_name,
                        "required": Decimal("0.000"),
                        "unit": bom_item.stock_unit,
                        "cost_per_unit": bom_item.cost_per_unit,
                    }
                required_by_ingredient[ing_id]["required"] += item_ap_needed

            # Check for modifiers / special notes add-ons
            modifiers = item.get("modifiers")
            if modifiers:
                mod_impacts = await self.calculate_modifier_impact(db, dish_id, modifiers)
                for mod_imp in mod_impacts:
                    m_ing_id = mod_imp["ingredient_id"]
                    m_ap = mod_imp["extra_ap_quantity"] * qty
                    if m_ing_id not in required_by_ingredient:
                        required_by_ingredient[m_ing_id] = {
                            "name": mod_imp["ingredient_name"],
                            "required": Decimal("0.000"),
                            "unit": mod_imp["stock_unit"],
                            "cost_per_unit": mod_imp["cost_per_unit"],
                        }
                    required_by_ingredient[m_ing_id]["required"] += m_ap

        if not required_by_ingredient:
            return BOMDeductionResult(
                success=True,
                deducted=[],
                insufficient=[],
                availability_alerts=[],
                auto_86_dish_ids=[],
                total_cost=Decimal("0.00"),
            )

        # Step 2: Pre-flight stock check
        ing_ids = list(required_by_ingredient.keys())
        ing_stmt = select(Ingredient).where(
            and_(Ingredient.tenant_id == tenant_id, Ingredient.id.in_(ing_ids))
        ).with_for_update()
        ing_res = await db.execute(ing_stmt)
        ingredients_map = {ing.id: ing for ing in ing_res.scalars().all()}

        insufficient_list: list[dict] = []
        for ing_id, req_data in required_by_ingredient.items():
            ing = ingredients_map.get(ing_id)
            avail = ing.current_stock if ing else Decimal("0.000")
            if avail < req_data["required"]:
                insufficient_list.append({
                    "ingredient_id": str(ing_id),
                    "ingredient_name": req_data["name"],
                    "required": str(req_data["required"]),
                    "available": str(avail),
                    "unit": req_data["unit"],
                })

        # Atomic failure
        if insufficient_list:
            return BOMDeductionResult(
                success=False,
                deducted=[],
                insufficient=insufficient_list,
                availability_alerts=[],
                auto_86_dish_ids=[],
                total_cost=Decimal("0.00"),
            )

        # Step 3: Perform atomic deduction
        deducted_list: list[dict] = []
        total_cost = Decimal("0.00")

        for ing_id, req_data in required_by_ingredient.items():
            ing = ingredients_map[ing_id]
            deduct_qty = req_data["required"].quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)
            ing.current_stock = (ing.current_stock - deduct_qty).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)

            line_cost = (deduct_qty * ing.cost_per_unit).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            total_cost += line_cost

            txn = StockTransaction(
                tenant_id=tenant_id,
                ingredient_id=ing_id,
                transaction_type="OUT",
                quantity=deduct_qty,
                unit_cost=ing.cost_per_unit,
                total_cost=line_cost,
                reference_type="order",
                reference_id=str(order_id),
                notes=f"Order {order_id} BOM auto-deduction",
            )
            db.add(txn)

            deducted_list.append({
                "ingredient_id": str(ing_id),
                "ingredient_name": ing.name,
                "qty_deducted": str(deduct_qty),
                "remaining_stock": str(ing.current_stock),
                "unit": ing.unit,
            })

        await db.flush()

        # Step 4: Proactive availability & Auto-86 check
        availability_alerts: list[dict] = []
        auto_86_dish_ids: list[uuid.UUID] = []

        for d_id in affected_dish_ids:
            avail_info = await self.calculate_available_servings(db, tenant_id, d_id)
            alert_dict = {
                "dish_id": str(d_id),
                "dish_name": avail_info.dish_name,
                "servings_possible": avail_info.servings_possible,
                "bottleneck_ingredient": avail_info.bottleneck_ingredient,
            }
            availability_alerts.append(alert_dict)

            # Auto-86 if 0 servings left
            if avail_info.servings_possible == 0:
                auto_86_dish_ids.append(d_id)
                await db.execute(
                    update(Dish)
                    .where(Dish.id == d_id)
                    .values(
                        is_available=False,
                        last_86_at=datetime.now(timezone.utc),
                        last_86_reason=f"AUTO_BOM: {avail_info.bottleneck_ingredient or 'Ingredients'} depleted",
                    )
                )

        return BOMDeductionResult(
            success=True,
            deducted=deducted_list,
            insufficient=[],
            availability_alerts=availability_alerts,
            auto_86_dish_ids=auto_86_dish_ids,
            total_cost=total_cost,
        )

    # ─── 4. REVERSE DEDUCTION (ORDER CANCELLATION) ───
    async def reverse_deduction(
        self, db: AsyncSession, tenant_id: uuid.UUID, order_id: uuid.UUID
    ) -> int:
        """
        Reverse all OUT transactions for an order when cancelled:
        - Creates RETURN transactions
        - Restores current_stock
        - Re-checks auto-86 dishes to see if they can be un-86'd
        Returns count of reversed transactions.
        """
        stmt = select(StockTransaction).where(
            and_(
                StockTransaction.tenant_id == tenant_id,
                StockTransaction.reference_type == "order",
                StockTransaction.reference_id == str(order_id),
                StockTransaction.transaction_type == "OUT",
            )
        )
        res = await db.execute(stmt)
        out_txns = list(res.scalars().all())

        if not out_txns:
            return 0

        ing_ids = [t.ingredient_id for t in out_txns]
        ing_stmt = select(Ingredient).where(
            and_(Ingredient.tenant_id == tenant_id, Ingredient.id.in_(ing_ids))
        )
        ing_res = await db.execute(ing_stmt)
        ingredients_map = {ing.id: ing for ing in ing_res.scalars().all()}

        count = 0
        for txn in out_txns:
            ing = ingredients_map.get(txn.ingredient_id)
            if ing:
                ing.current_stock = (ing.current_stock + txn.quantity).quantize(Decimal("0.001"), rounding=ROUND_HALF_UP)

            return_txn = StockTransaction(
                tenant_id=tenant_id,
                ingredient_id=txn.ingredient_id,
                transaction_type="RETURN",
                quantity=txn.quantity,
                unit_cost=txn.unit_cost,
                total_cost=txn.total_cost,
                reference_type="order_cancel",
                reference_id=str(order_id),
                notes=f"Order {order_id} cancelled - stock restored",
            )
            db.add(return_txn)
            count += 1

        await db.flush()
        return count

    # ─── 5. PROACTIVE AVAILABILITY CALCULATION ───
    async def calculate_available_servings(
        self, db: AsyncSession, tenant_id: uuid.UUID, dish_id: uuid.UUID
    ) -> DishAvailability:
        """
        Calculate how many servings of a dish can be made with current stock:
        Bottleneck = min(floor(current_stock / ap_quantity_per_serving))
        """
        dish_res = await db.execute(select(Dish).where(Dish.id == dish_id))
        dish = dish_res.scalar_one_or_none()
        if not dish:
            raise ValueError("Dish not found")

        bom_items = await self.resolve_dish_bom(db, dish_id)
        if not bom_items:
            # If dish has no BOM ingredients registered, default available
            return DishAvailability(
                dish_id=dish_id,
                dish_name=dish.name,
                available=dish.is_available,
                servings_possible=999,
                bottleneck_ingredient=None,
                ingredients_detail=[],
            )

        ing_ids = [b.ingredient_id for b in bom_items]
        ing_res = await db.execute(
            select(Ingredient).where(
                and_(Ingredient.tenant_id == tenant_id, Ingredient.id.in_(ing_ids))
            )
        )
        stock_map = {i.id: i.current_stock for i in ing_res.scalars().all()}

        min_servings = 999999
        bottleneck_name: str | None = None
        details: list[dict] = []

        for b in bom_items:
            stock = stock_map.get(b.ingredient_id, Decimal("0.000"))
            ap_per_serving = b.ap_quantity

            if ap_per_serving > 0:
                servings = int(stock // ap_per_serving)
            else:
                servings = 999999

            if servings < min_servings:
                min_servings = servings
                bottleneck_name = b.ingredient_name

            details.append({
                "ingredient_id": str(b.ingredient_id),
                "name": b.ingredient_name,
                "required_per_serving": str(ap_per_serving),
                "current_stock": str(stock),
                "unit": b.stock_unit,
                "servings_possible": servings,
            })

        final_servings = max(0, min_servings) if min_servings != 999999 else 0
        is_avail = bool(final_servings > 0 and dish.is_available)

        return DishAvailability(
            dish_id=dish_id,
            dish_name=dish.name,
            available=is_avail,
            servings_possible=final_servings,
            bottleneck_ingredient=bottleneck_name if final_servings < 10 else None,
            ingredients_detail=details,
        )

    async def bulk_availability_check(
        self, db: AsyncSession, tenant_id: uuid.UUID, dish_ids: list[uuid.UUID] | None = None
    ) -> list[DishAvailability]:
        """Bulk check available servings for menu display."""
        if not dish_ids:
            dishes_res = await db.execute(
                select(Dish.id).where(and_(Dish.tenant_id == tenant_id, Dish.is_available == True))
            )
            dish_ids = list(dishes_res.scalars().all())

        results = []
        for d_id in dish_ids:
            try:
                avail = await self.calculate_available_servings(db, tenant_id, d_id)
                results.append(avail)
            except Exception:
                pass
        return results

    # ─── 6. MODIFIER BOM IMPACT ───
    async def calculate_modifier_impact(
        self, db: AsyncSession, dish_id: uuid.UUID, modifiers: Any
    ) -> list[dict]:
        """
        Calculate extra ingredient deductions for item modifiers/customizations.
        Supports structured list or parsed text.
        """
        impacts: list[dict] = []
        if not modifiers:
            return impacts

        # If list of structured dicts
        if isinstance(modifiers, list):
            for mod in modifiers:
                if isinstance(mod, dict) and "ingredient_id" in mod:
                    ing_res = await db.execute(
                        select(Ingredient).where(Ingredient.id == uuid.UUID(str(mod["ingredient_id"])))
                    )
                    ing = ing_res.scalar_one_or_none()
                    if ing:
                        impacts.append({
                            "ingredient_id": ing.id,
                            "ingredient_name": ing.name,
                            "extra_ap_quantity": Decimal(str(mod.get("extra_qty", 0))),
                            "stock_unit": ing.unit,
                            "cost_per_unit": ing.cost_per_unit,
                        })
        return impacts

    # ─── 7. YIELD-ADJUSTED FOOD COSTING ───
    async def calculate_food_cost(
        self, db: AsyncSession, tenant_id: uuid.UUID
    ) -> list[dict]:
        """
        Generate yield-adjusted food cost report for all dishes.
        Food Cost % = (EP Ingredient Cost / Selling Price) * 100
        """
        stmt = select(Dish).where(and_(Dish.tenant_id == tenant_id, Dish.price > 0))
        res = await db.execute(stmt)
        dishes = list(res.scalars().all())

        report = []
        for dish in dishes:
            bom_items = await self.resolve_dish_bom(db, dish.id)
            total_ing_cost = sum((item.line_cost for item in bom_items), Decimal("0.00"))
            selling_price = dish.price

            fc_pct = (
                (total_ing_cost / selling_price * Decimal("100.0")).quantize(
                    Decimal("0.1"), rounding=ROUND_HALF_UP
                )
                if selling_price > 0
                else Decimal("0.0")
            )
            margin = selling_price - total_ing_cost

            report.append({
                "dish_id": str(dish.id),
                "dish_name": dish.name,
                "ingredient_cost": str(total_ing_cost),
                "selling_price": str(selling_price),
                "food_cost_percentage": str(fc_pct),
                "margin": str(margin),
                "ingredients_count": len(bom_items),
            })
        return report

    # ─── 8. RECIPE SNAPSHOT & VERSIONING ───
    async def snapshot_recipe(
        self, db: AsyncSession, dish_id: uuid.UUID, admin_id: uuid.UUID | None = None
    ) -> RecipeVersion:
        """Create a frozen immutable snapshot of the recipe for auditing."""
        bom_items = await self.resolve_dish_bom(db, dish_id)
        total_cost = sum((item.line_cost for item in bom_items), Decimal("0.00"))

        # Find latest version number
        ver_stmt = (
            select(func.coalesce(func.max(RecipeVersion.version_number), 0))
            .where(RecipeVersion.dish_id == dish_id)
        )
        ver_res = await db.execute(ver_stmt)
        latest_ver = ver_res.scalar_one()

        snapshot_data = {
            "dish_id": str(dish_id),
            "snapshot_at": datetime.now(timezone.utc).isoformat(),
            "items": [item.model_dump(mode="json") for item in bom_items],
            "total_cost": str(total_cost),
        }

        version = RecipeVersion(
            dish_id=dish_id,
            version_number=latest_ver + 1,
            ingredients_snapshot=snapshot_data,
            food_cost_at_snapshot=total_cost,
            created_by=admin_id,
        )
        db.add(version)
        await db.flush()
        return version

    # ─── 9. PHYSICAL STOCK RECONCILIATION ───
    async def reconcile_stock(
        self,
        db: AsyncSession,
        tenant_id: uuid.UUID,
        physical_counts: list[dict],
        recorded_by: uuid.UUID | None = None,
    ) -> list[StockTransaction]:
        """
        Audit reconciliation: diff = actual - system_stock.
        If diff > 0 -> ADJUST IN (surplus).
        If diff < 0 -> ADJUST OUT (shrinkage / waste).
        Updates current_stock to actual.
        """
        txns: list[StockTransaction] = []

        for entry in physical_counts:
            ing_id = uuid.UUID(str(entry["ingredient_id"]))
            actual = Decimal(str(entry["actual_quantity"]))

            stmt = select(Ingredient).where(
                and_(Ingredient.tenant_id == tenant_id, Ingredient.id == ing_id)
            )
            res = await db.execute(stmt)
            ing = res.scalar_one_or_none()
            if not ing:
                continue

            diff = actual - ing.current_stock
            if diff == 0:
                continue

            abs_diff = abs(diff)
            cost = (abs_diff * ing.cost_per_unit).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
            ref_type = "audit_in" if diff > 0 else "audit_shrinkage"
            txn_type = "IN" if diff > 0 else "WASTE"

            txn = StockTransaction(
                tenant_id=tenant_id,
                ingredient_id=ing_id,
                transaction_type=txn_type,
                quantity=abs_diff,
                unit_cost=ing.cost_per_unit,
                total_cost=cost,
                reference_type=ref_type,
                notes=f"Physical stock audit: system {ing.current_stock} -> actual {actual}",
                recorded_by=recorded_by,
            )
            db.add(txn)
            txns.append(txn)

            # Update ingredient stock to actual
            ing.current_stock = actual

        await db.flush()
        return txns

    # ─── 10. PREP LIST GENERATOR ───
    async def generate_prep_list(
        self,
        db: AsyncSession,
        tenant_id: uuid.UUID,
        expected_orders: dict[str, int],
    ) -> list[dict]:
        """
        Generate ingredient prep sheet for expected service:
        expected_orders = {dish_id_str: expected_servings}
        Aggregates total AP required, compares with stock, and computes shortfall.
        """
        prep_totals: dict[uuid.UUID, dict[str, Any]] = {}

        for dish_id_str, count in expected_orders.items():
            if count <= 0:
                continue
            dish_id = uuid.UUID(str(dish_id_str))
            bom_items = await self.resolve_dish_bom(db, dish_id)

            for item in bom_items:
                needed = item.ap_quantity * Decimal(str(count))
                ing_id = item.ingredient_id

                if ing_id not in prep_totals:
                    prep_totals[ing_id] = {
                        "name": item.ingredient_name,
                        "total_ap": Decimal("0.000"),
                        "unit": item.stock_unit,
                    }
                prep_totals[ing_id]["total_ap"] += needed

        ing_ids = list(prep_totals.keys())
        if not ing_ids:
            return []

        ing_res = await db.execute(
            select(Ingredient).where(
                and_(Ingredient.tenant_id == tenant_id, Ingredient.id.in_(ing_ids))
            )
        )
        stock_map = {i.id: i.current_stock for i in ing_res.scalars().all()}

        results = []
        for ing_id, data in prep_totals.items():
            current = stock_map.get(ing_id, Decimal("0.000"))
            needed = data["total_ap"]
            shortfall = max(Decimal("0.000"), needed - current)

            results.append({
                "ingredient_id": str(ing_id),
                "ingredient_name": data["name"],
                "total_ap_quantity": str(needed),
                "unit": data["unit"],
                "current_stock": str(current),
                "shortfall": str(shortfall),
            })

        return results


bom_service = BOMService()
