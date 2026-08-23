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
    
    with open("test_out.txt", "w") as out:
        out.write(f"Key: {settings.NVIDIA_API_KEY}\n")
        print("Sending request to NVIDIA TRELLIS API (timeout=180s)...")
        
        try:
            async with httpx.AsyncClient(timeout=180.0) as client:
                res1 = await client.post(NVIDIA_TRELLIS_URL, headers=headers, json={"prompt": "A delicious gourmet burger", "seed": 0})
                out.write(f"Prompt Test - Status: {res1.status_code}\nText: {res1.text[:1000]}\n")
                print(f"DONE! Status Code: {res1.status_code}")
                if res1.status_code == 200:
                    data = res1.json()
                    print("Keys in response:", data.keys())
        except Exception as e:
            out.write(f"Prompt Exception: {e}\n")
            print(f"Exception: {e}")

if __name__ == "__main__":
    asyncio.run(test())
