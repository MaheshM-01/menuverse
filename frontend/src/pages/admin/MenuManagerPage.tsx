/**
 * Admin View 4: Menu & Asset Manager
 * - Dish CRUD form (name, price, category, ingredients, prep time)
 * - Auto-nutrition preview from rule engine
 * - Sortable dish table with availability toggle
 * - Photo upload placeholder
 */

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Pencil,
  Trash2,
  Save,
  X,
  Loader2,
  UtensilsCrossed,
  Leaf,
  Flame,
  Search,
  ToggleLeft,
  ToggleRight,
  Upload,
  Box,
  CheckCircle2,
  AlertCircle,
  Image,
} from "lucide-react";
import { useAdminStore } from "../../store/admin-store";
import { menuApi, adminApi } from "../../lib/api";
import { getDishImageUrl } from "../customer/MenuPage";

interface Model3DStatus {
  taskId: string;
  status: "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
  progress: number;
  glbUrl?: string;
  error?: string;
}

interface DishFormData {
  name: string;
  description: string;
  price: string;
  category_id: string;
  base_prep_time_min: string;
  ingredients_text: string;
  is_veg: boolean;
  spice_level: string;
  image_url: string;
}

const emptyForm: DishFormData = {
  name: "",
  description: "",
  price: "",
  category_id: "",
  base_prep_time_min: "10",
  ingredients_text: "",
  is_veg: false,
  spice_level: "0",
  image_url: "",
};

export default function MenuManagerPage() {
  const { jwt } = useAdminStore();

  const [categories, setCategories] = useState<CategoryWithDishes[]>([]);
  const [allDishes, setAllDishes] = useState<DishResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<DishFormData>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Toggling availability
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Photo upload + 3D generation state
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [model3dTasks, setModel3dTasks] = useState<Map<string, Model3DStatus>>(new Map());

  useEffect(() => {
    loadMenu();
  }, []);

  const loadMenu = async () => {
    try {
      const data = (await menuApi.getMenu()) as MenuResponse;
      setCategories(data.categories);
      const dishes = data.categories.flatMap((c) => c.dishes);
      setAllDishes(dishes);
    } catch {
      // Error silently
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreate = () => {
    setForm(emptyForm);
    setEditingId(null);
    setFormError("");
    setShowForm(true);
  };

  const handleOpenEdit = (dish: DishResponse) => {
    setForm({
      name: dish.name,
      description: dish.description || "",
      price: dish.price.toString(),
      category_id: dish.category_id.toString(),
      base_prep_time_min: dish.base_prep_time_min.toString(),
      ingredients_text: "",
      is_veg: dish.is_veg,
      spice_level: (dish.spice_level || 0).toString(),
    });
    setEditingId(dish.id);
    setFormError("");
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!jwt) return;
    if (!form.name.trim() || !form.price || !form.category_id) {
      setFormError("Name, price, and category are required");
      return;
    }

    setSaving(true);
    setFormError("");

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim() || null,
        price: parseFloat(form.price),
        category_id: parseInt(form.category_id),
        base_prep_time_min: parseInt(form.base_prep_time_min) || 10,
        ingredients_text: form.ingredients_text.trim() || null,
        is_veg: form.is_veg,
        spice_level: parseInt(form.spice_level) || 0,
      };

      if (editingId) {
        await adminApi.updateDish(editingId, payload, jwt);
      } else {
        await adminApi.createDish(payload, jwt);
      }

      setShowForm(false);
      setEditingId(null);
      await loadMenu();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Save failed";
      setFormError(message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailability = async (dish: DishResponse) => {
    if (!jwt) return;
    setTogglingId(dish.id);
    try {
      await adminApi.updateDish(
        dish.id,
        { is_available: !dish.is_available },
        jwt
      );
      setAllDishes((prev) =>
        prev.map((d) =>
          d.id === dish.id ? { ...d, is_available: !d.is_available } : d
        )
      );
    } catch {
      // Error silently
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (dishId: string) => {
    if (!jwt) return;
    try {
      await adminApi.deleteDish(dishId, jwt);
      setAllDishes((prev) => prev.filter((d) => d.id !== dishId));
    } catch {
      // Error silently
    }
  };

  // ---- Photo & 3D Model GLB Upload Handler ----
  const handlePhotoUpload = async (dishId: string, file: File) => {
    if (!jwt) return;
    setUploadingId(dishId);
    try {
      const result = await adminApi.uploadDishPhoto(dishId, file, jwt) as {
        model3d_task_id?: string;
        model3d_status?: string;
        url?: string;
        type?: string;
      };

      if (file.name.toLowerCase().endsWith(".glb") || result.type === "glb") {
        setModel3dTasks((prev) => {
          const updated = new Map(prev);
          updated.set(dishId, {
            taskId: "",
            status: "COMPLETED",
            progress: 100,
            glbUrl: result.url,
          });
          return updated;
        });
      } else if (result.model3d_task_id) {
        setModel3dTasks((prev) => {
          const updated = new Map(prev);
          updated.set(dishId, {
            taskId: result.model3d_task_id!,
            status: "QUEUED",
            progress: 0,
          });
          return updated;
        });
        pollModel3DStatus(dishId, result.model3d_task_id!);
      }
    } catch (err) {
      console.error("Photo/GLB upload failed:", err);
    } finally {
      setUploadingId(null);
    }
  };

  // ---- Manual 3D Generation Trigger ----
  const handleGenerate3D = async (dishId: string) => {
    if (!jwt) return;
    try {
      const result = await adminApi.generate3DModel(dishId, jwt) as {
        task_id?: string;
        status?: string;
        glb_url?: string;
      };

      if (result.status === "COMPLETED") {
        setModel3dTasks((prev) => {
          const updated = new Map(prev);
          updated.set(dishId, {
            taskId: "",
            status: "COMPLETED",
            progress: 100,
            glbUrl: result.glb_url,
          });
          return updated;
        });
        return;
      }

      if (result.task_id) {
        setModel3dTasks((prev) => {
          const updated = new Map(prev);
          updated.set(dishId, {
            taskId: result.task_id!,
            status: "QUEUED",
            progress: 0,
          });
          return updated;
        });
        pollModel3DStatus(dishId, result.task_id!);
      }
    } catch (err) {
      console.error("3D generation trigger failed:", err);
    }
  };

  // ---- Poll 3D Generation Progress ----
  const pollModel3DStatus = async (dishId: string, taskId: string) => {
    const maxAttempts = 120;
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const status = await adminApi.get3DModelStatus(taskId) as {
          status: string;
          progress_pct: number;
          glb_url?: string;
          error_message?: string;
        };

        setModel3dTasks((prev) => {
          const updated = new Map(prev);
          updated.set(dishId, {
            taskId,
            status: status.status as Model3DStatus["status"],
            progress: status.progress_pct,
            glbUrl: status.glb_url || undefined,
            error: status.error_message || undefined,
          });
          return updated;
        });

        if (status.status === "COMPLETED" || status.status === "FAILED") {
          break;
        }
      } catch {
        break;
      }
    }
  };

  const filteredDishes = searchQuery
    ? allDishes.filter(
        (d) =>
          d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          d.description?.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : allDishes;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 size={32} className="animate-spin text-purple-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* ---- Header ---- */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h2 className="text-lg font-bold flex items-center gap-2">
            <UtensilsCrossed size={20} className="text-purple-400" />
            Menu Manager
          </h2>
          <p className="text-xs text-[var(--color-text-muted)] flex items-center gap-2 flex-wrap">
            <span>{allDishes.length} dishes across {categories.length} categories</span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-extrabold text-[11px] border border-emerald-500/30">
              ♾️ Unlimited Menu Uploads (All Plans)
            </span>
          </p>
        </div>

        <motion.button
          onClick={handleOpenCreate}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="px-5 py-2.5 rounded-xl bg-purple-600 text-white font-medium text-sm flex items-center gap-2 hover:bg-purple-500 transition-colors cursor-pointer"
        >
          <Plus size={16} />
          Add Dish
        </motion.button>
      </div>

      {/* ---- Search ---- */}
      <div className="relative">
        <Search
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search dishes..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/5 border border-[var(--color-border)] text-white text-sm placeholder:text-[var(--color-text-muted)] focus:outline-none focus:border-purple-500 transition-colors"
        />
      </div>

      {/* ---- Create/Edit Form Modal ---- */}
      <AnimatePresence>
        {showForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="glass rounded-2xl p-6 border border-purple-500/20">
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-semibold flex items-center gap-2">
                  {editingId ? (
                    <>
                      <Pencil size={16} className="text-purple-400" />
                      Edit Dish
                    </>
                  ) : (
                    <>
                      <Plus size={16} className="text-purple-400" />
                      New Dish
                    </>
                  )}
                </h3>
                <button
                  onClick={() => setShowForm(false)}
                  className="p-1.5 rounded-lg hover:bg-white/5 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Name */}
                <div>
                  <label className="block text-xs text-[var(--color-text-muted)] mb-1.5">
                    Dish Name *
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) =>
                      setForm({ ...form, name: e.target.value })
                    }
                    placeholder="Chicken Biryani"
                    className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-[var(--color-border)] text-white text-sm focus:outline-none focus:border-purple-500"
                  />
                </div>

                {/* Price */}
                <div>
                  <label className="block text-xs text-[var(--color-text-muted)] mb-1.5">
                    Price (Rs.) *
                  </label>
                  <input
                    type="number"
                    value={form.price}
                    onChange={(e) =>
                      setForm({ ...form, price: e.target.value })
                    }
                    placeholder="350"
                    className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-[var(--color-border)] text-white text-sm focus:outline-none focus:border-purple-500"
                  />
                </div>

                {/* Category */}
                <div>
                  <label className="block text-xs text-[var(--color-text-muted)] mb-1.5">
                    Category *
                  </label>
                  <select
                    value={form.category_id}
                    onChange={(e) =>
                      setForm({ ...form, category_id: e.target.value })
                    }
                    className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-[var(--color-border)] text-white text-sm focus:outline-none focus:border-purple-500"
                  >
                    <option value="" className="bg-gray-900">
                      Select category
                    </option>
                    {categories.map((cat) => (
                      <option
                        key={cat.id}
                        value={cat.id}
                        className="bg-gray-900"
                      >
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Prep Time */}
                <div>
                  <label className="block text-xs text-[var(--color-text-muted)] mb-1.5">
                    Prep Time (min)
                  </label>
                  <input
                    type="number"
                    value={form.base_prep_time_min}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        base_prep_time_min: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-[var(--color-border)] text-white text-sm focus:outline-none focus:border-purple-500"
                  />
                </div>

                {/* Description */}
                <div className="md:col-span-2">
                  <label className="block text-xs text-[var(--color-text-muted)] mb-1.5">
                    Description
                  </label>
                  <textarea
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    placeholder="Fragrant basmati rice with tender chicken..."
                    rows={2}
                    className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-[var(--color-border)] text-white text-sm focus:outline-none focus:border-purple-500 resize-none"
                  />
                </div>

                {/* Ingredients */}
                <div className="md:col-span-2">
                  <label className="block text-xs text-[var(--color-text-muted)] mb-1.5">
                    Ingredients (auto-calculates nutrition)
                  </label>
                  <input
                    type="text"
                    value={form.ingredients_text}
                    onChange={(e) =>
                      setForm({ ...form, ingredients_text: e.target.value })
                    }
                    placeholder="chicken breast 200g, basmati rice 150g, yogurt 50g, onion, spices"
                    className="w-full px-3 py-2.5 rounded-lg bg-white/5 border border-[var(--color-border)] text-white text-sm focus:outline-none focus:border-purple-500"
                  />
                </div>

                {/* Veg toggle + Spice level */}
                <div className="flex items-center gap-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_veg}
                      onChange={(e) =>
                        setForm({ ...form, is_veg: e.target.checked })
                      }
                      className="sr-only"
                    />
                    <div
                      className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                        form.is_veg
                          ? "border-green-500 bg-green-500/20"
                          : "border-red-500 bg-red-500/20"
                      }`}
                    >
                      {form.is_veg ? (
                        <Leaf size={12} className="text-green-400" />
                      ) : (
                        <Flame size={12} className="text-red-400" />
                      )}
                    </div>
                    <span className="text-sm">
                      {form.is_veg ? "Vegetarian" : "Non-Veg"}
                    </span>
                  </label>
                </div>

                <div>
                  <label className="block text-xs text-[var(--color-text-muted)] mb-1.5">
                    Spice Level (0-5)
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="5"
                    value={form.spice_level}
                    onChange={(e) =>
                      setForm({ ...form, spice_level: e.target.value })
                    }
                    className="w-full accent-purple-500"
                  />
                  <div className="flex justify-between text-[10px] text-[var(--color-text-muted)]">
                    <span>Mild</span>
                    <span>Level {form.spice_level}</span>
                    <span>Hot</span>
                  </div>
                </div>
              </div>

              {/* Error */}
              {formError && (
                <p className="mt-3 text-sm text-red-400 bg-red-500/10 rounded-lg p-2 text-center">
                  {formError}
                </p>
              )}

              {/* Form Actions */}
              <div className="flex gap-3 mt-5 justify-end">
                <button
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-lg text-sm text-[var(--color-text-secondary)] hover:bg-white/5 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <motion.button
                  onClick={handleSave}
                  disabled={saving}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="px-6 py-2 rounded-lg bg-purple-600 text-white text-sm font-medium flex items-center gap-2 hover:bg-purple-500 transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {saving ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Save size={14} />
                  )}
                  {editingId ? "Update" : "Create"}
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---- Dish Table ---- */}
      <div className="glass rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[var(--color-text-muted)] border-b border-white/5">
                <th className="py-3 px-4 font-medium">Dish</th>
                <th className="py-3 px-4 font-medium">Category</th>
                <th className="py-3 px-4 font-medium text-right">Price</th>
                <th className="py-3 px-4 font-medium text-center">
                  Prep Time
                </th>
                <th className="py-3 px-4 font-medium text-center">
                  Nutrition
                </th>
                <th className="py-3 px-4 font-medium text-center">
                  3D Model
                </th>
                <th className="py-3 px-4 font-medium text-center">
                  Available
                </th>
                <th className="py-3 px-4 font-medium text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredDishes.map((dish) => {
                const category = categories.find(
                  (c) => c.id === dish.category_id
                );

                return (
                  <tr
                    key={dish.id}
                    className="border-b border-white/5 hover:bg-white/5 transition-colors"
                  >
                    {/* Dish name + badge */}
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={getDishImageUrl(dish)}
                          alt={dish.name}
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=300&auto=format&fit=crop&q=80";
                          }}
                          className="w-10 h-10 rounded-lg object-cover border border-white/10"
                        />
                        <span
                          className={`w-3 h-3 rounded-sm border ${
                            dish.is_veg
                              ? "border-green-500"
                              : "border-red-500"
                          } flex items-center justify-center`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              dish.is_veg
                                ? "bg-green-500"
                                : "bg-red-500"
                            }`}
                          />
                        </span>
                        <div>
                          <p className="font-medium text-white">{dish.name}</p>
                          {dish.description && (
                            <p className="text-xs text-[var(--color-text-muted)] max-w-[200px] truncate">
                              {dish.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-3 px-4 text-[var(--color-text-secondary)]">
                      {category?.name || "-"}
                    </td>

                    {/* Price */}
                    <td className="py-3 px-4 text-right font-medium text-emerald-400">
                      Rs. {parseFloat(dish.price).toFixed(0)}
                    </td>

                    {/* Prep time */}
                    <td className="py-3 px-4 text-center text-[var(--color-text-muted)]">
                      {dish.base_prep_time_min}m
                    </td>

                    {/* Nutrition */}
                    <td className="py-3 px-4 text-center">
                      {dish.nutrition ? (
                        <div className="flex gap-1 justify-center">
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[10px]">
                            {dish.nutrition.calories}cal
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 text-[10px]">
                            P:{dish.nutrition.protein_g}g
                          </span>
                        </div>
                      ) : (
                        <span className="text-[var(--color-text-muted)] text-xs">
                          -
                        </span>
                      )}
                    </td>

                    {/* Availability toggle */}
                    <td className="py-3 px-4 text-center">
                      <button
                        onClick={() => handleToggleAvailability(dish)}
                        disabled={togglingId === dish.id}
                        className="inline-flex cursor-pointer"
                      >
                        {togglingId === dish.id ? (
                          <Loader2
                            size={20}
                            className="animate-spin text-[var(--color-text-muted)]"
                          />
                        ) : dish.is_available ? (
                          <ToggleRight
                            size={24}
                            className="text-emerald-400"
                          />
                        ) : (
                          <ToggleLeft
                            size={24}
                            className="text-[var(--color-text-muted)]"
                          />
                        )}
                      </button>
                    </td>

                    {/* 3D Model Status */}
                    <td className="py-3 px-4 text-center">
                      {(() => {
                        const m3d = model3dTasks.get(dish.id);
                        if (m3d?.status === "COMPLETED") {
                          return (
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-medium">
                              <CheckCircle2 size={10} /> 3D Ready
                            </span>
                          );
                        }
                        if (m3d?.status === "PROCESSING" || m3d?.status === "QUEUED") {
                          return (
                            <div className="flex flex-col items-center gap-1">
                              <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
                                <motion.div
                                  className="h-full bg-gradient-to-r from-purple-500 to-cyan-400 rounded-full"
                                  initial={{ width: 0 }}
                                  animate={{ width: `${m3d.progress}%` }}
                                  transition={{ duration: 0.5 }}
                                />
                              </div>
                              <span className="text-[9px] text-purple-400 flex items-center gap-1">
                                <Loader2 size={8} className="animate-spin" />
                                {m3d.progress}%
                              </span>
                            </div>
                          );
                        }
                        if (m3d?.status === "FAILED") {
                          return (
                            <button
                              onClick={() => handleGenerate3D(dish.id)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-red-500/10 text-red-400 text-[10px] cursor-pointer hover:bg-red-500/20 transition-colors"
                            >
                              <AlertCircle size={10} /> Retry
                            </button>
                          );
                        }
                        return (
                          <button
                            onClick={() => handleGenerate3D(dish.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-purple-500/10 text-purple-400 text-[10px] cursor-pointer hover:bg-purple-500/20 transition-colors font-medium"
                          >
                            <Box size={10} /> Generate
                          </button>
                        );
                      })()}
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* Photo Upload */}
                        <label className="p-1.5 rounded-lg hover:bg-cyan-500/10 text-[var(--color-text-muted)] hover:text-cyan-400 transition-colors cursor-pointer" title="Upload Dish Photo">
                          {uploadingId === dish.id ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <Image size={14} />
                          )}
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handlePhotoUpload(dish.id, file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {/* Custom 3D Model (.glb) Upload */}
                        <label className="p-1.5 rounded-lg hover:bg-purple-500/10 text-[var(--color-text-muted)] hover:text-purple-400 transition-colors cursor-pointer" title="Upload Custom 3D Model (.glb)">
                          <Box size={14} />
                          <input
                            type="file"
                            accept=".glb"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handlePhotoUpload(dish.id, file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        <button
                          onClick={() => handleOpenEdit(dish)}
                          className="p-1.5 rounded-lg hover:bg-white/5 text-[var(--color-text-muted)] hover:text-white transition-colors cursor-pointer"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => handleDelete(dish.id)}
                          className="p-1.5 rounded-lg hover:bg-red-500/10 text-[var(--color-text-muted)] hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {filteredDishes.length === 0 && (
          <div className="text-center py-12 text-[var(--color-text-muted)]">
            {searchQuery ? "No dishes match your search" : "No dishes found"}
          </div>
        )}
      </div>
    </div>
  );
}
