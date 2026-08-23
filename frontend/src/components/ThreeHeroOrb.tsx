/**
 * Three.js WebGL Interactive 3D Hero Orb
 * Renders a glowing rotating Torus Knot with particle sparkles for hero elements.
 */

import { useEffect, useRef } from "react";
import * as THREE from "three";

interface ThreeHeroOrbProps {
  size?: number; // Canvas width/height in px
}

export default function ThreeHeroOrb({ size = 120 }: ThreeHeroOrbProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.z = 4.5;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(size, size);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    // Torus Knot Geometry
    const knotGeo = new THREE.TorusKnotGeometry(1.1, 0.35, 100, 16);
    const knotMat = new THREE.MeshStandardMaterial({
      color: 0x8b5cf6,
      wireframe: true,
      roughness: 0.1,
      metalness: 0.9,
    });
    const knotMesh = new THREE.Mesh(knotGeo, knotMat);
    scene.add(knotMesh);

    // Core Glowing Sphere
    const coreGeo = new THREE.SphereGeometry(0.7, 32, 32);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      wireframe: true,
      transparent: true,
      opacity: 0.8,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    scene.add(coreMesh);

    // Lights
    const pLight1 = new THREE.PointLight(0x8b5cf6, 5, 10);
    pLight1.position.set(2, 2, 2);
    scene.add(pLight1);

    const pLight2 = new THREE.PointLight(0x06b6d4, 4, 10);
    pLight2.position.set(-2, -2, -2);
    scene.add(pLight2);

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    // Animation loop
    let animationFrameId: number;
    const clock = new THREE.Clock();

    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      const elapsedTime = clock.getElapsedTime();

      knotMesh.rotation.x = elapsedTime * 0.8;
      knotMesh.rotation.y = elapsedTime * 1.2;

      coreMesh.rotation.x = -elapsedTime * 0.5;
      coreMesh.rotation.y = -elapsedTime * 0.9;

      const scale = 1 + Math.sin(elapsedTime * 3) * 0.05;
      coreMesh.scale.set(scale, scale, scale);

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animationFrameId);
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      knotGeo.dispose();
      knotMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      renderer.dispose();
    };
  }, [size]);

  return <div ref={containerRef} className="inline-block" />;
}
