"""
3D Model Generation Service — Automatic Photo-to-GLB Pipeline.

Dual-provider architecture:
  1. NVIDIA NIM TRELLIS (Primary) — Free tier via build.nvidia.com
  2. HuggingFace Spaces TripoSR (Fallback) — Free, no GPU needed

Flow: Admin uploads dish photo → background task generates GLB → saves to /public/models_3d/
"""

import asyncio
import base64
import json
import logging
import os
import shutil
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

# Directories
MODELS_3D_DIR = Path(__file__).resolve().parents[2] / "public" / "models_3d"
MODELS_3D_DIR.mkdir(parents=True, exist_ok=True)

UPLOADS_DIR = Path(__file__).resolve().parents[2] / "public" / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# In-memory Task Tracker (Redis-based in production)
# ---------------------------------------------------------------------------
_tasks: dict[str, dict[str, Any]] = {}


def get_task_status(task_id: str) -> dict[str, Any] | None:
    """Get current status of a 3D generation task."""
    return _tasks.get(task_id)


def get_dish_model(dish_id: str) -> dict[str, Any] | None:
    """Get generated 3D model info for a dish."""
    for task in _tasks.values():
        if task.get("dish_id") == dish_id and task.get("status") == "COMPLETED":
            return task
    # Also check if GLB file exists on disk
    glb_path = MODELS_3D_DIR / f"{dish_id}.glb"
    if glb_path.exists():
        return {
            "dish_id": dish_id,
            "status": "COMPLETED",
            "glb_url": f"/models_3d/{dish_id}.glb",
            "glb_file_path": str(glb_path),
            "file_size_kb": glb_path.stat().st_size // 1024,
        }
    return None


def list_all_tasks() -> list[dict[str, Any]]:
    """List all tracked generation tasks."""
    return list(_tasks.values())


# ---------------------------------------------------------------------------
# NVIDIA NIM TRELLIS Provider
# ---------------------------------------------------------------------------
NVIDIA_TRELLIS_URL = "https://ai.api.nvidia.com/v1/genai/microsoft/trellis"


async def _generate_via_nvidia(image_path: str, task_id: str) -> str:
    """
    Generate 3D GLB model using NVIDIA NIM TRELLIS API.
    Returns path to saved GLB file.
    """
    logger.info(f"[NVIDIA TRELLIS] Starting 3D generation for task {task_id}")
    _tasks[task_id]["provider"] = "nvidia_trellis"
    _tasks[task_id]["progress_pct"] = 10

    # Read and encode image to base64
    with open(image_path, "rb") as f:
        image_data = f.read()
    image_b64 = base64.b64encode(image_data).decode("utf-8")

    # Determine image mime type
    ext = Path(image_path).suffix.lower()
    mime_map = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"}
    mime_type = mime_map.get(ext, "image/jpeg")

    _tasks[task_id]["progress_pct"] = 20

    # Call NVIDIA NIM TRELLIS API
    payload = {
        "image": f"data:{mime_type};base64,{image_b64}",
        "seed": 0,
    }

    headers = {
        "Authorization": f"Bearer {settings.NVIDIA_API_KEY}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }

    async with httpx.AsyncClient(timeout=300.0) as client:
        _tasks[task_id]["progress_pct"] = 30
        _tasks[task_id]["status"] = "PROCESSING"

        try:
            response = await client.post(
                NVIDIA_TRELLIS_URL,
                headers=headers,
                json=payload,
            )

            _tasks[task_id]["progress_pct"] = 70

            if response.status_code == 200:
                data = response.json()
                _tasks[task_id]["progress_pct"] = 80

                # Extract GLB from response artifacts
                glb_b64 = None
                if "artifacts" in data:
                    for artifact in data["artifacts"]:
                        if "base64" in artifact:
                            glb_b64 = artifact["base64"]
                            break
                elif "output" in data:
                    # Alternative response format
                    output = data["output"]
                    if isinstance(output, str):
                        glb_b64 = output
                    elif isinstance(output, dict) and "base64" in output:
                        glb_b64 = output["base64"]

                if glb_b64:
                    # Decode and save GLB
                    dish_id = _tasks[task_id]["dish_id"]
                    glb_path = MODELS_3D_DIR / f"{dish_id}.glb"
                    with open(glb_path, "wb") as f:
                        f.write(base64.b64decode(glb_b64))

                    _tasks[task_id]["progress_pct"] = 100
                    logger.info(f"[NVIDIA TRELLIS] Successfully generated GLB: {glb_path}")
                    return str(glb_path)
                else:
                    raise ValueError(f"No GLB artifact in response: {json.dumps(data)[:500]}")
            else:
                error_text = response.text[:500]
                raise ValueError(f"NVIDIA API error {response.status_code}: {error_text}")

        except httpx.TimeoutException:
            raise ValueError("NVIDIA API request timed out (5 min limit)")


# ---------------------------------------------------------------------------
# HuggingFace Spaces Provider (Stable Fast 3D / TripoSR / Trellis)
# ---------------------------------------------------------------------------
async def _ensure_local_image(image_input: str, task_id: str) -> str:
    """Ensure image is accessible as a local file (downloads HTTP URLs)."""
    if image_input.startswith("http://") or image_input.startswith("https://"):
        local_path = UPLOADS_DIR / f"{task_id}_input.jpg"
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(image_input)
            if resp.status_code == 200:
                with open(local_path, "wb") as f:
                    f.write(resp.content)
                return str(local_path)
    return image_input


async def _generate_via_huggingface(image_path: str, task_id: str) -> str:
    """
    Generate 3D GLB model using HuggingFace Spaces open-source models:
    - Stable Fast 3D (SF3D)
    - TripoSR (Stability AI & Tripo3D)
    - Trellis / CRM
    Returns path to saved GLB file.
    """
    logger.info(f"[HuggingFace] Starting AI 3D GLB generation for task {task_id}")
    _tasks[task_id]["provider"] = "huggingface_sf3d_triposr"
    _tasks[task_id]["progress_pct"] = 10

    local_img_path = await _ensure_local_image(image_path, task_id)

    try:
        from gradio_client import Client, handle_file

        _tasks[task_id]["progress_pct"] = 20
        _tasks[task_id]["status"] = "PROCESSING"

        # List of candidate SOTA open-source 3D Hugging Face Spaces
        hf_spaces = [
            settings.HUGGINGFACE_SPACE,
            "tencent/HunYuan3D-1",
            "stabilityai/stable-fast-3d",
            "briaai/triposr",
            "radames/TripoSR",
            "epicreator/trellis",
            "ashawkey/LRM",
        ]

        last_hf_err = None
        for space in hf_spaces:
            if not space:
                continue
            try:
                logger.info(f"[HuggingFace] Connecting to HF Space: {space}")
                client = Client(space)
                _tasks[task_id]["progress_pct"] = 40

                # 1. Preprocess background removal
                logger.info(f"[HuggingFace] 1/2 Preprocessing image on {space}")
                try:
                    proc_res = client.predict(
                        handle_file(local_img_path),
                        True,
                        0.85,
                        api_name="/preprocess",
                    )
                except Exception:
                    proc_res = local_img_path  # Skip preprocess if endpoint differs

                _tasks[task_id]["progress_pct"] = 70

                # 2. Generate 3D GLB Model
                logger.info(f"[HuggingFace] 2/2 Generating 3D GLB mesh on {space}")
                result = client.predict(
                    handle_file(proc_res),
                    256,
                    api_name="/generate",
                )

                glb_temp_path = None
                if isinstance(result, tuple) or isinstance(result, list):
                    for item in result:
                        if isinstance(item, str) and item.endswith(".glb") and os.path.exists(item):
                            glb_temp_path = item
                            break
                        elif isinstance(item, str) and os.path.exists(item):
                            glb_temp_path = item
                elif isinstance(result, str) and os.path.exists(result):
                    glb_temp_path = result

                if glb_temp_path and os.path.exists(glb_temp_path):
                    dish_id = _tasks[task_id]["dish_id"]
                    glb_path = MODELS_3D_DIR / f"{dish_id}.glb"

                    shutil.copy2(glb_temp_path, glb_path)

                    # Also copy to frontend public directory if it exists
                    frontend_models_dir = Path(__file__).resolve().parents[3] / "frontend" / "public" / "models_3d"
                    if frontend_models_dir.exists():
                        shutil.copy2(glb_temp_path, frontend_models_dir / f"{dish_id}.glb")

                    _tasks[task_id]["progress_pct"] = 100
                    logger.info(f"[HuggingFace] ✅ Successfully generated AI 3D GLB Model: {glb_path} ({os.path.getsize(glb_path)} bytes)")
                    return str(glb_path)

            except Exception as space_err:
                last_hf_err = space_err
                logger.warning(f"[HuggingFace] HF Space {space} failed: {space_err}")
                continue

        raise ValueError(f"HuggingFace Spaces failed: {last_hf_err}")

    except ImportError:
        raise ValueError("gradio_client not installed. Run: pip install gradio_client")


# ---------------------------------------------------------------------------
# Main Generation Entry Point
# ---------------------------------------------------------------------------
async def generate_3d_model(
    dish_id: str,
    image_path: str,
    dish_name: str = "Dish",
) -> str:
    """
    Main entry point for 3D model generation.
    Creates a background task and returns task_id for progress tracking.
    """
    task_id = str(uuid.uuid4())

    _tasks[task_id] = {
        "task_id": task_id,
        "dish_id": dish_id,
        "dish_name": dish_name,
        "image_path": image_path,
        "status": "QUEUED",
        "progress_pct": 0,
        "provider": None,
        "glb_url": None,
        "glb_file_path": None,
        "file_size_kb": None,
        "error_message": None,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "completed_at": None,
    }

    # Run generation in background
    asyncio.create_task(_run_generation(task_id))

    return task_id


async def _run_generation(task_id: str):
    """Background task that runs the 3D generation pipeline with fallback."""
    task = _tasks[task_id]
    image_path = task["image_path"]
    dish_id = task["dish_id"]

    providers = [
        ("huggingface", _generate_via_huggingface),
    ]
    if settings.NVIDIA_API_KEY:
        providers.append(("nvidia", _generate_via_nvidia))

    last_error = None
    for provider_name, provider_fn in providers:
        try:
            logger.info(f"[3D Gen] Trying provider: {provider_name} for dish {dish_id}")
            task["status"] = "PROCESSING"
            task["provider"] = provider_name

            glb_path = await provider_fn(image_path, task_id)

            if glb_path and Path(glb_path).exists():
                file_size = Path(glb_path).stat().st_size // 1024
                task["status"] = "COMPLETED"
                task["progress_pct"] = 100
                task["glb_url"] = f"/models_3d/{dish_id}.glb"
                task["glb_file_path"] = glb_path
                task["file_size_kb"] = file_size
                task["completed_at"] = datetime.now(timezone.utc).isoformat()
                logger.info(
                    f"[3D Gen] ✅ SUCCESS via {provider_name}: {glb_path} ({file_size}KB)"
                )
                return

        except Exception as e:
            last_error = str(e)
            logger.warning(f"[3D Gen] ❌ {provider_name} failed: {last_error}")
            task["progress_pct"] = 0
            continue

    # All providers failed
    task["status"] = "FAILED"
    task["error_message"] = f"All providers failed. Last error: {last_error}"
    task["completed_at"] = datetime.now(timezone.utc).isoformat()
    logger.error(f"[3D Gen] ❌ All providers failed for dish {dish_id}: {last_error}")
