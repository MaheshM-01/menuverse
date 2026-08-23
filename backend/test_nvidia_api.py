import asyncio
import httpx
from app.core.config import settings

NVIDIA_TRELLIS_URL = "https://ai.api.nvidia.com/v1/genai/microsoft/trellis"

async def test():
    headers = {
        "Authorization": f"Bearer {settings.NVIDIA_API_KEY}",
        "Content-Type": "application/json",
        "Accept": "application/json",
    }
    
    # Try text prompt first
    payload1 = {
        "prompt": "A delicious burger with cheese and lettuce",
        "seed": 0
    }
    
    async with httpx.AsyncClient(timeout=30.0) as client:
        print("--- Testing Text-to-3D prompt ---")
        res1 = await client.post(NVIDIA_TRELLIS_URL, headers=headers, json=payload1)
        print("Status:", res1.status_code)
        print("Body:", res1.text[:400])

if __name__ == "__main__":
    asyncio.run(test())
