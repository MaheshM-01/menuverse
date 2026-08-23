import os
from pathlib import Path
from gradio_client import Client, handle_file

print("Testing HuggingFace TripoSR Positional Arguments...")

test_img = Path("test_dish.png")
if not test_img.exists():
    from PIL import Image, ImageDraw
    img = Image.new('RGB', (256, 256), color = (200, 50, 50))
    d = ImageDraw.Draw(img)
    d.ellipse((50, 50, 200, 200), fill=(255, 200, 0))
    img.save(test_img)

try:
    client = Client("stabilityai/TripoSR")
    print("1. Preprocessing image with positional arguments...")
    proc_res = client.predict(
        handle_file(str(test_img)),
        True,
        0.85,
        api_name="/preprocess"
    )
    print("Preprocess result:", proc_res)

    print("2. Generating 3D GLB Model...")
    obj_path, glb_path = client.predict(
        handle_file(proc_res),
        256,
        api_name="/generate"
    )
    print(f"SUCCESS! Real AI Generated GLB Model Path: {glb_path}")
    print("GLB file size:", os.path.getsize(glb_path), "bytes")
except Exception as e:
    import traceback
    traceback.print_exc()
