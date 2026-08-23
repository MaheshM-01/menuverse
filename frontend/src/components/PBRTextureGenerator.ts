/**
 * PBR Texture Map Generator for Three.js
 * Generates normal maps and bump maps from dish image textures in real-time
 * to produce ultra-realistic PBR surface bumpiness, char marks, and specular reflections.
 */

import * as THREE from "three";

export function generatePBRNormalMap(image: HTMLImageElement | HTMLCanvasElement): THREE.CanvasTexture {
  const width = image.width || 512;
  const height = image.height || 512;

  const inputCanvas = document.createElement("canvas");
  inputCanvas.width = width;
  inputCanvas.height = height;
  const ctx = inputCanvas.getContext("2d");

  if (!ctx) return new THREE.CanvasTexture(inputCanvas);
  ctx.drawImage(image, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  const normalCanvas = document.createElement("canvas");
  normalCanvas.width = width;
  normalCanvas.height = height;
  const nCtx = normalCanvas.getContext("2d");
  if (!nCtx) return new THREE.CanvasTexture(normalCanvas);

  const nData = nCtx.createImageData(width, height);

  const getLuma = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(width - 1, x));
    const cy = Math.max(0, Math.min(height - 1, y));
    const idx = (cy * width + cx) * 4;
    return (data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114) / 255;
  };

  const strength = 3.0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;

      const tl = getLuma(x - 1, y - 1);
      const l  = getLuma(x - 1, y);
      const bl = getLuma(x - 1, y + 1);
      const t  = getLuma(x, y - 1);
      const b  = getLuma(x, y + 1);
      const tr = getLuma(x + 1, y - 1);
      const r  = getLuma(x + 1, y);
      const br = getLuma(x + 1, y + 1);

      const dx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
      const dy = (bl + 2.0 * b + br) - (tl + 2.0 * t + tr);
      const dz = 1.0 / strength;

      const len = Math.sqrt(dx * dx + dy * dy + dz * dz);

      const nx = (dx / len) * 0.5 + 0.5;
      const ny = (dy / len) * 0.5 + 0.5;
      const nz = (dz / len) * 0.5 + 0.5;

      nData.data[idx]     = Math.floor(nx * 255);
      nData.data[idx + 1] = Math.floor(ny * 255);
      nData.data[idx + 2] = Math.floor(nz * 255);
      nData.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nData, 0, 0);

  const texture = new THREE.CanvasTexture(normalCanvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}
