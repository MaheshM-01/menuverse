/**
 * StaffMenuEditorPage — Menu editing interface for staff role.
 * Staff can ONLY: Add/Edit dishes, change prices, manage categories.
 * Staff CANNOT: Access Kitchen, Floor Plan, Payments, Analytics, CRM.
 * 
 * ISOLATED PAGE — Reuses backend menu API but NOT the AdminMenuManagerPage code.
 * Does NOT disturb any existing 3D/AR functionality.
 */

import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Pencil,
  Save,
  X,
  Loader2,
  Search,
  Leaf,
  Flame,
  ChefHat,
  IndianRupee,
  Clock,
  Image,
  CheckCircle2,
  AlertCircle,
  Trash2,
  FolderPlus,
} from "lucide-react";
import { useStaffStore } from "../../store/staff-store";
import { getApiHost } from "../../lib/api";

interface Category {
  id: number;
  name: string;
  sort_order: number;
  dishes_count?: number;
}

interface Dish {
  id: string;
  name: string;
  description: string | null;
  price: string;
  category_id: number;
  is_veg: boolean;
  is_available: boolean;
  spice_level: number;
  base_prep_time_min: number;
  ingredients_text: string | null;
}

type EditMode = "idle" | "add-dish" | "edit-dish" | "add-category";

export default function StaffMenuEditorPage() {
  const { accessToken, tenantSlug } = useStaffStore();
  const [categories, setCategories] = useState<Category[]>([]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editMode, setEditMode] = useState<EditMode>("idle");
  const [editingDish, setEditingDish] = useState<Partial<Dish> | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<number | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [toast, setToast] = useState<{ type: "success" | "error"; msg: string } | null>(null);

  const apiHeaders = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${accessToken}`,
  };

  const showToast = (type: "success" | "error", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 3000);
  };

  const loadMenu = useCallback(async () => {
    try {
      const res = await fetch(
        `${getApiHost()}/api/v1/menu?tenant_slug=${tenantSlug}`
      );
      const data = await res.json();
      const cats = data.categories || [];
      setCategories(cats.map((c: any) => ({ id: c.id, name: c.name, sort_order: c.sort_order, dishes_count: c.dishes?.length || 0 })));
      setDishes(cats.flatMap((c: any) => c.dishes || []));
    } catch {
      showToast("error", "Failed to load menu");
    } finally {
      setLoading(false);
    }
  }, [tenantSlug]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const filteredDishes = dishes.filter((d) => {
    const matchCategory = selectedCategory === "all" || d.category_id === selectedCategory;
    const matchSearch = !searchQuery.trim() || d.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch;
  });

  const handleSaveDish = async () => {
    if (!editingDish?.name?.trim() || !editingDish?.price) {
      showToast("error", "Name and price are required");
      return;
    }
    setSaving(true);
    try {
      const isNew = editMode === "add-dish";
      const url = isNew
        ? `${getApiHost()}/api/v1/menu/dishes?tenant_slug=${tenantSlug}`
        : `${getApiHost()}/api/v1/menu/dishes/${editingDish.id}?tenant_slug=${tenantSlug}`;

      const payload = {
        name: editingDish.name!.trim(),
        description: editingDish.description || "",
        price: parseFloat(editingDish.price as string),
        category_id: editingDish.category_id || categories[0]?.id,
        is_veg: editingDish.is_veg ?? false,
        is_available: editingDish.is_available ?? true,
        spice_level: editingDish.spice_level ?? 2,
        base_prep_time_min: editingDish.base_prep_time_min ?? 15,
        ingredients_text: editingDish.ingredients_text || "",
      };

      const res = await fetch(url, {
        method: isNew ? "POST" : "PUT",
        headers: apiHeaders,
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error("Save failed");

      showToast("success", isNew ? "Dish added!" : "Dish updated!");
      setEditMode("idle");
      setEditingDish(null);
      await loadMenu();
    } catch {
      showToast("error", "Failed to save dish");
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async () => {
    if (!newCategoryName.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(
        `${getApiHost()}/api/v1/menu/categories?tenant_slug=${tenantSlug}`,
        {
          method: "POST",
          headers: apiHeaders,
          body: JSON.stringify({ name: newCategoryName.trim() }),
        }
      );
      if (!res.ok) throw new Error("Failed");
      showToast("success", "Category added!");
      setNewCategoryName("");
      setEditMode("idle");
      await loadMenu();
    } catch {
      showToast("error", "Failed to add category");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12">
        <Loader2 size={32} className="animate-spin text-emerald-400" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-4xl mx-auto">
      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl shadow-2xl text-sm font-semibold ${
              toast.type === "success"
                ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
                : "bg-red-500/20 border border-red-500/40 text-red-300"
            }`}
          >
            {toast.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            {toast.msg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Title + Actions */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-xl font-extrabold text-white flex items-center gap-2">
            <ChefHat size={24} className="text-emerald-400" />
            Menu Editor
          </h1>
          <p className="text-xs text-gray-400 mt-1">
            {dishes.length} dishes across {categories.length} categories
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setEditMode("add-category");
              setNewCategoryName("");
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-gray-300 hover:bg-white/10 cursor-pointer transition-colors"
          >
            <FolderPlus size={14} />
            Add Category
          </button>
          <button
            onClick={() => {
              setEditMode("add-dish");
              setEditingDish({
                name: "",
                description: "",
                price: "",
                category_id: categories[0]?.id,
                is_veg: false,
                is_available: true,
                spice_level: 2,
                base_prep_time_min: 15,
                ingredients_text: "",
              });
            }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold shadow-lg shadow-emerald-500/25 cursor-pointer hover:from-emerald-500 hover:to-teal-500 transition-all"
          >
            <Plus size={14} />
            Add Dish
          </button>
        </div>
      </div>

      {/* Search + Category Filter */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search dishes..."
            className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-emerald-500/50"
          />
        </div>
      </div>

      {/* Category Tabs */}
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        <button
          onClick={() => setSelectedCategory("all")}
          className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
            selectedCategory === "all"
              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
              : "bg-white/5 text-gray-400 border border-transparent hover:bg-white/10"
          }`}
        >
          All ({dishes.length})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
              selectedCategory === cat.id
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                : "bg-white/5 text-gray-400 border border-transparent hover:bg-white/10"
            }`}
          >
            {cat.name} ({cat.dishes_count || 0})
          </button>
        ))}
      </div>

      {/* Add Category Modal */}
      <AnimatePresence>
        {editMode === "add-category" && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="glass rounded-xl p-4 border border-emerald-500/20"
          >
            <h3 className="text-sm font-bold text-white mb-3">New Category</h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Category name..."
                className="flex-1 px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-emerald-500/50"
              />
              <button
                onClick={handleAddCategory}
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : "Add"}
              </button>
              <button
                onClick={() => setEditMode("idle")}
                className="px-3 py-2 rounded-lg bg-white/5 text-gray-400 text-xs cursor-pointer hover:bg-white/10"
              >
                <X size={14} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dish Editor Modal */}
      <AnimatePresence>
        {(editMode === "add-dish" || editMode === "edit-dish") && editingDish && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="glass rounded-2xl p-6 border border-emerald-500/20 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {editMode === "add-dish" ? "Add New Dish" : "Edit Dish"}
              </h3>
              <button
                onClick={() => { setEditMode("idle"); setEditingDish(null); }}
                className="p-1.5 rounded-lg hover:bg-white/5 text-gray-400 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Dish Name *</label>
                <input
                  type="text"
                  value={editingDish.name || ""}
                  onChange={(e) => setEditingDish({ ...editingDish, name: e.target.value })}
                  placeholder="e.g., Butter Chicken"
                  className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-emerald-500/50"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Price (₹) *</label>
                <div className="relative">
                  <IndianRupee size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="number"
                    value={editingDish.price || ""}
                    onChange={(e) => setEditingDish({ ...editingDish, price: e.target.value })}
                    placeholder="299"
                    className="w-full pl-8 pr-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-gray-400 mb-1 block">Description</label>
                <textarea
                  value={editingDish.description || ""}
                  onChange={(e) => setEditingDish({ ...editingDish, description: e.target.value })}
                  placeholder="A rich and creamy butter chicken..."
                  rows={2}
                  className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder:text-gray-500 focus:outline-none focus:border-emerald-500/50 resize-none"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Category</label>
                <select
                  value={editingDish.category_id || ""}
                  onChange={(e) => setEditingDish({ ...editingDish, category_id: parseInt(e.target.value) })}
                  className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-500/50"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id} className="bg-[#1A1A1A]">
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Prep Time (min)</label>
                <div className="relative">
                  <Clock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
                  <input
                    type="number"
                    value={editingDish.base_prep_time_min ?? 15}
                    onChange={(e) => setEditingDish({ ...editingDish, base_prep_time_min: parseInt(e.target.value) || 15 })}
                    className="w-full pl-8 pr-3 py-2.5 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Spice Level (0-5)</label>
                <input
                  type="range"
                  min={0}
                  max={5}
                  value={editingDish.spice_level ?? 2}
                  onChange={(e) => setEditingDish({ ...editingDish, spice_level: parseInt(e.target.value) })}
                  className="w-full accent-emerald-500"
                />
                <p className="text-xs text-gray-500 mt-0.5">{editingDish.spice_level ?? 2}/5</p>
              </div>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingDish.is_veg ?? false}
                    onChange={(e) => setEditingDish({ ...editingDish, is_veg: e.target.checked })}
                    className="accent-emerald-500"
                  />
                  <span className="text-xs text-gray-300 flex items-center gap-1">
                    <Leaf size={12} className="text-emerald-400" /> Vegetarian
                  </span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingDish.is_available ?? true}
                    onChange={(e) => setEditingDish({ ...editingDish, is_available: e.target.checked })}
                    className="accent-emerald-500"
                  />
                  <span className="text-xs text-gray-300">Available</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => { setEditMode("idle"); setEditingDish(null); }}
                className="px-4 py-2 rounded-xl bg-white/5 text-gray-400 text-xs font-semibold cursor-pointer hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveDish}
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 text-white text-xs font-bold cursor-pointer shadow-lg shadow-emerald-500/25 disabled:opacity-50 flex items-center gap-1.5"
              >
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                {editMode === "add-dish" ? "Add Dish" : "Save Changes"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dish List Table */}
      <div className="space-y-2">
        {filteredDishes.length === 0 && (
          <div className="text-center py-12">
            <ChefHat size={40} className="text-gray-600 mx-auto mb-3" />
            <p className="text-sm text-gray-500">No dishes found</p>
          </div>
        )}

        {filteredDishes.map((dish) => (
          <motion.div
            key={dish.id}
            layout
            className="glass rounded-xl p-4 flex items-center justify-between gap-4 border border-white/5 hover:border-emerald-500/20 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs flex-shrink-0 ${
                  dish.is_veg
                    ? "bg-emerald-500/20 text-emerald-400"
                    : "bg-red-500/20 text-red-400"
                }`}
              >
                {dish.is_veg ? <Leaf size={13} /> : <Flame size={13} />}
              </span>
              <div className="min-w-0">
                <h4 className="text-sm font-semibold text-white truncate">
                  {dish.name}
                </h4>
                <p className="text-xs text-gray-500 truncate">
                  {categories.find((c) => c.id === dish.category_id)?.name || "Uncategorized"} • {dish.base_prep_time_min}min
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-shrink-0">
              <span className="text-sm font-bold text-emerald-300">
                ₹{parseFloat(dish.price).toFixed(0)}
              </span>
              <span
                className={`w-2 h-2 rounded-full ${
                  dish.is_available ? "bg-emerald-400" : "bg-red-400"
                }`}
                title={dish.is_available ? "Available" : "Unavailable"}
              />
              <button
                onClick={() => {
                  setEditMode("edit-dish");
                  setEditingDish({ ...dish });
                }}
                className="p-2 rounded-lg hover:bg-white/5 text-gray-400 hover:text-emerald-400 cursor-pointer transition-colors"
                title="Edit dish"
              >
                <Pencil size={14} />
              </button>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
