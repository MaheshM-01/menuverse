/**
 * Interactive 3D Dish Viewer Modal
 * Renders 3D GLB food models using Google <model-viewer> with PBR lighting & AR controls:
 * - 3D GLB Model Viewport with OrbitControls & Auto-spin
 * - Floating 3D Holographic Ingredient Data Badges
 * - "View on Your Table (AR)" button to launch Native SLAM Surface AR
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, RotateCw, Camera, Sparkles, ShoppingCart } from "lucide-react";
import type { DishResponse } from "../lib/types";
import ARCameraViewer from "./ARCameraViewer";
import ModelViewerAR from "./ModelViewerAR";
import { getGLBModelPath } from "./GLTFModelLoader";
import { getDishIngredientPins } from "./ARCalloutSystem";

interface Dish3DModalProps {
  dish: DishResponse | null;
  onClose: () => void;
  onAddToCart: (dish: DishResponse) => void;
}

export default function Dish3DModal({ dish, onClose, onAddToCart }: Dish3DModalProps) {
  const [autoRotate, setAutoRotate] = useState(true);
  const [showAR, setShowAR] = useState(false);
  const [showModelViewer, setShowModelViewer] = useState(false);
  const [showAROverlay, setShowAROverlay] = useState(true);

  if (!dish) return null;

  // Render Fullscreen Native SLAM AR Viewer when triggered
  if (showModelViewer) {
    return (
      <ModelViewerAR
        dish={dish}
        onClose={() => setShowModelViewer(false)}
        onAddToCart={onAddToCart}
      />
    );
  }

  // Render Live Camera AR Overlay Mode if chosen
  if (showAR) {
    return <ARCameraViewer dish={dish} onClose={() => setShowAR(false)} />;
  }

  const modelPath = getGLBModelPath(dish.name) || "/models_3d/roast_chicken-optimized.glb";
  const absoluteModelUrl = modelPath.startsWith("http")
    ? modelPath
    : new URL(modelPath, window.location.href).href;

  const ingredientPins = getDishIngredientPins(dish.name);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
        <motion.div
          initial={{ opacity: 0, scale: 0.8, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.8, y: 20 }}
          className="glass rounded-3xl p-6 w-full max-w-lg glow-purple relative overflow-hidden border border-purple-500/30"
        >
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition-colors cursor-pointer border border-white/20"
          >
            <X size={20} />
          </button>

          {/* 3D WebGL Canvas Viewport */}
          <div className="relative w-full h-[320px] rounded-2xl bg-gradient-to-b from-purple-950/40 via-slate-950/90 to-black overflow-hidden flex items-center justify-center mb-4 border border-white/10">
            <model-viewer
              src={absoluteModelUrl}
              alt={dish.name}
              camera-controls
              touch-action="pan-y"
              auto-rotate={autoRotate}
              bounds="tight"
              scale="0.2 0.2 0.2"
              field-of-view="30deg"
              camera-orbit="0deg 75deg 105%"
              shadow-intensity="1.5"
              shadow-softness="0.8"
              exposure="1.1"
              environment-image="neutral"
              style={{ width: "100%", height: "100%", backgroundColor: "transparent" }}
            />

            {/* 3D Holographic Ingredient Badges Overlay */}
            {showAROverlay && (
              <div className="absolute top-12 left-3 right-3 z-10 flex flex-wrap gap-1.5 pointer-events-none">
                {ingredientPins.map((pin, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.1 }}
                    className="px-2.5 py-1 rounded-xl bg-slate-950/85 backdrop-blur-md border text-[11px] font-semibold flex items-center gap-1.5 shadow-lg"
                    style={{ borderColor: pin.colorHex || "#f59e0b", color: pin.colorHex || "#f59e0b" }}
                  >
                    <span>{pin.icon}</span>
                    <span className="text-white font-medium">{pin.name}</span>
                    {pin.benefits && pin.benefits.length > 0 && (
                      <span className="opacity-75 text-[9px]">({pin.benefits[0]})</span>
                    )}
                  </motion.div>
                ))}
              </div>
            )}

            {/* Drag hint overlay */}
            <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-black/70 backdrop-blur-md text-[11px] text-purple-300 flex items-center gap-1.5 border border-purple-500/40 shadow-lg pointer-events-none">
              <Sparkles size={13} className="text-amber-400 animate-pulse" />
              <span>3D WebGL — PBR 3D Dish Viewport</span>
            </div>

            {/* 3D View Controls */}
            <div className="absolute bottom-3 right-3 flex gap-2 z-10">
              <button
                onClick={() => setShowAROverlay(!showAROverlay)}
                className={`p-2 rounded-xl text-xs font-medium backdrop-blur-sm flex items-center gap-1 border transition-all cursor-pointer ${
                  showAROverlay
                    ? "bg-amber-600/80 text-white border-amber-400"
                    : "bg-black/60 text-slate-400 border-white/10"
                }`}
              >
                <Sparkles size={14} />
                {showAROverlay ? "3D AR Data On" : "3D AR Data Off"}
              </button>

              <button
                onClick={() => setAutoRotate(!autoRotate)}
                className={`p-2 rounded-xl text-xs font-medium backdrop-blur-sm flex items-center gap-1 border transition-all cursor-pointer ${
                  autoRotate
                    ? "bg-purple-600/80 text-white border-purple-400"
                    : "bg-black/60 text-slate-400 border-white/10"
                }`}
              >
                <RotateCw size={14} />
                {autoRotate ? "Spin" : "Paused"}
              </button>
            </div>
          </div>

          {/* Dish Details */}
          <div className="space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <span>{dish.is_veg ? "🥦" : "🍖"}</span>
                  {dish.name}
                </h3>
                <p className="text-xs text-slate-400 mt-1 line-clamp-2">{dish.description}</p>
              </div>
              <span className="text-lg font-extrabold text-emerald-400 whitespace-nowrap">
                Rs. {parseFloat(dish.price).toFixed(0)}
              </span>
            </div>

            {/* Macros Summary Grid */}
            <div className="grid grid-cols-3 gap-2 py-2">
              <div className="bg-white/5 rounded-xl p-2.5 text-center border border-white/5">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider font-mono">Calories</p>
                <p className="text-sm font-bold text-cyan-400 mt-0.5">{dish.calories || 360} cal</p>
              </div>
              <div className="bg-white/5 rounded-xl p-2.5 text-center border border-white/5">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider font-mono">Protein</p>
                <p className="text-sm font-bold text-emerald-400 mt-0.5">{dish.protein || 28}g</p>
              </div>
              <div className="bg-white/5 rounded-xl p-2.5 text-center border border-white/5">
                <p className="text-[10px] text-slate-400 uppercase tracking-wider font-mono">Carbs</p>
                <p className="text-sm font-bold text-amber-400 mt-0.5">{dish.carbs || 12}g</p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-1">
              <motion.button
                onClick={() => setShowModelViewer(true)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-black font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 border border-amber-300 cursor-pointer"
              >
                <Camera size={18} />
                <span>View on Your Table (AR)</span>
              </motion.button>

              <div className="flex gap-2">
                <button
                  onClick={onClose}
                  className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-semibold text-xs border border-white/10 transition-colors cursor-pointer"
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    onAddToCart(dish);
                    onClose();
                  }}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-600 text-white font-bold text-xs shadow-lg shadow-purple-500/30 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShoppingCart size={15} />
                  Add to Order
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
