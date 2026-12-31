"""Abandoned cars of the ruined city: library models (CC BY 4.0 / CC0, THIRD_PARTY_NOTICES.md) in three shapes each -> public/ruins/wrecks.bin, wrecks.json, wrecks.webp, wrecks-low.webp.
python3 -I wrecks.py <folder with the .x.glb, unpacked with gltf-transform>; needs bpy, Pillow. Metres, y up, front = +z, as props.py."""
import bpy, json, os, sys, numpy as np
from PIL import Image, ImageFilter
import io, struct
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = f'{HERE}/../../public/ruins'; SRC = sys.argv[1]
CARS = [('car_crashed', 4.25), ('sedan_a', 4.45), ('sedan_b', 4.95), ('car_destroyed', 5.0), ('car_pirozhok', 4.2), ('van_crushed', 5.6), ('truck_rusty', 5.2), ('covered_car', 4.35)]
MARKS = {'van_crushed': [(14, 68, 48, 94), (262, 280, 290, 308), (128, 355, 182, 385), (76, 8, 116, 24)], 'car_pirozhok': [(3, 285, 22, 350), (78, 225, 94, 280), (300, 346, 352, 366)]}
SIZE, LOW = 512, 256; blob = b''; out = []; big = Image.new('RGB', (SIZE, SIZE * len(CARS)))
def pictures(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 28 + n
    def get(t):
        if t is None: return None
        x = j['textures'][t['index']]; i = x.get('source', x.get('extensions', {}).get('EXT_texture_webp', {}).get('source')); v = j['bufferViews'][j['images'][i]['bufferView']]; return Image.open(io.BytesIO(b[o + v.get('byteOffset', 0):o + v.get('byteOffset', 0) + v['byteLength']])).convert('RGB')
    m = j['materials'][0]; p = m['pbrMetallicRoughness']; return get(p.get('baseColorTexture')), get(m.get('occlusionTexture')), p.get('baseColorFactor')
def mesh(o):
    me = o.data; me.calc_loop_triangles(); T = np.array([t.loops for t in me.loop_triangles]).reshape(-1); V = np.array([l.vertex_index for l in me.loops]); P = np.array([v.co for v in me.vertices])[V]; N = np.array([c.vector for c in me.corner_normals]); U = np.array([d.uv for d in me.uv_layers[0].data])
    P = P[:, [0, 2, 1]] * (1, 1, -1); N = N[:, [0, 2, 1]] * (1, 1, -1); K = np.c_[P, np.round(N, 2), U][T].astype(np.float32); q, ix = np.unique(np.round(K, 4), axis=0, return_inverse=True); return q, ix.reshape(-1)
for layer, (name, long) in enumerate(CARS):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{name}.x.glb'); obs = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in bpy.data.objects: o.select_set(o in obs)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; C = np.array([v.co for v in o.data.vertices]); k = long / np.ptp(C[:, 1]); mid = ((np.percentile(C[:, 0], 12) + np.percentile(C[:, 0], 88)) / 2, (C[:, 1].min() + C[:, 1].max()) / 2, np.percentile(C[:, 2], 0.6))
    for v in o.data.vertices: v.co = [(v.co[i] - mid[i]) * k for i in range(3)]
    rec = {'name': name, 'lod': []}
    for tris in (99999, 1300, 330):
        d = o.copy(); d.data = o.data.copy(); bpy.context.collection.objects.link(d); n = sum(len(p.vertices) - 2 for p in d.data.polygons)
        if tris < n: m = d.modifiers.new('d', 'DECIMATE'); m.ratio = tris / n; bpy.context.view_layer.update(); d.data = bpy.data.meshes.new_from_object(d.evaluated_get(bpy.context.evaluated_depsgraph_get())); d.modifiers.clear()
        q, ix = mesh(d); s = float(np.abs(q[:, :3]).max()); k16 = s / 32767; assert len(q) < 65536
        pos = np.zeros((len(q), 4), np.int16); pos[:, :3] = np.round(q[:, :3] / k16); nor = np.zeros((len(q), 4), np.int8); nn = q[:, 3:6] / np.maximum(np.linalg.norm(q[:, 3:6], axis=1, keepdims=True), 1e-6); nor[:, :3] = np.round(nn * 127); uv = np.round(np.mod(q[:, 6:8], 1.0) * 65535).astype(np.uint16) if q[:, 6:8].max() > 1.01 or q[:, 6:8].min() < -.01 else np.round(np.clip(q[:, 6:8], 0, 1) * 65535).astype(np.uint16)
        rec['lod'].append({'at': len(blob), 'v': len(q), 'i': len(ix), 'k': k16}); blob += pos.tobytes() + nor.tobytes() + uv.tobytes() + ix.astype(np.uint16).tobytes(); blob += b'\0' * (-len(blob) % 4)
        if tris == 99999: rec['size'] = [round(float(v), 2) for v in (np.percentile(q[:, 0], 3), np.percentile(q[:, 0], 97), q[:, 2].min(), q[:, 2].max(), np.percentile(q[:, 1], 97))]
    c, ao, f = pictures(f'{SRC}/{name}.x.glb'); c = c.resize((SIZE, SIZE), Image.LANCZOS); a = np.asarray(c, float)
    a = 255 * (a / 255) ** .9 + 4
    for x0, y0, x1, y1 in MARKS.get(name, []): a[y0:y1, x0:x1] = np.linspace(a[y0:y1, x0 - 3:x0].mean(1), a[y0:y1, x1:x1 + 3].mean(1), x1 - x0, axis=1) # a maker's sign, a number plate
    big.paste(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)), (0, SIZE * layer)); out.append(rec); print(name, rec['size'], [(l['v'], l['i'] // 3) for l in rec['lod']], ao is not None, f, flush=True)
import gzip
with open(f'{OUT}/wrecks.bin.gz', 'wb') as g: g.write(gzip.compress(blob, 9, mtime=0))
json.dump(out, open(f'{OUT}/wrecks.json', 'w'), separators=(',', ':')); big.save(f'{OUT}/wrecks.webp', quality=82, method=6); low = Image.new('RGB', (LOW, LOW * len(CARS)))
for i in range(len(CARS)): low.paste(big.crop((0, i * SIZE, SIZE, i * SIZE + SIZE)).resize((LOW, LOW), Image.LANCZOS), (0, i * LOW))
low.save(f'{OUT}/wrecks-low.webp', quality=82, method=6)
