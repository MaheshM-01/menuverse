"""Deep GLB validation script"""
import struct, json, sys

def validate_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    
    magic, version, length = struct.unpack('<III', data[:12])
    chunk0_len, chunk0_type = struct.unpack('<II', data[12:20])
    json_bytes = data[20:20+chunk0_len]
    gltf = json.loads(json_bytes.decode('utf-8'))
    
    chunk1_offset = 20 + chunk0_len
    chunk1_len, chunk1_type = struct.unpack('<II', data[chunk1_offset:chunk1_offset+8])
    bin_data = data[chunk1_offset+8:chunk1_offset+8+chunk1_len]
    
    bvs = gltf['bufferViews']
    accs = gltf['accessors']
    images = gltf.get('images', [])
    meshes = gltf.get('meshes', [])
    
    print(f"File: {path}")
    print(f"  Size: {len(data)/1024/1024:.2f} MB")
    print(f"  Binary chunk: {chunk1_len} bytes")
    print(f"  BufferViews: {len(bvs)}")
    print(f"  Accessors: {len(accs)}")
    print(f"  Images: {len(images)}")
    print(f"  Meshes: {len(meshes)}")
    
    errors = 0
    
    # Validate bufferViews
    for i, bv in enumerate(bvs):
        offset = bv.get('byteOffset', 0)
        blen = bv['byteLength']
        if offset + blen > chunk1_len:
            print(f"  ERROR: bufferView[{i}] exceeds binary chunk! off={offset} len={blen} total={chunk1_len}")
            errors += 1
    
    # Validate accessors
    for i, acc in enumerate(accs):
        bv_idx = acc.get('bufferView')
        if bv_idx is not None and bv_idx >= len(bvs):
            print(f"  ERROR: accessor[{i}] -> bufferView[{bv_idx}] out of range (max {len(bvs)-1})")
            errors += 1
    
    # Validate images
    for i, img in enumerate(images):
        bv_idx = img.get('bufferView')
        if bv_idx is not None:
            if bv_idx >= len(bvs):
                print(f"  ERROR: image[{i}] -> bufferView[{bv_idx}] out of range")
                errors += 1
            else:
                bv = bvs[bv_idx]
                offset = bv.get('byteOffset', 0)
                blen = bv['byteLength']
                img_bytes = bin_data[offset:offset+4]
                mime = img.get('mimeType', 'unknown')
                # Check magic bytes
                if mime == 'image/jpeg' and img_bytes[:2] != b'\xff\xd8':
                    print(f"  ERROR: image[{i}] claims JPEG but magic bytes are {img_bytes[:4].hex()}")
                    errors += 1
                elif mime == 'image/png' and img_bytes[:4] != b'\x89PNG':
                    print(f"  ERROR: image[{i}] claims PNG but magic bytes are {img_bytes[:4].hex()}")
                    errors += 1
                else:
                    print(f"  OK: image[{i}] bv={bv_idx} mime={mime} size={blen} bytes")
    
    # Validate mesh primitives
    for i, mesh in enumerate(meshes):
        for j, prim in enumerate(mesh.get('primitives', [])):
            attrs = prim.get('attributes', {})
            for attr_name, acc_idx in attrs.items():
                if acc_idx >= len(accs):
                    print(f"  ERROR: mesh[{i}].prim[{j}].{attr_name} -> accessor[{acc_idx}] out of range")
                    errors += 1
                else:
                    acc = accs[acc_idx]
                    bv_idx = acc.get('bufferView')
                    if bv_idx is not None and bv_idx >= len(bvs):
                        print(f"  ERROR: mesh[{i}].prim[{j}].{attr_name} -> acc[{acc_idx}] -> bv[{bv_idx}] out of range")
                        errors += 1
    
    if errors == 0:
        print(f"  VALIDATION: PASS - No structural errors found")
    else:
        print(f"  VALIDATION: FAIL - {errors} errors found!")
    print()
    return errors

# Validate all files
total_errors = 0
for name in ['roast_chicken.glb', 'burger.glb', 'chicken_wing.glb', 'chicken_duck.glb']:
    path = rf'c:\--------projects------\New folder\frontend\public\models_3d\{name}'
    total_errors += validate_glb(path)

print(f"Total errors across all files: {total_errors}")
