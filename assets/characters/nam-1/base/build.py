"""Dựng nhân vật campus từ Microsoft Rocketbox (MIT), giữ nguyên khuôn mặt và trang phục gốc.

Chuẩn bị: pip install bpy pillow numpy; hai thư mục nguồn lấy từ https://github.com/microsoft/Microsoft-Rocketbox
  SRC/<Avatar>/*.fbx, *.tga   (Assets/Avatars/Adults/<Avatar>/Export và Textures)
  ANIM/<clip>.fbx             (Assets/Animations/all_animations_max_motextr_*, bỏ đuôi .max)
Chạy: python3 build.py <nam-1|nu-1> SRC ANIM   -> ghi <id>.glb và module.json cạnh thư mục của nhân vật.
"""
import json, math, os, subprocess, sys, tempfile
import bpy, numpy as np
from mathutils import Matrix, Quaternion, Vector
from PIL import Image

COMMIT = '0943055db6ec570bcef9f2c8b41c9e5467c808f9'
CHARS = {
    'nam-1': dict(name='Nam, áo sơ mi xanh', avatar='Male_Adult_08', tex='m014', g='m'),
    'nu-1': dict(name='Nữ, áo khoác hồng', avatar='Female_Adult_05', tex='f005', g='f'),
}
# tên clip, file nguồn, lặp, di chuyển, số khung tối đa (30 khung/giây)
CLIPS = [('Idle', 'idle_breathe_01', 1, 0, 180), ('Walk', 'walk_neutral_01', 1, 1, 0), ('Run', 'run_slow_01', 1, 1, 0), ('SitDown', 'sit_down_chair_01', 0, 0, 0), ('Sit', 'sit_chair_breathe_01', 1, 0, 180),
         ('StandUp', 'sit_stand_up_chair_01', 0, 0, 0), ('Wave', 'wave_01', 0, 0, 0), ('Talk', 'gestic_talk_neutral_01', 1, 0, 180), ('Look', 'idle_look_around_01', 0, 0, 180)]
LODS = [('LOD0', 1.0), ('LOD1', 3000), ('LOD2', 1000)]
STAND = {'m': 0.895, 'f': 0.919}  # chiều cao hông khi đứng trong bộ chuyển động nguồn (m)
STEP = 2  # lấy mẫu 15 khung/giây, nội suy lúc phát; đi và chạy lấy đủ 30 để vòng lặp khớp

cid, SRC, ANIM = sys.argv[1:4]
C = CHARS[cid]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', cid, 'base')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 30


def load(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path, automatic_bone_orientation=False)
    new = [o for o in bpy.data.objects if o not in before]
    return new, next(o for o in new if o.type == 'ARMATURE')


objs, arm = load(f'{SRC}/{C["avatar"]}/{C["avatar"]}.fbx')
mesh = next(o for o in objs if o.type == 'MESH')
for o in objs:
    if o.type == 'EMPTY':
        bpy.data.objects.remove(o)
# Đưa tỷ lệ và hướng vào dữ liệu: mét, Z lên, mặt về -Y trong Blender = +Z trong glTF.
if arm.animation_data:
    arm.animation_data_clear()
for b in arm.pose.bones:
    b.matrix_basis = Matrix()
for o in (arm, mesh):
    o.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
arm.name = cid

# ---- Vật liệu: chỉ ảnh màu và ảnh pháp tuyến, một vật liệu cho mỗi vùng.
tmp = tempfile.mkdtemp()


def image(name, size, mode='RGB', space='sRGB'):
    p = os.path.join(tmp, name + '.png')
    Image.open(f'{SRC}/{C["avatar"]}/{C["tex"]}_{name}.tga').convert(mode).resize((size, size), Image.LANCZOS).save(p)
    i = bpy.data.images.load(p); i.colorspace_settings.name = space; i.name = f'{cid}_{name}'
    return i


for m in mesh.data.materials:
    part = m.name.split('_')[-1]
    m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    out, bs = nt.nodes.new('ShaderNodeOutputMaterial'), nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bs.outputs[0], out.inputs[0])
    t = nt.nodes.new('ShaderNodeTexImage'); nt.links.new(t.outputs[0], bs.inputs['Base Color'])
    bs.inputs['Metallic'].default_value = 0; bs.inputs['Roughness'].default_value = {'head': 0.55, 'body': 0.85, 'opacity': 0.7}[part]
    if part == 'opacity':
        t.image = image('opacity_color', 512, 'RGBA'); nt.links.new(t.outputs[1], bs.inputs['Alpha'])
    else:
        t.image = image(f'{part}_color', 1024)
        n, nm = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeNormalMap')
        n.image = image(f'{part}_normal', 512, space='Non-Color'); nm.inputs['Strength'].default_value = 0.8
        nt.links.new(n.outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], bs.inputs['Normal'])
    m.name = {'head': 'dau', 'body': 'than', 'opacity': 'toc'}[part]
    m.use_backface_culling = part != 'opacity'

# ---- Các mức chi tiết.
tris = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
full = tris(mesh); lods = []
for name, target in LODS:
    o = mesh if name == 'LOD0' else mesh.copy()
    if o is not mesh:
        o.data = mesh.data.copy(); bpy.context.collection.objects.link(o)
        bpy.context.view_layer.objects.active = o
        d = o.modifiers.new('giam', 'DECIMATE'); d.ratio = target / full; d.use_collapse_triangulate = True
        bpy.ops.object.modifier_move_to_index(modifier='giam', index=0); bpy.ops.object.modifier_apply(modifier='giam')
    lods.append((name, o))
for name, o in lods:
    o.name = o.data.name = name
print('tam giác', [(n, tris(o)) for n, o in lods])

# ---- Chuyển động: chép hướng xoay thế giới của từng xương, hông theo tỷ lệ chiều cao.
bones = sorted(arm.data.bones, key=lambda b: len(b.parent_recursive))
rest = {b.name: b.matrix_local.copy() for b in bones}
hip0 = rest['Bip01 Pelvis'].to_translation()
for b in arm.pose.bones:
    b.rotation_mode = 'QUATERNION'
skip = [b.name for b in bones if any(k in b.name for k in ('Footsteps', 'Eye', 'Mouth', 'Masseter', 'Caninus', 'Blink', 'lip', 'Cheek', 'brow', 'Tongue', 'Jaw', 'Lip', 'Nose'))]
info = {}; seat = None  # chỗ hông khi đã ngồi, so với điểm đứng
arm.animation_data_create()
bpy.ops.object.select_all(action='DESELECT')
for clip, src_name, loop, loco, limit in CLIPS:
    new, src = load(f'{ANIM}/{C["g"]}_{src_name}.fbx')
    s, e = (int(round(v)) for v in src.animation_data.action.frame_range)
    st = 1 if loco else STEP
    if limit:
        e = min(e, s + limit)
    frames = list(range(s, e + 1, st)); names = [b.name for b in bones if b.name in src.pose.bones and b.name not in skip]
    Q, H = [], []
    for f in frames:
        bpy.context.scene.frame_set(f); W = src.matrix_world
        Q.append({n: (W @ src.pose.bones[n].matrix).to_quaternion().normalized() for n in names}); H.append((W @ src.pose.bones['Bip01 Pelvis'].matrix).to_translation())
    junk = src.animation_data.action
    for o in new:
        bpy.data.objects.remove(o)
    bpy.data.actions.remove(junk)
    n = len(frames); dt = st / 30
    if loco:  # bỏ dịch chuyển tới, giữ nhấp nhô; ghi tốc độ gốc
        v = (H[-1] - H[0]) / (n - 1); info[clip] = dict(speed=round(math.hypot(v.x, v.y) / dt, 3), seconds=round((n - 1) * dt, 3))
        for i in range(n):
            H[i] = H[i] - Vector((v.x, v.y, 0)) * i
    else:
        info[clip] = dict(seconds=round((n - 1) * dt, 3))
    if clip == 'SitDown':
        seat = H[-1].copy()
    if clip in ('Sit', 'StandUp'):  # bản gốc lấy ghế làm gốc tọa độ; dời về điểm đứng trước ghế để nối liền với SitDown
        d = Vector((seat.x - H[0].x, seat.y - H[0].y, 0)); H = [h + d for h in H]
    if clip not in ('SitDown', 'Sit', 'StandUp'):
        mx, my = sum(h.x for h in H) / n, sum(h.y for h in H) / n
        for h in H:
            h.x -= mx; h.y -= my
    if loop and not loco:  # hòa đoạn cuối vào đoạn đầu cho khớp vòng lặp
        B = min(8, n // 4)
        for i in range(B):
            k = (i + 1) / B; j = n - B + i; w = k * k * (3 - 2 * k)
            for m_ in names:
                a, b_ = Q[j][m_], Q[0][m_]
                Q[j][m_] = a.slerp(b_ if a.dot(b_) >= 0 else -b_, w)
            H[j] = H[j].lerp(H[0], w)
    assert hip0.z > 0.7, 'thiếu chiều cao hông'
    scale = hip0.z / STAND[C['g']]
    act = bpy.data.actions.new(clip); act.use_fake_user = True; arm.animation_data.action = act
    prev = {}
    for i in range(n):
        world = {}
        for b in bones:
            pr = world[b.parent.name] if b.parent else Quaternion(); rl = (rest[b.parent.name].inverted() @ rest[b.name]).to_quaternion() if b.parent else rest[b.name].to_quaternion()
            base = pr @ rl; q = Q[i].get(b.name); basis = base.inverted() @ q if q else Quaternion(); world[b.name] = q or base
            pb = arm.pose.bones[b.name]
            if q:
                if b.name in prev and basis.dot(prev[b.name]) < 0:
                    basis = -basis
                prev[b.name] = basis.copy(); pb.rotation_quaternion = basis; pb.keyframe_insert('rotation_quaternion', frame=i * st)
            if b.name == 'Bip01 Pelvis':
                par = rest[b.parent.name] if b.parent else Matrix()
                loc = Vector((H[i].x, H[i].y, H[i].z)) * scale
                # vị trí cha là gốc xương ở tư thế nghỉ nhưng đã xoay theo khung hình
                P = Matrix.LocRotScale(par.to_translation(), world[b.parent.name] if b.parent else Quaternion(), None)
                pb.location = (P @ (par.inverted() @ rest[b.name])).inverted() @ loc
                pb.keyframe_insert('location', frame=i * st)
    info[clip].update(frames=n, st=st)
arm.animation_data.action = None
for b in arm.pose.bones:
    b.matrix_basis = Matrix()

# ---- Hạ chân về mặt đất cho mỗi clip đứng: đo điểm thấp nhất của lưới ở giữa clip.
dep = bpy.context.evaluated_depsgraph_get()


def lowest():
    dep.update(); ev = lods[0][1].evaluated_get(dep); me = ev.to_mesh(); z = min((ev.matrix_world @ v.co).z for v in me.vertices); ev.to_mesh_clear(); return z


for clip, *_ in CLIPS:
    act = bpy.data.actions[clip]; arm.animation_data.action = act
    if hasattr(act, 'slots') and act.slots:
        arm.animation_data.action_slot = act.slots[0]
    n, st = info[clip]['frames'], info[clip]['st']; lows = []
    for i in range(0, n, max(1, n // 12)):
        bpy.context.scene.frame_set(i * st); lows.append(lowest())
    drop = min(lows) if clip == 'Run' else float(np.median(lows))
    info[clip]['ground_fix_m'] = round(-drop, 3)
    pel = arm.pose.bones['Bip01 Pelvis']; pr = rest['Bip01 Pelvis'].to_quaternion()
    fcs = act.fcurves if hasattr(act, 'fcurves') else [fc for l in act.layers for st in l.strips for cb in st.channelbags for fc in cb.fcurves]
    loc = {fc.array_index: fc for fc in fcs if fc.data_path == 'pose.bones["Bip01 Pelvis"].location'}
    for k in range(len(loc[0].keyframe_points)):
        par = arm.data.bones['Bip01 Pelvis'].parent
        bpy.context.scene.frame_set(int(loc[0].keyframe_points[k].co.x))
        base = (arm.pose.bones[par.name].matrix @ (rest[par.name].inverted() @ rest['Bip01 Pelvis'])).to_quaternion() if par else pr
        d = base.inverted() @ Vector((0, 0, -drop))
        for a in range(3):
            loc[a].keyframe_points[k].co.y += d[a]
act = bpy.data.actions['Sit']; arm.animation_data.action = act; arm.animation_data.action_slot = act.slots[0]; bpy.context.scene.frame_set(0)
h_ = (arm.matrix_world @ arm.pose.bones['Bip01 Pelvis'].matrix).to_translation(); SEAT = (h_.x, h_.z, -h_.y)
arm.animation_data.action = None
for b in arm.pose.bones:
    b.matrix_basis = Matrix()
# Tư thế nghỉ: hạ lưới cho chân chạm đất.
raw = os.path.join(tmp, 'raw.glb')
bpy.ops.export_scene.gltf(filepath=raw, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS', export_image_format='WEBP', export_image_quality=82, export_tangents=False,
                          export_morph=False, export_skins=True, export_all_influences=False, export_force_sampling=True, export_optimize_animation_size=True, export_yup=True, export_apply=False)
# Bỏ khung hình thừa: gltf-transform (MIT), chạy qua npx, không phải phụ thuộc của dự án.
os.makedirs(OUT, exist_ok=True); dst = os.path.join(OUT, f'{cid}.glb')
for a, b, *cmd in ((raw, raw + '1.glb', 'resample', '--tolerance', '0.0008'), (raw + '1.glb', dst, 'prune')):
    subprocess.run(['npx', '--yes', '@gltf-transform/cli@4', cmd[0], a, b, *cmd[1:]], check=True, stdout=subprocess.DEVNULL)

js = open(dst, 'rb').read(); ln = int.from_bytes(js[12:16], 'little'); G = json.loads(js[20:20 + ln])
module = dict(id=cid, name=C['name'], version='0.1.1', owner='a01-character', category='characters', unit='m', size_m=None, allow_offset=True, glb=f'{cid}.glb', interactive_nodes=[],
              license='MIT', source=f'Microsoft Rocketbox {C["avatar"]}, https://github.com/microsoft/Microsoft-Rocketbox, commit {COMMIT}. Thông báo giấy phép: LICENSE.txt',
              lods={n: dict(node=n, triangles=tris(o)) for n, o in lods}, head_bone='Bip01 Head',
              clips={k: dict(seconds=v['seconds'], loop=bool(next(c[2] for c in CLIPS if c[0] == k)), **({'speed_mps': v['speed']} if 'speed' in v else {})) for k, v in info.items()})
lo, hi = [1e9] * 3, [-1e9] * 3
for o in [lods[0][1]]:
    for v in o.data.vertices:
        p = o.matrix_world @ v.co; q = (p.x, p.z, -p.y)
        for i in range(3):
            lo[i], hi[i] = min(lo[i], q[i]), max(hi[i], q[i])
module['size_m'] = [round(hi[i] - lo[i], 3) for i in range(3)]; module['height_m'] = round(hi[1], 3)
module['seat_hip_m'] = [round(v, 3) for v in SEAT]  # hông khi ngồi so với gốc nhân vật (trục glTF)
json.dump(module, open(os.path.join(OUT, 'module.json'), 'w'), ensure_ascii=False, indent=2)
print('XONG', dst, os.path.getsize(dst), module['size_m'], lo, [a['name'] for a in G['animations']])
