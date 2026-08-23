/**
 * Ultra-Realistic Volumetric 3D Food Factory for Three.js WebGL & WebXR.
 * Constructs photorealistic 3D food geometries with PBR materials,
 * normal bump maps, specular highlights, and real food texture mapping:
 * - Ultra-Realistic Chicken 65 (PBR spicy glazed chicken chunks, normal maps, lemon & chilis)
 * - Ultra-Realistic Gourmet Burger (Seared patty, melted cheese, sesame top bun)
 * - Ultra-Realistic Paneer Tikka (Charred PBR cubes, grilled peppers, skewer)
 * - Ultra-Realistic Biryani (Copper Handi pot, saffron rice dome, egg)
 */

import * as THREE from "three";
import { generatePBRNormalMap } from "./PBRTextureGenerator";

export function createVolumetricFoodModel(dishName: string, isVeg: boolean): THREE.Group {
  const name = dishName.toLowerCase();

  if (name.includes("burger")) {
    return createUltraBurger3DModel();
  } else if (name.includes("paneer tikka") || name.includes("skewer")) {
    return createUltraPaneerTikka3DModel();
  } else if (name.includes("biryani") || name.includes("rice")) {
    return createUltraBiryani3DModel();
  } else if (name.includes("gobi") || name.includes("manchurian") || name.includes("corn") || name.includes("lollipop") || name.includes("65") || name.includes("wings") || name.includes("starter")) {
    return createUltraStarterPlatter3DModel(name, isVeg);
  } else if (name.includes("curry") || name.includes("dal") || name.includes("makhani") || name.includes("masala") || name.includes("chettinad")) {
    return createUltraCurryBowl3DModel(name, isVeg);
  } else if (name.includes("naan") || name.includes("roti") || name.includes("parotta") || name.includes("bread")) {
    return createUltraNaanBread3DModel(name);
  } else if (name.includes("waffle") || name.includes("jamun") || name.includes("ice cream") || name.includes("halwa") || name.includes("dessert") || name.includes("kheer")) {
    return createUltraDessert3DModel(name);
  } else if (name.includes("juice") || name.includes("soda") || name.includes("lassi") || name.includes("coffee") || name.includes("drink") || name.includes("beverage") || name.includes("mojito")) {
    return createUltraMojito3DModel(name);
  } else if (name.includes("fry") || name.includes("fries")) {
    return createUltraFries3DModel();
  } else {
    return createUltraBiryani3DModel();
  }
}

// Helper: Get dish texture image path
function getDishTexturePath(dishName: string): string {
  const name = dishName.toLowerCase();
  if (name.includes("chicken 65") || name.includes("chicken")) return "/dishes/chicken_65.png";
  if (name.includes("paneer")) return "/dishes/paneer_tikka.png";
  if (name.includes("burger")) return "/dishes/burger.png";
  if (name.includes("biryani") || name.includes("rice")) return "/dishes/biryani.png";
  return "/dishes/chicken_65.png";
}

// 1. Ultra-Realistic Chicken 65 Model
function createUltraChicken653DModel(isVeg: boolean): THREE.Group {
  const group = new THREE.Group();

  // Load Real Food Texture Map
  const texturePath = getDishTexturePath("chicken 65");
  const textureLoader = new THREE.TextureLoader();
  const foodTexture = textureLoader.load(texturePath, (tex) => {
    // Generate Normal Map once image loads
    if (tex.image) {
      const normalMap = generatePBRNormalMap(tex.image);
      foodMat.normalMap = normalMap;
      foodMat.normalScale = new THREE.Vector2(1.5, 1.5);
      foodMat.needsUpdate = true;
    }
  });
  foodTexture.wrapS = THREE.RepeatWrapping;
  foodTexture.wrapT = THREE.RepeatWrapping;

  // Ultra-Realistic PBR Material for Crispy Glazed Food
  const foodMat = new THREE.MeshStandardMaterial({
    map: foodTexture,
    color: isVeg ? 0x10b981 : 0xb91c1c, // Rich fried red/green
    roughness: 0.35, // Moist specular glaze
    metalness: 0.15,
  });

  // 14 Organic Food Bumpy Chunks Stacked Realistically
  const chunkCount = 14;
  for (let i = 0; i < chunkCount; i++) {
    // Varying organic dodecahedron sizes for chicken bites
    const rX = 0.35 + (i % 3) * 0.08;
    const rY = 0.30 + (i % 2) * 0.06;
    const rZ = 0.35 + ((i + 1) % 3) * 0.07;

    const chunkGeo = new THREE.DodecahedronGeometry(rX, 2);
    // Deform vertices slightly for organic food shape
    const pos = chunkGeo.attributes.position;
    for (let j = 0; j < pos.count; j++) {
      const vx = pos.getX(j);
      const vy = pos.getY(j);
      const vz = pos.getZ(j);
      pos.setXYZ(j, vx * (1 + (Math.sin(j * 3) * 0.1)), vy * (1 + (Math.cos(j * 2) * 0.1)), vz * (1 + (Math.sin(j) * 0.1)));
    }
    chunkGeo.computeVertexNormals();

    const chunk = new THREE.Mesh(chunkGeo, foodMat);

    // Natural pile arrangement
    const layer = i < 8 ? 0 : i < 12 ? 1 : 2;
    const angle = (i / 8) * Math.PI * 2;
    const radius = layer === 0 ? 0.9 + Math.random() * 0.4 : layer === 1 ? 0.5 + Math.random() * 0.3 : 0.15;
    const height = layer === 0 ? 0.35 : layer === 1 ? 0.65 : 0.95;

    chunk.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    chunk.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    group.add(chunk);
  }

  // 3D Translucent Lemon Slice
  const lemonGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.12, 24, 1, false, 0, Math.PI);
  const lemonMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.2,
    metalness: 0.1,
    transparent: true,
    opacity: 0.9,
  });
  const lemon = new THREE.Mesh(lemonGeo, lemonMat);
  lemon.position.set(1.4, 0.4, 0.6);
  lemon.rotation.set(0.6, -0.4, 0.2);
  group.add(lemon);

  // 3D Fresh Green Chili Slices
  const chiliGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.5, 12);
  const chiliMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.3 });
  for (let i = 0; i < 4; i++) {
    const chili = new THREE.Mesh(chiliGeo, chiliMat);
    chili.position.set((Math.random() - 0.5) * 1.8, 0.6 + Math.random() * 0.3, (Math.random() - 0.5) * 1.8);
    chili.rotation.set(Math.random() * 2, Math.random() * 2, Math.random() * 2);
    group.add(chili);
  }

  // 3D Crispy Curry Leaves
  const leafGeo = new THREE.BoxGeometry(0.28, 0.02, 0.14);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.4 });
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set((Math.random() - 0.5) * 1.6, 0.7 + Math.random() * 0.2, (Math.random() - 0.5) * 1.6);
    leaf.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    group.add(leaf);
  }

  return group;
}

// 2. Ultra-Realistic Gourmet Burger Model
function createUltraBurger3DModel(): THREE.Group {
  const burger = new THREE.Group();

  const texturePath = getDishTexturePath("burger");
  const textureLoader = new THREE.TextureLoader();
  const burgerTex = textureLoader.load(texturePath);

  // Toasted Bun Material
  const bunMat = new THREE.MeshStandardMaterial({
    map: burgerTex,
    color: 0xd97706,
    roughness: 0.45,
    metalness: 0.05,
  });

  // Bottom Bun
  const bottomGeo = new THREE.CylinderGeometry(1.65, 1.45, 0.45, 32);
  const bottomBun = new THREE.Mesh(bottomGeo, bunMat);
  bottomBun.position.y = 0.22;
  burger.add(bottomBun);

  // Seared Meat Patty (PBR rough char texture)
  const pattyGeo = new THREE.CylinderGeometry(1.7, 1.7, 0.55, 32);
  const pattyMat = new THREE.MeshStandardMaterial({
    color: 0x3f1d0b,
    roughness: 0.85,
    metalness: 0.1,
  });
  const patty = new THREE.Mesh(pattyGeo, pattyMat);
  patty.position.y = 0.72;
  burger.add(patty);

  // Melted Cheese Layer (Glossy yellow drooping slice)
  const cheeseGeo = new THREE.BoxGeometry(2.15, 0.07, 2.15);
  const cheeseMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.15,
    metalness: 0.1,
  });
  const cheese = new THREE.Mesh(cheeseGeo, cheeseMat);
  cheese.position.y = 1.03;
  cheese.rotation.y = Math.PI / 5;
  burger.add(cheese);

  // Red Tomato Slices
  const tomatoGeo = new THREE.CylinderGeometry(0.75, 0.75, 0.1, 24);
  const tomatoMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.2 });

  const t1 = new THREE.Mesh(tomatoGeo, tomatoMat);
  t1.position.set(-0.5, 1.15, 0.2);
  burger.add(t1);

  const t2 = new THREE.Mesh(tomatoGeo, tomatoMat);
  t2.position.set(0.5, 1.15, -0.2);
  burger.add(t2);

  // Lettuce Leaf Layer
  const lettuceGeo = new THREE.CylinderGeometry(1.85, 1.75, 0.08, 20);
  const lettuceMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.5 });
  const lettuce = new THREE.Mesh(lettuceGeo, lettuceMat);
  lettuce.position.y = 1.25;
  burger.add(lettuce);

  // Top Bun (Curved 3D Dome)
  const topBunGeo = new THREE.SphereGeometry(1.7, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  const topBun = new THREE.Mesh(topBunGeo, bunMat);
  topBun.position.y = 1.28;
  burger.add(topBun);

  // 30 Individual 3D Sesame Seeds on Top Bun
  const seedGeo = new THREE.ConeGeometry(0.04, 0.12, 8);
  const seedMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.3 });

  for (let i = 0; i < 30; i++) {
    const seed = new THREE.Mesh(seedGeo, seedMat);
    const u = Math.random() * Math.PI * 2;
    const v = Math.random() * 0.85;
    const r = Math.sin(v) * 1.55;

    seed.position.set(Math.cos(u) * r, 1.28 + Math.cos(v) * 1.25, Math.sin(u) * r);
    seed.rotation.set(Math.random(), Math.random(), Math.random());
    burger.add(seed);
  }

  // Wooden Pick
  const stickGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.3, 8);
  const stickMat = new THREE.MeshStandardMaterial({ color: 0x92400e });
  const stick = new THREE.Mesh(stickGeo, stickMat);
  stick.position.y = 2.45;
  burger.add(stick);

  return burger;
}

// 3. Ultra-Realistic Paneer Tikka Model
function createUltraPaneerTikka3DModel(): THREE.Group {
  const tikka = new THREE.Group();

  const texturePath = getDishTexturePath("paneer");
  const textureLoader = new THREE.TextureLoader();
  const paneerTex = textureLoader.load(texturePath);

  // Wooden Skewer Stick
  const stickGeo = new THREE.CylinderGeometry(0.05, 0.05, 5.4, 16);
  const stickMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
  const stick = new THREE.Mesh(stickGeo, stickMat);
  stick.rotation.z = Math.PI / 3;
  stick.position.y = 1.1;
  tikka.add(stick);

  // Charred Cottage Cheese 3D Cubes + Peppers
  const paneerGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
  const paneerMat = new THREE.MeshStandardMaterial({
    map: paneerTex,
    color: 0xfef08a,
    roughness: 0.45,
    metalness: 0.1,
  });

  const pepperGeo = new THREE.BoxGeometry(0.85, 0.85, 0.35);
  const pepperMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.25 });

  const onionGeo = new THREE.BoxGeometry(0.85, 0.85, 0.35);
  const onionMat = new THREE.MeshStandardMaterial({ color: 0xa855f7, roughness: 0.3 });

  for (let i = 0; i < 4; i++) {
    const posOffset = (i - 1.5) * 1.05;

    // Paneer Cube
    const p = new THREE.Mesh(paneerGeo, paneerMat);
    p.position.set(posOffset * 0.5, 1.1 + posOffset * 0.866, 0);
    p.rotation.set(0.2, 0.4, 0.1);
    tikka.add(p);

    // Capsicum Slice
    const cap = new THREE.Mesh(pepperGeo, pepperMat);
    cap.position.set((posOffset + 0.4) * 0.5, 1.1 + (posOffset + 0.4) * 0.866, 0);
    tikka.add(cap);

    // Onion Slice
    const on = new THREE.Mesh(onionGeo, onionMat);
    on.position.set((posOffset - 0.4) * 0.5, 1.1 + (posOffset - 0.4) * 0.866, 0);
    tikka.add(on);
  }

  return tikka;
}

// 4. Ultra-Realistic Hyderabadi Biryani Model
function createUltraBiryani3DModel(): THREE.Group {
  const biryani = new THREE.Group();

  const texturePath = getDishTexturePath("biryani");
  const textureLoader = new THREE.TextureLoader();
  const biryaniTex = textureLoader.load(texturePath);

  // Copper Clay Handi Pot
  const handiGeo = new THREE.CylinderGeometry(2.3, 1.6, 1.5, 32);
  const handiMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    roughness: 0.25,
    metalness: 0.85,
  });
  const handi = new THREE.Mesh(handiGeo, handiMat);
  handi.position.y = 0.75;
  biryani.add(handi);

  // Saffron Rice Grain Mound
  const riceGeo = new THREE.SphereGeometry(2.2, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  const riceMat = new THREE.MeshStandardMaterial({
    map: biryaniTex,
    color: 0xfef08a,
    roughness: 0.65,
  });
  const riceMound = new THREE.Mesh(riceGeo, riceMat);
  riceMound.position.y = 1.15;
  biryani.add(riceMound);

  // Boiled Egg Half (Translucent white + Glossy yolk)
  const eggWhiteGeo = new THREE.SphereGeometry(0.55, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const eggWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15 });
  const eggWhite = new THREE.Mesh(eggWhiteGeo, eggWhiteMat);
  eggWhite.position.set(0.4, 1.95, 0.3);
  eggWhite.rotation.x = Math.PI / 4;
  biryani.add(eggWhite);

  const yolkGeo = new THREE.SphereGeometry(0.28, 16, 16);
  const yolkMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.2 });
  const yolk = new THREE.Mesh(yolkGeo, yolkMat);
  yolk.position.set(0.4, 2.05, 0.3);
  biryani.add(yolk);

  return biryani;
}

// 5. Ultra-Realistic Mojito / Cocktail 3D Model
function createUltraMojito3DModel(dishName: string): THREE.Group {
  const group = new THREE.Group();
  const isBlue = dishName.includes("blue") || dishName.includes("lagoon");
  const isSunset = dishName.includes("sunset") || dishName.includes("citrus");

  const drinkColor = isBlue ? 0x06b6d4 : isSunset ? 0xf97316 : 0x10b981;

  // Glass Cylinder (Translucent glass material)
  const glassGeo = new THREE.CylinderGeometry(0.85, 0.75, 2.4, 32, 1, true);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.35,
    roughness: 0.05,
    metalness: 0.1,
    transmission: 0.9,
    ior: 1.5,
  });
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.y = 1.2;
  group.add(glass);

  // Glass Base
  const baseGeo = new THREE.CylinderGeometry(0.75, 0.8, 0.2, 32);
  const baseMesh = new THREE.Mesh(baseGeo, glassMat);
  baseMesh.position.y = 0.1;
  group.add(baseMesh);

  // Liquid Inside
  const liquidGeo = new THREE.CylinderGeometry(0.82, 0.73, 2.0, 32);
  const liquidMat = new THREE.MeshStandardMaterial({
    color: drinkColor,
    transparent: true,
    opacity: 0.75,
    roughness: 0.2,
    metalness: 0.1,
  });
  const liquid = new THREE.Mesh(liquidGeo, liquidMat);
  liquid.position.y = 1.05;
  group.add(liquid);

  // Ice Cubes floating inside
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.6,
    roughness: 0.1,
  });
  for (let i = 0; i < 5; i++) {
    const iceGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
    const ice = new THREE.Mesh(iceGeo, iceMat);
    const angle = (i / 5) * Math.PI * 2;
    ice.position.set(Math.cos(angle) * 0.3, 0.6 + i * 0.3, Math.sin(angle) * 0.3);
    ice.rotation.set(Math.random(), Math.random(), Math.random());
    group.add(ice);
  }

  // Straw
  const strawGeo = new THREE.CylinderGeometry(0.05, 0.05, 2.8, 12);
  const strawMat = new THREE.MeshStandardMaterial({ color: isBlue ? 0x3b82f6 : 0xec4899, roughness: 0.3 });
  const straw = new THREE.Mesh(strawGeo, strawMat);
  straw.position.set(0.2, 1.4, 0.1);
  straw.rotation.z = -0.25;
  group.add(straw);

  // Lime Slice on Rim
  const limeGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.08, 16, 1, false, 0, Math.PI);
  const limeMat = new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.3 });
  const lime = new THREE.Mesh(limeGeo, limeMat);
  lime.position.set(0.85, 2.2, 0);
  lime.rotation.z = Math.PI / 2;
  group.add(lime);

  return group;
}

// 6. Ultra-Realistic French Fries 3D Model
function createUltraFries3DModel(): THREE.Group {
  const group = new THREE.Group();

  // Paper Cup / Basket Container
  const cupGeo = new THREE.CylinderGeometry(1.2, 0.9, 1.6, 24, 1, true);
  const cupMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
  const cup = new THREE.Mesh(cupGeo, cupMat);
  cup.position.y = 0.8;
  group.add(cup);

  const cupBottomGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.1, 24);
  const cupBottom = new THREE.Mesh(cupBottomGeo, cupMat);
  cupBottom.position.y = 0.05;
  group.add(cupBottom);

  // Golden Fries Sticks
  const fryMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    roughness: 0.45,
    metalness: 0.1,
  });

  const fryCount = 28;
  for (let i = 0; i < fryCount; i++) {
    const fryLen = 1.4 + Math.random() * 0.6;
    const fryGeo = new THREE.BoxGeometry(0.18, fryLen, 0.18);
    const fry = new THREE.Mesh(fryGeo, fryMat);

    const angle = (i / fryCount) * Math.PI * 2;
    const radius = Math.random() * 0.6;
    fry.position.set(Math.cos(angle) * radius, 1.2 + Math.random() * 0.3, Math.sin(angle) * radius);
    fry.rotation.set((Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4);
    group.add(fry);
  }

  return group;
}

// 7. Ultra-Realistic Starter Platter (Gobi Manchurian, Sweet Corn, Lollipops, Chicken 65)
function createUltraStarterPlatter3DModel(dishName: string, isVeg: boolean): THREE.Group {
  const group = new THREE.Group();
  const isGobi = dishName.toLowerCase().includes("gobi");
  const isCorn = dishName.toLowerCase().includes("corn");

  // Ceramic Sizzler Plate
  const plateGeo = new THREE.CylinderGeometry(2.4, 2.1, 0.25, 32);
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.2,
    metalness: 0.7,
  });
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.position.y = 0.12;
  group.add(plate);

  // Food Bite Color & Shape
  const biteColor = isGobi ? 0xd97706 : isCorn ? 0xfacc15 : isVeg ? 0x10b981 : 0xb91c1c;
  const foodMat = new THREE.MeshStandardMaterial({
    color: biteColor,
    roughness: 0.35,
    metalness: 0.15,
  });

  const biteCount = isCorn ? 35 : 12;
  for (let i = 0; i < biteCount; i++) {
    const geo = isCorn
      ? new THREE.SphereGeometry(0.18, 12, 12)
      : new THREE.DodecahedronGeometry(0.35 + (i % 2) * 0.08, 2);

    const bite = new THREE.Mesh(geo, foodMat);
    const angle = (i / biteCount) * Math.PI * 2;
    const radius = Math.random() * 1.3;
    bite.position.set(Math.cos(angle) * radius, 0.35 + Math.random() * 0.3, Math.sin(angle) * radius);
    bite.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    group.add(bite);
  }

  // Spring Onion & Chili Sprinkle
  const chiliGeo = new THREE.CylinderGeometry(0.06, 0.04, 0.4, 8);
  const chiliMat = new THREE.MeshStandardMaterial({ color: 0x15803d });
  for (let i = 0; i < 5; i++) {
    const chili = new THREE.Mesh(chiliGeo, chiliMat);
    chili.position.set((Math.random() - 0.5) * 1.8, 0.6, (Math.random() - 0.5) * 1.8);
    chili.rotation.set(Math.random(), Math.random(), Math.random());
    group.add(chili);
  }

  return group;
}

// 8. Ultra-Realistic Curry Bowl (Butter Chicken, Dal Makhani, Paneer Butter Masala, Chettinad)
function createUltraCurryBowl3DModel(dishName: string, isVeg: boolean): THREE.Group {
  const group = new THREE.Group();
  const name = dishName.toLowerCase();
  const isDal = name.includes("dal");
  const isPaneer = name.includes("paneer");

  // Copper Karahi Bowl
  const bowlGeo = new THREE.CylinderGeometry(2.3, 1.5, 1.2, 32);
  const bowlMat = new THREE.MeshStandardMaterial({
    color: 0x9a3412,
    roughness: 0.25,
    metalness: 0.85,
  });
  const bowl = new THREE.Mesh(bowlGeo, bowlMat);
  bowl.position.y = 0.6;
  group.add(bowl);

  // Gravy Fluid Top surface
  const gravyColor = isDal ? 0x3f1d0b : isPaneer ? 0xca8a04 : 0x991b1b;
  const gravyGeo = new THREE.CylinderGeometry(2.1, 2.1, 0.1, 32);
  const gravyMat = new THREE.MeshStandardMaterial({
    color: gravyColor,
    roughness: 0.2,
    metalness: 0.1,
  });
  const gravy = new THREE.Mesh(gravyGeo, gravyMat);
  gravy.position.y = 1.15;
  group.add(gravy);

  // Cream Swirl Ring
  const creamGeo = new THREE.TorusGeometry(1.1, 0.1, 16, 32);
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 });
  const cream = new THREE.Mesh(creamGeo, creamMat);
  cream.position.y = 1.21;
  cream.rotation.x = Math.PI / 2;
  group.add(cream);

  // Paneer/Chicken Cubes in Curry
  const cubeGeo = new THREE.BoxGeometry(0.5, 0.4, 0.5);
  const cubeMat = new THREE.MeshStandardMaterial({
    color: isPaneer ? 0xfef08a : isVeg ? 0x84cc16 : 0x7c2d12,
    roughness: 0.4,
  });
  for (let i = 0; i < 6; i++) {
    const cube = new THREE.Mesh(cubeGeo, cubeMat);
    const angle = (i / 6) * Math.PI * 2;
    cube.position.set(Math.cos(angle) * 0.8, 1.25, Math.sin(angle) * 0.8);
    cube.rotation.set(0.2, Math.random(), 0.1);
    group.add(cube);
  }

  return group;
}

// 9. Ultra-Realistic Naan Bread Basket (Butter Naan, Garlic Naan, Parotta, Roti)
function createUltraNaanBread3DModel(dishName: string): THREE.Group {
  const group = new THREE.Group();
  const isParotta = dishName.toLowerCase().includes("parotta");

  // Bread Basket Base
  const basketGeo = new THREE.CylinderGeometry(2.6, 1.8, 0.7, 32);
  const basketMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
  const basket = new THREE.Mesh(basketGeo, basketMat);
  basket.position.y = 0.35;
  group.add(basket);

  // Naan Bread Slabs
  const naanMat = new THREE.MeshStandardMaterial({
    color: isParotta ? 0xfef08a : 0xfde047,
    roughness: 0.35,
    metalness: 0.1,
  });

  for (let i = 0; i < 3; i++) {
    const naanGeo = isParotta
      ? new THREE.CylinderGeometry(1.5, 1.5, 0.15, 32)
      : new THREE.CylinderGeometry(1.7, 1.2, 0.12, 32);
    const naan = new THREE.Mesh(naanGeo, naanMat);
    naan.position.set((i - 1) * 0.3, 0.6 + i * 0.18, 0);
    naan.rotation.set(0.2, (i - 1) * 0.3, 0.15);
    group.add(naan);
  }

  return group;
}

// 10. Ultra-Realistic Dessert (Belgian Waffle, Gulab Jamun, Ice Cream, Halwa)
function createUltraDessert3DModel(dishName: string): THREE.Group {
  const group = new THREE.Group();
  const name = dishName.toLowerCase();
  const isWaffle = name.includes("waffle");
  const isJamun = name.includes("jamun");

  if (isWaffle) {
    // 3D Waffle Slab
    const waffleGeo = new THREE.BoxGeometry(2.2, 0.3, 2.2);
    const waffleMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 });
    const waffle = new THREE.Mesh(waffleGeo, waffleMat);
    waffle.position.y = 0.35;
    group.add(waffle);

    // Vanilla Ice Cream Scoop
    const iceGeo = new THREE.SphereGeometry(0.7, 32, 24);
    const iceMat = new THREE.MeshStandardMaterial({ color: 0xfffbe1, roughness: 0.2 });
    const ice = new THREE.Mesh(iceGeo, iceMat);
    ice.position.set(0, 0.85, 0);
    group.add(ice);
  } else if (isJamun) {
    // Dessert Glass Bowl
    const bowlGeo = new THREE.CylinderGeometry(1.6, 1.0, 1.0, 32);
    const bowlMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 });
    const bowl = new THREE.Mesh(bowlGeo, bowlMat);
    bowl.position.y = 0.5;
    group.add(bowl);

    // 3 Dark Sweet Gulab Jamun Spheres
    const jamunMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.2, metalness: 0.1 });
    for (let i = 0; i < 3; i++) {
      const jGeo = new THREE.SphereGeometry(0.45, 24, 24);
      const jamun = new THREE.Mesh(jGeo, jamunMat);
      const angle = (i / 3) * Math.PI * 2;
      jamun.position.set(Math.cos(angle) * 0.4, 0.7, Math.sin(angle) * 0.4);
      group.add(jamun);
    }
  } else {
    // Ice Cream Sundae Glass
    const sundaeGeo = new THREE.SphereGeometry(1.1, 32, 24);
    const sundaeMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.3 });
    const sundae = new THREE.Mesh(sundaeGeo, sundaeMat);
    sundae.position.y = 0.9;
    group.add(sundae);
  }

  return group;
}
