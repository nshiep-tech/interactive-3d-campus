"""Dựng nhân vật nu-2 (nữ sinh viên đại học, đồng phục blazer xám) thành GLB cho campus.

Nền: anime.glb của AI 3D Character Studio (lưới VRoid CC0 + động tác Rocketbox MIT): đầu, mặt, biểu cảm,
bàn tay, chân, bộ xương, động tác. Dựng mới ở đây: tóc, blazer, áo trong, nơ, váy xếp ly, tất, ba lô, phù hiệu.

Chuẩn bị: pip install numpy scipy pillow meshoptimizer
Chạy:     python3 build.py <đường dẫn anime.glb>     -> ghi nu-2.glb và module.json cạnh file này.
"""
import io, json, math, os, struct, sys
import numpy as np
import meshoptimizer
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Ro

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1]
HEIGHT = 1.62
rng = np.random.default_rng(7)

# ================================================================= đọc GLB nguồn
CT = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32, 5122: np.int16, 5120: np.int8}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
_b = open(SRC, 'rb').read()
_n = struct.unpack('<I', _b[12:16])[0]
SJ = json.loads(_b[20:20 + _n])
SB = _b[28 + _n:]


def acc(i):
    a = SJ['accessors'][i]; k = NC[a['type']]; t = CT[a['componentType']]; n = a['count']
    r = np.zeros((n, k), t)
    if 'bufferView' in a:
        v = SJ['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        size = k * np.dtype(t).itemsize; st = v.get('byteStride') or size
        raw = np.frombuffer(SB, np.uint8, (n - 1) * st + size, o)
        r = np.stack([raw[i * st:i * st + size] for i in range(n)]).view(t).reshape(n, k).copy()
    if 'sparse' in a:
        sp = a['sparse']; vi = SJ['bufferViews'][sp['indices']['bufferView']]; vv = SJ['bufferViews'][sp['values']['bufferView']]; c = sp['count']
        I = np.frombuffer(SB, CT[sp['indices']['componentType']], c, vi.get('byteOffset', 0))
        r[I] = np.frombuffer(SB, t, c * k, vv.get('byteOffset', 0)).reshape(c, k)
    if a.get('normalized'):
        r = r.astype(np.float32) / np.iinfo(t).max
    return r


def src_image(name):
    im = next(i for i in SJ['images'] if i['name'] == name)
    v = SJ['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0)
    return Image.open(io.BytesIO(SB[o:o + v['byteLength']])).convert('RGBA')


N = SJ['nodes']
joints = SJ['skins'][0]['joints']
assert joints == list(range(len(joints)))
par = {c: i for i, n in enumerate(N) for c in n.get('children', []) if i < len(joints)}
names = [N[i]['name'] for i in joints]
J = {n: i for i, n in enumerate(names)}
local = np.array([N[i].get('translation', [0, 0, 0]) for i in joints], float)
world = local.copy()
for i in joints:
    if i in par:
        world[i] = world[par[i]] + local[i]


def jp(n):
    return world[J['Bip01 ' + n]]


def source_part(name):
    nd = next(n for n in N if n.get('name') == name and 'mesh' in n)
    me = SJ['meshes'][nd['mesh']]; p = me['primitives'][0]; a = p['attributes']
    tn = me.get('extras', {}).get('targetNames', [])
    W = acc(a['WEIGHTS_0']).astype(float)
    return dict(P=acc(a['POSITION']).astype(float), N=acc(a['NORMAL']).astype(float)[:, :3], T=acc(a['TEXCOORD_0']).astype(float),
                J=acc(a['JOINTS_0']).astype(int), W=W / W.sum(1, keepdims=True), I=acc(p['indices'])[:, 0].astype(int),
                M={t: acc(p['targets'][k]['POSITION']).astype(float) for k, t in enumerate(tn)})


S = {n: source_part(n) for n in ('face_face', 'eyewhite_eyewhite', 'mouth_mouth', 'iris_iris', 'eyehi_eyehi', 'eyeline_eyeline',
                                 'lash_lash', 'brow_brow', 'body_body', 'tops_tops', 'shoes_shoes', 'hair_long_hairback')}

# ================================================================= ảnh bề mặt: một atlas 2048
AT = 2048
atlas = Image.new('RGBA', (AT, AT), (0, 0, 0, 0))
RECT = {}


def place(name, im, x, y, w, h, bleed=True):
    im = im.convert('RGBA').resize((w, h), Image.LANCZOS)
    if bleed:  # tô màu gốc cho vùng trong suốt để mép không bị viền đen khi thu nhỏ
        a = np.array(im); solid = a[..., 3] > 40
        if solid.any() and not solid.all():
            from scipy.ndimage import distance_transform_edt
            idx = distance_transform_edt(~solid, return_distances=False, return_indices=True)
            a[..., :3] = a[..., :3][tuple(idx)]
            im = Image.fromarray(a)
    atlas.paste(im, (x, y)); RECT[name] = (x, y, w, h)


def tint(im, rgb, gain=1.0, base=None):
    """Đổi độ sáng của ảnh thành màu rgb, giữ kênh alpha."""
    a = np.array(im).astype(float); L = a[..., :3] @ [0.3, 0.59, 0.11]
    m = a[..., 3] > 100
    L = L / max(1.0, np.percentile(L[m] if m.any() else L, 85 if base is None else base))
    o = a.copy(); o[..., :3] = np.clip(L[..., None] * np.array(rgb) * gain, 0, 255)
    return Image.fromarray(o.astype(np.uint8))


# mống mắt đỏ nâu, con ngươi sẫm, viền tối, ánh sáng ở nửa dưới
iris = np.array(src_image('iris')).astype(float)
h_, w_ = iris.shape[:2]
m = iris[..., 3] > 100
yy, xx = np.mgrid[0:h_, 0:w_]
for sel in (m & (xx < w_ / 2), m & (xx >= w_ / 2)):
    ys, xs = np.nonzero(sel)
    cx, cy, rx, ry = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2, (xs.max() - xs.min()) / 2, (ys.max() - ys.min()) / 2
    u, v = (xx - cx) / rx, (yy - cy) / ry
    r = np.hypot(u, v)
    t = np.clip((v + 0.55) / 1.4, 0, 1)[..., None]
    col = np.array([62, 12, 20]) * (1 - t) + np.array([214, 62, 58]) * t
    col = np.where((v > 0.45)[..., None] & (r < 0.78)[..., None], col + np.array([30, 40, 30]), col)
    col = np.where((np.hypot(u / 0.34, (v + 0.08) / 0.40) < 1)[..., None], np.array([30, 4, 10]), col)
    col = np.where((r > 0.84)[..., None], np.array([48, 10, 18]), col)
    iris[..., :3] = np.where(sel[..., None], np.clip(col, 0, 255), iris[..., :3])
place('face', src_image('face'), 0, 0, 1024, 1024, False)
def skin_below_hem(im):  # ảnh nền tô quần bảo hộ quá thấp so với váy mới: trả lại màu da
    a = np.array(im); P = S['body_body']['P']; T = S['body_body']['T']; t = S['body_body']['I'].reshape(-1, 3)
    mask = Image.new('L', im.size, 0); d = ImageDraw.Draw(mask)
    for tri in t[(P[t][..., 1] < 0.735).all(1) & (P[t][..., 1] > 0.45).all(1) & (np.abs(P[t][..., 0]) < 0.25).all(1)]:
        d.polygon([tuple(q) for q in T[tri] * im.size], fill=255, outline=255)
    low = t[(P[t][..., 1] < 0.62).all(1) & (P[t][..., 1] > 0.53).all(1)]
    uv = (T[low].reshape(-1, 2) * (np.array(im.size) - 1)).astype(int)
    skin = np.median(a[uv[:, 1], uv[:, 0], :3], 0)
    m = np.array(mask.filter(ImageFilter.MaxFilter(7))) > 0
    dark = np.abs(a[..., :3].astype(int) - skin).sum(-1) > 45
    a[m & dark, :3] = skin
    return Image.fromarray(a)
place('body', skin_below_hem(src_image('body')), 1024, 0, 1024, 1024, False)
place('iris', Image.fromarray(iris.astype(np.uint8)), 0, 1024, 512, 256)
place('eyeline', tint(src_image('eyeline'), (44, 26, 36)), 512, 1024, 512, 128)
place('lash', tint(src_image('lash'), (40, 24, 36)), 512, 1152, 512, 128)
place('brow', tint(src_image('brow'), (46, 44, 66)), 512, 1280, 512, 128)
place('eyewhite', src_image('eyewhite'), 0, 1280, 256, 128, False)
place('eyehi', src_image('eyehi'), 256, 1280, 256, 128)
place('mouth', src_image('mouth'), 0, 1408, 256, 256, False)
place('shoes', tint(src_image('shoes'), (38, 34, 40), base=92), 256, 1408, 256, 256, False)

# tóc: sợi dọc đen ánh xanh, vòng sáng ở đỉnh đầu; hàng ảnh ứng với độ cao 1.66 (trên) tới 1.28 (dưới)
HY0, HY1 = 1.66, 1.28
hw, hh = 512, 512
col = np.zeros((hh, hw, 3))
ys = HY0 - (HY0 - HY1) * (np.arange(hh) / (hh - 1))
base = np.array([np.interp(y, [1.28, 1.36, 1.47, 1.56, 1.66], [46, 30, 25, 33, 30]) for y in ys])
baseb = np.array([np.interp(y, [1.28, 1.36, 1.47, 1.56, 1.66], [78, 50, 41, 56, 50]) for y in ys])
col[..., 0] = base[:, None] * 0.82; col[..., 1] = base[:, None] * 0.93; col[..., 2] = baseb[:, None]
streak = np.zeros(hw)
for _ in range(90):
    c, wd = rng.uniform(0, hw), rng.uniform(1.0, 4.5)
    streak += rng.uniform(-9, 13) * np.exp(-((np.arange(hw) - c) / wd) ** 2)
col += streak[None, :, None] * np.array([0.7, 0.85, 1.15])
ring = np.zeros((hh, hw))
for x in range(hw):
    yc = 1.578 + 0.006 * math.sin(x * 0.11) + rng.uniform(-0.004, 0.004)
    ring[:, x] = np.exp(-((ys - yc) / rng.uniform(0.006, 0.012)) ** 2) * rng.uniform(0.25, 1.0)
col += ring[..., None] * np.array([44, 58, 96])
place('hair', Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)), 0, 1664, 512, 384, False)

# váy: xanh navy, hai sọc trắng và xanh sáng sát gấu
sk = Image.new('RGB', (1024, 256), (33, 58, 108))
d = ImageDraw.Draw(sk)
for y0, y1, c in ((188, 201, (232, 236, 244)), (209, 217, (62, 138, 210)), (224, 229, (232, 236, 244))):
    d.rectangle([0, y0, 1023, y1], fill=c)
for k in range(96):  # nếp gấp đậm nhạt xen kẽ
    a = np.array(sk).astype(float)
    x0, x1 = int(k * 1024 / 96), int((k + 1) * 1024 / 96)
    a[:, x0:x1] *= (1.10, 1.0, 0.72, 0.92)[k % 4]
    sk = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
place('skirt', sk, 1024, 1024, 1024, 256, False)

# vải blazer xám, thêm nhiễu rất nhẹ
g = 1 + rng.normal(0, 0.018, (256, 256))
gray = np.clip(np.array([150, 153, 166]) * g[..., None], 0, 255).astype(np.uint8)
place('blazer', Image.fromarray(gray), 1024, 1280, 256, 256, False)
SW = {'white': (244, 246, 252), 'shade': (214, 219, 236), 'gold': (206, 164, 74), 'goldhi': (245, 218, 140), 'piping': (30, 34, 58),
      'blue': (28, 126, 196), 'bluedk': (18, 90, 150), 'sock': (34, 37, 54), 'bag': (40, 42, 56), 'baghi': (62, 66, 86), 'blush': (240, 128, 128), 'lapel': (172, 175, 190)}
for k, (name, c) in enumerate(SW.items()):
    place(name, Image.new('RGB', (64, 64), c), 1280 + (k % 8) * 64, 1280 + (k // 8) * 64, 64, 64, False)
crest = Image.new('RGBA', (256, 256), (0, 0, 0, 0))
d = ImageDraw.Draw(crest)
shield = [(28, 24), (128, 8), (228, 24), (220, 150), (128, 248), (36, 150)]
d.polygon(shield, fill=(196, 158, 76, 255))
d.polygon([(128 + (x - 128) * 0.84, 124 + (y - 124) * 0.86) for x, y in shield], fill=(28, 34, 62, 255))
d.polygon([(128, 52), (146, 98), (196, 98), (156, 128), (172, 178), (128, 148), (84, 178), (100, 128), (60, 98), (110, 98)], fill=(214, 178, 96, 255))
d.arc([62, 60, 194, 200], 25, 155, fill=(214, 178, 96, 255), width=12)
place('crest', crest, 1792, 1408, 256, 256, False)


def uvr(name, u, v):
    x, y, w, h = RECT[name]
    return np.stack([(x + 1 + np.clip(u, 0, 1) * (w - 2)) / AT, (y + 1 + np.clip(v, 0, 1) * (h - 2)) / AT], -1)


def remap(part, name):
    T = part['T']
    T = np.where((T < -1e-3) | (T > 1.001), T % 1.0, T)
    return uvr(name, T[:, 0], T[:, 1])


# ================================================================= tiện ích lưới
def mesh(P, T, I, JW, name='', morph=None, face=False):
    return dict(P=np.asarray(P, float), T=np.asarray(T, float), I=np.asarray(I, int).ravel(), J=JW[0], W=JW[1], name=name, M=morph or {}, face=face, N=None)


def normals(P, I):
    """Pháp tuyến trơn, gộp các đỉnh trùng vị trí."""
    key, inv = np.unique(np.round(P, 5), axis=0, return_inverse=True)
    inv = inv.ravel(); t = I.reshape(-1, 3)
    fn = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]])
    acc_ = np.zeros((len(key), 3))
    for k in range(3):
        np.add.at(acc_, inv[t[:, k]], fn)
    n = acc_[inv]
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def rigid(n, joint):
    Jn = np.zeros((n, 4), int); W = np.zeros((n, 4)); Jn[:, 0] = J['Bip01 ' + joint]; W[:, 0] = 1
    return Jn, W


def dense(Jn, W):
    D = np.zeros((len(Jn), len(joints)))
    for k in range(4):
        np.add.at(D, (np.arange(len(Jn)), Jn[:, k]), W[:, k])
    return D


def sparse4(D):
    o = np.argsort(-D, 1)[:, :4]
    W = np.take_along_axis(D, o, 1)
    return o, W / W.sum(1, keepdims=True)


def keep_tris(part, sel):
    t = part['I'].reshape(-1, 3)[sel]
    used, inv = np.unique(t, return_inverse=True)
    out = {k: (part[k][used] if k in ('P', 'N', 'T', 'J', 'W') else part[k]) for k in part}
    out['I'] = inv.ravel(); out['M'] = {k: v[used] for k, v in part['M'].items()}
    return out


class Donor:
    """Lấy trọng số xương của đỉnh gần nhất trên lưới nguồn."""

    def __init__(self, parts, pick):
        P = np.concatenate([p['P'] for p in parts]); D = np.concatenate([dense(p['J'], p['W']) for p in parts])
        m = pick(P); self.P, self.D = P[m], D[m]; self.tree = cKDTree(self.P)

    def dense(self, Q, k=6):
        d, i = self.tree.query(Q, k)
        w = 1 / (d + 0.004) ** 2
        return (self.D[i] * w[..., None]).sum(1) / w.sum(1)[:, None]

    def __call__(self, Q):
        return sparse4(self.dense(Q))


ARMBONES = [i for i, n in enumerate(names) if any(k in n for k in ('UpperArm', 'Forearm', 'Hand', 'Finger'))]
body, tops = S['body_body'], S['tops_tops']


def arm_mask(p):
    return dense(p['J'], p['W'])[:, ARMBONES].sum(1) > 0.5


torso_donor = Donor([tops, body], lambda P: (np.abs(P[:, 0]) < 0.125) & (P[:, 1] > 0.85) & (P[:, 1] < 1.40))
arm_donor = Donor([body, tops], lambda P: (np.abs(P[:, 0]) > 0.07) & (P[:, 1] > 1.18) & (P[:, 1] < 1.40))


# ---------- bán kính thân người theo tia ngang
def tri_soup(parts, pick):
    out = []
    for p in parts:
        t = p['P'][p['I'].reshape(-1, 3)]
        out.append(t[pick(t)])
    return np.concatenate(out)


def raycast(tris, o, dirs):
    """Khoảng cách xa nhất từ o theo từng hướng tới lưới."""
    v0, v1, v2 = tris[:, 0], tris[:, 1], tris[:, 2]
    e1, e2 = v1 - v0, v2 - v0
    s = o - v0; q = np.cross(s, e1)
    out = np.zeros(len(dirs))
    for k, d in enumerate(dirs):
        p = np.cross(d, e2); det = (e1 * p).sum(1)
        ok = np.abs(det) > 1e-10
        inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
        u = (s * p).sum(1) * inv; v = (q @ d) * inv; t = (e2 * q).sum(1) * inv
        hit = ok & (u >= -1e-4) & (v >= -1e-4) & (u + v <= 1.0002) & (t > 0)
        out[k] = t[hit].max() if hit.any() else 0
    return out


ZC = 0.008  # trục dọc của thân


def theta_dir(th):
    return np.stack([np.sin(th), np.zeros_like(th), np.cos(th)], -1)  # th = 0 là phía trước


TS = tri_soup([tops, body], lambda t: (np.abs(t[..., 0]) < 0.128).all(1) & (t[..., 1] > 0.80).all(1) & (t[..., 1] < 1.40).all(1))
ys_t = np.linspace(0.90, 1.30, 17)
th_t = np.linspace(0, 2 * math.pi, 48, endpoint=False)
R = np.array([raycast(TS, np.array([0, y, ZC]), theta_dir(th_t)) for y in ys_t])
for i in range(len(ys_t)):  # vá tia trượt rồi làm trơn
    bad = R[i] < 0.03
    if bad.any():
        R[i, bad] = np.interp(th_t[bad], th_t[~bad], R[i, ~bad], period=2 * math.pi)
from scipy.ndimage import gaussian_filter1d, maximum_filter1d
R = gaussian_filter1d(maximum_filter1d(R, 3, 1, mode='wrap'), 1.0, 1, mode='wrap')
R = gaussian_filter1d(R, 0.8, 0, mode='nearest')


def radius(y, th):
    th = np.mod(th, 2 * math.pi)
    col_ = np.array([np.interp(y, ys_t, R[:, k]) for k in range(len(th_t))])
    return np.interp(th, th_t, col_, period=2 * math.pi)


def smooth01(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------- váy
SK_TOP, SK_HEM = 1.0, 0.685
PLEATS = 24
LEGS = tri_soup([body], lambda t: (np.abs(t[..., 0]) < 0.19).all(1) & (t[..., 1] > 0.62).all(1) & (t[..., 1] < 1.02).all(1))


def skirt_env(y):
    """(nửa rộng, nửa sâu) của váy theo độ cao."""
    a = np.interp(y, [SK_HEM, 0.80, 0.88, 0.94, SK_TOP], [0.205, 0.186, 0.168, 0.137, 0.112])
    b = np.interp(y, [SK_HEM, 0.80, 0.88, 0.94, SK_TOP], [0.170, 0.152, 0.140, 0.112, 0.092])
    return a, b


def skirt_r(y, th):
    a, b = skirt_env(y)
    r = 1 / np.sqrt((np.sin(th) / a) ** 2 + (np.cos(th) / b) ** 2)
    body_r = raycast(LEGS, np.array([0, y, ZC]), theta_dir(np.atleast_1d(th))) if y > 0.84 else 0
    return np.maximum(r, np.asarray(body_r) + 0.010)


def grid_tris(nr, nc, closed=False, flip=False):
    I = []
    for i in range(nr - 1):
        for j in range(nc if closed else nc - 1):
            a, b = i * nc + j, i * nc + (j + 1) % nc
            c, d = a + nc, b + nc
            I += [(a, c, b), (b, c, d)] if not flip else [(a, b, c), (b, d, c)]
    return np.array(I)


PARTS = []


def skirt_weights(P):
    n = len(P); x, y, z = P.T
    leg = smooth01(0.955, 0.83, y); Lf = smooth01(-0.07, 0.07, x)
    th = np.arctan2(np.abs(x), z) / math.pi
    f = np.clip(1 - th * 2, 0, 1); b = np.clip(th * 2 - 1, 0, 1); sd = 1 - f - b
    lo = smooth01(0.80, 0.69, y)
    leg = leg * (0.55 * f + 0.50 * sd + 0.42 * b)  # váy chỉ theo đùi một phần để gấu không bị hất lên khi bước
    D = np.zeros((n, len(joints))); D[:, J['Bip01 Pelvis']] = 1 - leg
    for s, k in (('L', Lf), ('R', 1 - Lf)):
        for nm, q in (('Front', f), ('Side', sd), ('Back', b)):
            D[:, J[f'J_Sec_{s}_Skirt{nm}']] += leg * k * q * (1 - lo)
            D[:, J[f'J_Sec_{s}_Skirt{nm}_end']] += leg * k * q * lo
    return sparse4(D)


def build_skirt():
    nc = PLEATS * 4; ys_ = [SK_TOP, 0.975, 0.945, 0.91, 0.87, 0.83, 0.79, 0.75, 0.716, SK_HEM]
    th = np.arange(nc) / nc * 2 * math.pi
    P, T = [], []
    for y in ys_:
        k = smooth01(SK_TOP, 0.90, y) * 0.5 + 0.5 * smooth01(0.92, SK_HEM, y)
        pl = np.tile([1.055, 1.035, 0.955, 0.985], PLEATS)
        r = skirt_r(y, th) * (1 + (pl - 1) * k * 1.25)
        p = theta_dir(th) * r[:, None] + [0, y, ZC]
        P.append(np.vstack([p, p[:1]]))  # lặp cột đầu để khâu UV
        T.append(uvr('skirt', np.arange(nc + 1) / nc, np.full(nc + 1, (SK_TOP - y) / (SK_TOP - SK_HEM))))
    P = np.concatenate(P); T = np.concatenate(T)
    I = grid_tris(len(ys_), nc + 1)
    PARTS.append(mesh(P, T, I, skirt_weights(P), 'skirt'))


# ---------- blazer
BZ_HEM, BZ_TOP, V_BOT, V_TOP = 0.900, 1.300, 1.105, 1.345


def blazer_r(y, th):
    r = radius(np.clip(y, 0.93, 1.29), th) + np.interp(y, [BZ_HEM, 1.03, 1.12, 1.30], [0.013, 0.010, 0.011, 0.010])
    if y < 1.04:  # vạt áo phủ ra ngoài váy
        sr = skirt_r(max(y, SK_HEM), np.atleast_1d(th))
        r = np.maximum(r, sr * 1.075 + 0.006 if y < 0.995 else sr + 0.006)
    return r


def vgap(y):
    """Nửa bề rộng cổ chữ V của blazer."""
    return float(np.interp(y, [V_BOT, 1.19, 1.27, 1.31, V_TOP], [0.0, 0.030, 0.047, 0.047, 0.036]))


# vai: hai vòng trên cùng đặt tay, vì tia ngang không đi theo độ dốc của vai
TOP_RINGS = [(1.318, 0.098, 0.062, -0.006), (1.338, 0.068, 0.050, -0.012), (1.352, 0.040, 0.040, -0.014)]


def ring_point(y, th):
    """Điểm trên bề mặt blazer tại độ cao y, góc th."""
    th = np.atleast_1d(th)
    if y <= BZ_TOP:
        return theta_dir(th) * np.asarray(blazer_r(y, th))[:, None] + [0, y, ZC]
    keys = [(BZ_TOP, None)] + [(r[0], r) for r in TOP_RINGS]
    rb = blazer_r(BZ_TOP, th); base_ = theta_dir(th) * rb[:, None] + [0, 0, ZC]
    prof = [base_]
    for yy_, a, b, z in TOP_RINGS:
        r = 1 / np.sqrt((np.sin(th) / a) ** 2 + (np.cos(th) / b) ** 2)
        prof.append(theta_dir(th) * r[:, None] + [0, 0, z + 0.006])
    hs = [k[0] for k in keys]; prof = np.array(prof)
    out = np.stack([[np.interp(y, hs, prof[:, i, c]) for c in (0, 2)] for i in range(len(th))])
    return np.stack([out[:, 0], np.full(len(th), y), out[:, 1]], -1)


def front_angle(y, x):
    """Góc th mà bề mặt blazer ở độ cao y có hoành độ x (phía trước)."""
    th = np.linspace(0, 1.35, 55)
    p = ring_point(y, th)
    return float(np.interp(abs(x), np.maximum.accumulate(p[:, 0]), th)) * (1 if x >= 0 else -1)


def front_point(y, x, lift=0.0):
    th = front_angle(y, x)
    p = ring_point(y, th)[0]
    return p + theta_dir(np.array([th]))[0] * lift


def add_loft(rows, tex, weights, name, v=None, flip=False, closed=False):
    nr, nc = len(rows), len(rows[0])
    P = np.concatenate(rows)
    u = np.tile(np.linspace(0, 1, nc), nr); vv = np.repeat(np.linspace(0, 1, nr), nc)
    I = grid_tris(nr, nc, closed, flip)
    PARTS.append(mesh(P, uvr(tex, u, vv), I, weights(P), name))


def build_blazer():
    heights = [BZ_HEM, 0.925, 0.95, 0.975, 1.0, 1.035, 1.07, V_BOT, 1.14, 1.17, 1.20, 1.23, 1.255, 1.28, 1.30, 1.318, 1.338, 1.352]
    rows = []
    for y in heights:
        gap = vgap(min(y, V_TOP))
        g = abs(front_angle(y, gap)) if gap > 0 else 0.0
        th = np.linspace(g, 2 * math.pi - g, 41)
        rows.append(ring_point(y, th))
    add_loft(rows, 'blazer', torso_donor, 'blazer')
    for y0, y1 in ((BZ_HEM, BZ_HEM + 0.008),):  # viền gấu
        g = 0.0
        th = np.linspace(g, 2 * math.pi - g, 49)
        add_loft([ring_point(y, th) + theta_dir(th) * 0.0022 for y in (y0, y1)], 'piping', torso_donor, 'piping')
    # đường khép vạt trước, chạy từ nút xuống gấu
    ys_ = np.linspace(BZ_HEM, V_BOT, 8)
    add_loft([np.array([front_point(y, x, 0.0025) for x in (-0.0035, 0.0035)]) for y in ys_], 'piping', torso_donor, 'piping', flip=True)
    # ve áo và viền tối
    ly = np.array([V_BOT, 1.14, 1.175, 1.21, 1.245, 1.262, 1.268, 1.295, 1.32, 1.342])
    lw = np.array([0.004, 0.018, 0.028, 0.037, 0.042, 0.043, 0.026, 0.038, 0.030, 0.012])  # khấc ve ở 1.268
    for s in (1, -1):
        inner = [front_point(y, s * vgap(y), 0.004) for y in ly]
        outer = [front_point(y, s * (vgap(y) + w), 0.0075) for y, w in zip(ly, lw)]
        mid = [front_point(y, s * (vgap(y) + w * 0.5), 0.0085) for y, w in zip(ly, lw)]
        add_loft([np.array([a, b, c]) for a, b, c in zip(inner, mid, outer)], 'lapel', torso_donor, 'lapel', flip=s > 0)
        edge = [front_point(y, s * (vgap(y) + w + 0.0065), 0.0082) for y, w in zip(ly, lw)]
        add_loft([np.array([a, b]) for a, b in zip(outer, edge)], 'piping', torso_donor, 'piping', flip=s > 0)
    # nắp túi
    for s in (1, -1):
        rows = [np.array([front_point(y - 0.010 * abs(t), s * (0.045 + 0.062 * t), 0.006) for t in np.linspace(0, 1, 6)]) for y in (0.992, 0.966)]
        add_loft(rows, 'lapel', torso_donor, 'pocket', flip=s > 0)
        add_loft([np.array([front_point(y - 0.010 * abs(t), s * (0.045 + 0.062 * t), 0.0075) for t in np.linspace(0, 1, 6)]) for y in (0.968, 0.962)], 'piping', torso_donor, 'piping', flip=s > 0)
    for y in (1.088, 1.032):
        disc(front_point(y, 0.016, 0.006), theta_dir(np.array([front_angle(y, 0.016)]))[0], 0.0095, 'gold', torso_donor)
    # phù hiệu trên ngực trái của nhân vật
    cx, cy, w, h = 0.060, 1.172, 0.034, 0.040
    g = [np.array([front_point(cy + h * (0.5 - v), cx + w * (u - 0.5), 0.0100) for u in np.linspace(0, 1, 5)]) for v in np.linspace(0, 1, 5)]
    add_loft(g, 'crest', torso_donor, 'crest')


def disc(c, n, r, tex, weights, seg=10, thick=0.004):
    n = n / np.linalg.norm(n); a = np.cross(n, [0, 1, 0]); a /= np.linalg.norm(a); b = np.cross(a, n)
    ang = np.arange(seg) / seg * 2 * math.pi
    ring_ = c + r * (np.cos(ang)[:, None] * a + np.sin(ang)[:, None] * b)
    P = np.vstack([ring_, c + n * thick])
    I = [(i, (i + 1) % seg, seg) for i in range(seg)]
    w = weights(np.tile(c, (len(P), 1)))
    PARTS.append(mesh(P, uvr(tex, np.full(len(P), .5), np.full(len(P), .5)), I, w, 'button'))


# ---------- tay áo
def build_sleeves():
    for s, side in ((1, 'L'), (-1, 'R')):
        sh, el, wr = jp(f'{side} UpperArm'), jp(f'{side} Forearm'), jp(f'{side} Hand')
        xs = [0.078, 0.095, 0.115, 0.14, 0.175, 0.22, 0.27, 0.30, 0.318, 0.33, 0.345, 0.37, 0.41, 0.455, 0.49, 0.515]
        rr = [0.040, 0.0455, 0.047, 0.043, 0.0375, 0.0350, 0.0335, 0.0342, 0.0318, 0.0342, 0.0318, 0.0322, 0.0300, 0.0275, 0.0265, 0.0268]
        nc = 17; ang = np.arange(nc) / (nc - 1) * 2 * math.pi
        rows = []
        arm = tri_soup([body], lambda t: (s * t[..., 0] > 0.14).all(1) & (s * t[..., 0] < 0.56).all(1))

        def center(x):
            return np.array([s * x, np.interp(x, [0.0, abs(sh[0]), abs(el[0]), abs(wr[0])], [sh[1] - .006, sh[1] - .006, el[1], wr[1]]), np.interp(x, [abs(sh[0]), abs(el[0]), abs(wr[0])], [sh[2], el[2], wr[2]])])
        for x, r in zip(xs, rr):
            c = center(x)
            dirs = np.stack([np.zeros(nc), np.cos(ang), np.sin(ang)], -1)
            br = raycast(arm, c, dirs) if x > 0.15 else np.zeros(nc)
            rad = np.maximum(r, br + 0.006)
            rows.append(c + dirs * rad[:, None])
        add_loft(rows, 'blazer', arm_donor, 'sleeve', flip=s > 0)

        def band(x0, x1, tex, grow):
            out = []
            for x in (x0, x1):
                c = center(x); r = np.interp(x, xs, rr) + grow
                out.append(c + np.stack([np.zeros(nc), np.cos(ang), np.sin(ang)], -1) * r)
            add_loft(out, tex, arm_donor, 'cuff', flip=s > 0)
        band(0.490, 0.498, 'piping', 0.0022)
        band(0.512, 0.521, 'piping', 0.0016)
        band(0.515, 0.535, 'white', -0.0035)  # tay sơ mi ló ra
        for x in (0.470, 0.452):
            c = center(x); n = np.array([0, 0.45, -0.9]); n /= np.linalg.norm(n)
            disc(c + n * (np.interp(x, xs, rr) + 0.001), n, 0.0058, 'gold', arm_donor, 8, 0.0025)


# ---------- áo trong, cổ, nơ
def build_shirt():
    heights = [1.085, 1.11, 1.14, 1.17, 1.20, 1.23, 1.255, 1.28, 1.30, 1.318, 1.338, 1.352]
    rows = []
    for y in heights:
        g = abs(front_angle(y, max(vgap(y), 0.012) + 0.016))
        th = np.linspace(-g, g, 9)
        p = ring_point(y, th) - theta_dir(th) * 0.0035
        rows.append(p)
    add_loft(rows, 'white', torso_donor, 'shirt')
    # hàng nút áo trong
    for y in (1.215, 1.165):
        disc(front_point(y, 0.0, -0.001), np.array([0, 0, 1.0]), 0.0042, 'shade', torso_donor, 8, 0.0015)
    # cổ đứng
    neck = tri_soup([body, tops], lambda t: (np.abs(t[..., 0]) < 0.07).all(1) & (t[..., 1] > 1.32).all(1) & (t[..., 1] < 1.42).all(1))
    th = np.linspace(0.28, 2 * math.pi - 0.28, 21)
    rows = []
    for y, grow in ((1.336, 0.012), (1.350, 0.008), (1.362, 0.0065)):
        c = np.array([0, y, -0.014])
        r = np.clip(raycast(neck, c, theta_dir(th)), 0.028, 0.040) + grow
        rows.append(c + theta_dir(th) * r[:, None])
    add_loft(rows, 'white', torso_donor, 'collar')
    for s in (1, -1):  # hai cánh cổ
        a = np.array([s * 0.010, 1.357, 0.030]); b = np.array([s * 0.038, 1.343, 0.019])
        c = front_point(1.318, s * 0.050, 0.010); d_ = front_point(1.306, s * 0.020, 0.012)
        P = np.array([a, b, c, d_]); I = [(0, 2, 1), (0, 3, 2)] if s > 0 else [(0, 1, 2), (0, 2, 3)]
        PARTS.append(mesh(P, uvr('white', [.5] * 4, [.5] * 4), I, torso_donor(P), 'collar'))
        e = np.array([b + [0, 0, .001], c + [0, 0, .001], c + [s * .003, -.003, .001], b + [s * .003, 0, .001]])
        PARTS.append(mesh(e, uvr('shade', [.5] * 4, [.5] * 4), [(0, 1, 2), (0, 2, 3)], torso_donor(e), 'collar'))


def ribbon(path, widths, tex, weights, name, facing=(0, 0, 1)):
    """Dải phẳng chạy dọc path, mặt quay về facing."""
    path = np.asarray(path, float); f = np.asarray(facing, float)
    rows = []
    for i, p in enumerate(path):
        t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
        side = np.cross(t, f); side /= max(np.linalg.norm(side), 1e-9)
        rows.append(np.array([p - side * widths[i] / 2, p + side * widths[i] / 2]))
    add_loft(rows, tex, weights, name)


def spline(ctrl, n):
    c = np.asarray(ctrl, float); c = np.vstack([2 * c[0] - c[1], c, 2 * c[-1] - c[-2]])
    out = []
    for t in np.linspace(0, len(c) - 3, n):
        i = min(int(t), len(c) - 4); u = t - i
        p0, p1, p2, p3 = c[i:i + 4]
        out.append(0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3))
    return np.array(out)


def build_bow():
    knot = front_point(1.305, 0.0, 0.020)
    for s in (1, -1):
        loop = [knot, knot + [s * .030, .016, .002], knot + [s * .056, .013, -.008], knot + [s * .052, -.008, -.006], knot + [s * .026, -.012, .002], knot]
        ribbon(spline(loop, 13), [0.008] * 13, 'blue', torso_donor, 'bow')
        tail = [knot, front_point(1.265, s * .016, 0.020), front_point(1.215, s * .027, 0.018), front_point(1.150, s * .036, 0.015)]
        ribbon(spline(tail, 10), np.linspace(0.007, 0.012, 10), 'blue', torso_donor, 'bow')
        tail2 = [knot, front_point(1.255, s * .005, 0.022), front_point(1.19, s * .010, 0.017), front_point(1.128, s * .013, 0.016)]
        ribbon(spline(tail2, 9), np.linspace(0.006, 0.010, 9), 'bluedk', torso_donor, 'bow')
    disc(knot, np.array([0, 0, 1.0]), 0.0105, 'bluedk', torso_donor, 8, 0.008)


# ---------- chân: tất cao tới gối, chỉ giữ da ở phần nhìn thấy
def build_body():
    P = body['P']; t = body['I'].reshape(-1, 3)
    c = P[t].mean(1); x, y = np.abs(c[:, 0]), c[:, 1]
    hidden = ((x < 0.135) & (y > 0.99) & (y < 1.325)) | ((x > 0.095) & (x < 0.505) & (y > 1.2) & (y < 1.4)) | (y < 0.075)
    sock = (y < 0.47) & (y >= 0.075) & (x < 0.2)
    skin = keep_tris(body, ~hidden & ~sock)
    PARTS.append(mesh(skin['P'], remap(skin, 'body'), skin['I'], (skin['J'], skin['W']), 'skin'))
    so = keep_tris(body, sock)
    Pn = so['P'] + normals(so['P'], so['I']) * 0.0028
    PARTS.append(mesh(Pn, uvr('sock', np.full(len(Pn), .5), np.full(len(Pn), .5)), so['I'], (so['J'], so['W']), 'socks'))
    th = np.linspace(0, 2 * math.pi, 17)
    for side in ('L', 'R'):  # mép tất
        knee, foot = jp(f'{side} Calf'), jp(f'{side} Foot')
        rows = []; sx = 1 if side == 'L' else -1
        leg = tri_soup([body], lambda t: (t[..., 1] > 0.42).all(1) & (t[..., 1] < 0.52).all(1) & (sx * t[..., 0] > 0).all(1))
        for y_, grow in ((0.452, 0.0036), (0.476, 0.0042)):
            cx = np.interp(y_, [foot[1], knee[1]], [foot[0], knee[0]])
            c0 = np.array([cx, y_, -0.006])
            r = np.clip(raycast(leg, c0, theta_dir(th)), 0.025, 0.055)
            rows.append(c0 + theta_dir(th) * (r + grow)[:, None])
        add_loft(rows, 'sock', Donor([body], lambda P: P[:, 1] < 0.6), 'socks')
    sh = S['shoes_shoes']
    PARTS.append(mesh(sh['P'], remap(sh, 'shoes'), sh['I'], (sh['J'], sh['W']), 'shoes'))


# ---------- ba lô
def superbox(c, half, e, nu, nv, tex, name, taper=0.0):
    rows = []
    sg = lambda a: np.sign(a) * np.abs(a) ** e
    for v in np.linspace(-math.pi / 2, math.pi / 2, nv):
        u = np.linspace(-math.pi, math.pi, nu)
        x = half[0] * sg(math.cos(v)) * sg(np.sin(u)); y = half[1] * sg(math.sin(v)) * np.ones(nu); z = half[2] * sg(math.cos(v)) * sg(np.cos(u))
        x = x * (1 - taper * np.clip(y / half[1], 0, 1))
        rows.append(np.stack([x, y, z], -1) + c)
    add_loft(rows, tex, lambda P: rigid(len(P), 'Spine2'), name)


def build_backpack():
    superbox(np.array([0, 1.140, -0.150]), (0.108, 0.140, 0.052), 0.45, 25, 13, 'bag', 'bag', 0.14)
    superbox(np.array([0, 1.095, -0.203]), (0.076, 0.068, 0.018), 0.45, 19, 9, 'bag', 'bagpocket', 0.08)
    ribbon([[x, 1.150, -0.2225] for x in np.linspace(-0.066, 0.066, 6)], [0.006] * 6, 'baghi', lambda P: rigid(len(P), 'Spine2'), 'zip', (0, 0, -1))
    ribbon(spline([[-.030, 1.272, -.158], [-.016, 1.305, -.166], [.016, 1.305, -.166], [.030, 1.272, -.158]], 9), [0.009] * 9, 'baghi', lambda P: rigid(len(P), 'Spine2'), 'handle', (0, 0, -1))
    for s in (1, -1):
        x = s * 0.096
        back = np.array([x * 0.85, 1.262, -0.118])
        over = [ring_point(1.318, math.pi - s * 0.95)[0] + [0, .004, -.012], np.array([x * 0.93, 1.344, -0.022]),
                front_point(1.305, x, 0.017), front_point(1.235, x, 0.014), front_point(1.170, x, 0.013), front_point(1.120, x, 0.012)]
        th = [s * 1.15, s * 1.65, s * 2.2, s * 2.65]
        under = [ring_point(y_, a)[0] + theta_dir(np.array([a]))[0] * 0.008 for y_, a in zip((1.078, 1.062, 1.062, 1.068), th)]
        path = spline([back] + over + under, 30)
        path[:, 0] = np.clip(path[:, 0], -0.108, 0.108)  # giữ quai nằm trong tay áo khi nhìn ngang
        rows = []
        for i, p in enumerate(path):
            tg = path[min(i + 1, 29)] - path[max(i - 1, 0)]
            out = p - np.array([0, min(p[1], 1.24), ZC]); out /= np.linalg.norm(out)
            side = np.cross(tg, out); side /= max(np.linalg.norm(side), 1e-9)
            rows.append(np.array([p - side * 0.012, p + side * 0.012]))
        add_loft(rows, 'bag', torso_donor, 'strap', flip=False)


# ---------- tóc
HC = np.array([0.0, 1.512, -0.004])
HEAD_R = (0.108, 0.128, 0.112)  # nửa trục da đầu có tóc: ngang, dọc, trước sau


def skull(phi, el, grow=1.0):
    """Điểm trên chỏm đầu. phi = 0 phía trước, pi phía sau; el = độ cao (rad)."""
    rz = HEAD_R[2] * (1.04 if math.cos(phi) > 0 else 1.07)
    return HC + grow * np.array([HEAD_R[0] * math.cos(el) * math.sin(phi), HEAD_R[1] * math.sin(el), rz * math.cos(el) * math.cos(phi)])


def hair_weights(P):
    D = np.zeros((len(P), len(joints)))
    k = smooth01(1.43, 1.30, P[:, 1])
    D[:, J['Bip01 Head']] = 1 - 0.75 * k
    D[:, J['Bip01 Neck']] = 0.35 * k
    D[:, J['Bip01 Spine2']] = 0.40 * k
    return sparse4(D)


def clump(ctrl, width, seg=12, thick=0.30, root=0.55, tipw=0.04, name='hair', cross=5):
    """Một lọn tóc: dải cong có gờ giữa, thuôn nhọn ở ngọn."""
    path = spline(ctrl, seg)
    t = np.linspace(0, 1, seg)
    w = width * np.interp(t, [0, 0.18, 0.45, 0.66, 0.84, 1], [root, 0.95, 1.0, 0.74, 0.36, tipw])
    rows, us = [], []
    offs = np.linspace(-1, 1, cross)
    u0 = rng.uniform(0, 0.8)
    for i, p in enumerate(path):
        tg = path[min(i + 1, seg - 1)] - path[max(i - 1, 0)]
        tg /= np.linalg.norm(tg)
        out = p - np.array([HC[0], min(p[1], HC[1]), HC[2]])
        out -= tg * (out @ tg); out /= max(np.linalg.norm(out), 1e-9)
        side = np.cross(tg, out)
        rows.append(np.array([p + side * o * w[i] / 2 + out * (1 - o * o) * w[i] * thick * 0.5 for o in offs]))
        us.append(u0 + (offs + 1) / 2 * 0.2)
    P = np.concatenate(rows)
    u = np.concatenate(us)
    v = np.clip((HY0 - P[:, 1]) / (HY0 - HY1), 0, 1)
    I = grid_tris(seg, cross, flip=True)
    PARTS.append(mesh(P, uvr('hair', u, v), I, hair_weights(P), name))


def fall(phi, tip_y, mid_r, tip_r, width, el0=1.30, grow=1.04, swirl=0.0, flick=0.014, seg=12, thick=0.30):
    """Lọn buông: ôm chỏm đầu, rũ xuống rồi hất ngọn ra ngoài."""
    d = np.array([math.sin(phi + swirl), 0, math.cos(phi + swirl)])
    ctrl = [skull(phi - swirl * 1.5, el0, grow * 0.99), skull(phi - swirl * 0.5, 0.85, grow), skull(phi, 0.38, grow), skull(phi, -0.10, grow)]
    low = ctrl[-1]
    at = lambda y, r: np.array([HC[0], y, HC[2]]) + d * r
    ctrl.append(at((low[1] + tip_y) / 2 + 0.004, mid_r))
    ctrl.append(at(tip_y + 0.022, mid_r + (tip_r - mid_r) * 0.20))
    ctrl.append(at(tip_y + 0.002, mid_r + (tip_r - mid_r) * 0.65))
    ctrl.append(at(tip_y + 0.008, tip_r + flick * 0.7))
    clump(ctrl, width, seg + 1, thick)


def build_hair():
    # mũ tóc lót: kín da đầu phía sau và đỉnh
    nc = 33
    rows = []
    for k in np.linspace(0, 1, 11):
        row = []
        for phi in np.linspace(-math.pi, math.pi, nc):
            front = smooth01(1.9, 0.6, abs(phi))  # 1 ở trán
            lo = -0.62 * (1 - front) + 0.62 * front
            el = math.pi / 2 - k * (math.pi / 2 - lo)
            row.append(skull(phi, el, 0.975))
        rows.append(np.array(row))
    P = np.concatenate(rows)
    u = np.tile(np.linspace(0, 1, nc), len(rows))
    PARTS.append(mesh(P, uvr('hair', u, np.clip((HY0 - P[:, 1]) / (HY0 - HY1), 0, 1)), grid_tris(len(rows), nc, flip=True), hair_weights(P), 'haircap'))
    rad = math.radians
    for i, a in enumerate(range(88, 273, 13)):  # lớp trong, dài nhất
        fall(rad(a) + rng.uniform(-.04, .04), 1.330 + rng.uniform(-.024, .020), 0.104, 0.130 + rng.uniform(-.006, .012), 0.054, 1.0, 0.99, rng.uniform(-.05, .05), 0.014, 11, 0.22)
    for i, a in enumerate(range(84, 278, 16)):  # lớp ngoài, ngọn hất
        side = abs(math.sin(rad(a)))
        fall(rad(a) + rng.uniform(-.05, .05), 1.376 + rng.uniform(-.034, .030) - 0.02 * (1 - side), 0.112 + 0.014 * side, 0.146 + 0.018 * side + rng.uniform(-.008, .014), 0.052, 1.30, 1.05, rng.uniform(-.08, .08), 0.018)
    for i, a in enumerate(range(86, 290, 22)):  # lớp trên, tỉa tầng
        side = abs(math.sin(rad(a)))
        fall(rad(a) + rng.uniform(-.06, .06), 1.442 + rng.uniform(-.030, .028), 0.118 + 0.010 * side, 0.138 + 0.018 * side, 0.047, 1.42, 1.09, rng.uniform(-.12, .12), 0.016)
    for s in (1, -1):  # lọn hai bên mặt, trước tai
        for a, tip_y, wd, tr, grow in ((76, 1.352, 0.028, 0.112, 1.085), (86, 1.392, 0.042, 0.136, 1.075), (68, 1.430, 0.018, 0.108, 1.10)):
            phi = s * rad(a)
            d = np.array([math.sin(phi), 0, math.cos(phi)])
            ctrl = [skull(s * rad(25), 1.30, 1.04), skull(s * rad(a - 8), 0.82, grow), skull(phi, 0.30, grow), skull(phi, -0.18, grow),
                    np.array([HC[0], (tip_y + 1.47) / 2, HC[2]]) + d * (tr - 0.006), np.array([HC[0], tip_y + .008, HC[2]]) + d * (tr - .006), np.array([HC[0], tip_y + .010, HC[2]]) + d * (tr + .016)]
            clump(ctrl, wd, 13, 0.34)
    # mái dài rẽ lọn: (góc gốc, góc ngọn, độ cao ngọn, bề rộng, độ phồng)
    bangs = [(18, 66, 1.436, 0.030, 1.10), (14, 40, 1.492, 0.038, 1.12), (10, 22, 1.505, 0.034, 1.11), (6, 6, 1.462, 0.020, 1.135),
             (-2, -8, 1.512, 0.038, 1.12), (-10, -23, 1.500, 0.036, 1.115), (-14, -40, 1.494, 0.038, 1.11), (-18, -65, 1.434, 0.030, 1.095),
             (2, 14, 1.525, 0.030, 1.09), (-6, -16, 1.528, 0.030, 1.09), (24, 56, 1.462, 0.016, 1.13), (-24, -56, 1.458, 0.016, 1.125)]
    bangs = [(r0, a, y, wd * 1.22, g) for r0, a, y, wd, g in bangs]
    bangs += [(r0, a, y, wd, 1.075) for r0, a, y, wd in ((12, 30, 1.520, 0.036), (0, 0, 1.530, 0.030), (-12, -30, 1.522, 0.036), (16, 48, 1.500, 0.032), (-16, -48, 1.502, 0.032))]
    for r0, a, tip_y, wd, grow in bangs:
        p0, p1 = rad(r0), rad(a)
        el_end = math.asin(max(-0.9, min(0.9, (tip_y - HC[1]) / (HEAD_R[1] * grow))))
        tip = skull(p1, el_end, grow * 1.005)
        clump([skull(rad(r0 + 150), 1.42, 1.02), skull(p0, 1.22, 1.06), skull((p0 + p1) / 2, 0.82, grow), skull(p1 * 0.95, 0.45, grow * 1.01), tip], wd, 12, 0.26, 0.45, 0.03, 'bang')
    for s in (1, -1):  # vài sợi tơ
        phi = s * rad(100)
        clump([skull(phi, 1.45, 1.06), skull(phi, 0.8, 1.12), skull(phi, 0.25, 1.17), skull(phi, -0.3, 1.22), skull(phi, -0.55, 1.36)], 0.006, 9, 0.4, 0.5, 0.1, 'hair', 3)


# ================================================================= mặt và biểu cảm
def build_face():
    sel = [('face_face', 'face'), ('eyewhite_eyewhite', 'eyewhite'), ('mouth_mouth', 'mouth'), ('iris_iris', 'iris'), ('eyehi_eyehi', 'eyehi'),
           ('eyeline_eyeline', 'eyeline'), ('lash_lash', 'lash'), ('brow_brow', 'brow')]
    for name, tex in sel:
        p = S[name]; n = len(p['P']); z = np.zeros((n, 3))
        M = p['M']
        g = lambda k: M.get(k, z)
        wink = g('EYE_Joy') * smooth01(-0.004, 0.004, p['P'][:, 0])[:, None]
        morph = {
            'blink': g('EYE_Close'),
            'vui': g('ALL_Joy'),
            'ngacNhien': g('ALL_Surprised') * 0.9,
            'buon': g('ALL_Sorrow') * 0.85,
            'ngaiNgung': g('EYE_Close') * 0.55 + g('BRW_Sorrow') * 0.7 + g('MTH_Sorrow') * 0.35,
            'phaCach': wink + g('MTH_Joy') * 0.8 + g('BRW_Fun') * 0.5,
            'aa': g('MTH_A'), 'oo': g('MTH_O'), 'mim': g('MTH_Fun') * 0.6,
        }
        PARTS.append(mesh(p['P'], remap(p, tex), p['I'], (p['J'], p['W']), tex, morph, True))
    # vệt đỏ má, giấu trong đầu cho tới khi biểu cảm "ngại ngùng" đẩy ra
    face = S['face_face']; tris = face['P'][face['I'].reshape(-1, 3)]
    for s in (1, -1):
        for k in range(3):
            x = s * (0.038 + k * 0.009)
            pts = np.array([[x - .002, 1.4395, 0], [x + .002, 1.4395, 0], [x + .0075, 1.4505, 0], [x + .0035, 1.4505, 0]])
            out = []
            for q in pts:
                o = np.array([q[0] * 0.3, q[1], -0.01]); d_ = q * [1, 1, 0] + [0, 0, 0.085] - o; d_ /= np.linalg.norm(d_)
                out.append(o + d_ * (raycast(tris, o, [d_])[0] + 0.0012))
            out = np.array(out); hid = out - [0, 0, 0.035]
            PARTS.append(mesh(hid, uvr('blush', [.5] * 4, [.5] * 4), [(0, 1, 2), (0, 2, 3)], rigid(4, 'Head'), 'blushfx', {'ngaiNgung': out - hid}, True))


build_body(); build_skirt(); build_blazer(); build_sleeves(); build_shirt(); build_bow(); build_backpack(); build_hair(); build_face()

# ---------- váy khi ngồi: phủ lên hai đùi (biến hình "sit")
ANIM = {a['name']: a for a in SJ['animations']}


def pose(name, t=0.0):
    an = ANIM[name]; rot = {}; tr = {}
    for ch in an['channels']:
        sm = an['samplers'][ch['sampler']]; ti = acc(sm['input'])[:, 0]; k = int(np.argmin(np.abs(ti - t)))
        (rot if ch['target']['path'] == 'rotation' else tr)[ch['target']['node']] = acc(sm['output'])[k]
    Wq, Wp = [None] * len(joints), [None] * len(joints)
    for i in joints:
        l = Ro.from_quat(rot[i]) if i in rot else Ro.identity()
        t_ = tr.get(i, local[i])
        if i not in par:
            Wq[i], Wp[i] = l, t_
        else:
            p = par[i]; Wq[i] = Wq[p] * l; Wp[i] = Wp[p] + Wq[p].apply(t_)
    return Wq, Wp


def sit_morph(key, clip, at):
    """Phủ váy lên đùi ở một tư thế: 'sit' khi đã ngồi, 'bend' khi đang cúi để ngồi xuống hoặc đứng lên."""
    Wq, Wp = pose(clip, at)
    PITCH[key] = round(math.atan2(*(Wq[J['Bip01 Pelvis']].apply([0, 1, 0])[[2, 1]])), 3)
    part = next(p for p in PARTS if p['name'] == 'skirt')
    P = part['P']; n = len(P)
    D = dense(part['J'], part['W'])
    M = np.zeros((n, 3, 3)); q = np.zeros((n, 3))
    for j in np.nonzero(D.sum(0))[0]:
        m = Wq[j].as_matrix()
        M += D[:, j, None, None] * m
        q += D[:, j, None] * ((P - world[j]) @ m.T + Wp[j])
    g = lambda b: np.array(Wp[J['Bip01 ' + b]])
    A = [g('L Thigh'), g('R Thigh')]; K = [g('L Calf'), g('R Calf')]
    a0, k0 = (A[0] + A[1]) / 2, (K[0] + K[1]) / 2
    ax = (k0 - a0) / np.linalg.norm(k0 - a0)
    half0, half1 = abs(A[0][0] - A[1][0]) / 2, abs(K[0][0] - K[1][0]) / 2
    s = np.clip((0.95 - P[:, 1]) / (0.95 - SK_HEM), 0, 1)
    th = np.arctan2(np.abs(P[:, 0]), P[:, 2]) / math.pi
    sg = np.where(P[:, 0] >= 0, 1, -1)
    out = q.copy()
    for i in range(n):
        u = s[i] * 0.31 + 0.02
        c = a0 + ax * u
        f = min(1, u / 0.36); r = 0.085 * (1 - f) + 0.062 * f
        hw_ = half0 * (1 - f) + half1 * f + r + 0.014
        e = min(1, th[i] * 2) if th[i] <= 0.5 else 1 - min(1, (th[i] - 0.5) * 2)
        x = sg[i] * hw_ * math.sin(min(1, e / 0.8) * math.pi / 2)
        edge = c[1] + r + 0.014 if th[i] <= 0.5 else c[1] - r - 0.008
        if th[i] <= 0.5:  # vạt trước rủ xuống giữa hai đùi để che kín khi nhìn thẳng
            edge -= 0.095 * smooth01(0.70, 0.97, s[i]) * (1 - smooth01(0.35, 0.85, abs(x) / max(half0 * (1 - f) + half1 * f, 1e-3)))
        y = c[1] + (edge - c[1]) * math.cos(max(0, (e - 0.55) / 0.45) * math.pi / 2)
        w = smooth01(0.08, 0.40, s[i])
        out[i] = q[i] * (1 - w) + np.array([x + c[0], y, c[2]]) * w
    d = np.linalg.solve(M + np.eye(3) * 1e-4, (out - q)[..., None])[..., 0]
    part['M'][key] = np.clip(d, -0.4, 0.4)


PITCH = {}
sit_morph('sit', 'Sit', 0.0); sit_morph('bend', 'SitDown', 2.2)
print('nghiêng hông', PITCH)

# ================================================================= chiều cao đích
top = max(p['P'][:, 1].max() for p in PARTS)
K = HEIGHT / top
for p in PARTS:
    p['P'] = p['P'] * K; p['M'] = {k: v * K for k, v in p['M'].items()}
local *= K; world *= K


# ================================================================= gộp và giảm lưới
def merge(parts, morph_names=()):
    base = 0; out = {k: [] for k in 'PNTJWI'}; M = {m: [] for m in morph_names}
    for p in parts:
        n = len(p['P'])
        out['P'].append(p['P']); out['T'].append(p['T']); out['J'].append(p['J']); out['W'].append(p['W']); out['I'].append(p['I'] + base)
        out['N'].append(p['N'])
        for m in morph_names:
            M[m].append(p['M'].get(m, np.zeros((n, 3))))
        base += n
    r = {k: np.concatenate(v) for k, v in out.items()}
    r['M'] = {m: np.concatenate(v) for m, v in M.items()}
    return r


def simplify(p, target_tris, err=0.02):
    I = p['I'].astype(np.uint32)
    if len(I) // 3 <= target_tris:
        return p['I']
    dst = np.zeros(len(I), np.uint32)
    n = meshoptimizer.simplify(dst, I, p['P'].astype(np.float32), target_index_count=int(target_tris) * 3, target_error=err)
    return dst[:n].astype(int)


def compact(p):
    used, inv = np.unique(p['I'], return_inverse=True)
    return dict({k: p[k][used] for k in 'PNTJW'}, I=inv.ravel(), M={k: v[used] for k, v in p['M'].items()})


for p in PARTS:
    p["N"] = normals(p['P'], p['I'])
    if p['face']:
        name = {'face': 'face_face'}.get(p['name'])
        for src in ('face', 'eyewhite', 'mouth', 'iris', 'eyehi', 'eyeline', 'lash', 'brow'):
            if p['name'] == src:
                p['N'] = S[f'{src}_{src}']['N']

# LOD0: giảm riêng từng phần nặng để giữ đường nét phần nhỏ
CAPS = {'skin': 3000, 'socks': 500, 'shoes': 420, 'bag': 420, 'bagpocket': 200, 'haircap': 300}
for p in PARTS:
    if p['name'] in CAPS:
        p['I'] = simplify(p, CAPS[p['name']], 0.03)
BUDGET0 = 15000
others = sum(len(p['I']) // 3 for p in PARTS if p['name'] not in ('hair', 'bang'))
hair = [p for p in PARTS if p['name'] in ('hair', 'bang')]
hair_tris = sum(len(p['I']) // 3 for p in hair)
if others + hair_tris > BUDGET0:
    ratio = (BUDGET0 - others - 150) / hair_tris
    for p in hair:
        p['I'] = simplify(p, max(12, len(p['I']) // 3 * ratio), 0.05)

FACE_MORPHS = ['blink', 'vui', 'ngacNhien', 'buon', 'ngaiNgung', 'phaCach', 'aa', 'oo', 'mim']
lod0_body = compact(merge([p for p in PARTS if not p['face']], ['sit', 'bend']))
lod0_face = compact(merge([p for p in PARTS if p['face']], FACE_MORPHS))


def lod(target, drop):
    ps = [p for p in PARTS if p['name'] not in drop]
    fixed = []
    total = sum(len(p['I']) // 3 for p in ps)
    ratio = target / total
    for p in ps:
        q = dict(p)
        nt = max(8, int(len(p['I']) // 3 * ratio))
        I = p['I'].astype(np.uint32)
        if len(I) // 3 > nt:
            dst = np.zeros(len(I), np.uint32)
            n = meshoptimizer.simplify_sloppy(dst, I, p['P'].astype(np.float32), target_index_count=nt * 3, target_error=1.0) if ratio < 0.12 else 0
            q['I'] = dst[:n].astype(int) if n else simplify(p, nt, 0.2)
        fixed.append(q)
    return compact(merge(fixed))


def far_lod(alloc):
    """LOD2: gộp theo tên phần rồi chia ngân sách tam giác theo tầm quan trọng của hình bóng, để không mất chân hay thủng áo."""
    ps = []
    for name, nt in alloc.items():
        same = [p for p in PARTS if p['name'] == name]
        if not same:
            continue
        q = compact(merge(same)); I = q['I'].astype(np.uint32)
        if len(I) // 3 > nt:
            best = simplify(q, nt, 1.0)
            if len(best) // 3 > nt * 1.25:
                dst = np.zeros(len(I), np.uint32); n = meshoptimizer.simplify_sloppy(dst, I, q['P'].astype(np.float32), target_index_count=nt * 3, target_error=1.0)
                best = dst[:n].astype(int) if n else best
            q['I'] = best
        ps.append(q)
    return compact(merge(ps))


lod1 = lod(4600, {'blushfx', 'eyehi', 'mouth', 'zip', 'handle', 'button'})
lod2 = far_lod({'skin': 210, 'socks': 70, 'shoes': 60, 'skirt': 120, 'blazer': 120, 'sleeve': 100, 'shirt': 16, 'bow': 50, 'bag': 50, 'haircap': 50, 'hair': 200, 'bang': 60, 'face': 70, 'iris': 12, 'lash': 10})

# ================================================================= động tác
KEEP = ['Idle', 'IdleLong', 'Walk', 'Run', 'SitDown', 'Sit', 'StandUp', 'Wave', 'Talk', 'Look', 'Listen', 'Nod', 'Bow', 'Laugh', 'Think']
ONCE = {'SitDown', 'StandUp', 'Wave', 'Look', 'Nod', 'Bow', 'Laugh', 'TurnL', 'TurnR'}


def read_anim(name):
    a = ANIM[name]; tr = []
    for ch in a['channels']:
        sm = a['samplers'][ch['sampler']]
        t = acc(sm['input'])[:, 0].astype(np.float32); v = acc(sm['output']).astype(np.float32)
        node, path = ch['target']['node'], ch['target']['path']
        if path == 'translation':
            v = v * K
        tr.append((node, path, t, v))
    return tr


ANIMS = {n: read_anim(n) for n in KEEP}


def turn(sign, dur=0.8, n=25):
    """Xoay tại chỗ: nhấc lần lượt hai chân, thân nghiêng nhẹ theo hướng xoay."""
    t = np.linspace(0, dur, n).astype(np.float32)
    first = {(nd, pa): v[0] for nd, pa, _, v in ANIMS['Idle']}
    s = t / dur
    lift = {'L': np.clip(np.sin(s * 2 * math.pi), 0, 1), 'R': np.clip(-np.sin(s * 2 * math.pi), 0, 1)}
    if sign < 0:
        lift = {'L': lift['R'], 'R': lift['L']}
    Wq, _ = pose('Idle')
    out = []
    for (nd, pa), v0 in first.items():
        v = np.tile(v0, (n, 1))
        nm = names[nd]
        if pa == 'rotation':
            for side in 'LR':
                amp = {f'Bip01 {side} Thigh': -0.42, f'Bip01 {side} Calf': 0.80, f'Bip01 {side} Foot': -0.30}.get(nm)
                if amp is not None:  # gập quanh trục ngang của thế giới
                    axis = Wq[par[nd]].inv().apply([1, 0, 0])
                    v = (Ro.from_rotvec(np.outer(lift[side] * amp, axis)) * Ro.from_quat(v)).as_quat()
            if nm in ('Bip01 Spine1', 'Bip01 Head'):
                axis = Wq[par[nd]].inv().apply([0, 1, 0])
                v = (Ro.from_rotvec(np.outer(np.sin(s * math.pi) * sign * (0.12 if nm.endswith('Head') else 0.06), axis)) * Ro.from_quat(v)).as_quat()
        out.append((nd, pa, t, v.astype(np.float32)))
    return out


ANIMS['TurnL'] = turn(1); ANIMS['TurnR'] = turn(-1)

# ================================================================= ghi GLB
B = bytearray(); BV = []; AC = []


def view(b, target=None):
    while len(B) % 4:
        B.append(0)
    v = {'buffer': 0, 'byteOffset': len(B), 'byteLength': len(b)}
    if target:
        v['target'] = target
    B.extend(b); BV.append(v)
    return len(BV) - 1


CTI = {np.dtype(np.float32): 5126, np.dtype(np.uint16): 5123, np.dtype(np.uint8): 5121, np.dtype(np.uint32): 5125, np.dtype(np.int16): 5122, np.dtype(np.int8): 5120}


def out_acc(a, ty, norm=False, mm=False, target=None):
    a = np.ascontiguousarray(a)
    d = {'bufferView': view(a.tobytes(), target), 'componentType': CTI[a.dtype], 'count': len(a), 'type': ty}
    if norm:
        d['normalized'] = True
    if mm:
        d['min'] = np.atleast_1d(a.min(0)).astype(float).tolist(); d['max'] = np.atleast_1d(a.max(0)).astype(float).tolist()
    AC.append(d)
    return len(AC) - 1


def primitive(p, morphs=()):
    n = len(p['P']); W = p['W'] / p['W'].sum(1, keepdims=True)
    W8 = np.round(W * 255).astype(int); W8[np.arange(n), W8.argmax(1)] += 255 - W8.sum(1)
    Nn = p['N'] / np.maximum(np.linalg.norm(p['N'], axis=1, keepdims=True), 1e-9)
    N8 = np.zeros((n, 4), np.int8); N8[:, :3] = np.round(Nn * 127)
    Jn = np.where(W8 > 0, p['J'], 0)
    a = {'POSITION': out_acc(p['P'].astype(np.float32), 'VEC3', mm=True, target=34962), 'NORMAL': out_acc(N8, 'VEC3', True, target=34962),
         'TEXCOORD_0': out_acc(p['T'].astype(np.float32), 'VEC2', target=34962), 'JOINTS_0': out_acc(Jn.astype(np.uint8), 'VEC4', target=34962),
         'WEIGHTS_0': out_acc(W8.astype(np.uint8), 'VEC4', True, target=34962)}
    BV[AC[a['NORMAL']]['bufferView']]['byteStride'] = 4
    assert n < 65536
    pr = {'attributes': a, 'indices': out_acc(p['I'].astype(np.uint16), 'SCALAR', target=34963), 'material': 0}
    if morphs:
        pr['targets'] = []
        for m in morphs:
            d = p['M'][m].astype(np.float32)
            nz = np.where(np.abs(d).max(1) > 2e-5)[0]
            if not len(nz):
                nz = np.array([0])
            AC.append({'componentType': 5126, 'count': n, 'type': 'VEC3', 'min': d.min(0).tolist(), 'max': d.max(0).tolist(),
                       'sparse': {'count': len(nz), 'indices': {'bufferView': view(nz.astype(np.uint16).tobytes()), 'componentType': 5123},
                                  'values': {'bufferView': view(d[nz].tobytes())}}})
            pr['targets'].append({'POSITION': len(AC) - 1})
    return pr


ND = [{'name': names[i], 'translation': np.round(local[i], 6).tolist()} for i in joints]
for i in joints:
    if i in par:
        ND[par[i]].setdefault('children', []).append(i)
ibm = np.tile(np.eye(4), (len(joints), 1, 1)); ibm[:, 3, :3] = -world
skin = {'joints': list(joints), 'inverseBindMatrices': out_acc(ibm.reshape(-1, 16).astype(np.float32), 'MAT4'), 'skeleton': 0}
ME = []


def mesh_node(name, p, morphs=()):
    me = {'name': name, 'primitives': [primitive(p, morphs)]}
    if morphs:
        me['extras'] = {'targetNames': list(morphs)}
    ME.append(me)
    ND.append({'name': name, 'mesh': len(ME) - 1, 'skin': 0})
    return len(ND) - 1


b0 = mesh_node('LOD0_body', lod0_body, ['sit', 'bend'])
f0 = mesh_node('LOD0_face', lod0_face, FACE_MORPHS)
ND.append({'name': 'LOD0', 'children': [b0, f0]}); g0 = len(ND) - 1
g1 = mesh_node('LOD1', lod1); g2 = mesh_node('LOD2', lod2)
root = len(ND); ND.append({'name': 'nu-2', 'children': [0, g0, g1, g2]})
AN = []
for name, tr in ANIMS.items():
    sm, ch, times = [], [], {}
    for node, path, t, v in tr:
        if np.abs(v - v[0]).max() < 3e-4:
            t, v = t[:1], v[:1]
        key = t.tobytes()
        if key not in times:
            times[key] = out_acc(t, 'SCALAR', mm=True)
        out = out_acc(np.round(np.clip(v, -1, 1) * 32767).astype(np.int16), 'VEC4', True) if path == 'rotation' else out_acc(v.astype(np.float32), 'VEC3')
        sm.append({'input': times[key], 'output': out}); ch.append({'sampler': len(sm) - 1, 'target': {'node': node, 'path': path}})
    AN.append({'name': name, 'samplers': sm, 'channels': ch})
buf = io.BytesIO(); atlas.save(buf, 'WEBP', quality=92, method=6, exact=True)
img = view(buf.getvalue())
while len(B) % 4:
    B.append(0)
doc = {'asset': {'version': '2.0', 'generator': 'interactive-3d-campus nu-2'}, 'scene': 0, 'scenes': [{'nodes': [root]}], 'nodes': ND, 'meshes': ME,
       'skins': [skin], 'animations': AN, 'accessors': AC, 'bufferViews': BV, 'buffers': [{'byteLength': len(B)}],
       'images': [{'name': 'atlas', 'mimeType': 'image/webp', 'bufferView': img}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
       'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': 0}}}],
       'materials': [{'name': 'nu2', 'doubleSided': True, 'alphaMode': 'MASK', 'alphaCutoff': 0.4, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1, 'baseColorTexture': {'index': 0}}}],
       'extensionsUsed': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'extensionsRequired': ['KHR_mesh_quantization', 'EXT_texture_webp']}
js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
glb = os.path.join(HERE, 'nu-2.glb')
with open(glb, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(B)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(B), 0x004E4942) + bytes(B))

tris = lambda p: len(p['I']) // 3
allP = lod0_body['P']
size = np.concatenate([lod0_body['P'], lod0_face['P']])
dur = {n: round(float(max(t.max() for _, _, t, _ in tr)), 3) for n, tr in ANIMS.items()}
clips = {n: dict(seconds=dur[n], loop=n not in ONCE) for n in ANIMS}
clips['Walk']['speed_mps'] = round(1.214 * K, 3); clips['Run']['speed_mps'] = round(2.269 * K, 3)
module = {
    'id': 'nu-2', 'name': 'Nữ sinh viên, đồng phục blazer xám', 'version': '0.1.0', 'owner': 'a01-character', 'category': 'characters', 'unit': 'm',
    'size_m': [round(float(v), 3) for v in size.max(0) - size.min(0)], 'allow_offset': True, 'glb': 'nu-2.glb', 'interactive_nodes': [],
    'license': 'CC0 1.0 (lưới nền), MIT (chuyển động), phần còn lại của dự án', 'source': 'VRoid CC0 qua AI 3D Character Studio anime.glb; chuyển động Microsoft Rocketbox; xem LICENSE.txt',
    'shading': 'toon', 'height_m': HEIGHT,
    'lods': {'LOD0': {'node': 'LOD0', 'triangles': tris(lod0_body) + tris(lod0_face)}, 'LOD1': {'node': 'LOD1', 'triangles': tris(lod1)}, 'LOD2': {'node': 'LOD2', 'triangles': tris(lod2)}},
    'head_bone': 'Bip01 Head', 'clips': clips, 'skirt_pitch': PITCH,
}
json.dump(module, open(os.path.join(HERE, 'module.json'), 'w'), ensure_ascii=False, indent=2)
print('tam giác', {k: v['triangles'] for k, v in module['lods'].items()}, 'KB', os.path.getsize(glb) // 1024, 'atlas KB', len(buf.getvalue()) // 1024, 'K', round(K, 3))
