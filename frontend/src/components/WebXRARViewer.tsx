/**
 * WebXR AR Viewer — Native Immersive AR Experience
 * 
 * Uses @react-three/fiber + @react-three/xr for real WebXR AR:
 * - Hit-test surface detection (detects real tables/floors)
 * - Tap-to-place anchoring (dish sticks to the real surface)
 * - Walk-around inspection (world-anchored, not screen-anchored)
 * - Html ingredient labels with occlude
 * - Contact shadows for realism
 * 
 * Supported: Android Chrome, Windows Chrome/Edge (WebXR)
 */

import { useRef, useState, useCallback, useEffect, Suspense } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { XR, createXRStore, useXRHitTest } from "@react-three/xr";
import { Html, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { motion } from "framer-motion";
import { X, ShoppingCart, RotateCw, Crosshair } from "lucide-react";
import type { DishResponse } from "../lib/types";
import { getGLBModelPath, checkGeneratedModel } from "./GLTFModelLoader";
import { getDishIngredientPositions, type IngredientLabelData } from "./ARCalloutSystem";

// ─── XR Store ────────────────────────────────────────────────────
const xrStore = createXRStore({
  hitTest: true,
});

// Helper matrix for hit testing
const _matrixHelper = new THREE.Matrix4();

// ─── Reticle Ring Component (shows on detected surfaces) ─────────
function HitTestReticle({
  onHitRef,
}: {
  onHitRef: React.MutableRefObject<THREE.Matrix4 | null>;
}) {
  const reticleRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useXRHitTest((results, getWorldMatrix) => {
    if (results.length === 0) {
      if (reticleRef.current) reticleRef.current.visible = false;
      return;
    }
    if (getWorldMatrix(_matrixHelper, results[0])) {
      if (reticleRef.current) {
        reticleRef.current.visible = true;
        reticleRef.current.position.setFromMatrixPosition(_matrixHelper);
        reticleRef.current.quaternion.setFromRotationMatrix(_matrixHelper);
      }
      onHitRef.current = _matrixHelper.clone();
    }
  }, 'viewer');

  // Pulsing animation for the reticle
  useFrame(({ clock }) => {
    if (ringRef.current) {
      const pulse = 0.8 + Math.sin(clock.getElapsedTime() * 4) * 0.2;
      ringRef.current.scale.set(pulse, pulse, pulse);
      (ringRef.current.material as THREE.MeshBasicMaterial).opacity =
        0.5 + Math.sin(clock.getElapsedTime() * 3) * 0.3;
    }
  });

  return (
    <group ref={reticleRef} rotation-x={-Math.PI / 2} visible={false}>
      {/* Outer golden ring */}
      <mesh ref={ringRef}>
        <ringGeometry args={[0.08, 0.1, 48]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>
      {/* Inner crosshair dot */}
      <mesh>
        <circleGeometry args={[0.01, 16]} />
        <meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} />
      </mesh>
      {/* Outer guide circle */}
      <mesh>
        <ringGeometry args={[0.12, 0.125, 48]} />
        <meshBasicMaterial color="#f59e0b" transparent opacity={0.3} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// ─── GLB Food Model Loader ───────────────────────────────────────
function ARFoodModel({
  dishName,
  dishId,
  isVeg,
  showLabels,
}: {
  dishName: string;
  dishId?: string;
  isVeg: boolean;
  showLabels: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const [model, setModel] = useState<THREE.Group | null>(null);
  const [labels] = useState<IngredientLabelData[]>(() =>
    getDishIngredientPositions(dishName)
  );

  // Load GLB model
  useEffect(() => {
    const loader = new GLTFLoader();

    const loadModel = (path: string) => {
      loader.load(
        path,
        (gltf) => {
          const scene = gltf.scene;

          // Auto-center via bounding box
          const box = new THREE.Box3().setFromObject(scene);
          const size = new THREE.Vector3();
          box.getSize(size);
          const center = new THREE.Vector3();
          box.getCenter(center);
          scene.position.sub(center);

          // Scale to ~15cm real-world (AR scale)
          const maxDim = Math.max(size.x, size.y, size.z);
          const targetScale = maxDim > 0 ? 0.15 / maxDim : 0.1;
          scene.scale.set(targetScale, targetScale, targetScale);
          scene.position.y += (size.y * targetScale) / 2;

          // Enable PBR
          scene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              if (mesh.material) {
                const mat = mesh.material as THREE.MeshStandardMaterial;
                mat.roughness = Math.max(0.3, mat.roughness || 0.4);
                mat.metalness = Math.min(0.2, mat.metalness || 0.1);
                mat.needsUpdate = true;
              }
            }
          });

          setModel(scene);
        },
        undefined,
        (err) => {
          console.warn("GLB load failed:", err);
        }
      );
    };

    // Priority: AI-generated → Static → null
    const staticPath = getGLBModelPath(dishName);

    if (dishId) {
      checkGeneratedModel(dishId).then((generatedUrl) => {
        if (generatedUrl) {
          loadModel(generatedUrl);
        } else if (staticPath) {
          loadModel(staticPath);
        }
      });
    } else if (staticPath) {
      loadModel(staticPath);
    }
  }, [dishName, dishId, isVeg]);

  // Slow rotation
  useFrame((_, delta) => {
    if (groupRef.current) {
      groupRef.current.rotation.y += delta * 0.15;
    }
  });

  return (
    <group ref={groupRef}>
      {model && <primitive object={model} />}

      {/* Ingredient Labels */}
      {showLabels &&
        labels.map((label, i) => (
          <group key={i}>
            {/* Connector line from anchor to label */}
            <line>
              <bufferGeometry>
                <bufferAttribute
                  attach="attributes-position"
                  args={[
                    new Float32Array([
                      ...label.anchorPosition,
                      ...label.position,
                    ]),
                    3,
                  ]}
                />
              </bufferGeometry>
              <lineBasicMaterial color={label.color} transparent opacity={0.6} />
            </line>

            {/* Anchor dot on dish surface */}
            <mesh position={label.anchorPosition}>
              <sphereGeometry args={[0.004, 12, 12]} />
              <meshBasicMaterial color={label.color} />
            </mesh>

            {/* Floating Html label */}
            <Html
              position={label.position}
              distanceFactor={0.25}
              occlude="blending"
              style={{
                transition: "all 0.2s ease-out",
                pointerEvents: "none",
              }}
            >
              <div
                style={{
                  background: "rgba(10, 15, 30, 0.88)",
                  border: `1.5px solid ${label.color}`,
                  borderRadius: "10px",
                  padding: "6px 10px",
                  minWidth: "100px",
                  backdropFilter: "blur(8px)",
                  fontFamily: "'Inter', sans-serif",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <span style={{ fontSize: "14px" }}>{label.icon}</span>
                  <span
                    style={{
                      color: "#fff",
                      fontSize: "11px",
                      fontWeight: 700,
                      letterSpacing: "0.3px",
                    }}
                  >
                    {label.name}
                  </span>
                </div>
                {label.benefits.map((b, j) => (
                  <div
                    key={j}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "5px",
                      marginTop: "3px",
                    }}
                  >
                    <span
                      style={{
                        width: "5px",
                        height: "5px",
                        borderRadius: "50%",
                        background: label.color,
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        color: "#cbd5e1",
                        fontSize: "9px",
                        fontWeight: 500,
                      }}
                    >
                      {b}
                    </span>
                  </div>
                ))}
              </div>
            </Html>
          </group>
        ))}
    </group>
  );
}

// ─── AR Scene (inside <XR>) ──────────────────────────────────────
function ARScene({
  dish,
  showLabels,
  onPlaced,
}: {
  dish: DishResponse;
  showLabels: boolean;
  onPlaced: () => void;
}) {
  const lastHitRef = useRef<THREE.Matrix4 | null>(null);
  const [placedPosition, setPlacedPosition] = useState<[number, number, number] | null>(null);
  const { gl } = useThree();

  // Tap to place
  const handleSelect = useCallback(() => {
    if (lastHitRef.current && !placedPosition) {
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scl = new THREE.Vector3();
      lastHitRef.current.decompose(pos, quat, scl);
      setPlacedPosition([pos.x, pos.y, pos.z]);
      onPlaced();
    }
  }, [placedPosition, onPlaced]);

  // Listen for 'select' event on XR session
  useEffect(() => {
    const session = gl.xr.getSession();
    if (session) {
      session.addEventListener("select", handleSelect);
      return () => session.removeEventListener("select", handleSelect);
    }
  }, [gl.xr, handleSelect]);

  return (
    <>
      {/* Lighting */}
      <ambientLight intensity={0.8} />
      <directionalLight
        position={[3, 8, 5]}
        intensity={2.0}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />

      {/* Hit-test reticle (hide after placement) */}
      {!placedPosition && <HitTestReticle onHitRef={lastHitRef} />}

      {/* Placed food dish */}
      {placedPosition && (
        <group position={placedPosition}>
          <ARFoodModel
            dishName={dish.name}
            dishId={dish.id}
            isVeg={dish.is_veg}
            showLabels={showLabels}
          />

          {/* Contact shadow on the surface */}
          <ContactShadows
            position={[0, 0, 0]}
            opacity={0.5}
            scale={0.5}
            blur={2}
            far={0.5}
          />
        </group>
      )}
    </>
  );
}

// ─── Main WebXR AR Viewer Component ──────────────────────────────
interface WebXRARViewerProps {
  dish: DishResponse;
  onClose: () => void;
  onAddToCart: (dish: DishResponse) => void;
}

export default function WebXRARViewer({
  dish,
  onClose,
  onAddToCart,
}: WebXRARViewerProps) {
  const [isPlaced, setIsPlaced] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [sessionActive, setSessionActive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Enter AR session
  const enterAR = useCallback(async () => {
    try {
      await xrStore.enterAR();
      setSessionActive(true);
    } catch (err) {
      console.error("WebXR AR session failed:", err);
      setError("WebXR AR is not supported on this device. Try using Chrome on Android.");
    }
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black">
      {/* Three.js Canvas with XR */}
      <Canvas
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.3,
        }}
        camera={{ position: [0, 1.6, 0], fov: 50 }}
        style={{ width: "100%", height: "100%" }}
      >
        <XR store={xrStore}>
          <Suspense fallback={null}>
            <ARScene
              dish={dish}
              showLabels={showLabels}
              onPlaced={() => setIsPlaced(true)}
            />
          </Suspense>
        </XR>
      </Canvas>

      {/* UI Overlay — shown before entering AR */}
      {!sessionActive && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-gradient-to-b from-slate-950 via-purple-950/80 to-slate-950">
          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/10 backdrop-blur-md text-white flex items-center justify-center border border-white/20 hover:bg-white/20 transition-colors cursor-pointer z-30"
          >
            <X size={20} />
          </button>

          {/* Dish info */}
          <div className="text-center mb-8 px-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-400 text-xs font-semibold mb-4">
              <Crosshair size={14} />
              WebXR Augmented Reality
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">{dish.name}</h2>
            <p className="text-slate-400 text-sm max-w-xs mx-auto">
              Place this dish on your real table and inspect it from every angle
            </p>
          </div>

          {/* Enter AR button */}
          <motion.button
            onClick={enterAR}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="px-8 py-4 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white font-bold text-lg flex items-center gap-3 shadow-2xl shadow-amber-500/30 cursor-pointer"
          >
            <Crosshair size={22} />
            Enter AR — View on Table
          </motion.button>

          {error && (
            <div className="mt-4 px-4 py-2 rounded-xl bg-red-500/20 border border-red-500/30 text-red-300 text-xs text-center max-w-xs">
              {error}
            </div>
          )}

          <p className="text-slate-500 text-xs mt-6 max-w-xs text-center">
            Point your camera at a table or flat surface. Tap to place the dish.
          </p>
        </div>
      )}

      {/* AR Session Controls Overlay */}
      {sessionActive && (
        <div className="absolute bottom-0 left-0 right-0 z-20 p-4 bg-gradient-to-t from-black/80 to-transparent">
          {/* Placement guidance */}
          {!isPlaced && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-center mb-4"
            >
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/20 backdrop-blur-md border border-amber-500/30">
                <Crosshair size={16} className="text-amber-400 animate-pulse" />
                <span className="text-amber-200 text-sm font-medium">
                  Point at table — Tap to place dish
                </span>
              </div>
            </motion.div>
          )}

          {/* Controls row */}
          {isPlaced && (
            <div className="flex items-center justify-between mb-3">
              <button
                onClick={() => setShowLabels(!showLabels)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium backdrop-blur-md flex items-center gap-1.5 border transition-all cursor-pointer ${
                  showLabels
                    ? "bg-amber-500/80 text-black font-bold border-amber-300"
                    : "bg-black/60 text-slate-300 border-white/10"
                }`}
              >
                {showLabels ? "🏷️ Labels ON" : "🏷️ Labels OFF"}
              </button>

              <button
                onClick={() => {
                  setIsPlaced(false);
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-medium bg-white/10 backdrop-blur-md text-white border border-white/10 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCw size={14} />
                Re-place
              </button>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                xrStore.getState().session?.end();
                onClose();
              }}
              className="px-4 py-3 rounded-2xl bg-white/10 backdrop-blur-md text-white text-sm font-medium border border-white/20 cursor-pointer"
            >
              Close AR
            </button>

            <motion.button
              onClick={() => {
                onAddToCart(dish);
                xrStore.getState().session?.end();
                onClose();
              }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-cyan-600 text-white font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-purple-500/30 cursor-pointer"
            >
              <ShoppingCart size={18} />
              Order — Rs. {parseFloat(dish.price).toFixed(0)}
            </motion.button>
          </div>
        </div>
      )}
    </div>
  );
}
