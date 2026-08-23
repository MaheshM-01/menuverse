import shutil
from pathlib import Path

root = Path(__file__).resolve().parent

sources = {
    "burger_realistic_free.glb": "burger.glb",
    "chicken_wing_2.glb": "chicken_wing.glb",
    "roast_chicken.glb": "roast_chicken.glb",
    "chicken_duck.glb": "chicken_duck.glb",
}

targets = [
    root / "backend" / "public" / "models_3d",
    root / "frontend" / "public" / "models_3d",
]

for t in targets:
    t.mkdir(parents=True, exist_ok=True)
    for src_name, dest_name in sources.items():
        src_path = root / src_name
        dest_path = t / dest_name
        if src_path.exists():
            shutil.copy2(src_path, dest_path)
            print(f"Copied {src_name} -> {dest_path}")

print("All GLB models copied successfully!")
