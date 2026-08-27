"""
Image Upload Service — Resize, convert to WebP, and store dish images.
ISOLATED SERVICE — Does NOT modify any existing service.
"""

import os
import uuid
from pathlib import Path
from typing import Optional

# Image processing will use Pillow if available, otherwise store raw
try:
    from PIL import Image
    HAS_PILLOW = True
except ImportError:
    HAS_PILLOW = False

# Upload directory
UPLOAD_DIR = Path(__file__).parent.parent.parent / "uploads" / "dishes"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# Max image dimensions
MAX_WIDTH = 800
MAX_HEIGHT = 800
WEBP_QUALITY = 85


async def save_dish_image(
    file_bytes: bytes,
    original_filename: str,
    dish_id: str,
    tenant_slug: str,
) -> dict:
    """
    Save and optimize a dish image.
    Returns dict with file_path, file_size_kb, and asset_type.
    """
    # Create tenant-specific directory
    tenant_dir = UPLOAD_DIR / tenant_slug
    tenant_dir.mkdir(parents=True, exist_ok=True)

    unique_name = f"{dish_id}_{uuid.uuid4().hex[:8]}"

    if HAS_PILLOW:
        # Resize + convert to WebP
        import io
        img = Image.open(io.BytesIO(file_bytes))

        # Convert RGBA to RGB for WebP
        if img.mode in ("RGBA", "LA", "P"):
            img = img.convert("RGB")

        # Resize maintaining aspect ratio
        img.thumbnail((MAX_WIDTH, MAX_HEIGHT), Image.LANCZOS)

        output_path = tenant_dir / f"{unique_name}.webp"
        img.save(output_path, "WEBP", quality=WEBP_QUALITY)
        asset_type = "jpg"  # We store as webp but DishAsset type accepts jpg/png
    else:
        # Store raw file
        ext = original_filename.rsplit(".", 1)[-1].lower() if "." in original_filename else "jpg"
        if ext not in ("jpg", "jpeg", "png", "webp"):
            ext = "jpg"
        output_path = tenant_dir / f"{unique_name}.{ext}"
        with open(output_path, "wb") as f:
            f.write(file_bytes)
        asset_type = "jpg" if ext in ("jpg", "jpeg") else ext

    file_size_kb = output_path.stat().st_size // 1024

    # Return relative URL path for serving via static mount
    relative_path = f"/uploads/dishes/{tenant_slug}/{output_path.name}"

    return {
        "file_path": relative_path,
        "file_size_kb": file_size_kb,
        "asset_type": asset_type,
    }


async def delete_dish_image(file_path: str) -> bool:
    """Delete a dish image file from disk."""
    try:
        full_path = Path(__file__).parent.parent.parent / file_path.lstrip("/")
        if full_path.exists():
            full_path.unlink()
            return True
    except Exception:
        pass
    return False
