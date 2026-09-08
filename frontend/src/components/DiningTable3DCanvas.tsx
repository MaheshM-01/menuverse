/**
 * Interactive 3D Dining Table Canvas (Three.js).
 * Features:
 * - High-definition WebGL 3D Table with realistic materials (Mahogany, White Marble, Cyberpunk Glass)
 * - 4 Place Settings with Ceramic Plates, Metallic Cutlery, Water Goblets & Flickering Candle
 * - Interactive Raycaster Dish Selection with Glowing Selection Rings
 * - Interactive Dish Drag Repositioning across table top
 * - Dish Swapping Toolbar (Swap between table slots or replace dishes)
 * - Rising Steam Particle System & Ambient Mood Lighting
 */

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import {
  RotateCcw,
  Sparkles,
  ArrowRightLeft,
  CheckCircle2,
  Utensils,
} from "lucide-react";

export interface DishSlotData {
  id: string;
  name: string;
  category: string;
  price: string;
  calories: string;
  color: number;
  secondaryColor: number;
  steam: boolean;
  shape: "dome" | "curry" | "bites" | "drink";
}

const AVAILABLE_DISHES: DishSlotData[] = [
  {
    id: "biryani",
    name: "Hyderabadi Dum Biryani",
    category: "Main Course",
    price: "₹340",
    calories: "580 kcal",
    color: 0xd97706,
    secondaryColor: 0xb45309,
    steam: true,
    shape: "dome",
  },
  {
    id: "butter_chicken",
    name: "Murgh Makhani (Butter Chicken)",
    category: "Curry",
    price: "₹320",
    calories: "490 kcal",
    color: 0xea580c,
    secondaryColor: 0x9a3412,
    steam: true,
    shape: "curry",
  },
  {
    id: "chicken_65",
    name: "Crispy Chicken 65",
    category: "Starter",
    price: "₹260",
    calories: "380 kcal",
    color: 0xd97706,
    secondaryColor: 0xef4444,
    steam: false,
    shape: "bites",
  },
  {
    id: "mango_lassi",
    name: "Royal Mango Lassi",
    category: "Beverage",
    price: "₹140",
    calories: "210 kcal",
    color: 0xf59e0b,
    secondaryColor: 0xfcd34d,
    steam: false,
    shape: "drink",
  },
  {
    id: "paneer_tikka",
    name: "Tandoori Paneer Tikka",
    category: "Starter",
    price: "₹280",
    calories: "320 kcal",
    color: 0xf97316,
    secondaryColor: 0x78350f,
    steam: true,
    shape: "bites",
  },
  {
    id: "gulab_jamun",
    name: "Shahi Gulab Jamun (2 pcs)",
    category: "Dessert",
    price: "₹120",
    calories: "260 kcal",
    color: 0x78350f,
    secondaryColor: 0xf59e0b,
    steam: false,
    shape: "curry",
  },
];

export default function DiningTable3DCanvas() {
  const mountRef = useRef<HTMLDivElement>(null);
  
  // Customization States
  const [tableStyle, setTableStyle] = useState<"mahogany" | "marble" | "neon">("mahogany");
  const [lightingMood, setLightingMood] = useState<"bistro" | "candlelight" | "cyberpunk">("bistro");
  const [selectedDishIndex, setSelectedDishIndex] = useState<number | null>(0);
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  
  // Table Slot Assignments
  const [tableDishes, setTableDishes] = useState<DishSlotData[]>([
    AVAILABLE_DISHES[0], // Biryani
    AVAILABLE_DISHES[1], // Butter Chicken
    AVAILABLE_DISHES[2], // Chicken 65
    AVAILABLE_DISHES[3], // Mango Lassi
  ]);

  // Three.js References
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const tableGroupRef = useRef<THREE.Group | null>(null);
  const dishMeshesRef = useRef<THREE.Mesh[]>([]);
  const selectionRingRef = useRef<THREE.Mesh | null>(null);
  const spotLightRef = useRef<THREE.SpotLight | null>(null);
  const tableMeshRef = useRef<THREE.Mesh | null>(null);

  // Default Dish Positions on Table (Slots 0, 1, 2, 3)
  const slotPositions = useRef<[number, number, number][]>([
    [-0.7, 0.08, 0.5],   // Bottom Left
    [0.7, 0.08, 0.5],    // Bottom Right
    [-0.7, 0.08, -0.5],  // Top Left
    [0.7, 0.08, -0.5],   // Top Right
  ]);

  useEffect(() => {
    if (!mountRef.current) return;

    const width = mountRef.current.clientWidth || 360;
    const height = mountRef.current.clientHeight || 300;

    // 1. Scene & Camera
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#090d16");
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    camera.position.set(0, 3.8, 4.2);
    camera.lookAt(0, 0, 0);

    // 2. Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mountRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 3. Lighting System
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
    scene.add(ambientLight);

    const spotLight = new THREE.SpotLight(0xa855f7, 3);
    spotLight.position.set(3, 6, 3);
    spotLight.castShadow = true;
    spotLight.shadow.mapSize.width = 1024;
    spotLight.shadow.mapSize.height = 1024;
    scene.add(spotLight);
    spotLightRef.current = spotLight;

    const warmLight = new THREE.PointLight(0xf59e0b, 2, 10);
    warmLight.position.set(-2, 3, -1);
    scene.add(warmLight);

    const centerCandleLight = new THREE.PointLight(0xff7700, 1.8, 6);
    centerCandleLight.position.set(0, 0.5, 0);
    scene.add(centerCandleLight);

    // 4. 3D Table Top Group
    const tableGroup = new THREE.Group();
    tableGroupRef.current = tableGroup;

    // Table Cylinder Top
    const tableGeo = new THREE.CylinderGeometry(2.4, 2.4, 0.16, 48);
    const tableMat = new THREE.MeshStandardMaterial({
      color: 0x24140b,
      roughness: 0.25,
      metalness: 0.15,
    });
    const tableMesh = new THREE.Mesh(tableGeo, tableMat);
    tableMesh.position.y = -0.08;
    tableMesh.receiveShadow = true;
    tableMeshRef.current = tableMesh;
    tableGroup.add(tableMesh);

    // Glowing LED Ring Rim
    const ringGeo = new THREE.TorusGeometry(2.42, 0.03, 16, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x8b5cf6 });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = -0.05;
    tableGroup.add(ringMesh);

    // Centerpiece: Candle Lantern
    const lanternGeo = new THREE.CylinderGeometry(0.12, 0.14, 0.35, 16);
    const lanternMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.2 });
    const lantern = new THREE.Mesh(lanternGeo, lanternMat);
    lantern.position.set(0, 0.175, 0);
    tableGroup.add(lantern);

    // Flame Core
    const flameGeo = new THREE.SphereGeometry(0.04, 12, 12);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(0, 0.38, 0);
    tableGroup.add(flame);

    // 5. Build 4 Place Settings & Dishes
    const plateGeo = new THREE.CylinderGeometry(0.5, 0.38, 0.04, 32);
    const plateMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.1,
      metalness: 0.05,
    });

    const forkGeo = new THREE.BoxGeometry(0.03, 0.01, 0.35);
    const cutleryMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.1 });

    const glassGeo = new THREE.CylinderGeometry(0.1, 0.08, 0.35, 16);
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      roughness: 0.1,
      transmission: 0.9,
    });

    const dishMeshes: THREE.Mesh[] = [];

    slotPositions.current.forEach((pos, idx) => {
      const [x, y, z] = pos;

      // Base Plate
      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(x, 0.02, z);
      plate.receiveShadow = true;
      tableGroup.add(plate);

      // Cutlery (Fork & Knife next to plate)
      const fork = new THREE.Mesh(forkGeo, cutleryMat);
      fork.position.set(x - 0.58, 0.015, z);
      tableGroup.add(fork);

      const knife = new THREE.Mesh(forkGeo, cutleryMat);
      knife.position.set(x + 0.58, 0.015, z);
      tableGroup.add(knife);

      // Drinking Glass
      const glass = new THREE.Mesh(glassGeo, glassMat);
      glass.position.set(x + 0.4, 0.175, z - 0.3);
      tableGroup.add(glass);

      // Dish Mesh Representation
      const dishData = tableDishes[idx] || AVAILABLE_DISHES[0];
      const dishMesh = create3DDishMesh(dishData);
      dishMesh.position.set(x, y, z);
      dishMesh.userData = { slotIndex: idx, dishData };
      dishMesh.castShadow = true;
      tableGroup.add(dishMesh);
      dishMeshes.push(dishMesh);
    });

    dishMeshesRef.current = dishMeshes;

    // 6. Selection Ring (Glow under active selected dish)
    const selectionRingGeo = new THREE.RingGeometry(0.55, 0.62, 32);
    const selectionRingMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
    });
    const selectionRing = new THREE.Mesh(selectionRingGeo, selectionRingMat);
    selectionRing.rotation.x = Math.PI / 2;
    selectionRing.position.set(slotPositions.current[0][0], 0.03, slotPositions.current[0][2]);
    tableGroup.add(selectionRing);
    selectionRingRef.current = selectionRing;

    // 7. Rising Steam Particle System
    const particleCount = 45;
    const particleGeo = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      const slot = i % 4;
      const [sx, , sz] = slotPositions.current[slot];
      particlePositions[i * 3] = sx + (Math.random() - 0.5) * 0.3;
      particlePositions[i * 3 + 1] = 0.2 + Math.random() * 0.7;
      particlePositions[i * 3 + 2] = sz + (Math.random() - 0.5) * 0.3;
    }

    particleGeo.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.045,
      transparent: true,
      opacity: 0.45,
    });
    const steamParticles = new THREE.Points(particleGeo, particleMat);
    tableGroup.add(steamParticles);

    scene.add(tableGroup);

    // 8. Pointer Raycasting & Drag Rotation Logic
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let isDragging = false;
    let isDishDragging = false;
    let previousMouseX = 0;

    const getCanvasRelativeCoords = (e: MouseEvent | TouchEvent) => {
      if (!mountRef.current) return { x: 0, y: 0, rawX: 0, rawY: 0 };
      const rect = mountRef.current.getBoundingClientRect();
      const clientX = "touches" in e ? e.touches[0].clientX : e.clientX;
      const clientY = "touches" in e ? e.touches[0].clientY : e.clientY;
      return {
        x: ((clientX - rect.left) / rect.width) * 2 - 1,
        y: -((clientY - rect.top) / rect.height) * 2 + 1,
        rawX: clientX,
        rawY: clientY,
      };
    };

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const coords = getCanvasRelativeCoords(e);
      mouse.x = coords.x;
      mouse.y = coords.y;
      previousMouseX = coords.rawX;

      // Raycast to check dish selection
      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(dishMeshesRef.current, true);

      if (intersects.length > 0) {
        let hitObject: THREE.Object3D | null = intersects[0].object;
        while (hitObject && hitObject.userData.slotIndex === undefined && hitObject.parent) {
          hitObject = hitObject.parent;
        }
        if (hitObject && hitObject.userData.slotIndex !== undefined) {
          const slotIdx = hitObject.userData.slotIndex as number;
          setSelectedDishIndex(slotIdx);
          isDishDragging = true;
          return;
        }
      }

      isDragging = true;
    };

    const handlePointerMove = (e: MouseEvent | TouchEvent) => {
      const coords = getCanvasRelativeCoords(e);

      if (isDishDragging && selectedDishIndex !== null) {
        // Drag active dish across table surface
        const activeMesh = dishMeshesRef.current[selectedDishIndex];
        if (activeMesh) {
          activeMesh.position.x += (coords.rawX - previousMouseX) * 0.005;
          // Clamp to table radius
          const dist = Math.sqrt(activeMesh.position.x ** 2 + activeMesh.position.z ** 2);
          if (dist > 1.8) {
            activeMesh.position.x = (activeMesh.position.x / dist) * 1.8;
          }
          if (selectionRingRef.current) {
            selectionRingRef.current.position.x = activeMesh.position.x;
          }
        }
        previousMouseX = coords.rawX;
        return;
      }

      if (isDragging) {
        const deltaX = coords.rawX - previousMouseX;
        tableGroup.rotation.y += deltaX * 0.01;
        previousMouseX = coords.rawX;
      }
    };

    const handlePointerUp = () => {
      isDragging = false;
      isDishDragging = false;
    };

    const element = mountRef.current;
    element.addEventListener("mousedown", handlePointerDown);
    element.addEventListener("mousemove", handlePointerMove);
    window.addEventListener("mouseup", handlePointerUp);

    element.addEventListener("touchstart", handlePointerDown);
    element.addEventListener("touchmove", handlePointerMove);
    window.addEventListener("touchend", handlePointerUp);

    // 9. Animation Loop
    let animationFrameId: number;
    let clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();

      // Flickering Candle Light
      centerCandleLight.intensity = 1.6 + Math.sin(elapsedTime * 8) * 0.3;
      flame.scale.setScalar(1 + Math.sin(elapsedTime * 12) * 0.15);

      // Auto rotation when idle
      if (!isDragging && !isDishDragging) {
        tableGroup.rotation.y += 0.0025;
      }

      // Animate Steam
      const pos = particleGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        pos[i * 3 + 1] += 0.006;
        if (pos[i * 3 + 1] > 1.2) {
          const slot = i % 4;
          const [sx, , sz] = slotPositions.current[slot];
          const activeMesh = dishMeshesRef.current[slot];
          const actualX = activeMesh ? activeMesh.position.x : sx;
          const actualZ = activeMesh ? activeMesh.position.z : sz;
          pos[i * 3] = actualX + (Math.random() - 0.5) * 0.3;
          pos[i * 3 + 1] = 0.2;
          pos[i * 3 + 2] = actualZ + (Math.random() - 0.5) * 0.3;
        }
      }
      particleGeo.attributes.position.needsUpdate = true;

      // Selection Ring Pulsing Animation
      if (selectionRingRef.current) {
        const scale = 1 + Math.sin(elapsedTime * 5) * 0.04;
        selectionRingRef.current.scale.set(scale, scale, scale);
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      element.removeEventListener("mousedown", handlePointerDown);
      element.removeEventListener("mousemove", handlePointerMove);
      window.removeEventListener("mouseup", handlePointerUp);
      element.removeEventListener("touchstart", handlePointerDown);
      element.removeEventListener("touchmove", handlePointerMove);
      window.removeEventListener("touchend", handlePointerUp);

      if (mountRef.current && renderer.domElement) {
        mountRef.current.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update Dish Meshes when tableDishes changes
  useEffect(() => {
    if (dishMeshesRef.current.length === 4) {
      tableDishes.forEach((dishData, idx) => {
        const mesh = dishMeshesRef.current[idx];
        if (mesh) {
          const newMesh = create3DDishMesh(dishData);
          mesh.geometry.dispose();
          mesh.geometry = newMesh.geometry;
          mesh.material = newMesh.material;
          mesh.userData = { slotIndex: idx, dishData };
        }
      });
    }
  }, [tableDishes]);

  // Update Table Material Style
  useEffect(() => {
    if (!tableMeshRef.current) return;
    const mat = tableMeshRef.current.material as THREE.MeshStandardMaterial;

    if (tableStyle === "mahogany") {
      mat.color.setHex(0x24140b);
      mat.roughness = 0.25;
      mat.metalness = 0.15;
    } else if (tableStyle === "marble") {
      mat.color.setHex(0xe2e8f0);
      mat.roughness = 0.1;
      mat.metalness = 0.2;
    } else if (tableStyle === "neon") {
      mat.color.setHex(0x0f172a);
      mat.roughness = 0.2;
      mat.metalness = 0.8;
    }
  }, [tableStyle]);

  // Update Lighting Mood
  useEffect(() => {
    if (!spotLightRef.current || !sceneRef.current) return;

    if (lightingMood === "bistro") {
      spotLightRef.current.color.setHex(0xa855f7);
      spotLightRef.current.intensity = 3;
      sceneRef.current.background = new THREE.Color("#090d16");
    } else if (lightingMood === "candlelight") {
      spotLightRef.current.color.setHex(0xf59e0b);
      spotLightRef.current.intensity = 2.2;
      sceneRef.current.background = new THREE.Color("#110a05");
    } else if (lightingMood === "cyberpunk") {
      spotLightRef.current.color.setHex(0x06b6d4);
      if (spotLightRef.current) spotLightRef.current.intensity = 3.5;
      sceneRef.current.background = new THREE.Color("#050b14");
    }
  }, [lightingMood]);

  // Move Selection Ring to current selected dish position
  useEffect(() => {
    if (selectedDishIndex !== null && selectionRingRef.current && dishMeshesRef.current[selectedDishIndex]) {
      const activePos = dishMeshesRef.current[selectedDishIndex].position;
      selectionRingRef.current.position.set(activePos.x, 0.03, activePos.z);
    }
  }, [selectedDishIndex]);

  // Swap Selected Dish with a new Dish from AVAILABLE_DISHES
  const handleSwapDish = (newDish: DishSlotData) => {
    if (selectedDishIndex === null) return;
    setTableDishes((prev) => {
      const updated = [...prev];
      updated[selectedDishIndex] = newDish;
      return updated;
    });
    setSwapModalOpen(false);
  };

  // Swap positions between 2 slots on table
  const handleSwapSlots = (targetSlotIndex: number) => {
    if (selectedDishIndex === null || selectedDishIndex === targetSlotIndex) return;
    setTableDishes((prev) => {
      const updated = [...prev];
      const temp = updated[selectedDishIndex];
      updated[selectedDishIndex] = updated[targetSlotIndex];
      updated[targetSlotIndex] = temp;
      return updated;
    });
    setSelectedDishIndex(targetSlotIndex);
  };

  const activeDish = selectedDishIndex !== null ? tableDishes[selectedDishIndex] : null;

  return (
    <div className="relative w-full glass rounded-3xl border border-purple-500/30 overflow-hidden shadow-2xl space-y-0">
      {/* 1. Header Toolbar Controls */}
      <div className="p-3.5 bg-black/40 border-b border-white/10 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Utensils size={18} className="text-purple-400" />
          <h3 className="text-xs font-bold text-white tracking-wide">3D Interactive Dining Table</h3>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-semibold">
            360° Drag & Swap
          </span>
        </div>

        {/* Table & Mood Selectors */}
        <div className="flex items-center gap-2">
          <div className="flex bg-white/5 p-1 rounded-xl border border-white/10 text-[10px] font-bold">
            <button
              onClick={() => setTableStyle("mahogany")}
              className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${
                tableStyle === "mahogany" ? "bg-amber-900 text-amber-200 shadow" : "text-gray-400 hover:text-white"
              }`}
            >
              🪵 Mahogany
            </button>
            <button
              onClick={() => setTableStyle("marble")}
              className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${
                tableStyle === "marble" ? "bg-slate-200 text-slate-900 shadow" : "text-gray-400 hover:text-white"
              }`}
            >
              🏛️ Marble
            </button>
            <button
              onClick={() => setTableStyle("neon")}
              className={`px-2 py-1 rounded-lg transition-all cursor-pointer ${
                tableStyle === "neon" ? "bg-purple-600 text-white shadow" : "text-gray-400 hover:text-white"
              }`}
            >
              🔮 Neon Glass
            </button>
          </div>

          <div className="flex bg-white/5 p-1 rounded-xl border border-white/10 text-[10px] font-bold">
            <button
              onClick={() => setLightingMood("bistro")}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                lightingMood === "bistro" ? "bg-purple-600 text-white shadow" : "text-gray-400 hover:text-white"
              }`}
            >
              ✨ Bistro
            </button>
            <button
              onClick={() => setLightingMood("candlelight")}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                lightingMood === "candlelight" ? "bg-amber-500 text-black shadow" : "text-gray-400 hover:text-white"
              }`}
            >
              🕯️ Candle
            </button>
          </div>
        </div>
      </div>

      {/* 2. Three.js WebGL Canvas Container */}
      <div className="relative w-full h-[290px] cursor-grab active:cursor-grabbing">
        <div ref={mountRef} className="w-full h-full" />

        {/* Floating Controls Overlay */}
        <div className="absolute top-3 left-3 px-2.5 py-1 bg-black/60 backdrop-blur-md rounded-full text-[10px] text-purple-300 border border-white/10 font-semibold pointer-events-none flex items-center gap-1.5 shadow-lg">
          <RotateCcw size={12} className="animate-spin text-purple-400" />
          <span>Click Dish to Select • Drag Dish to Move • Drag Table to Rotate</span>
        </div>

        {/* Selected Dish Floating Info Badge */}
        {activeDish && (
          <div className="absolute bottom-3 left-3 right-3 p-3 bg-black/80 backdrop-blur-xl rounded-2xl border border-purple-500/40 shadow-2xl flex items-center justify-between flex-wrap gap-2 animate-in fade-in slide-in-from-bottom-2">
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-lg font-bold shadow"
                style={{ backgroundColor: `#${activeDish.color.toString(16)}` }}
              >
                🍽️
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-white">{activeDish.name}</h4>
                  <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                    {activeDish.calories}
                  </span>
                </div>
                <p className="text-[10px] text-purple-300 font-semibold">
                  {activeDish.category} • Slot {selectedDishIndex! + 1} • {activeDish.price}
                </p>
              </div>
            </div>

            {/* Swap & Move Action Buttons */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSwapModalOpen(true)}
                className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white font-bold text-[11px] rounded-xl flex items-center gap-1.5 shadow cursor-pointer transition-all active:scale-95"
              >
                <ArrowRightLeft size={13} />
                Swap Dish
              </button>
              <div className="flex bg-white/10 p-0.5 rounded-xl border border-white/10">
                {[0, 1, 2, 3].map((slotIdx) => (
                  <button
                    key={slotIdx}
                    onClick={() => handleSwapSlots(slotIdx)}
                    title={`Move to Slot ${slotIdx + 1}`}
                    className={`w-6 h-6 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                      selectedDishIndex === slotIdx
                        ? "bg-purple-500 text-white shadow"
                        : "text-gray-400 hover:text-white"
                    }`}
                  >
                    S{slotIdx + 1}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Dish Swap Selection Modal Drawer */}
      {swapModalOpen && (
        <div className="p-4 bg-black/95 border-t border-purple-500/30 space-y-3 animate-in slide-in-from-bottom">
          <div className="flex justify-between items-center">
            <h4 className="text-xs font-bold text-white flex items-center gap-2">
              <Sparkles size={14} className="text-amber-400" />
              Choose Replacement Dish for Slot {selectedDishIndex! + 1}
            </h4>
            <button
              onClick={() => setSwapModalOpen(false)}
              className="text-xs text-gray-400 hover:text-white font-bold cursor-pointer"
            >
              ✕ Close
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {AVAILABLE_DISHES.map((dish) => {
              const isCurrentlyOnTable = tableDishes.some((d) => d.id === dish.id);
              return (
                <button
                  key={dish.id}
                  onClick={() => handleSwapDish(dish)}
                  className={`p-2.5 rounded-xl border text-left flex items-start justify-between cursor-pointer transition-all ${
                    isCurrentlyOnTable
                      ? "bg-purple-500/20 border-purple-500/50 text-white"
                      : "bg-white/5 border-white/10 hover:bg-white/10 text-gray-200"
                  }`}
                >
                  <div>
                    <h5 className="text-xs font-bold text-white">{dish.name}</h5>
                    <p className="text-[10px] text-gray-400">{dish.category} • {dish.price}</p>
                  </div>
                  {isCurrentlyOnTable && <CheckCircle2 size={14} className="text-purple-400" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// --- Helper function to build 3D Dish geometries for Three.js ---
function create3DDishMesh(dish: DishSlotData): THREE.Mesh {
  const groupGeo = new THREE.SphereGeometry(0.32, 24, 24, 0, Math.PI * 2, 0, Math.PI / 2);

  if (dish.shape === "dome") {
    // Biryani Dome with spices & rice texture color
    const mat = new THREE.MeshStandardMaterial({
      color: dish.color,
      roughness: 0.4,
      metalness: 0.1,
    });
    return new THREE.Mesh(groupGeo, mat);
  } else if (dish.shape === "curry") {
    // Bowl with rich gravy surface
    const bowlGeo = new THREE.CylinderGeometry(0.3, 0.2, 0.15, 24);
    const mat = new THREE.MeshStandardMaterial({
      color: dish.color,
      roughness: 0.2,
      metalness: 0.2,
    });
    return new THREE.Mesh(bowlGeo, mat);
  } else if (dish.shape === "bites") {
    // Appetizer bites cluster
    const mat = new THREE.MeshStandardMaterial({
      color: dish.color,
      roughness: 0.5,
      metalness: 0.1,
    });
    return new THREE.Mesh(groupGeo, mat);
  } else {
    // Beverage Glass / Drink
    const drinkGeo = new THREE.CylinderGeometry(0.12, 0.1, 0.45, 16);
    const mat = new THREE.MeshStandardMaterial({
      color: dish.color,
      roughness: 0.1,
      metalness: 0.3,
    });
    return new THREE.Mesh(drinkGeo, mat);
  }
}
