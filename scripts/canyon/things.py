"""public/canyon/stones.bin (four boulders, each in two finenesses), stones-a.webp / stones-b.webp (their colour, mean .25, and normals), shrubs.webp (four bushes from two sides,
colour with alpha). Models: Poly Haven boulder_01, namaqualand_boulder_03, _05, _06, searsia_burchellii, wild_rooibos_bush, CC0, from the mirrors of github.com/zuujis-cc0.
stones.bin: per boulder and fineness uint32 vertices, uint32 indices, then float32 position (its longest side = 1, y from the foot) 3, normal 3, uv 2 per vertex, uint32 indices.
Run: python3 scripts/canyon/things.py <folder with the models> public/canyon   (needs bpy)"""
import sys, struct, os, tempfile, numpy as np, bpy, math
from PIL import Image
D, OUT = sys.argv[1:3]; S = bpy.context.scene
def load(n):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{D}/{n}/1k/{n}_1k.gltf'); return [o for o in bpy.context.scene.objects if o.type == 'MESH']
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - .055)
B = ['boulder_01', 'namaqualand_boulder_03', 'namaqualand_boulder_05', 'namaqualand_boulder_06']; out = b''; X, Y = [], []
for n in B:
    for tris in (700, 110):
        o = load(n)[0]; bpy.context.view_layer.objects.active = o; import bmesh; bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bm.to_mesh(o.data); bm.free(); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / sum(len(p.vertices) - 2 for p in o.data.polygons); m.use_symmetry = False
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles(); W = o.matrix_world; uv = e.uv_layers.active.data; key, P, I = {}, [], []
        co = np.array([W @ v.co for v in e.vertices]); lo, hi = co.min(0), co.max(0); k = 1 / (hi - lo).max(); mid = (lo + hi) / 2; R = W.to_3x3().normalized()
        for t in e.loop_triangles:
            for l, v in zip(t.loops, t.vertices):
                q = (v, round(uv[l].uv[0], 4), round(uv[l].uv[1], 4))
                if q not in key: key[q] = len(P); p = co[v]; nn = R @ e.vertices[v].normal; P.append([(p[0] - mid[0]) * k, (p[2] - lo[2]) * k, -(p[1] - mid[1]) * k, nn[0], nn[2], -nn[1], uv[l].uv[0], uv[l].uv[1]])
                I.append(key[q])
        out += struct.pack('<II', len(P), len(I)) + np.array(P, '<f4').tobytes() + np.array(I, '<u4').tobytes(); print(n, len(P), len(I) // 3)
    g = lambda k: np.asarray(Image.open(f'{D}/{n}/1k/textures/{n}_{k}_1k.jpg').convert('RGB').resize((512, 512), Image.LANCZOS), float) / 255; x = lin(g('diff')); X.append(srgb(np.clip(x / x.reshape(-1, 3).mean(0) * .25, 0, 1))); Y.append(np.dstack([g('nor_gl')[..., :2], g('arm')[..., 0]]))
open(f'{OUT}/stones.bin', 'wb').write(out)
sq = lambda Z: np.vstack([np.hstack(Z[:2]), np.hstack(Z[2:])])
Image.fromarray((np.clip(sq(X), 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/stones-a.webp', quality=80, method=6); Image.fromarray((np.clip(sq(Y), 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/stones-b.webp', quality=86, method=6)
# bushes: pictures of the bare colour, from the front and from the side
V = [('searsia_burchellii', 1), ('searsia_burchellii', 2), ('searsia_burchellii', 0), ('wild_rooibos_bush', 0)]; at = Image.new('RGBA', (2048, 1024)); T = tempfile.mkdtemp(); info = []
for i, (n, j) in enumerate(V):
    os_ = sorted(load(n), key=lambda o: o.name); s = bpy.context.scene; keep = os_[j]
    for o in os_: o.hide_render = o is not keep
    for m in {m.material for m in keep.material_slots}:
        nt = m.node_tree; b = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); ot = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'); em = nt.nodes.new('ShaderNodeEmission'); src = b.inputs['Base Color'].links; al = b.inputs['Alpha'].links
        if src: nt.links.new(src[0].from_socket, em.inputs[0])
        mx, tr = nt.nodes.new('ShaderNodeMixShader'), nt.nodes.new('ShaderNodeBsdfTransparent'); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2]); mx.inputs[0].default_value = 1
        if src and ('leaves' in m.name or 'twigs' in m.name): # the leaves lie on black, their alpha is not in the jpg
            bw, mr = nt.nodes.new('ShaderNodeRGBToBW'), nt.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value, mr.inputs[2].default_value = .004, .016; nt.links.new(src[0].from_socket, bw.inputs[0]); nt.links.new(bw.outputs[0], mr.inputs[0]); nt.links.new(mr.outputs[0], mx.inputs[0])
        nt.links.new(mx.outputs[0], ot.inputs[0])
    co = np.array([keep.matrix_world @ v.co for v in keep.data.vertices]); lo, hi = co.min(0), co.max(0); c = (lo + hi) / 2; z = float(max(hi[2] - lo[2], hi[0] - lo[0], hi[1] - lo[1])); info.append(z)
    s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.transparent_max_bounces = 40; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = 512; s.view_settings.view_transform = 'Standard'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = z * 1.03; cam = bpy.data.objects.new('c', cd); s.collection.objects.link(cam); s.camera = cam
    for v, (r, dx, dy) in enumerate((((math.pi / 2, 0, 0), 0, -30), ((math.pi / 2, 0, math.pi / 2), 30, 0))):
        cam.location = (c[0] + dx, c[1] + dy, lo[2] + z * .5); cam.rotation_euler = r; s.render.filepath = f'{T}/{i}{v}.png'; bpy.ops.render.render(write_still=True)
        im = np.asarray(Image.open(f'{T}/{i}{v}.png').convert('RGBA')).copy(); from scipy.ndimage import distance_transform_edt as E; q = E(im[..., 3] < 90, return_distances=False, return_indices=True); im[..., :3] = im[..., :3][q[0], q[1]]; at.paste(Image.fromarray(im), (i * 512, v * 512))
at.save(f'{OUT}/shrubs.webp', quality=82, method=6, exact=True); at.resize((1024, 512), Image.LANCZOS).save(f'{OUT}/shrubs-low.webp', quality=84, method=6, exact=True); print('sizes', info)
