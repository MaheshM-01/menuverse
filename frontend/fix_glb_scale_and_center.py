import struct
import json
import os
import math

def parse_glb(filepath):
    with open(filepath, 'rb') as f:
        data = f.read()

    magic = data[:4]
    version, length = struct.unpack('<II', data[4:12])
    if magic != b'glTF':
        raise ValueError(f"{filepath} is not a valid GLB file")

    json_chunk_len, json_chunk_type = struct.unpack('<II', data[12:20])
    json_bytes = data[20:20 + json_chunk_len]
    gltf = json.loads(json_bytes.decode('utf-8'))

    bin_start = 20 + json_chunk_len
    bin_bytes = b""
    if bin_start < len(data):
        bin_chunk_len, bin_chunk_type = struct.unpack('<II', data[bin_start:bin_start + 8])
        bin_bytes = data[bin_start + 8:bin_start + 8 + bin_chunk_len]

    return gltf, bin_bytes, data

def compute_positions_bounds(gltf, bin_bytes):
    # Find all POSITION accessors to compute overall 3D bounding box
    min_xyz = [float('inf'), float('inf'), float('inf')]
    max_xyz = [float('-inf'), float('-inf'), float('-inf')]

    for mesh in gltf.get('meshes', []):
        for primitive in mesh.get('primitives', []):
            pos_acc_idx = primitive.get('attributes', {}).get('POSITION')
            if pos_acc_idx is not None:
                accessor = gltf['accessors'][pos_acc_idx]
                if 'min' in accessor and 'max' in accessor:
                    for i in range(3):
                        min_xyz[i] = min(min_xyz[i], accessor['min'][i])
                        max_xyz[i] = max(max_xyz[i], accessor['max'][i])

    return min_xyz, max_xyz

def rescale_and_center_glb(filepath, target_diameter=0.20):
    gltf, bin_bytes, orig_data = parse_glb(filepath)
    min_xyz, max_xyz = compute_positions_bounds(gltf, bin_bytes)

    size = [max_xyz[i] - min_xyz[i] for i in range(3)]
    max_dim = max(size)

    if max_dim <= 0 or math.isinf(max_dim):
        print(f"Skipping {filepath}: invalid max dimension {max_dim}")
        return

    center = [(min_xyz[i] + max_xyz[i]) / 2.0 for i in range(3)]
    scale_factor = target_diameter / max_dim

    print(f"\nProcessing {os.path.basename(filepath)}:")
    print(f"  Raw Bounding Box Size: {size[0]:.3f}m x {size[1]:.3f}m x {size[2]:.3f}m (Max: {max_dim:.3f}m)")
    print(f"  Target Diameter: {target_diameter}m (20cm Plate Size)")
    print(f"  Calculated Scale Factor: {scale_factor:.6f}")
    print(f"  Center Offset: ({center[0]:.3f}, {center[1]:.3f}, {center[2]:.3f})")

    # Target root node (nodes[0])
    nodes = gltf.get('nodes', [])
    if not nodes:
        nodes = [{}]
        gltf['nodes'] = nodes

    root_node = nodes[0]
    
    # Remove matrix if present so scale and translation override cleanly
    if 'matrix' in root_node:
        del root_node['matrix']

    # Set exact 20cm scale and center alignment
    root_node['scale'] = [scale_factor, scale_factor, scale_factor]
    root_node['translation'] = [
        -center[0] * scale_factor,
        -min_xyz[1] * scale_factor,
        -center[2] * scale_factor
    ]

    # Re-encode GLB
    new_json_bytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    # Pad JSON chunk to 4-byte boundary
    json_padding = (4 - (len(new_json_bytes) % 4)) % 4
    new_json_bytes += b' ' * json_padding

    # Pad BIN chunk to 4-byte boundary
    bin_padding = (4 - (len(bin_bytes) % 4)) % 4
    new_bin_bytes = bin_bytes + b'\x00' * bin_padding

    json_chunk_header = struct.pack('<II', len(new_json_bytes), 0x46544C67 if False else 0x4E4F534A)
    bin_chunk_header = struct.pack('<II', len(new_bin_bytes), 0x004E4942)

    total_len = 12 + 8 + len(new_json_bytes) + 8 + len(new_bin_bytes)
    header = struct.pack('<IIII', 0x46544C67, 2, total_len, 0)  # total length

    out_data = struct.pack('<III', 0x46544C67, 2, total_len) + json_chunk_header + new_json_bytes + bin_chunk_header + new_bin_bytes

    with open(filepath, 'wb') as f:
        f.write(out_data)

    print(f"  SUCCESSFULLY RESCALED & CENTERED: {os.path.basename(filepath)}")

def main():
    models_dir = os.path.join(os.path.dirname(__file__), 'public', 'models_3d')
    files = [
        'roast_chicken-optimized.glb',
        'burger_realistic_free-optimized.glb',
        'chicken_wing_2-optimized.glb',
        'chicken_duck-optimized.glb'
    ]

    for filename in files:
        filepath = os.path.join(models_dir, filename)
        if os.path.exists(filepath):
            rescale_and_center_glb(filepath, target_diameter=0.20)
        else:
            print(f"File not found: {filepath}")

if __name__ == '__main__':
    main()
