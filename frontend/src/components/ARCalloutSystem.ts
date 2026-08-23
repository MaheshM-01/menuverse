/**
 * 3D Ingredient Callout Pin System for Three.js
 * Creates dynamically billboarded 3D callout badges anchored to exact 3D coordinates on food models
 * Matches the reference video: Icon, Title, Line to 3D point, and 2 Health/Nutrition Benefit Pills.
 */

import * as THREE from "three";

export interface IngredientPinData {
  name: string;
  icon: string; // Emoji or label
  benefits: string[]; // e.g. ["Low Carbs", "High Protein"]
  colorHex: string;
  anchorPoint: THREE.Vector3; // Local 3D coordinate on dish mesh
  cardOffset: THREE.Vector3;  // Offset vector for floating badge
}

// Ingredient pins catalog for different dishes (Compact 3-pin layout for unblocked camera view)
export function getDishIngredientPins(dishName: string): IngredientPinData[] {
  const name = dishName.toLowerCase();

  if (name.includes("burger")) {
    return [
      {
        name: "Seared Patty",
        icon: "🥩",
        benefits: ["High Protein"],
        colorHex: "#b45309",
        anchorPoint: new THREE.Vector3(0, 0.6, 0.6),
        cardOffset: new THREE.Vector3(-1.4, 1.1, 0.5),
      },
      {
        name: "Melted Cheddar",
        icon: "🧀",
        benefits: ["Calcium Boost"],
        colorHex: "#f59e0b",
        anchorPoint: new THREE.Vector3(0.6, 0.8, 0),
        cardOffset: new THREE.Vector3(1.4, 1.2, 0.2),
      },
      {
        name: "Fresh Lettuce",
        icon: "🥬",
        benefits: ["Crunchy Fiber"],
        colorHex: "#10b981",
        anchorPoint: new THREE.Vector3(-0.6, 0.9, -0.4),
        cardOffset: new THREE.Vector3(-1.3, 1.6, -0.5),
      },
    ];
  } else if (name.includes("paneer") || name.includes("tikka")) {
    return [
      {
        name: "Charred Paneer",
        icon: "🧀",
        benefits: ["High Protein"],
        colorHex: "#f59e0b",
        anchorPoint: new THREE.Vector3(0, 0.7, 0.3),
        cardOffset: new THREE.Vector3(-1.3, 1.2, 0.4),
      },
      {
        name: "Tandoori Spices",
        icon: "🌶️",
        benefits: ["Boosts Metabolism"],
        colorHex: "#ef4444",
        anchorPoint: new THREE.Vector3(-0.5, 0.5, 0),
        cardOffset: new THREE.Vector3(1.4, 1.1, 0.2),
      },
    ];
  } else {
    // Default 3 compact pins for Chicken, Biryani, Starters, etc.
    return [
      {
        name: "Tandoori Spices",
        icon: "🍗",
        benefits: ["High Protein"],
        colorHex: "#f59e0b",
        anchorPoint: new THREE.Vector3(0, 0.5, 0.2),
        cardOffset: new THREE.Vector3(-1.4, 1.2, 0.4),
      },
      {
        name: "Fresh Herbs",
        icon: "🌿",
        benefits: ["Antioxidants"],
        colorHex: "#10b981",
        anchorPoint: new THREE.Vector3(0.6, 0.4, 0.3),
        cardOffset: new THREE.Vector3(1.4, 1.1, 0.3),
      },
      {
        name: "Bell Pepper",
        icon: "🫑",
        benefits: ["Vitamin C"],
        colorHex: "#16a34a",
        anchorPoint: new THREE.Vector3(-0.5, 0.4, -0.4),
        cardOffset: new THREE.Vector3(-1.2, 1.7, -0.4),
      },
    ];
  }
}

// Position data for @react-three/drei <Html> labels in WebXR AR viewer
export interface IngredientLabelData {
  name: string;
  icon: string;
  benefits: string[];
  color: string;
  position: [number, number, number]; // 3D offset from dish center
  anchorPosition: [number, number, number]; // point on the dish surface for connector line
}

export function getDishIngredientPositions(dishName: string): IngredientLabelData[] {
  const pins = getDishIngredientPins(dishName);
  return pins.map((pin) => ({
    name: pin.name,
    icon: pin.icon,
    benefits: pin.benefits,
    color: pin.colorHex,
    position: [pin.cardOffset.x * 0.06, pin.cardOffset.y * 0.06, pin.cardOffset.z * 0.06] as [number, number, number],
    anchorPosition: [pin.anchorPoint.x * 0.06, pin.anchorPoint.y * 0.06, pin.anchorPoint.z * 0.06] as [number, number, number],
  }));
}

// Generate Canvas Texture for floating Callout Badge matching reference video
export function createCalloutCardTexture(pin: IngredientPinData): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 240;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    // Card Outer Box (Glassmorphism rounded rectangle)
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 220, 24);
    ctx.fill();

    // Border Glow
    ctx.strokeStyle = pin.colorHex;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(10, 10, 492, 220, 24);
    ctx.stroke();

    // Icon Circle Badge
    ctx.fillStyle = pin.colorHex;
    ctx.beginPath();
    ctx.arc(60, 65, 32, 0, Math.PI * 2);
    ctx.fill();

    // Icon Emoji
    ctx.font = "32px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(pin.icon, 60, 67);

    // Title
    ctx.textAlign = "left";
    ctx.font = "bold 38px Inter, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(pin.name, 110, 68);

    // Benefit Pills (2 rounded pills)
    let currentY = 125;
    pin.benefits.forEach((benefit) => {
      // Benefit Pill Box
      ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
      ctx.beginPath();
      ctx.roundRect(30, currentY, 442, 42, 12);
      ctx.fill();

      // Dot Accent
      ctx.fillStyle = pin.colorHex;
      ctx.beginPath();
      ctx.arc(52, currentY + 21, 6, 0, Math.PI * 2);
      ctx.fill();

      // Benefit Text
      ctx.font = "600 24px Inter, sans-serif";
      ctx.fillStyle = "#e2e8f0";
      ctx.fillText(benefit, 72, currentY + 28);

      currentY += 48;
    });
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

// Build complete 3D Callout Pin Assembly (Sprite Card + Pinned Line + Target Dot)
export function create3DPinAssembly(pin: IngredientPinData): THREE.Group {
  const pinGroup = new THREE.Group();

  // 1. Target Dot on 3D Mesh surface
  const dotGeo = new THREE.SphereGeometry(0.08, 16, 16);
  const dotMat = new THREE.MeshBasicMaterial({ color: pin.colorHex });
  const dotMesh = new THREE.Mesh(dotGeo, dotMat);
  dotMesh.position.copy(pin.anchorPoint);
  pinGroup.add(dotMesh);

  // Outer Glowing Pulse Ring around Target Dot
  const ringGeo = new THREE.RingGeometry(0.09, 0.16, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: pin.colorHex,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.8,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.copy(pin.anchorPoint);
  ringMesh.lookAt(pin.cardOffset);
  pinGroup.add(ringMesh);

  // 2. Sprite Callout Card (Sleek Mini Badge)
  const texture = createCalloutCardTexture(pin);
  const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: 0.95 });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(1.4, 0.65, 1);
  sprite.position.copy(pin.cardOffset);
  pinGroup.add(sprite);

  // 3. Connecting Laser Line (From 3D Anchor Point to Sprite Card)
  const lineMat = new THREE.LineBasicMaterial({ color: pin.colorHex, transparent: true, opacity: 0.75, linewidth: 2 });
  const lineGeo = new THREE.BufferGeometry().setFromPoints([
    pin.anchorPoint,
    pin.cardOffset,
  ]);
  const line = new THREE.Line(lineGeo, lineMat);
  pinGroup.add(line);

  return pinGroup;
}

export interface ProjectedScreenPin {
  pin: IngredientPinData;
  targetScreenX: number;
  targetScreenY: number;
  cardScreenX: number;
  cardScreenY: number;
  isVisible: boolean;
  distance: number;
}

/**
 * 60 FPS 3D World-to-2D Screen Projection Math (Layer 3 of Tech Architecture)
 * Maps 3D mesh local anchor points to exact 2D screen pixel coordinates (px, py).
 */
export function projectPinToScreen(
  pin: IngredientPinData,
  dishGroup: THREE.Group,
  camera: THREE.Camera,
  screenWidth: number,
  screenHeight: number
): ProjectedScreenPin {
  // 1. Get world position of anchor point on 3D mesh surface
  const targetWorldPos = pin.anchorPoint.clone();
  dishGroup.localToWorld(targetWorldPos);

  // 2. Get world position of callout card
  const cardWorldPos = pin.cardOffset.clone();
  dishGroup.localToWorld(cardWorldPos);

  // Calculate distance from camera to dish for scale calculation
  const distance = camera.position.distanceTo(targetWorldPos);

  // 3. Project 3D World Vectors to Normalized Device Coordinates (NDC)
  const targetNDC = targetWorldPos.clone().project(camera);
  const cardNDC = cardWorldPos.clone().project(camera);

  // Check if point is in front of camera lens (NDC z < 1.0)
  const isVisible = targetNDC.z < 1.0 && cardNDC.z < 1.0;

  // 4. Map NDC [-1, 1] to 2D Screen Pixel Coordinates [0, width / height]
  const targetScreenX = (targetNDC.x * 0.5 + 0.5) * screenWidth;
  const targetScreenY = (-(targetNDC.y * 0.5) + 0.5) * screenHeight;

  const cardScreenX = (cardNDC.x * 0.5 + 0.5) * screenWidth;
  const cardScreenY = (-(cardNDC.y * 0.5) + 0.5) * screenHeight;

  return {
    pin,
    targetScreenX,
    targetScreenY,
    cardScreenX,
    cardScreenY,
    isVisible,
    distance,
  };
}
