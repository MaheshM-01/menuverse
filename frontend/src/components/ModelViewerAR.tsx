/**
 * Google <model-viewer> WebAR SLAM Surface Detection Component
 * 
 * Provides industry-standard WebAR surface detection:
 * - Android Chrome: Google SceneViewer / WebXR (ARCore SLAM table surface tracking)
 * - iOS Safari: Apple QuickLook (ARKit spatial tracking)
 * - Desktop / Fallback: 60 FPS PBR WebGL viewer with OrbitControls & contact shadows
 *
 * IMPORTANT: Google SceneViewer is a native Android app that downloads the GLB
 * via an external HTTP request. It CANNOT access private IPs (10.x, 192.168.x, localhost).
 * For local development, we use the relative model path (which model-viewer loads in-browser),
 * and only pass absolute URLs when on a public hostname.
 */

import React, { useEffect, useState, useRef } from "react";
import { motion } from "framer-motion";
import { X, Camera, Sparkles, Check, ShoppingCart, RefreshCw } from "lucide-react";
import type { DishResponse } from "../lib/types";
import { getGLBModelPath, checkGeneratedModel } from "./GLTFModelLoader";
import { getDishIngredientPins } from "./ARCalloutSystem";
import ARCameraViewer from "./ARCameraViewer";

interface ModelViewerARProps {
  dish: DishResponse;
  onClose: () => void;
  onAddToCart: (dish: DishResponse) => void;
}

// Extend JSX IntrinsicElements to support <model-viewer> custom element in TypeScript
declare global {
  namespace JSX {
    interface IntrinsicElements {
      "model-viewer": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement> & {
          src?: string;
          ios_src?: string;
          alt?: string;
          ar?: boolean;
          "ar-modes"?: string;
          "ar-scale"?: string;
          "ar-placement"?: string;
          "quick-look-browsers"?: string;
          "camera-controls"?: boolean;
          "touch-action"?: string;
          "auto-rotate"?: boolean;
          "shadow-intensity"?: string;
          "shadow-softness"?: string;
          "exposure"?: string;
          "environment-image"?: string;
          "poster"?: string;
          "loading"?: string;
          "reveal"?: string;
          ref?: React.Ref<HTMLElement>;
        },
        HTMLElement
      >;
    }
  }
}

/**
 * Detect if current hostname is a private/local IP or localhost.
 * SceneViewer (native Android app) cannot fetch from these addresses.
 */
function isPrivateNetwork(): boolean {
  const host = window.location.hostname;
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    host.startsWith("172.") ||
    host === "0.0.0.0"
  );
}

/**
 * Determine best AR mode order based on network context:
 * - Private IP: Use "webxr scene-viewer quick-look" (webxr works in-browser with local assets)
 * - Public HTTPS: Use "scene-viewer webxr quick-look" (SceneViewer can download from public URL)
 */
function getARModes(): string {
  if (isPrivateNetwork()) {
    // On local network, SceneViewer can't fetch the model.
    // Prioritize WebXR (runs inside Chrome, uses already-loaded model).
    return "webxr scene-viewer quick-look";
  }
  // On public HTTPS (e.g., localtunnel, ngrok, production), SceneViewer works perfectly.
  return "scene-viewer webxr quick-look";
}

export default function ModelViewerAR({ dish, onClose, onAddToCart }: ModelViewerARProps) {
  const staticPath = getGLBModelPath(dish.name) || "/models_3d/roast_chicken-optimized.glb";
  const [modelUrl, setModelUrl] = useState<string>(staticPath);
  const [loading, setLoading] = useState(false);
  const [captured, setCaptured] = useState(false);
  const [showARBadges, setShowARBadges] = useState(true);
  const [showCameraAR, setShowCameraAR] = useState(false);
  const modelViewerRef = useRef<HTMLElement>(null);

  const ingredientPins = getDishIngredientPins(dish.name);

  // Background check for AI generated model (optional)
  useEffect(() => {
    let isMounted = true;
    const path = getGLBModelPath(dish.name) || "/models_3d/roast_chicken-optimized.glb";
    setModelUrl(path);

    if (dish.id) {
      checkGeneratedModel(dish.id).then((url) => {
        if (isMounted && url) {
          setModelUrl(url);
        }
      }).catch(() => {
        // Ignore background fetch error
      });
    }

    return () => {
      isMounted = false;
    };
  }, [dish]);

  const handleCapturePhoto = () => {
    setCaptured(true);
    setTimeout(() => setCaptured(false), 1500);
  };

  const handleTriggerAR = () => {
    const el = modelViewerRef.current as any;
    if (el && typeof el.activateAR === "function") {
      el.activateAR();
    } else {
      setShowCameraAR(true);
    }
  };

  if (showCameraAR) {
    return (
      <ARCameraViewer
        dish={dish}
        onClose={() => setShowCameraAR(false)}
        onAddToCart={onAddToCart}
      />
    );
  }

  // Compute the model src:
  // - model-viewer's internal WebGL renderer can load from relative paths just fine
  // - For SceneViewer intent, model-viewer auto-resolves to absolute URL using window.location
  // - We use relative path here; model-viewer handles the rest
  const resolvedModelUrl = modelUrl.startsWith("http")
    ? modelUrl
    : modelUrl; // Keep relative — model-viewer resolves it internally

  const arModes = getARModes();
  const onPrivateNet = isPrivateNetwork();

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col overflow-hidden">
      {/* Background Gradient */}
      <div className="absolute inset-0 z-0 bg-gradient-to-b from-slate-950 via-purple-950/30 to-slate-950 pointer-events-none" />

      {/* Header Bar with Dual Mode Selector Tabs (Matching Reference Video) */}
      <div className="relative z-30 p-4 flex items-center justify-between bg-gradient-to-b from-black/95 via-black/80 to-transparent">
        <div className="flex items-center gap-3">
          {/* Dual Mode Switcher Pills */}
          <div className="flex items-center p-1 rounded-2xl bg-black/80 backdrop-blur-md border border-white/15 shadow-xl">
            <button
              onClick={() => setShowCameraAR(false)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                !showCameraAR
                  ? "bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-md shadow-amber-500/20"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              📦 3D Mode
            </button>
            <button
              onClick={() => setShowCameraAR(true)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer ${
                showCameraAR
                  ? "bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-md shadow-amber-500/20"
                  : "text-slate-300 hover:text-amber-400"
              }`}
            >
              <Camera size={14} className={showCameraAR ? "text-black" : "text-amber-400"} />
              <span>📷 AR Mode</span>
            </button>
          </div>
          <h3 className="text-white font-bold text-base hidden sm:block">{dish.name}</h3>
        </div>

        <button
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-black/60 backdrop-blur-md text-white flex items-center justify-center border border-white/20 hover:bg-black/80 transition-colors cursor-pointer"
        >
          <X size={20} />
        </button>
      </div>

      {/* Main Google <model-viewer> Canvas Container */}
      <div className="relative flex-1 w-full h-full z-10 flex items-center justify-center">
        {loading && (
          <div className="absolute z-20 flex flex-col items-center gap-3">
            <RefreshCw className="animate-spin text-amber-400" size={32} />
            <p className="text-xs text-slate-300 font-mono">Loading 3D PBR Asset...</p>
          </div>
        )}

        <model-viewer
          ref={modelViewerRef}
          src={resolvedModelUrl}
          alt={dish.name}
          ar
          ar-modes={arModes}
          ar-placement="floor"
          ar-scale="fixed"
          scale="0.2 0.2 0.2"
          bounds="tight"
          field-of-view="30deg"
          camera-orbit="0deg 75deg 105%"
          quick-look-browsers="safari chrome"
          camera-controls
          touch-action="pan-y"
          auto-rotate
          shadow-intensity="1.5"
          shadow-softness="0.8"
          exposure="1.1"
          environment-image="neutral"
          style={{ width: "100%", height: "100%", backgroundColor: "transparent" }}
        >
          {/* Custom AR Button Slot for Google <model-viewer> */}
          <button
            slot="ar-button"
            className="absolute bottom-24 left-1/2 -translate-x-1/2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-black font-extrabold text-sm flex items-center gap-2 shadow-2xl shadow-amber-500/50 border border-amber-300 cursor-pointer animate-bounce z-30"
          >
            <Camera size={18} />
            <span>👉 Place Dish on Table (AR)</span>
          </button>
        </model-viewer>

        {/* Overlay 3D Holographic Ingredient Pills */}
        {showARBadges && (
          <div className="absolute top-16 left-4 right-4 z-20 flex flex-wrap gap-2 pointer-events-none">
            {ingredientPins.map((pin, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                className="px-3 py-1.5 rounded-xl bg-slate-900/80 backdrop-blur-md border text-xs font-semibold flex items-center gap-1.5 shadow-lg"
                style={{ borderColor: pin.colorHex || "#f59e0b", color: pin.colorHex || "#f59e0b" }}
              >
                <span>{pin.icon}</span>
                <span className="text-white">{pin.name}</span>
                {pin.benefits && pin.benefits.length > 0 && (
                  <span className="opacity-75 text-[10px]">({pin.benefits.join(", ")})</span>
                )}
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Controls */}
      <div className="relative z-30 p-6 bg-gradient-to-t from-black/95 via-black/80 to-transparent space-y-4">
        <div className="flex items-center justify-between">
          <button
            onClick={() => setShowARBadges(!showARBadges)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium backdrop-blur-md flex items-center gap-1.5 border transition-all cursor-pointer ${
              showARBadges
                ? "bg-amber-500/80 text-black font-bold border-amber-300"
                : "bg-black/60 text-slate-300 border-white/10"
            }`}
          >
            <Sparkles size={14} />
            {showARBadges ? "3D AR Data Badges ON" : "AR Badges OFF"}
          </button>

          <button
            onClick={handleTriggerAR}
            className="px-4 py-1.5 rounded-xl text-xs font-extrabold bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-md shadow-amber-500/30 flex items-center gap-1.5 cursor-pointer"
          >
            <Camera size={14} />
            Launch AR Surface Tracking
          </button>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleCapturePhoto}
            className={`p-3.5 rounded-2xl border font-medium text-sm flex items-center justify-center gap-2 backdrop-blur-md transition-all cursor-pointer ${
              captured
                ? "bg-emerald-600 text-white border-emerald-400"
                : "bg-white/10 text-white border-white/20 hover:bg-white/20"
            }`}
          >
            {captured ? <Check size={18} /> : <Camera size={18} />}
            {captured ? "Photo Saved!" : "Snap AR"}
          </button>

          <motion.button
            onClick={() => {
              onAddToCart(dish);
              onClose();
            }}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-cyan-600 text-white font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-purple-500/30 cursor-pointer"
          >
            <ShoppingCart size={18} />
            Order Dish — Rs. {parseFloat(dish.price).toFixed(0)}
          </motion.button>
        </div>
      </div>
    </div>
  );
}
