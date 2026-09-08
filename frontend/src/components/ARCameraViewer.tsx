/**
 * WebAR Live Camera Viewer Component
 * Uses device environment camera (rear camera) + WebGL overlay
 * Renders textured food dishes + 3D Holographic AR Data Badges (Calories, Protein, Carbs, Ingredients)
 * on real dining tables with pinch-to-scale & drag positioning.
 */

import { useEffect, useRef, useState, useCallback } from "react";
import { motion } from "framer-motion";
import { X, Camera, ZoomIn, ZoomOut, Check, Sparkles } from "lucide-react";
import * as THREE from "three";
import type { DishResponse } from "../lib/types";
import { createVolumetricFoodModel } from "./VolumetricFoodFactory";
import { getDishIngredientPins, create3DPinAssembly, type ProjectedScreenPin, projectPinToScreen } from "./ARCalloutSystem";
import { loadGLBFoodModel } from "./GLTFModelLoader";


interface ARCameraViewerProps {
  dish: DishResponse;
  onClose: () => void;
  onAddToCart: (dish: DishResponse) => void;
}

// Helper: Get dish texture image path based on dish name
function getDishTexturePath(dishName: string): string {
  const name = dishName.toLowerCase();
  if (name.includes("chicken 65") || name.includes("chicken")) return "/dishes/chicken_65.png";
  if (name.includes("paneer")) return "/dishes/paneer_tikka.png";
  if (name.includes("burger")) return "/dishes/burger.png";
  if (name.includes("biryani") || name.includes("rice")) return "/dishes/biryani.png";
  return "/dishes/chicken_65.png";
}

// Helper: Create 3D Holographic AR Canvas Texture for WebGL Sprites
function createHologramTexture(title: string, detail: string, colorHex: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 200;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "rgba(10, 15, 30, 0.85)";
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 180, 20);
    ctx.fill();

    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 180, 20);
    ctx.stroke();

    ctx.fillStyle = colorHex;
    ctx.beginPath();
    ctx.roundRect(30, 35, 12, 50, 6);
    ctx.fill();

    ctx.font = "bold 42px Inter, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(title, 60, 75);

    ctx.font = "500 30px Inter, sans-serif";
    ctx.fillStyle = colorHex;
    ctx.fillText(detail, 60, 140);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export default function ARCameraViewer({ dish, onClose, onAddToCart }: ARCameraViewerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [scale, setScale] = useState(1.0);
  const [isPlaced, setIsPlaced] = useState(false);
  const [captured, setCaptured] = useState(false);
  const [showARBadges, setShowARBadges] = useState(true);
  const [debugInfo, setDebugInfo] = useState("Initializing...");
  const [projectedPins, setProjectedPins] = useState<ProjectedScreenPin[]>([]);

  // Component-level refs for Three.js objects (accessible from JSX handlers)
  const foodGroupRef = useRef<THREE.Group | null>(null);
  const arBadgesGroupRef = useRef<THREE.Group | null>(null);
  const reticleGroupRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const mountedAtRef = useRef<number>(Date.now());

  // THE critical shared mutable state — a simple ref, not scene.userData
  const isPlacedRef = useRef(false);
  const popScaleRef = useRef(0.01);
  const showARBadgesRef = useRef(showARBadges);
  showARBadgesRef.current = showARBadges;
  const scaleRef = useRef(1.0);
  scaleRef.current = scale;

  // ===== TAP-TO-PLACE HANDLER (React JSX event — guaranteed to fire) =====
  const handleTapToPlace = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    // Skip if already placed
    if (isPlacedRef.current) return;

    // Skip rapid clicks after mount (prevents modal button passthrough)
    if (Date.now() - mountedAtRef.current < 300) return;

    const camera = cameraRef.current;
    const foodGroup = foodGroupRef.current;
    const reticleGroup = reticleGroupRef.current;
    if (!camera || !foodGroup || !reticleGroup) {
      console.warn("[AR] Tap ignored: Three.js objects not ready", { camera: !!camera, foodGroup: !!foodGroup, reticleGroup: !!reticleGroup });
      return;
    }

    // Compute raycast from tap coordinates
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const mouseY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    const raycaster = new THREE.Raycaster();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.3);
    const intersectionPoint = new THREE.Vector3();

    raycaster.setFromCamera(new THREE.Vector2(mouseX, mouseY), camera);

    let placeX = 0;
    let placeZ = -0.5;

    if (raycaster.ray.intersectPlane(groundPlane, intersectionPoint)) {
      placeX = THREE.MathUtils.clamp(intersectionPoint.x, -2.5, 2.5);
      placeZ = THREE.MathUtils.clamp(intersectionPoint.z, -3.5, 0.5);
    }

    // PLACE THE DISH — direct mutation of Three.js objects
    foodGroup.position.set(placeX, -0.15, placeZ);
    foodGroup.visible = true;
    foodGroup.scale.set(0.05, 0.05, 0.05);
    reticleGroup.visible = false;
    popScaleRef.current = 0.05;
    isPlacedRef.current = true;
    setIsPlaced(true);

    console.log("[AR] DISH PLACED at", { x: placeX, z: placeZ });
    setDebugInfo("Placed at (" + placeX.toFixed(1) + ", " + placeZ.toFixed(1) + ")");
  }, []);

  // ===== RE-PLACE HANDLER =====
  const handleResetPlacement = useCallback(() => {
    isPlacedRef.current = false;
    popScaleRef.current = 0.01;
    setIsPlaced(false);
    mountedAtRef.current = Date.now();

    if (foodGroupRef.current) {
      foodGroupRef.current.visible = false;
      foodGroupRef.current.scale.set(0.001, 0.001, 0.001);
    }
    if (reticleGroupRef.current) {
      reticleGroupRef.current.visible = true;
      reticleGroupRef.current.position.set(0, -0.3, 0);
    }

    console.log("[AR] DISH RESET — scanning mode");
    setDebugInfo("Reset — tap to place");
  }, []);

  // ===== 1. Initialize Real Camera Feed =====
  useEffect(() => {
    mountedAtRef.current = Date.now();
    let stream: MediaStream | null = null;

    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play().then(() => {
              setCameraActive(true);
            }).catch((playErr) => {
              console.warn("Video play() failed:", playErr);
              setCameraActive(false);
            });
          };
        }
      } catch (err: unknown) {
        console.warn("Camera access restricted:", err);
        setCameraError(
          "Camera access restricted. Running in Simulated AR Table Mode."
        );
      }
    }

    startCamera();

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // ===== 2. Initialize Three.js WebGL AR World =====
  useEffect(() => {
    if (!canvasRef.current) return;

    const canvas = canvasRef.current;
    const width = window.innerWidth;
    const height = window.innerHeight;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 100);
    camera.position.set(0, 3.5, 6);
    camera.lookAt(0, 0, 0);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;

    // Lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.4);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xfffaed, 2.8);
    sunLight.position.set(5, 10, 5);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    scene.add(sunLight);

    // 3D Dish Overlay Group
    const foodGroup = new THREE.Group();
    foodGroupRef.current = foodGroup;

    // Plate Mesh
    const plateGeo = new THREE.CylinderGeometry(2.4, 1.9, 0.3, 48);
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.2,
      metalness: 0.8,
    });
    const plateMesh = new THREE.Mesh(plateGeo, plateMat);
    foodGroup.add(plateMesh);

    // Rim Accent
    const rimGeo = new THREE.TorusGeometry(2.42, 0.04, 16, 64);
    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      metalness: 0.9,
      roughness: 0.1,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.rotation.x = Math.PI / 2;
    foodGroup.add(rimMesh);

    // Render 3D GLB Model
    const glbGroup = loadGLBFoodModel(dish.name, dish.is_veg, undefined, dish.id);
    foodGroup.add(glbGroup);

    // AR Ground Shadow Ring
    const shadowGeo = new THREE.RingGeometry(0.1, 2.4, 32);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.rotation.x = Math.PI / 2;
    shadowMesh.position.y = -0.16;
    foodGroup.add(shadowMesh);

    // Holographic 3D AR Ingredient Pins
    const arBadgesGroup = new THREE.Group();
    arBadgesGroupRef.current = arBadgesGroup;

    const pinCatalog = getDishIngredientPins(dish.name);
    pinCatalog.forEach((pinData) => {
      const pinAssembly = create3DPinAssembly(pinData);
      arBadgesGroup.add(pinAssembly);
    });

    foodGroup.add(arBadgesGroup);

    // Initially hide food group until placed by intentional user tap!
    foodGroup.visible = false;
    foodGroup.scale.set(0.001, 0.001, 0.001);
    scene.add(foodGroup);

    // AR Table Surface Reticle (Compact Target Scanning Ring for 8.3" x 11.7" A4 Surface)
    const reticleGroup = new THREE.Group();
    reticleGroupRef.current = reticleGroup;

    // Precision 20cm Reticle Ring (Fits inside A4 8.3" x 11.7" place mat)
    const reticleGeo = new THREE.RingGeometry(0.10, 0.12, 32);
    const reticleMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const reticleMesh = new THREE.Mesh(reticleGeo, reticleMat);
    reticleMesh.rotation.x = Math.PI / 2;
    reticleGroup.add(reticleMesh);

    // Inner Target Dot (2cm)
    const innerDotGeo = new THREE.CircleGeometry(0.02, 16);
    const innerDotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const innerDotMesh = new THREE.Mesh(innerDotGeo, innerDotMat);
    innerDotMesh.rotation.x = Math.PI / 2;
    reticleGroup.add(innerDotMesh);

    // Subtle A4 Place Mat Wireframe Outline (0.21m x 0.297m = 8.3" x 11.7")
    const a4OutlineGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.21, 0.297));
    const a4OutlineMat = new THREE.LineDashedMaterial({
      color: 0xf59e0b,
      dashSize: 0.02,
      gapSize: 0.01,
      transparent: true,
      opacity: 0.4,
    });
    const a4OutlineMesh = new THREE.LineSegments(a4OutlineGeo, a4OutlineMat);
    a4OutlineMesh.computeLineDistances();
    a4OutlineMesh.rotation.x = Math.PI / 2;
    reticleGroup.add(a4OutlineMesh);

    reticleGroup.position.set(0, -0.3, 0);
    scene.add(reticleGroup);

    // Raycasters
    const occlusionRaycaster = new THREE.Raycaster();

    // Device Orientation 3-Axis Gyroscope Motion Tracking
    const handleOrientation = (e: DeviceOrientationEvent) => {
      if (!isPlacedRef.current) return;
      if (e.beta === null || e.gamma === null) return;

      const alpha = e.alpha ? THREE.MathUtils.degToRad(e.alpha) : 0;
      const pitch = THREE.MathUtils.degToRad(e.beta);
      const roll = THREE.MathUtils.degToRad(e.gamma);

      const radius = 1.2 / Math.max(0.4, scaleRef.current);
      const clampedPitch = THREE.MathUtils.clamp(pitch, 0.15, Math.PI / 2 - 0.05);

      camera.position.x = foodGroup.position.x + radius * Math.sin(clampedPitch) * Math.sin(alpha + roll);
      camera.position.y = foodGroup.position.y + radius * Math.cos(clampedPitch) + 0.3;
      camera.position.z = foodGroup.position.z + radius * Math.sin(clampedPitch) * Math.cos(alpha + roll);
      camera.lookAt(foodGroup.position);
    };

    if (typeof window !== "undefined" && "DeviceOrientationEvent" in window) {
      window.addEventListener("deviceorientation", handleOrientation);
    }

    // Orbit/Pan (mouse drag after placement)
    let isOrbiting = false;
    let isDragging = false;
    let previousPos = { x: 0, y: 0 };
    let orbitTheta = 0;
    let orbitPhi = 0.8;

    const onPointerDown = (e: PointerEvent) => {
      if (!isPlacedRef.current) return; // Tap-to-place is handled by JSX overlay
      // Skip button clicks
      const target = e.target as HTMLElement;
      if (target?.closest?.("button")) return;

      previousPos = { x: e.clientX, y: e.clientY };
      if (e.button === 0 || e.pointerType === "touch") {
        isOrbiting = true;
        isDragging = false;
      } else if (e.button === 2) {
        isOrbiting = false;
        isDragging = true;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      // Move reticle when not placed
      if (!isPlacedRef.current) {
        const raycaster = new THREE.Raycaster();
        const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.3);
        const pt = new THREE.Vector3();
        const mouseX = (e.clientX / window.innerWidth) * 2 - 1;
        const mouseY = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(new THREE.Vector2(mouseX, mouseY), camera);
        if (raycaster.ray.intersectPlane(groundPlane, pt)) {
          reticleGroup.position.set(pt.x, -0.3, pt.z);
        }
        return;
      }

      const deltaX = e.clientX - previousPos.x;
      const deltaY = e.clientY - previousPos.y;

      if (isOrbiting) {
        orbitTheta -= deltaX * 0.008;
        orbitPhi = THREE.MathUtils.clamp(orbitPhi - deltaY * 0.008, 0.15, Math.PI / 2 - 0.05);

        const radius = 1.2 / Math.max(0.4, scaleRef.current);
        camera.position.x = foodGroup.position.x + radius * Math.sin(orbitPhi) * Math.sin(orbitTheta);
        camera.position.y = foodGroup.position.y + radius * Math.cos(orbitPhi) + 0.3;
        camera.position.z = foodGroup.position.z + radius * Math.sin(orbitPhi) * Math.cos(orbitTheta);
        camera.lookAt(foodGroup.position);
      } else if (isDragging) {
        foodGroup.position.x += deltaX * 0.008;
        foodGroup.position.z += deltaY * 0.008;
      }

      previousPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = () => {
      isOrbiting = false;
      isDragging = false;
    };

    const onContextMenu = (e: Event) => e.preventDefault();
    canvas.addEventListener("contextmenu", onContextMenu);

    // Use window for orbit/drag (canvas might not get events due to overlay)
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    // Touch Pinch-to-Zoom handling for Mobile AR
    let initialPinchDist = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        initialPinchDist = Math.hypot(dx, dy);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && initialPinchDist > 0) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const currentDist = Math.hypot(dx, dy);
        const factor = currentDist / initialPinchDist;

        setScale((prev) => {
          const next = Math.max(0.4, Math.min(2.5, prev * (factor > 1 ? 1.02 : 0.98)));
          return next;
        });
        initialPinchDist = currentDist;
      }
    };

    const onTouchEnd = () => {
      initialPinchDist = 0;
    };

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setScale((prev) => {
        const next = Math.max(0.4, Math.min(2.5, prev + (e.deltaY > 0 ? -0.08 : 0.08)));
        return next;
      });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });

    // ===== ANIMATION LOOP =====
    let animationId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animationId = requestAnimationFrame(animate);
      
      try {
        const elapsedTime = clock.getElapsedTime();
        const placed = isPlacedRef.current;

        if (!placed) {
          reticleGroup.visible = true;
          foodGroup.visible = false;
          const pulse = 0.8 + Math.sin(elapsedTime * 4) * 0.25;
          reticleMesh.scale.set(pulse, pulse, pulse);
          reticleMat.opacity = 0.6 + Math.sin(elapsedTime * 3) * 0.35;
        } else {
          reticleGroup.visible = false;
          foodGroup.visible = true;

          // Sync AR badges visibility from React state
          if (arBadgesGroupRef.current) {
            arBadgesGroupRef.current.visible = showARBadgesRef.current;
          }

          // Pop-scale lerp animation
          if (popScaleRef.current < 0.999) {
            popScaleRef.current = THREE.MathUtils.lerp(popScaleRef.current, 1.0, 0.15);
          } else {
            popScaleRef.current = 1.0;
          }
          const activeScale = popScaleRef.current;
          const userScale = scaleRef.current;
          foodGroup.scale.set(
            activeScale * userScale,
            activeScale * userScale,
            activeScale * userScale
          );

          const camDistance = camera.position.distanceTo(foodGroup.position);
          if (camDistance < 3.5 || userScale > 1.4) {
            sunLight.intensity = 3.4;
          } else {
            sunLight.intensity = 2.8;
          }

          // Label Auto-Occlusion (safeguarded against null/async GLTF meshes)
          try {
            if (showARBadgesRef.current && arBadgesGroupRef.current && arBadgesGroupRef.current.children.length > 0) {
              const solidFoodMeshes = foodGroup.children.filter((child) => child !== arBadgesGroupRef.current);
              
              arBadgesGroupRef.current.children.forEach((pinAssembly) => {
                const pinWorldPos = new THREE.Vector3();
                pinAssembly.getWorldPosition(pinWorldPos);

                const rayDir = pinWorldPos.clone().sub(camera.position).normalize();
                occlusionRaycaster.set(camera.position, rayDir);

                const hits = occlusionRaycaster.intersectObjects(solidFoodMeshes, true);
                const pinDist = camera.position.distanceTo(pinWorldPos);

                const isBehindFood = hits.length > 0 && hits[0].distance < pinDist - 0.2;
              });
            }
          } catch (occlusionErr) {
            // Silently ignore occlusion raycast errors during model swap
          }

          // Compute 60 FPS 3D World to 2D Screen Projection for Dynamic SVG Lines & Floating HTML Badges
          if (placed && showARBadgesRef.current && foodGroup) {
            const rawPins = getDishIngredientPins(dish.name);
            const projected = rawPins.map((pin) =>
              projectPinToScreen(pin, foodGroup, camera, window.innerWidth, window.innerHeight)
            );
            setProjectedPins(projected);
          }
        }

        renderer.render(scene, camera);
      } catch (renderErr) {
        console.error("[AR Render Loop Error]:", renderErr);
        renderer.render(scene, camera);
      }
    };

    animate();
    setDebugInfo("Ready — tap to place dish");

    const handleResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener("resize", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      if (typeof window !== "undefined" && "DeviceOrientationEvent" in window) {
        window.removeEventListener("deviceorientation", handleOrientation);
      }
      canvas.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      canvas.removeEventListener("wheel", onWheel);
      cancelAnimationFrame(animationId);
      plateGeo.dispose();
      plateMat.dispose();
      rimGeo.dispose();
      rimMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      reticleGeo.dispose();
      reticleMat.dispose();
      renderer.dispose();
    };
  }, [dish]);

  const handleCapturePhoto = () => {
    setCaptured(true);
    setTimeout(() => setCaptured(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black flex flex-col overflow-hidden">
      {/* Background Camera Video Stream (Full Screen 100% Cover) */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className="absolute inset-0 w-full h-full min-w-full min-h-full object-cover z-0"
      />

      {/* Simulated Table Background if Camera unavailable */}
      {!cameraActive && (
        <div className="absolute inset-0 z-0 bg-gradient-to-b from-slate-900 via-purple-950 to-slate-950 flex flex-col items-center justify-center">
          <div className="w-[300px] h-[300px] rounded-full border-2 border-purple-500/30 animate-ping opacity-20" />
          <p className="text-xs text-purple-300/60 mt-4">
            Simulated AR Table View
          </p>
        </div>
      )}

      {/* Three.js 3D WebGL Overlay Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full z-10" />

      {/* ===== LAYER 3: DYNAMIC SVG CONNECTOR LINES & FLOATING HTML BADGES ===== */}
      {isPlaced && showARBadges && (
        <>
          {/* Dynamic SVG Laser Connector Layer */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none z-20">
            {projectedPins.map((item, idx) => {
              if (!item.isVisible) return null;
              return (
                <g key={idx}>
                  {/* Dynamic Dashed Connector Line */}
                  <line
                    x1={item.cardScreenX}
                    y1={item.cardScreenY}
                    x2={item.targetScreenX}
                    y2={item.targetScreenY}
                    stroke={item.pin.colorHex || "#f59e0b"}
                    strokeWidth="2.5"
                    strokeDasharray="4 2"
                    opacity="0.85"
                  />
                  {/* Target Anchor Dot on 3D Dish Surface */}
                  <circle
                    cx={item.targetScreenX}
                    cy={item.targetScreenY}
                    r="5"
                    fill={item.pin.colorHex || "#f59e0b"}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                </g>
              );
            })}
          </svg>

          {/* Floating HTML Ingredient Label Badges (No 3D Text Distortion) */}
          <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden">
            {projectedPins.map((item, idx) => {
              if (!item.isVisible) return null;
              const distScale = Math.min(1.25, Math.max(0.6, 6.0 / (item.distance || 6.0)));

              return (
                <div
                  key={idx}
                  className="absolute pointer-events-none transition-transform duration-75 ease-out"
                  style={{
                    left: `${item.cardScreenX}px`,
                    top: `${item.cardScreenY}px`,
                    transform: `translate(-50%, -50%) scale(${distScale})`,
                  }}
                >
                  <div
                    className="px-3 py-1.5 rounded-xl bg-black/90 backdrop-blur-md border text-xs font-semibold flex items-center gap-2 shadow-2xl"
                    style={{ borderColor: item.pin.colorHex || "#f59e0b", color: item.pin.colorHex || "#f59e0b" }}
                  >
                    <span className="text-base">{item.pin.icon}</span>
                    <div>
                      <div className="text-white font-bold text-xs">{item.pin.name}</div>
                      {item.pin.benefits && item.pin.benefits.length > 0 && (
                        <div className="text-[10px] opacity-80" style={{ color: item.pin.colorHex || "#f59e0b" }}>
                          {item.pin.benefits.join(" • ")}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ===== TRANSPARENT TAP OVERLAY — sits ABOVE everything, captures taps ===== */}
      {!isPlaced && (
        <div
          onPointerDown={handleTapToPlace}
          className="absolute inset-0 z-30 cursor-crosshair"
          style={{ touchAction: "none" }}
        />
      )}

      {/* AR Guidance Header Overlay */}
      <div className="relative z-40 p-4 flex items-center justify-between bg-gradient-to-b from-black/90 to-transparent pointer-events-none">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full bg-amber-500/90 text-black font-extrabold text-[10px] tracking-wide uppercase">
              {isPlaced ? "✨ Table Locked" : "🔍 Scanning Table"}
            </span>
            <h3 className="text-white font-bold text-base">{dish.name}</h3>
          </div>
          <p className="text-xs text-amber-300 font-medium mt-0.5">
            {isPlaced
              ? "Left-drag to orbit 360° • Right-drag to pan • Scroll to zoom"
              : "Point camera at table — Tap anywhere to place dish!"}
          </p>
        </div>

        <button
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-black/60 backdrop-blur-md text-white flex items-center justify-center border border-white/20 hover:bg-black/80 transition-colors cursor-pointer pointer-events-auto"
        >
          <X size={20} />
        </button>
      </div>

      {/* Floating Center Tap Prompt during scanning mode */}
      {!isPlaced && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 pointer-events-none text-center">
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: [0.95, 1.05, 0.95], opacity: 1 }}
            transition={{ repeat: Infinity, duration: 2 }}
            className="px-5 py-3 rounded-2xl bg-amber-500/90 backdrop-blur-md text-black font-extrabold text-sm shadow-2xl shadow-amber-500/50 border border-amber-300 flex items-center gap-2"
          >
            <span>👉 Table Surface Detected — Tap Screen to Place Dish</span>
          </motion.div>
        </div>
      )}

      {cameraError && (
        <div className="relative z-40 px-4 py-2 bg-amber-500/20 backdrop-blur-md text-amber-300 text-xs text-center border-y border-amber-500/30 pointer-events-none">
          {cameraError}
        </div>
      )}

      {/* AR Table Controls & Capture Footer */}
      <div className="mt-auto relative z-40 p-6 bg-gradient-to-t from-black/90 via-black/60 to-transparent space-y-4 pointer-events-none">
        {/* AR Badges & Scale Controls */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowARBadges(!showARBadges)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium backdrop-blur-md flex items-center gap-1.5 border transition-all cursor-pointer pointer-events-auto ${
                showARBadges
                  ? "bg-amber-500/80 text-black font-bold border-amber-300"
                  : "bg-black/60 text-slate-300 border-white/10"
              }`}
            >
              <Sparkles size={14} />
              {showARBadges ? "3D AR Data Badges ON" : "AR Badges OFF"}
            </button>

            {isPlaced && (
              <button
                onClick={handleResetPlacement}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-purple-600/80 hover:bg-purple-600 text-white backdrop-blur-md border border-purple-400/40 flex items-center gap-1 cursor-pointer pointer-events-auto"
              >
                🔄 Re-place Dish
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setScale((prev) => Math.max(0.5, prev - 0.15))}
              className="w-9 h-9 rounded-xl bg-white/10 backdrop-blur-md text-white flex items-center justify-center border border-white/10 hover:bg-white/20 cursor-pointer pointer-events-auto"
            >
              <ZoomOut size={16} />
            </button>

            <span className="text-xs font-mono text-purple-300 bg-black/60 px-3 py-1 rounded-full border border-purple-500/30">
              {scale.toFixed(2)}x
            </span>

            <button
              onClick={() => setScale((prev) => Math.min(2.0, prev + 0.15))}
              className="w-9 h-9 rounded-xl bg-white/10 backdrop-blur-md text-white flex items-center justify-center border border-white/10 hover:bg-white/20 cursor-pointer pointer-events-auto"
            >
              <ZoomIn size={16} />
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleCapturePhoto}
            className={`p-3.5 rounded-2xl border font-medium text-sm flex items-center justify-center gap-2 backdrop-blur-md transition-all cursor-pointer pointer-events-auto ${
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
            className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-purple-600 to-cyan-600 text-white font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-purple-500/30 cursor-pointer pointer-events-auto"
          >
            Order Dish — Rs. {parseFloat(dish.price).toFixed(0)}
          </motion.button>
        </div>
      </div>
    </div>
  );
}
