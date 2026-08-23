import asyncio
import base64
import httpx
from pathlib import Path
from app.core.config import settings

NVIDIA_TRELLIS_URL = "https://ai.api.nvidia.com/v1/genai/microsoft/trellis"

async def generate_dish_3d(dish_name: str, output_filename: str):
    print(f"Generating 3D model for '{dish_name}' via NVIDIA TRELLIS...")
    headers = {
        "Authorization": f"Bearer {settings.NVIDIA_API_KEY}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    
    payload = {
        "prompt": f"A realistic 3D food model of {dish_name}, isolated on neutral background, photorealistic PBR texture",
        "seed": 42
    }
    
    async with httpx.AsyncClient(timeout=180.0) as client:
        res = await client.post(NVIDIA_TRELLIS_URL, headers=headers, json=payload)
        print(f"[{dish_name}] Response Status: {res.status_code}")
        if res.status_code == 200:
            data = res.json()
            glb_b64 = None
            if "artifacts" in data:
                for art in data["artifacts"]:
                    if "base64" in art:
                        glb_b64 = art["base64"]
                        break
            if glb_b64:
                glb_bytes = base64.b64decode(glb_b64)
                out_path = Path(output_filename)
                out_path.write_bytes(glb_bytes)
                print(f"SUCCESS! Saved {len(glb_bytes)} bytes to {out_path}")
                return True
        else:
            print("Error response:", res.text[:300])
    return False

if __name__ == "__main__":
    asyncio.run(generate_dish_3d("Virgin Mint Mojito", "test_mojito.glb"))
