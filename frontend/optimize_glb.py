"""
Proper GLB texture optimizer that correctly handles MIME type headers.
Resizes textures to 1024x1024 max while keeping the GLB structurally valid.
"""
import struct, json, io, os
from PIL import Image

def optimize_glb_properly(input_path, output_path, max_dim=1024, jpeg_quality=80):
    with open(input_path, 'rb') as f:
        data = f.read()

    magic, version, total_length = struct.unpack('<III', data[:12])
    assert magic == 0x46546c67, 'Not a valid GLB file'

    chunk0_len, chunk0_type = struct.unpack('<II', data[12:20])
    json_bytes = data[20:20+chunk0_len]
    gltf = json.loads(json_bytes.decode('utf-8'))

    chunk1_offset = 20 + chunk0_len
    chunk1_len, chunk1_type = struct.unpack('<II', data[chunk1_offset:chunk1_offset+8])
    bin_data = data[chunk1_offset+8:chunk1_offset+8+chunk1_len]

    images = gltf.get('images', [])
    buffer_views = gltf['bufferViews']

    # Identify which bufferViews are used by images
    image_bv_set = set()
    for img in images:
        if 'bufferView' in img:
            image_bv_set.add(img['bufferView'])

    # Build new binary buffer by processing each bufferView in order
    new_bin = bytearray()
    
    for i, bv in enumerate(buffer_views):
        offset = bv.get('byteOffset', 0)
        bv_len = bv['byteLength']
        chunk = bin_data[offset:offset+bv_len]

        if i in image_bv_set:
            # This is an image - resize it
            try:
                img_pil = Image.open(io.BytesIO(chunk))
                original_has_alpha = img_pil.mode in ('RGBA', 'LA') or \
                    (img_pil.mode == 'P' and 'transparency' in img_pil.info)
                
                img_pil.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
                
                out_buf = io.BytesIO()
                if original_has_alpha:
                    # Keep as PNG for transparency
                    img_pil.save(out_buf, format='PNG', optimize=True)
                    new_mime = 'image/png'
                else:
                    # Convert to JPEG for smaller size
                    img_pil.convert('RGB').save(out_buf, format='JPEG', quality=jpeg_quality, optimize=True)
                    new_mime = 'image/jpeg'
                
                compressed = out_buf.getvalue()
                
                # Update the image's mimeType to match actual format
                for img_meta in images:
                    if img_meta.get('bufferView') == i:
                        img_meta['mimeType'] = new_mime
                
                chunk = compressed
            except Exception as e:
                print(f"  Warning: Could not process image in bufferView[{i}]: {e}")

        # Align to 4 bytes
        padding = (4 - (len(new_bin) % 4)) % 4
        new_bin.extend(b'\x00' * padding)

        # Update bufferView offset and length
        bv['byteOffset'] = len(new_bin)
        bv['byteLength'] = len(chunk)
        new_bin.extend(chunk)

    # Pad binary to 4-byte boundary
    bin_padding = (4 - (len(new_bin) % 4)) % 4
    new_bin.extend(b'\x00' * bin_padding)

    # Update buffer length
    gltf['buffers'][0]['byteLength'] = len(new_bin)

    # Serialize JSON
    new_json = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    json_pad = (4 - (len(new_json) % 4)) % 4
    new_json += b' ' * json_pad

    # Write GLB
    total = 12 + 8 + len(new_json) + 8 + len(new_bin)
    with open(output_path, 'wb') as out_f:
        out_f.write(struct.pack('<III', magic, version, total))
        out_f.write(struct.pack('<II', len(new_json), 0x4E4F534A))
        out_f.write(new_json)
        out_f.write(struct.pack('<II', len(new_bin), 0x00454C42))
        out_f.write(new_bin)

    in_size = len(data) / 1024 / 1024
    out_size = total / 1024 / 1024
    print(f"  {os.path.basename(input_path)}: {in_size:.2f} MB -> {out_size:.2f} MB ({100*(1-out_size/in_size):.0f}% reduction)")

# Process all models from originals
models = [
    ('roast_chicken.glb', 'roast_chicken.glb'),
    ('burger_realistic_free.glb', 'burger.glb'),
    ('chicken_wing_2.glb', 'chicken_wing.glb'),
    ('chicken_duck.glb', 'chicken_duck.glb'),
]

src_dir = r'c:\--------projects------\New folder'
dst_dir = r'c:\--------projects------\New folder\frontend\public\models_3d'

print("=== Optimizing GLB models (from originals) ===")
for src_name, dst_name in models:
    src_path = os.path.join(src_dir, src_name)
    dst_path = os.path.join(dst_dir, dst_name)
    optimize_glb_properly(src_path, dst_path, max_dim=1024, jpeg_quality=80)

print("\n=== Validating output files ===")
for _, dst_name in models:
    dst_path = os.path.join(dst_dir, dst_name)
    with open(dst_path, 'rb') as f:
        data = f.read()
    
    chunk0_len = struct.unpack('<I', data[12:16])[0]
    json_bytes = data[20:20+chunk0_len]
    gltf = json.loads(json_bytes.decode('utf-8'))
    
    chunk1_offset = 20 + chunk0_len
    chunk1_len = struct.unpack('<I', data[chunk1_offset:chunk1_offset+4])[0]
    bin_data = data[chunk1_offset+8:chunk1_offset+8+chunk1_len]
    
    bvs = gltf['bufferViews']
    images_meta = gltf.get('images', [])
    
    ok = True
    for img in images_meta:
        bv_idx = img.get('bufferView')
        if bv_idx is not None:
            bv = bvs[bv_idx]
            offset = bv.get('byteOffset', 0)
            img_bytes = bin_data[offset:offset+4]
            mime = img['mimeType']
            
            if mime == 'image/jpeg' and img_bytes[:2] != b'\xff\xd8':
                print(f"  FAIL: {dst_name} image bv={bv_idx} claims JPEG but magic={img_bytes[:4].hex()}")
                ok = False
            elif mime == 'image/png' and img_bytes[:4] != b'\x89PNG':
                print(f"  FAIL: {dst_name} image bv={bv_idx} claims PNG but magic={img_bytes[:4].hex()}")
                ok = False
    
    if ok:
        print(f"  PASS: {dst_name} ({len(data)/1024/1024:.2f} MB) - all images valid")
