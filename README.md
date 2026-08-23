# 🍱 4D-MenuKit — Next-Gen WebAR SLAM Restaurant Menu Platform

> **Photorealistic 3D Food Visualization & Zero-Drift WebAR Surface Tracking**

[![React](https://img.shields.io/badge/React-18.x-61DAFB?logo=react&logoColor=black)](https://reactjs.org/)
[![Vite](https://img.shields.io/badge/Vite-5.x-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-r160-black?logo=three.js&logoColor=white)](https://threejs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![License](https://img.shields.io/badge/License-Commercial%20%26%20Proprietary-red)](#license)

**4D-MenuKit** is an enterprise-grade WebAR SLAM platform that renders ultra-realistic 3D food dishes directly onto real dining tables using mobile browsers — **no mobile app installation required**.

---

## 🌟 Key Features

* **✨ Native SLAM Table Placement (ARCore & ARKit)**:
  Uses Google `<model-viewer>` & WebXR Hit Testing for native surface plane detection. Target a table ➔ tap to place ➔ dish anchors in world space.
* **🎯 60 FPS Zero-Drift Projection Math (`Vector3.project(camera)`)**:
  Converts 3D mesh local surface anchor points into exact 2D screen pixels `(px, py)` 60 times per second so callout badges track dish movements seamlessly.
* **⚡ Dynamic SVG Laser Connector Lines**:
  Real-time SVG layer (`<line x1 y1 x2 y2 strokeDasharray="4 2" />`) connecting floating HTML ingredient cards to exact 3D coordinates on food models.
* **📱 Dual Mode Switcher Tabs**:
  Toggle seamlessly between **📦 3D Mode** (Interactive 60 FPS WebGL OrbitControls Viewer) and **📷 AR Mode** (Live Camera SLAM Table Tracking).
* **🚀 Lightweight 3D GLB Models**:
  Includes PBR textured food models optimized down to 230 KB – 500 KB for fast mobile network streaming.

---

## 🛠️ Architecture & Tech Stack

```mermaid
graph TD
    subgraph Layer1["Layer 1: Frontend Shell"]
        React["React.js + Tailwind CSS (Dark Glassmorphism)"]
        DualTabs["Dual Mode Selector Tabs"]
    end

    subgraph Layer2["Layer 2: AR Engine & 3D Renderer"]
        ModelViewer["Google <model-viewer> (ARCore / ARKit)"]
        ThreeJS["Three.js (WebGL PBR Renderer)"]
        GLB["Ultra-Optimized 3D GLB Models"]
    end

    subgraph Layer3["Layer 3: Zero-Drift Annotation System"]
        Anchor["3D Surface Anchor Points (THREE.Vector3)"]
        Projection["Vector3.project(camera) (3D → 2D Pixel Math)"]
        SVG["Dynamic SVG Line Connectors"]
        HTMLCards["HTML/CSS Ingredient Badges"]
    end

    subgraph Layer4["Layer 4: Backend Service"]
        FastAPI["FastAPI / Uvicorn Server"]
    end

    React --> DualTabs
    DualTabs -->|3D Mode| ThreeJS
    DualTabs -->|AR Mode| ModelViewer
    ThreeJS --> GLB
    ThreeJS --> Anchor
    Anchor --> Projection
    Projection --> SVG
    Projection --> HTMLCards
    FastAPI --> GLB
```

---

## 📂 Project Directory Structure

```
4d-menukit/
├── frontend/                     # React + Vite WebAR Frontend
│   ├── public/
│   │   └── models_3d/            # Ultra-lightweight 3D GLB food assets
│   │       ├── roast_chicken-optimized.glb
│   │       ├── burger_realistic_free-optimized.glb
│   │       ├── chicken_wing_2-optimized.glb
│   │       └── chicken_duck-optimized.glb
│   └── src/
│       ├── components/
│       │   ├── Dish3DModal.tsx        # Viewport 3D GLB preview modal
│       │   ├── ModelViewerAR.tsx      # Dual Mode AR/3D Fullscreen Viewer
│       │   ├── ARCameraViewer.tsx     # Camera Feed + SVG Connector Tracking
│       │   └── ARCalloutSystem.ts     # 3D World-to-2D Screen Projection Math
│       └── pages/
│           └── MenuPage.tsx           # Restaurant Digital Menu Page
├── backend/                      # FastAPI Python Backend
│   ├── main.py
│   └── models/
└── README.md
```

---

## ⚡ Quickstart Guide

### 1. Prerequisites
* **Node.js** (v18.x or v20.x)
* **Python** (v3.10+)

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Frontend runs at `http://localhost:3000`.

### 3. Backend Setup
```bash
cd backend
python -m venv venv
# Windows
venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

---

## 🔒 License

This project is protected under a **Commercial & Proprietary Software License**. All rights reserved. See the [LICENSE](LICENSE) file for details.

Repository: [https://github.com/MaheshM-01/menuverse](https://github.com/MaheshM-01/menuverse)
