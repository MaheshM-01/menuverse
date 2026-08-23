/**
 * GLTF/GLB Production Asset Loader & Volumetric 3D Model Manager
 * 
 * Priority loading order:
 * 1. AI-Generated GLB model from backend (/models_3d/{dishId}.glb)
 * 2. User-uploaded GLB models (burger.glb, roast_chicken.glb, chicken_wing.glb, chicken_duck.glb)
 * 3. Procedural volumetric 3D mesh fallback
 */

import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { createVolumetricFoodModel } from "./VolumetricFoodFactory";
import { getApiHost } from "../lib/api";

// In-memory cache for generated model URLs
const _generatedModelCache: Map<string, string | null> = new Map();

// Check if an AI-generated model exists for this dish
export async function checkGeneratedModel(dishId: string): Promise<string | null> {
  if (_generatedModelCache.has(dishId)) {
    return _generatedModelCache.get(dishId) || null;
  }

  try {
    const apiHost = getApiHost();
    const response = await fetch(`${apiHost}/api/v1/model3d/dish/${dishId}`);
    if (response.ok) {
      const data = await response.json();
      if (data.glb_url) {
        const fullUrl = `${apiHost}${data.glb_url}`;
        _generatedModelCache.set(dishId, fullUrl);
        return fullUrl;
      }
    }
  } catch {
    // Silently fail — will use fallback
  }

  _generatedModelCache.set(dishId, null);
  return null;
}

// Static GLTF Asset Map (Routes all menu dishes to real .glb 3D models)
export function getGLBModelPath(dishName: string): string | null {
  const name = dishName.toLowerCase();

  // 1. Burgers -> burger_realistic_free-optimized.glb (532 KB)
  if (name.includes("burger")) {
    return "/models_3d/burger_realistic_free-optimized.glb";
  }

  // 2. Chicken 65, Roast Chicken, Biryani, Curries, Naan -> roast_chicken-optimized.glb (340 KB)
  if (
    name.includes("65") ||
    name.includes("roast") ||
    name.includes("chicken") ||
    name.includes("biryani") ||
    name.includes("paneer")
  ) {
    return "/models_3d/roast_chicken-optimized.glb";
  }

  // 3. Wings, Fries, Starters, Manchurian, Lollipops -> chicken_wing_2-optimized.glb (236 KB)
  if (
    name.includes("wing") ||
    name.includes("gobi") ||
    name.includes("manchurian") ||
    name.includes("lollipop") ||
    name.includes("starter") ||
    name.includes("fry") ||
    name.includes("fries") ||
    name.includes("corn")
  ) {
    return "/models_3d/chicken_wing_2-optimized.glb";
  }

  // 4. Combos, Feasts, Platters, Duck -> chicken_duck-optimized.glb (513 KB)
  if (
    name.includes("duck") ||
    name.includes("combo") ||
    name.includes("feast") ||
    name.includes("platter") ||
    name.includes("supreme")
  ) {
    return "/models_3d/chicken_duck-optimized.glb";
  }

  // Fallback -> roast_chicken-optimized.glb
  return "/models_3d/roast_chicken-optimized.glb";
}

// Load real 3D GLB Model into a Three.js Group (Direct 3D GLB loading)
export function loadGLBFoodModel(
  dishName: string,
  isVeg: boolean,
  onLoaded?: (group: THREE.Group) => void,
  dishId?: string,
): THREE.Group {
  const containerGroup = new THREE.Group();

  const loadWithPath = (glbPath: string, isGenerated: boolean = false) => {
    const loader = new GLTFLoader();

    loader.load(
      glbPath,
      (gltf) => {
        const model = gltf.scene;

        // 1. Enable shadows and fix materials
        model.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;

            if (mesh.material) {
              const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              materials.forEach((m) => {
                const mat = m as THREE.MeshStandardMaterial;
                mat.transparent = false;
                mat.opacity = 1.0;
                mat.side = THREE.DoubleSide;
                mat.roughness = Math.max(0.3, mat.roughness || 0.4);
                mat.metalness = Math.min(0.2, mat.metalness || 0.1);
                mat.needsUpdate = true;
              });
            }
          }
        });

        // 2. Compute initial bounding box
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);

        // 3. Standardize dish scale to 3.0 units max dimension
        const maxDim = Math.max(size.x, size.y, size.z);
        const scale = maxDim > 0 && isFinite(maxDim) ? 3.0 / maxDim : 1.0;
        model.scale.set(scale, scale, scale);

        // 4. Recompute bounding box after scaling for perfect centering & floor alignment
        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);

        model.position.x = -scaledCenter.x;
        model.position.z = -scaledCenter.z;
        model.position.y = -scaledBox.min.y + 0.1; // Sits on top of ceramic plate

        if (isGenerated) {
          containerGroup.userData.isAIGenerated = true;
        }

        containerGroup.add(model);
      },
      undefined,
      (error) => {
        console.error(`GLB load failed for ${glbPath}:`, error);
      }
    );
  };

  // Load static GLB model immediately
  const staticPath = getGLBModelPath(dishName);
  if (staticPath) {
    loadWithPath(staticPath, false);
  }

  // Check for AI-generated model in background (optional swap)
  if (dishId) {
    checkGeneratedModel(dishId).then((generatedUrl) => {
      if (generatedUrl) {
        // Clear static model and replace with generated model
        while (containerGroup.children.length > 0) {
          containerGroup.remove(containerGroup.children[0]);
        }
        loadWithPath(generatedUrl, true);
      }
    }).catch(() => {
      // Ignore background check failure
    });
  }

  return containerGroup;
}
