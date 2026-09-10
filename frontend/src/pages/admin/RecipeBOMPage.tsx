import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  BookOpen,
  Plus,
  Layers,
  Scale,
  ClipboardList,
  History,
  Trash2,
  Edit2,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Search,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  Percent,
  DollarSign,
  Package,
  FileSpreadsheet,
} from "lucide-react";
import { useAdminStore } from "../../store/admin-store";
import { DailyExpenseLedger } from "../../components/inventory/DailyExpenseLedger";

interface Ingredient {
  id: string;
  name: string;
  unit: string;
  cost_per_unit: string | number;
  current_stock: string | number;
}

interface ResolvedBOMItem {
  ingredient_id: string;
  ingredient_name: string;
  ep_quantity: number;
  yield_percentage: number;
  ap_quantity: number;
  recipe_unit: string;
  stock_unit: string;
  cost_per_unit: number;
  line_cost: number;
}

interface SubRecipeItem {
  id: string;
  name: string;
  yield_quantity: number;
  yield_unit: string;
  is_active: boolean;
  ingredients: {
    id: string;
    ingredient_id: string;
    ingredient_name: string;
    quantity: number;
    unit: string;
    yield_percentage: number;
  }[];
}

interface LinkedSubRecipe {
  id: string;
  dish_id: string;
  sub_recipe_id: string;
  sub_recipe_name?: string;
  quantity_per_serving: number;
  unit: string;
}

interface PrepListItem {
  ingredient_id: string;
  ingredient_name: string;
  total_ap_quantity: string;
  unit: string;
  current_stock: string;
  shortfall: string;
}

export default function RecipeBOMPage() {
  const [searchParams] = useSearchParams();
  const preselectedDishId = searchParams.get("dishId") || "";

  const { jwt } = useAdminStore();
  const [activeTab, setActiveTab] = useState<"builder" | "subrecipes" | "prep" | "audit" | "mandi_ledger">("builder");

  // State
  const [dishes, setDishes] = useState<any[]>([]);
  const [selectedDishId, setSelectedDishId] = useState<string>(preselectedDishId);
  const [allIngredients, setAllIngredients] = useState<Ingredient[]>([]);
  const [resolvedBOM, setResolvedBOM] = useState<ResolvedBOMItem[]>([]);
  const [subRecipes, setSubRecipes] = useState<SubRecipeItem[]>([]);
  const [linkedSubRecipes, setLinkedSubRecipes] = useState<LinkedSubRecipe[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  // Modals & forms
  const [showAddIngModal, setShowAddIngModal] = useState(false);
  const [newIngId, setNewIngId] = useState("");
  const [newEpQty, setNewEpQty] = useState("");
  const [newUnit, setNewUnit] = useState("g");
  const [newYieldPct, setNewYieldPct] = useState("100");

  const [showAddSubModal, setShowAddSubModal] = useState(false);
  const [selectedSubId, setSelectedSubId] = useState("");
  const [subServingQty, setSubServingQty] = useState("");
  const [subServingUnit, setSubServingUnit] = useState("g");

  // Create Sub-recipe Modal
  const [showCreateSubRecipeModal, setShowCreateSubRecipeModal] = useState(false);
  const [subName, setSubName] = useState("");
  const [subYieldQty, setSubYieldQty] = useState("");
  const [subYieldUnit, setSubYieldUnit] = useState("g");

  // Prep sheet state
  const [prepExpectedCounts, setPrepExpectedCounts] = useState<Record<string, number>>({});
  const [prepResults, setPrepResults] = useState<PrepListItem[]>([]);
  const [prepLoading, setPrepLoading] = useState(false);

  // Stock audit state
  const [auditCounts, setAuditCounts] = useState<Record<string, string>>({});
  const [auditResult, setAuditResult] = useState<any>(null);

  const T = {
    gold: "#B8962E",
    goldLight: "#C5A23D",
    goldBg: "rgba(184,150,46,0.08)",
    goldBorder: "rgba(184,150,46,0.25)",
    textPrimary: "#1A1A1A",
    textSecondary: "#6B6B6B",
    textMuted: "#9E9E9E",
    cardBg: "#FFFFFF",
    bg: "#FDFBF7",
    border: "#E5E0D5",
    borderLight: "#EDE8DD",
    success: "#16A34A",
    danger: "#DC2626",
  };

  // 1. Initial Load: Dishes & Ingredients & Sub-Recipes
  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    if (selectedDishId) {
      loadDishBOM(selectedDishId);
    }
  }, [selectedDishId]);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const headers = { Authorization: `Bearer ${jwt}` };

      // Fetch dishes
      const dishesRes = await fetch("/api/v1/menu/dishes", { headers });
      if (dishesRes.ok) {
        const dData = await dishesRes.json();
        setDishes(dData);
        if (!selectedDishId && dData.length > 0) {
          setSelectedDishId(dData[0].id);
        }
      }

      // Fetch ingredients
      const ingRes = await fetch("/api/v1/inventory/ingredients", { headers });
      if (ingRes.ok) {
        const iData = await ingRes.json();
        setAllIngredients(iData);
      }

      // Fetch sub-recipes
      const subRes = await fetch("/api/v1/bom/sub-recipes", { headers });
      if (subRes.ok) {
        const sData = await subRes.json();
        setSubRecipes(sData);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadDishBOM = async (dishId: string) => {
    try {
      const headers = { Authorization: `Bearer ${jwt}` };
      const res = await fetch(`/api/v1/bom/dishes/${dishId}`, { headers });
      if (res.ok) {
        const data = await res.json();
        setResolvedBOM(data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Add ingredient to recipe
  const handleAddIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDishId || !newIngId || !newEpQty) return;

    try {
      const res = await fetch(`/api/v1/bom/dishes/${selectedDishId}/ingredients`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          ingredient_id: newIngId,
          quantity_per_serving: parseFloat(newEpQty),
          unit: newUnit,
          yield_percentage: parseFloat(newYieldPct) || 100,
        }),
      });

      if (res.ok) {
        setFeedback({ type: "success", msg: "Ingredient added with yield factor!" });
        setShowAddIngModal(false);
        setNewIngId("");
        setNewEpQty("");
        loadDishBOM(selectedDishId);
      } else {
        const err = await res.json();
        setFeedback({ type: "error", msg: err.detail || "Failed to add ingredient" });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message });
    }
  };

  // Remove ingredient from recipe
  const handleDeleteIngredient = async (ingId: string) => {
    if (!confirm("Remove this ingredient from recipe?")) return;
    try {
      const res = await fetch(`/api/v1/bom/dishes/${selectedDishId}/ingredients/${ingId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${jwt}` },
      });
      if (res.ok) {
        setFeedback({ type: "success", msg: "Ingredient removed." });
        loadDishBOM(selectedDishId);
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message });
    }
  };

  // Link sub-recipe
  const handleLinkSubRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDishId || !selectedSubId || !subServingQty) return;

    try {
      const res = await fetch(`/api/v1/bom/dishes/${selectedDishId}/sub-recipes`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({
          sub_recipe_id: selectedSubId,
          quantity_per_serving: parseFloat(subServingQty),
          unit: subServingUnit,
        }),
      });

      if (res.ok) {
        setFeedback({ type: "success", msg: "Sub-recipe linked to dish!" });
        setShowAddSubModal(false);
        setSelectedSubId("");
        setSubServingQty("");
        loadDishBOM(selectedDishId);
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message });
    }
  };

  // Snapshot recipe version
  const handleCreateSnapshot = async () => {
    if (!selectedDishId) return;
    try {
      const res = await fetch(`/api/v1/bom/dishes/${selectedDishId}/snapshot`, {
        method: "POST",
        headers: { Authorization: `Bearer ${jwt}` },
      });
      if (res.ok) {
        const ver = await res.json();
        setFeedback({ type: "success", msg: `Recipe Version #${ver.version_number} snapshot frozen!` });
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message });
    }
  };

  // Generate Kitchen Prep List
  const handleGeneratePrep = async () => {
    setPrepLoading(true);
    try {
      const res = await fetch("/api/v1/bom/prep-list", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({ expected_orders: prepExpectedCounts }),
      });
      if (res.ok) {
        const data = await res.json();
        setPrepResults(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setPrepLoading(false);
    }
  };

  // Submit Physical Audit Reconciliation
  const handleReconcileStock = async () => {
    const counts = Object.entries(auditCounts)
      .filter(([_, v]) => v !== "" && !isNaN(parseFloat(v)))
      .map(([id, v]) => ({
        ingredient_id: id,
        actual_quantity: parseFloat(v),
      }));

    if (counts.length === 0) {
      alert("Please enter at least one count to reconcile.");
      return;
    }

    try {
      const res = await fetch("/api/v1/bom/stock-count", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${jwt}`,
        },
        body: JSON.stringify({ physical_counts: counts }),
      });
      if (res.ok) {
        const data = await res.json();
        setAuditResult(data);
        setFeedback({ type: "success", msg: `Reconciliation logged: ${data.total_adjustments} adjustments created.` });
        fetchInitialData();
      }
    } catch (err: any) {
      setFeedback({ type: "error", msg: err.message });
    }
  };

  // Selected dish details & live food cost
  const selectedDish = dishes.find((d) => d.id === selectedDishId);
  const totalRecipeCost = resolvedBOM.reduce((acc, item) => acc + (item.line_cost || 0), 0);
  const dishPrice = selectedDish ? parseFloat(selectedDish.price) : 0;
  const foodCostPct = dishPrice > 0 ? ((totalRecipeCost / dishPrice) * 100).toFixed(1) : "0.0";
  const profitMargin = (dishPrice - totalRecipeCost).toFixed(2);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6" style={{ color: T.textPrimary }}>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-4" style={{ borderColor: T.border }}>
        <div>
          <div className="flex items-center gap-2">
            <BookOpen className="w-6 h-6" style={{ color: T.gold }} />
            <h1 className="text-2xl font-serif font-bold tracking-tight">Recipe Bill of Materials (BOM)</h1>
          </div>
          <p className="text-sm mt-1" style={{ color: T.textSecondary }}>
            Yield-aware recipe costing, multi-level prep bases, automated deduction & physical audits.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => fetchInitialData()}
            className="p-2 rounded-lg border flex items-center gap-1.5 text-xs font-medium hover:bg-black/5"
            style={{ borderColor: T.border }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {activeTab === "builder" && (
            <button
              onClick={handleCreateSnapshot}
              className="px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 hover:bg-black/5"
              style={{ borderColor: T.gold, color: T.gold }}
            >
              <History className="w-3.5 h-3.5" />
              Freeze Version
            </button>
          )}
        </div>
      </div>

      {/* Feedback banner */}
      <AnimatePresence>
        {feedback && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className={`p-3 rounded-lg flex items-center justify-between text-sm ${
              feedback.type === "success" ? "bg-emerald-50 text-emerald-800 border border-emerald-200" : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === "success" ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
              <span>{feedback.msg}</span>
            </div>
            <button onClick={() => setFeedback(null)} className="text-xs underline font-medium">Dismiss</button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tab Navigation */}
      <div className="flex border-b gap-6 text-sm font-medium" style={{ borderColor: T.border }}>
        {[
          { id: "builder", label: "Dish Recipe Builder", icon: Scale },
          { id: "subrecipes", label: "Sub-Recipes (Prep Bases)", icon: Layers },
          { id: "prep", label: "Kitchen Prep Sheet", icon: ClipboardList },
          { id: "audit", label: "Physical Stock Audit", icon: FileSpreadsheet },
          { id: "mandi_ledger", label: "Mandi Ledger & OCR", icon: TrendingUp },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`pb-3 flex items-center gap-2 relative transition-colors ${
                isActive ? "font-semibold" : "hover:text-black"
              }`}
              style={{ color: isActive ? T.gold : T.textSecondary }}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
              {isActive && (
                <motion.div
                  layoutId="activeBOMTab"
                  className="absolute bottom-0 left-0 right-0 h-0.5"
                  style={{ backgroundColor: T.gold }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DISH RECIPE BUILDER */}
      {activeTab === "builder" && (
        <div className="space-y-6">
          {/* Dish Picker Bar */}
          <div className="p-4 rounded-xl border flex flex-col md:flex-row md:items-center justify-between gap-4" style={{ backgroundColor: T.cardBg, borderColor: T.border }}>
            <div className="flex items-center gap-3 flex-1 max-w-md">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground whitespace-nowrap">
                Select Dish:
              </label>
              <select
                value={selectedDishId}
                onChange={(e) => setSelectedDishId(e.target.value)}
                className="w-full p-2.5 rounded-lg border text-sm font-medium focus:outline-none focus:ring-1"
                style={{ borderColor: T.border }}
              >
                {dishes.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} (₹{d.price})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAddIngModal(true)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm hover:opacity-90"
                style={{ backgroundColor: T.gold }}
              >
                <Plus className="w-4 h-4" />
                Add Ingredient
              </button>
              <button
                onClick={() => setShowAddSubModal(true)}
                className="px-3.5 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 hover:bg-black/5"
                style={{ borderColor: T.border }}
              >
                <Layers className="w-4 h-4" style={{ color: T.gold }} />
                Link Sub-Recipe
              </button>
            </div>
          </div>

          {/* Metric KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl border" style={{ backgroundColor: T.cardBg, borderColor: T.border }}>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Selling Price</span>
                <DollarSign className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="text-2xl font-bold font-serif mt-2">₹{dishPrice.toFixed(2)}</div>
              <div className="text-xs mt-1 text-muted-foreground">Menu retail price</div>
            </div>

            <div className="p-4 rounded-xl border" style={{ backgroundColor: T.cardBg, borderColor: T.border }}>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Yield-Adjusted Food Cost</span>
                <Package className="w-4 h-4" style={{ color: T.gold }} />
              </div>
              <div className="text-2xl font-bold font-serif mt-2">₹{totalRecipeCost.toFixed(2)}</div>
              <div className="text-xs mt-1 text-emerald-600 font-medium">As-Purchased (AP) Cost</div>
            </div>

            <div className="p-4 rounded-xl border" style={{ backgroundColor: T.cardBg, borderColor: T.border }}>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Food Cost %</span>
                <Percent className="w-4 h-4" style={{ color: parseFloat(foodCostPct) > 35 ? T.danger : T.success }} />
              </div>
              <div className="text-2xl font-bold font-serif mt-2" style={{ color: parseFloat(foodCostPct) > 35 ? T.danger : T.success }}>
                {foodCostPct}%
              </div>
              <div className="text-xs mt-1 text-muted-foreground">Target industry bench: &lt; 32%</div>
            </div>

            <div className="p-4 rounded-xl border" style={{ backgroundColor: T.cardBg, borderColor: T.border }}>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Gross Margin</span>
                <TrendingUp className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-bold font-serif mt-2 text-emerald-700">₹{profitMargin}</div>
              <div className="text-xs mt-1 text-muted-foreground">Per serving profit</div>
            </div>
          </div>

          {/* BOM Ingredients Breakdown Table */}
          <div className="rounded-xl border overflow-hidden" style={{ backgroundColor: T.cardBg, borderColor: T.border }}>
            <div className="p-4 border-b flex items-center justify-between" style={{ borderColor: T.border }}>
              <div>
                <h3 className="font-semibold text-sm">Recipe Ingredients & Yield Costing</h3>
                <p className="text-xs text-muted-foreground">
                  AP (As Purchased) quantity accounts for shrinkage, butchering, and trim yield.
                </p>
              </div>
              <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ backgroundColor: T.goldBg, color: T.gold }}>
                {resolvedBOM.length} Ingredients
              </span>
            </div>

            {resolvedBOM.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground text-sm">
                <Scale className="w-10 h-10 mx-auto mb-3 opacity-30" />
                No recipe ingredients defined yet. Click "Add Ingredient" or "Link Sub-Recipe" to construct the BOM.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase tracking-wider bg-black/[0.02] border-b" style={{ borderColor: T.border }}>
                    <tr>
                      <th className="px-4 py-3">Ingredient</th>
                      <th className="px-4 py-3">EP Qty (Serving)</th>
                      <th className="px-4 py-3">Yield %</th>
                      <th className="px-4 py-3">AP Required (Stock)</th>
                      <th className="px-4 py-3">Unit Cost</th>
                      <th className="px-4 py-3">Line Cost</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: T.border }}>
                    {resolvedBOM.map((item) => (
                      <tr key={item.ingredient_id} className="hover:bg-black/[0.01]">
                        <td className="px-4 py-3 font-medium">
                          {item.ingredient_name}
                        </td>
                        <td className="px-4 py-3">
                          {item.ep_quantity} {item.recipe_unit}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-semibold ${
                              item.yield_percentage < 100 ? "bg-amber-50 text-amber-800 border border-amber-200" : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {item.yield_percentage}%
                          </span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs">
                          {item.ap_quantity.toFixed(4)} {item.stock_unit}
                        </td>
                        <td className="px-4 py-3">
                          ₹{item.cost_per_unit} / {item.stock_unit}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-700">
                          ₹{item.line_cost.toFixed(2)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={() => handleDeleteIngredient(item.ingredient_id)}
                            className="p-1 text-red-500 hover:bg-red-50 rounded"
                            title="Remove Ingredient"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SUB-RECIPES */}
      {activeTab === "subrecipes" && (
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: T.border }}>
            <div>
              <h3 className="font-semibold text-base">Multi-Level Sub-Recipes</h3>
              <p className="text-xs text-muted-foreground">
                Base sauces, stocks, doughs, and marinades prepared in batch yields.
              </p>
            </div>
            <button
              onClick={() => setShowCreateSubRecipeModal(true)}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5"
              style={{ backgroundColor: T.gold }}
            >
              <Plus className="w-4 h-4" />
              Create Sub-Recipe
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {subRecipes.map((sub) => (
              <div key={sub.id} className="p-4 rounded-xl border space-y-3" style={{ backgroundColor: T.cardBg, borderColor: T.border }}>
                <div className="flex items-center justify-between">
                  <h4 className="font-serif font-bold text-base">{sub.name}</h4>
                  <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ backgroundColor: T.goldBg, color: T.gold }}>
                    Batch Yield: {sub.yield_quantity} {sub.yield_unit}
                  </span>
                </div>

                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground pt-1">
                  Batch Ingredients:
                </div>
                <div className="space-y-1.5">
                  {sub.ingredients.map((ing) => (
                    <div key={ing.id} className="flex items-center justify-between text-xs py-1 border-b last:border-none" style={{ borderColor: T.borderLight }}>
                      <span>{ing.ingredient_name || "Ingredient"}</span>
                      <span className="font-mono text-muted-foreground">
                        {ing.quantity} {ing.unit} (Yield {ing.yield_percentage}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: KITCHEN PRODUCTION PREP SHEET */}
      {activeTab === "prep" && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl border space-y-4" style={{ backgroundColor: T.cardBg, borderColor: T.border }}>
            <div>
              <h3 className="font-semibold text-sm">Shift Forecast Calculator</h3>
              <p className="text-xs text-muted-foreground">
                Enter expected dish orders for tonight's dinner shift to calculate required raw materials and shortages.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {dishes.map((d) => (
                <div key={d.id} className="flex items-center justify-between p-2.5 rounded-lg border text-xs" style={{ borderColor: T.border }}>
                  <span className="font-medium truncate max-w-[150px]">{d.name}</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={prepExpectedCounts[d.id] || ""}
                      onChange={(e) =>
                        setPrepExpectedCounts({
                          ...prepExpectedCounts,
                          [d.id]: parseInt(e.target.value) || 0,
                        })
                      }
                      className="w-16 p-1 rounded border text-center font-bold text-sm"
                      style={{ borderColor: T.border }}
                    />
                    <span className="text-muted-foreground">orders</span>
                  </div>
                </div>
              ))}
            </div>

            <button
              onClick={handleGeneratePrep}
              disabled={prepLoading}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5"
              style={{ backgroundColor: T.gold }}
            >
              <ClipboardList className="w-4 h-4" />
              {prepLoading ? "Calculating Prep Sheet..." : "Calculate Production Sheet"}
            </button>
          </div>

          {/* Results Table */}
          {prepResults.length > 0 && (
            <div className="rounded-xl border overflow-hidden" style={{ backgroundColor: T.cardBg, borderColor: T.border }}>
              <div className="p-4 border-b" style={{ borderColor: T.border }}>
                <h4 className="font-semibold text-sm">Shift Material Prep List</h4>
              </div>
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wider bg-black/[0.02] border-b" style={{ borderColor: T.border }}>
                  <tr>
                    <th className="px-4 py-3">Ingredient</th>
                    <th className="px-4 py-3">Required for Shift</th>
                    <th className="px-4 py-3">Current Stock</th>
                    <th className="px-4 py-3">Shortfall (To Prep/Order)</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: T.border }}>
                  {prepResults.map((p) => {
                    const hasShortfall = parseFloat(p.shortfall) > 0;
                    return (
                      <tr key={p.ingredient_id} className={hasShortfall ? "bg-red-50/50" : ""}>
                        <td className="px-4 py-3 font-medium">{p.ingredient_name}</td>
                        <td className="px-4 py-3 font-mono font-semibold">
                          {parseFloat(p.total_ap_quantity).toFixed(2)} {p.unit}
                        </td>
                        <td className="px-4 py-3 font-mono">
                          {parseFloat(p.current_stock).toFixed(2)} {p.unit}
                        </td>
                        <td className="px-4 py-3 font-mono font-bold" style={{ color: hasShortfall ? T.danger : T.success }}>
                          {parseFloat(p.shortfall) > 0 ? `-${parseFloat(p.shortfall).toFixed(2)} ${p.unit}` : "Covered"}
                        </td>
                        <td className="px-4 py-3">
                          {hasShortfall ? (
                            <span className="px-2 py-0.5 rounded text-xs font-bold bg-red-100 text-red-800">
                              Order/Prep Needed
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 text-emerald-800">
                              Stock Sufficient
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PHYSICAL STOCK AUDIT */}
      {activeTab === "audit" && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl border space-y-4" style={{ backgroundColor: T.cardBg, borderColor: T.border }}>
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-sm">Physical Inventory Audit</h3>
                <p className="text-xs text-muted-foreground">
                  Record actual physical counts. Any variance creates audit shrinkage (WASTE) or surplus adjustments.
                </p>
              </div>
              <button
                onClick={handleReconcileStock}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-white flex items-center gap-1.5 shadow-sm"
                style={{ backgroundColor: T.gold }}
              >
                <FileSpreadsheet className="w-4 h-4" />
                Commit Reconciliation
              </button>
            </div>

            <div className="rounded-lg border overflow-hidden" style={{ borderColor: T.border }}>
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase tracking-wider bg-black/[0.02] border-b" style={{ borderColor: T.border }}>
                  <tr>
                    <th className="px-4 py-3">Ingredient</th>
                    <th className="px-4 py-3">System Stock</th>
                    <th className="px-4 py-3">Actual Physical Count</th>
                    <th className="px-4 py-3">Unit</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: T.border }}>
                  {allIngredients.map((ing) => (
                    <tr key={ing.id} className="hover:bg-black/[0.01]">
                      <td className="px-4 py-2.5 font-medium">{ing.name}</td>
                      <td className="px-4 py-2.5 font-mono text-muted-foreground">
                        {parseFloat(String(ing.current_stock)).toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="number"
                          step="0.01"
                          placeholder={String(ing.current_stock)}
                          value={auditCounts[ing.id] ?? ""}
                          onChange={(e) =>
                            setAuditCounts({
                              ...auditCounts,
                              [ing.id]: e.target.value,
                            })
                          }
                          className="w-32 p-1.5 rounded border text-sm font-mono font-semibold"
                          style={{ borderColor: T.border }}
                        />
                      </td>
                      <td className="px-4 py-2.5 text-xs text-muted-foreground">{ing.unit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: MANDI LEDGER & INVOICE OCR */}
      {activeTab === "mandi_ledger" && (
        <DailyExpenseLedger />
      )}

      {/* MODAL: ADD INGREDIENT */}
      {showAddIngModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md p-6 rounded-2xl border shadow-xl space-y-4"
            style={{ backgroundColor: T.cardBg, borderColor: T.border }}
          >
            <h3 className="text-base font-serif font-bold">Add Ingredient to Recipe</h3>

            <form onSubmit={handleAddIngredient} className="space-y-3 text-sm">
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Ingredient</label>
                <select
                  value={newIngId}
                  onChange={(e) => setNewIngId(e.target.value)}
                  required
                  className="w-full mt-1 p-2 rounded-lg border text-sm"
                  style={{ borderColor: T.border }}
                >
                  <option value="">Select ingredient...</option>
                  {allIngredients.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} (Stock: {i.current_stock} {i.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">EP Qty (Edible Portion)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newEpQty}
                    onChange={(e) => setNewEpQty(e.target.value)}
                    placeholder="e.g. 200"
                    className="w-full mt-1 p-2 rounded-lg border text-sm"
                    style={{ borderColor: T.border }}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Unit</label>
                  <select
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    className="w-full mt-1 p-2 rounded-lg border text-sm"
                    style={{ borderColor: T.border }}
                  >
                    <option value="g">Grams (g)</option>
                    <option value="kg">Kilograms (kg)</option>
                    <option value="ml">Milliliters (ml)</option>
                    <option value="l">Liters (l)</option>
                    <option value="piece">Piece / Pcs</option>
                    <option value="tbsp">Tablespoon (tbsp)</option>
                    <option value="tsp">Teaspoon (tsp)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground">
                  Yield % (100 = no waste, 75 = 25% shrinkage)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  step="0.1"
                  value={newYieldPct}
                  onChange={(e) => setNewYieldPct(e.target.value)}
                  className="w-full mt-1 p-2 rounded-lg border text-sm"
                  style={{ borderColor: T.border }}
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddIngModal(false)}
                  className="px-3 py-1.5 rounded-lg border text-xs"
                  style={{ borderColor: T.border }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white"
                  style={{ backgroundColor: T.gold }}
                >
                  Save Ingredient
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* MODAL: LINK SUB-RECIPE */}
      {showAddSubModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-md p-6 rounded-2xl border shadow-xl space-y-4"
            style={{ backgroundColor: T.cardBg, borderColor: T.border }}
          >
            <h3 className="text-base font-serif font-bold">Link Prep Sub-Recipe</h3>

            <form onSubmit={handleLinkSubRecipe} className="space-y-3 text-sm">
              <div>
                <label className="text-xs font-semibold text-muted-foreground">Select Sub-Recipe Base</label>
                <select
                  value={selectedSubId}
                  onChange={(e) => setSelectedSubId(e.target.value)}
                  required
                  className="w-full mt-1 p-2 rounded-lg border text-sm"
                  style={{ borderColor: T.border }}
                >
                  <option value="">Select sub-recipe...</option>
                  {subRecipes.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (Yield: {s.yield_quantity} {s.yield_unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Qty Per Serving</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={subServingQty}
                    onChange={(e) => setSubServingQty(e.target.value)}
                    placeholder="e.g. 150"
                    className="w-full mt-1 p-2 rounded-lg border text-sm"
                    style={{ borderColor: T.border }}
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground">Unit</label>
                  <select
                    value={subServingUnit}
                    onChange={(e) => setSubServingUnit(e.target.value)}
                    className="w-full mt-1 p-2 rounded-lg border text-sm"
                    style={{ borderColor: T.border }}
                  >
                    <option value="g">Grams (g)</option>
                    <option value="ml">Milliliters (ml)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAddSubModal(false)}
                  className="px-3 py-1.5 rounded-lg border text-xs"
                  style={{ borderColor: T.border }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white"
                  style={{ backgroundColor: T.gold }}
                >
                  Link Base
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  );
}
