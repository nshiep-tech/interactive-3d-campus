"""Dựng nhân vật nu-3 (nữ sinh viên đeo kính, tóc tết hai bên, cardigan xanh ngọc) thành GLB cho campus.

Nền: anime.glb của AI 3D Character Studio (lưới VRoid CC0 + động tác Rocketbox MIT): đầu, mặt, bàn tay, chân, bộ xương, động tác gốc.
Dựng mới ở đây: tóc, hai bím tết có xương riêng, kính, nơ, cardigan, sơ mi, cà vạt, váy caro, tất, sách, bút và các động tác với sách.

Chuẩn bị: pip install numpy scipy pillow meshoptimizer
Chạy:     python3 build.py <đường dẫn anime.glb>     -> ghi nu-3.glb và module.json cạnh file này.
"""
import io, json, math, os, struct, sys
import numpy as np
import meshoptimizer
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Ro

from scipy.ndimage import gaussian_filter
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1]
HEIGHT = 1.60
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


# xương thêm: mỗi bím 5 khớp (khớp cuối là ngọn) và khớp giữ sách
BRAID = [(0.079, 1.396, -0.034), (0.096, 1.352, 0.004), (0.094, 1.296, 0.070), (0.084, 1.222, 0.124), (0.080, 1.150, 0.138), (0.080, 1.098, 0.136), (0.081, 1.045, 0.130)]
BRAID_AT = [0.0, 0.24, 0.46, 0.66, 1.0]  # vị trí khớp theo chiều dài


def add_joint(name, parent, pos):
    global local, world
    i = len(names); names.append(name); joints.append(i); J[name] = i; par[i] = J[parent]
    world = np.vstack([world, pos]); local = np.vstack([local, np.array(pos, float) - world[J[parent]]])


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


# mống mắt vàng nâu, con ngươi sẫm, viền tối, ánh sáng ở nửa dưới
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
    col = np.array([120, 66, 26]) * (1 - t) + np.array([242, 178, 76]) * t
    col = np.where((v > 0.45)[..., None] & (r < 0.78)[..., None], col + np.array([16, 40, 50]), col)
    col = np.where((np.hypot(u / 0.34, (v + 0.08) / 0.40) < 1)[..., None], np.array([54, 24, 14]), col)
    col = np.where((r > 0.84)[..., None], np.array([72, 38, 22]), col)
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
place('eyeline', tint(src_image('eyeline'), (40, 30, 34)), 512, 1024, 512, 128)
place('lash', tint(src_image('lash'), (38, 28, 34)), 512, 1152, 512, 128)
place('brow', tint(src_image('brow'), (84, 74, 80)), 512, 1280, 512, 128)
place('eyewhite', src_image('eyewhite'), 0, 1280, 256, 128, False)
place('eyehi', src_image('eyehi'), 256, 1280, 256, 128)
place('mouth', src_image('mouth'), 0, 1408, 256, 256, False)
place('shoes', tint(src_image('shoes'), (126, 74, 48), base=92), 256, 1408, 256, 256, False)

# tóc: sợi dọc đen ánh xanh, vòng sáng ở đỉnh đầu; hàng ảnh ứng với độ cao 1.66 (trên) tới 1.28 (dưới)
HY0, HY1 = 1.66, 1.28
hw, hh = 512, 512
col = np.zeros((hh, hw, 3))
ys = HY0 - (HY0 - HY1) * (np.arange(hh) / (hh - 1))
base = np.interp(ys, [1.28, 1.40, 1.50, 1.58, 1.66], [100, 94, 96, 110, 98])
col = np.repeat(base[:, None, None] * np.array([1.0, 0.915, 0.965]), hw, 1)
streak = np.zeros(hw)
for _ in range(90):
    c, wd = rng.uniform(0, hw), rng.uniform(1.0, 4.5)
    streak += rng.uniform(-20, 13) * np.exp(-((np.arange(hw) - c) / wd) ** 2)
col += streak[None, :, None] * np.array([1.0, 0.95, 1.0])
ring = np.zeros((hh, hw))
for x in range(hw):
    yc = 1.578 + 0.006 * math.sin(x * 0.11) + rng.uniform(-0.004, 0.004)
    ring[:, x] = np.exp(-((ys - yc) / rng.uniform(0.006, 0.012)) ** 2) * rng.uniform(0.25, 1.0)
col += ring[..., None] * np.array([62, 58, 66])
place('hair', Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)), 0, 1664, 512, 384, False)

# váy: xanh navy, hai sọc trắng và xanh sáng sát gấu
sk = Image.new('RGB', (1024, 256), (50, 55, 80))
a = np.array(sk).astype(float)
X, Y = np.meshgrid(np.arange(1024), np.arange(256))
def band(d, p, o, w):  # dải caro lặp theo chu kỳ p
    return (np.abs((d - o + p / 2) % p - p / 2) < w)[..., None]
CELL = 1024 / 12
a = np.where(band(X, CELL, 20, 13), a * 0.72, a); a = np.where(band(Y, 86, 44, 15), a * 0.72, a)
for o, w, c, m_ in ((52, 1.6, (176, 172, 196), .75), (60, 1.0, (176, 172, 196), .5), (20, 1.0, (140, 92, 104), .6)):
    a = np.where(band(X, CELL, o, w), a * (1 - m_) + np.array(c) * m_, a)
for o, w, c, m_ in ((76, 1.6, (176, 172, 196), .75), (83, 1.0, (176, 172, 196), .5), (44, 1.0, (140, 92, 104), .6)):
    a = np.where(band(Y, 86, o, w), a * (1 - m_) + np.array(c) * m_, a)
sk = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(sk)
for k in range(96):  # nếp gấp đậm nhạt xen kẽ
    a = np.array(sk).astype(float)
    x0, x1 = int(k * 1024 / 96), int((k + 1) * 1024 / 96)
    a[:, x0:x1] *= (1.10, 1.0, 0.72, 0.92)[k % 4]
    sk = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
place('skirt', sk, 1024, 1024, 1024, 256, False)

# len cardigan xanh ngọc: nhiễu rất nhẹ, nếp vải vẽ mờ
g = 1 + rng.normal(0, 0.012, (256, 256))
fold = gaussian_filter(rng.normal(0, 1, (256, 256)), (22, 7), mode='wrap'); fold = fold / fold.std() * 0.022
TEAL = np.array([92, 168, 178])
place('blazer', Image.fromarray(np.clip(TEAL * (g + fold)[..., None], 0, 255).astype(np.uint8)), 1024, 1280, 256, 256, False)
rib = np.ones((128, 256, 3)) * TEAL * 0.95 * (1 + 0.13 * np.sin(np.arange(256) / 256 * 2 * math.pi * 32))[None, :, None]
place('rib', Image.fromarray(np.clip(rib, 0, 255).astype(np.uint8)), 1280, 1408, 256, 128, False)
ribv = np.ones((128, 256, 3)) * TEAL * 0.97 * (1 + 0.12 * np.sin(np.arange(128) / 128 * 2 * math.pi * 16))[:, None, None]
place('ribv', Image.fromarray(np.clip(ribv, 0, 255).astype(np.uint8)), 1280, 1536, 256, 128, False)
# cà vạt đỏ sọc chéo
X, Y = np.meshgrid(np.arange(128), np.arange(256))
tie = np.ones((256, 128, 3)) * np.array([178, 44, 54]); q = (Y + X * 0.62) % 52
tie[q < 3.2] = [232, 176, 160]; tie[(q > 7) & (q < 8.6)] = [214, 130, 122]
place('tie', Image.fromarray(tie.astype(np.uint8)), 1536, 1408, 128, 256, False)
# bím tóc: sợi chạy dọc lọn, giữa sáng, hai mép tối
v_ = (np.arange(128) + 0.5) / 128
prof = 0.50 + 0.56 * np.clip(np.sin(v_ * math.pi), 0, 1) ** 0.8
st = np.zeros(128)
for _ in range(26):
    st += rng.uniform(-0.13, 0.07) * np.exp(-((np.arange(128) - rng.uniform(0, 128)) / rng.uniform(0.8, 2.4)) ** 2)
br = (prof + st)[:, None, None] * np.array([104, 94, 99]) * (1 + 0.05 * np.sin(np.arange(256) / 256 * 2 * math.pi))[None, :, None]
place('braid', Image.fromarray(np.clip(br, 0, 255).astype(np.uint8)), 1664, 1408, 128, 128, False)
# trang sách
pg = Image.new('RGB', (128, 160), (246, 242, 230)); d = ImageDraw.Draw(pg)
for k in range(15):
    d.line([14, 16 + k * 9, 112 - (k % 4 == 3) * 40, 16 + k * 9], fill=(158, 154, 160), width=2)
place('page', pg, 1664, 1536, 128, 128, False)
SW = {'white': (244, 245, 252), 'shade': (210, 212, 230), 'gold': (206, 164, 74), 'black': (30, 28, 34), 'button': (112, 84, 62), 'red': (214, 70, 58),
      'redk': (170, 44, 44), 'sock': (52, 51, 60), 'cover': (70, 88, 98), 'coverdk': (50, 64, 74), 'paper': (240, 236, 224), 'blush': (240, 128, 128), 'pen': (40, 60, 120), 'steel': (190, 194, 204)}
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
    if name in SW:  # ô màu trơn: lấy giữa ô để không lem màu ô bên cạnh
        u, v = np.asarray(u) * 0.2 + 0.4, np.asarray(v) * 0.2 + 0.4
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
    nc = PLEATS * 4; ys_ = [0.945, 0.91, 0.87, 0.83, 0.79, 0.75, 0.716, SK_HEM]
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
BZ_HEM, BZ_TOP, V_BOT, V_TOP = 0.893, 1.300, 1.035, 1.345


def folds(y, th):
    """Nếp len: chùng ở eo, kéo nhẹ từ nách và quanh ngực."""
    bag = np.exp(-((y - 0.965) / 0.030) ** 2)
    return (0.0030 * bag * np.sin(th * 7 + y * 60) + 0.0022 * np.exp(-((y - 1.03) / 0.035) ** 2) * np.sin(th * 5 - y * 75 + 1)
            + 0.0020 * np.exp(-((y - 1.17) / 0.05) ** 2) * np.abs(np.sin(th)) * np.sin(y * 150 + 4 * np.cos(th)))


def blazer_r(y, th):
    r = radius(np.clip(y, 0.93, 1.29), th) + np.interp(y, [BZ_HEM, 0.918, 0.935, 0.97, 1.03, 1.12, 1.30], [0.010, 0.010, 0.017, 0.018, 0.014, 0.011, 0.009])
    if y < 1.04:  # vạt áo phủ ra ngoài váy
        sr = skirt_r(max(y, SK_HEM), np.atleast_1d(th))
        r = np.maximum(r, sr + np.interp(y, [BZ_HEM, 0.918, 0.94, 1.0], [0.007, 0.008, 0.016, 0.008]))
    return r + folds(y, th)


def vgap(y):
    """Nửa bề rộng cổ chữ V của cardigan."""
    return float(np.interp(y, [V_BOT, 1.10, 1.19, 1.27, 1.31, V_TOP], [0.0, 0.021, 0.043, 0.054, 0.054, 0.042]))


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
    heights = [0.916, 0.928, 0.942, 0.958, 0.975, 0.992, 1.010, V_BOT, 1.06, 1.085, 1.11, 1.14, 1.17, 1.20, 1.23, 1.255, 1.28, 1.30, 1.318, 1.338, 1.352]
    rows = []
    for y in heights:
        gap = vgap(min(y, V_TOP))
        g = abs(front_angle(y, gap)) if gap > 0 else 0.0
        rows.append(ring_point(y, np.linspace(g, 2 * math.pi - g, 45)))
    add_loft(rows, 'blazer', torso_donor, 'blazer')
    th = np.linspace(0, 2 * math.pi, 33)  # bo gấu
    add_loft([ring_point(y, th) + theta_dir(th) * k for y, k in ((BZ_HEM - 0.004, 0.0), (0.899, 0.0025), (0.912, 0.0025), (0.920, 0.0))], 'rib', torso_donor, 'hem')
    # nẹp len chạy quanh cổ chữ V rồi thẳng xuống gấu
    ly = [V_BOT - 0.004, 1.055, 1.08, 1.11, 1.14, 1.175, 1.21, 1.245, 1.28, 1.30, 1.32, 1.342]
    W_ = 0.0145
    for s in (1, -1):
        rows = [np.array([front_point(y, s * (vgap(max(y, V_BOT)) + o), l) for o, l in ((-0.0015, 0.001), (0.002, 0.0062), (W_ * 0.6, 0.0068), (W_, 0.0052), (W_ + 0.0015, 0.0))]) for y in ly]
        add_loft([r[:, :] for r in rows], 'ribv', torso_donor, 'placket', flip=s > 0)
    ys_ = np.linspace(BZ_HEM - 0.002, V_BOT + 0.012, 9)
    add_loft([np.array([front_point(y, x, l) for x, l in ((-0.012, 0.0), (-0.011, 0.0068), (0.0, 0.0085), (0.011, 0.0068), (0.012, 0.0))]) for y in ys_], 'ribv', torso_donor, 'placket', flip=True)
    for y in (1.022, 0.972, 0.922):
        disc(front_point(y, 0.0, 0.0085), theta_dir(np.array([0.0]))[0], 0.0066, 'button', torso_donor, 10, 0.003)
    cx, cy, w, h = 0.088, 1.150, 0.022, 0.027  # phù hiệu nhỏ trên ngực trái
    g = [np.array([front_point(cy + h * (0.5 - v), cx + w * (u - 0.5), 0.0045) for u in np.linspace(0, 1, 4)]) for v in np.linspace(0, 1, 4)]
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
        rr = [0.040, 0.0465, 0.049, 0.0465, 0.0425, 0.0405, 0.0385, 0.0400, 0.0365, 0.0400, 0.0365, 0.0378, 0.0365, 0.0362, 0.0375, 0.0290]
        nc = 17; ang = np.arange(nc) / (nc - 1) * 2 * math.pi
        rows = []
        arm = tri_soup([body], lambda t: (s * t[..., 0] > 0.14).all(1) & (s * t[..., 0] < 0.56).all(1))

        def center(x):
            return np.array([s * x, np.interp(x, [0.0, abs(sh[0]), abs(el[0]), abs(wr[0])], [sh[1] - .006, sh[1] - .006, el[1], wr[1]]), np.interp(x, [abs(sh[0]), abs(el[0]), abs(wr[0])], [sh[2], el[2], wr[2]])])
        for x, r in zip(xs, rr):
            c = center(x)
            dirs = np.stack([np.zeros(nc), np.cos(ang), np.sin(ang)], -1)
            br = raycast(arm, c, dirs) if x > 0.15 else np.zeros(nc)
            rad = np.maximum(r, br + 0.006) + (0.0018 * np.sin(ang * 3 + x * 70) if x > 0.15 else 0)
            rows.append(c + dirs * rad[:, None])
        add_loft(rows, 'blazer', arm_donor, 'sleeve', flip=s > 0)

        def band(x0, x1, tex, grow):
            out = []
            for x in (x0, x1):
                c = center(x); r = np.interp(x, xs, rr) + grow
                out.append(c + np.stack([np.zeros(nc), np.cos(ang), np.sin(ang)], -1) * r)
            add_loft(out, tex, arm_donor, 'cuff', flip=s > 0)
        band(0.505, 0.540, 'rib', -0.0005)  # bo tay len
        band(0.538, 0.545, 'white', -0.0030)


# ---------- áo trong, cổ, nơ
def build_shirt():
    heights = [1.02, 1.05, 1.08, 1.11, 1.14, 1.17, 1.20, 1.23, 1.255, 1.28, 1.30, 1.318, 1.338, 1.352]
    rows = []
    for y in heights:
        g = abs(front_angle(y, max(vgap(y), 0.012) + 0.012))
        th = np.linspace(-g, g, 9)
        p = ring_point(y, th) - theta_dir(th) * 0.0035
        rows.append(p)
    add_loft(rows, 'white', torso_donor, 'shirt')
    # cổ đứng
    neck = tri_soup([body, tops], lambda t: (np.abs(t[..., 0]) < 0.07).all(1) & (t[..., 1] > 1.32).all(1) & (t[..., 1] < 1.42).all(1))
    th = np.linspace(0.28, 2 * math.pi - 0.28, 21)
    rows = []
    for y, grow in ((1.336, 0.012), (1.350, 0.008), (1.362, 0.0065)):
        c = np.array([0, y, -0.014])
        r = np.clip(raycast(neck, c, theta_dir(th)), 0.028, 0.040) + grow
        rows.append(c + theta_dir(th) * r[:, None])
    add_loft(rows, 'white', torso_donor, 'collar')
    for s in (1, -1):  # hai cánh cổ bẻ, đầu nhọn chúc xuống hai bên nút cà vạt
        top = [np.array([s * 0.008, 1.362, 0.034]), np.array([s * 0.026, 1.366, 0.026]), np.array([s * 0.041, 1.364, 0.004]), np.array([s * 0.043, 1.360, -0.022])]
        low = [front_point(1.296, s * 0.022, 0.017), front_point(1.268, s * 0.047, 0.012), np.array([s * 0.054, 1.339, 0.014]), np.array([s * 0.052, 1.346, -0.026])]
        mid = [(a + b) / 2 + np.array([s * .003, .002, .005]) for a, b in zip(top, low)]
        add_loft([np.array(top), np.array(mid), np.array(low)], 'white', torso_donor, 'collar', flip=s < 0)
        edge = [p + np.array([s * .001, -.0035, .0005]) for p in low]
        add_loft([np.array(low) + [0, 0, .0008], np.array(edge)], 'shade', torso_donor, 'collar', flip=s < 0)


def build_tie():
    """Cà vạt: nút thắt hình thang và thân có gờ giữa, luồn dưới nẹp cardigan."""
    ys_ = [1.300, 1.285, 1.26, 1.22, 1.18, 1.14, 1.10, 1.065, 1.035]
    hw_ = [0.0095, 0.0110, 0.0135, 0.0165, 0.0190, 0.0208, 0.0215, 0.0215, 0.0200]
    off = np.linspace(-1, 1, 5)
    hw_ = [min(w, vgap(y) + 0.007) if y > V_BOT else 0.006 for y, w in zip(ys_, hw_)]
    rows = [np.array([front_point(y, o * w, 0.0035 + 0.0045 * (1 - abs(o)) + (0.004 if y > 1.27 else 0.0)) for o in off]) for y, w in zip(ys_, hw_)]
    add_loft(rows, 'tie', torso_donor, 'tie', flip=True)
    knot = [(1.334, 0.0150, 0.015), (1.330, 0.0175, 0.022), (1.312, 0.0150, 0.026), (1.294, 0.0112, 0.021), (1.290, 0.0095, 0.014)]
    rows = []
    for y, w, l in knot:
        c = front_point(min(y, 1.30), 0.0, 0.0); c[1] = y; c[2] -= max(0, y - 1.30) * 0.9
        rows.append(np.array([c + [o * w, 0, l * (1 - 0.45 * o * o) - 0.004] for o in off]))
    nr, nc = len(rows), 5; P = np.concatenate(rows)
    PARTS.append(mesh(P, uvr('tie', np.tile(np.linspace(.1, .9, nc), nr), np.repeat(np.linspace(.02, .2, nr), nc)), grid_tris(nr, nc, flip=True), torso_donor(P), 'tie'))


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
    w = width * np.interp(t, [0, 0.18, 0.45, 0.66, 0.84, 1], [root, 0.95, 1.0, 0.86, 0.60, tipw])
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


def dirpoint(d, grow):
    d = np.asarray(d, float); d = d / np.linalg.norm(d)
    return HC + d * np.array([HEAD_R[0], HEAD_R[1], HEAD_R[2] * (1.04 if d[2] > 0 else 1.07)]) * grow


def slerp(a, b, t):
    a = np.asarray(a, float) / np.linalg.norm(a); b = np.asarray(b, float) / np.linalg.norm(b)
    w = math.acos(np.clip(a @ b, -1, 1))
    return (math.sin((1 - t) * w) * a + math.sin(t * w) * b) / math.sin(w)


def braid_weights(s_, q):
    """Trọng số theo vị trí dọc bím, chuyển mượt giữa hai khớp liền nhau."""
    D = np.zeros((len(s_), len(joints)))
    for k in range(4):
        a, b = BRAID_AT[k], BRAID_AT[k + 1]
        prev = J[f'Braid_{q}{k - 1}'] if k else J['Bip01 Head']
        m = (s_ >= a) & (s_ <= b) if k == 3 else (s_ >= a) & (s_ < b)
        f = 0.5 + 0.5 * np.clip((s_[m] - a) / ((b - a) * 0.6), 0, 1)
        D[m, J[f'Braid_{q}{k}']] = f; D[m, prev] += 1 - f
    D[s_ < 0, J['Bip01 Head']] = 1
    return sparse4(D)


def build_braid(s, q):
    """Bím ba lọn thật: ba ống tóc đan nhau quanh đường tâm."""
    n = 29
    path = spline([(s * x, y, z) for x, y, z in BRAID], 121)
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; seg /= seg[-1]
    at = lambda t: np.array([np.interp(t, seg, path[:, c]) for c in range(3)])
    END = 0.735  # nơ buộc ở đây
    def frame(t):
        tg = at(min(1, t + 0.01)) - at(max(0, t - 0.01)); tg /= np.linalg.norm(tg)
        out = np.array([s * 0.35, 0.15, 1.0]) if t > 0.3 else np.array([s * (1.0 - t * 2), 0.15, t * 3.3])
        out = out - tg * (out @ tg); out /= np.linalg.norm(out)
        return at(t), tg, np.cross(tg, out), out
    PHI = 2 * math.pi * 2.9; m = 6
    for k in range(3):
        rows, sv, uu = [], [], []
        cs = []
        for i in range(n):
            t = END * i / (n - 1); c, tg, side, out = frame(t)
            ph = PHI * i / (n - 1) + 2 * math.pi * k / 3
            size = np.interp(t, [0, 0.10, 0.45, END - 0.04, END], [0.80, 1.05, 1.0, 0.78, 0.42])
            cs.append((c + side * math.sin(ph) * 0.0135 * size + out * math.sin(2 * ph) * 0.0068 * size, side, out, size, t))
        for i in range(n):
            c, side, out, size, t = cs[i]
            tg = cs[min(i + 1, n - 1)][0] - cs[max(i - 1, 0)][0]; tg /= np.linalg.norm(tg)
            o2 = out - tg * (out @ tg); o2 /= np.linalg.norm(o2); s2 = np.cross(tg, o2)
            a = np.linspace(-math.pi, math.pi, m)
            rows.append(np.array([c + (s2 * math.sin(x) * 0.0125 + o2 * math.cos(x) * 0.0105) * size for x in a])); sv += [t] * m
            uu += [(i * 0.11) % 1.0] * m
        P = np.concatenate(rows); vv = np.tile(np.linspace(0, 1, m), n)
        u = np.abs((np.repeat(np.arange(n), m) * 0.10) % 2 - 1)
        PARTS.append(mesh(P, uvr('braid', u, vv), grid_tris(n, m), braid_weights(np.array(sv), q), 'braid'))
    rows, sv = [], []  # bím rút gọn, chỉ dùng ở LOD2
    for t, r_ in ((0, .017), (.12, .024), (.3, .024), (.5, .022), (.68, .018), (END, .009), (.84, .016), (1, .003)):
        c, tg, side, out = frame(t); rows.append(np.array([c + (side * math.sin(x) + out * math.cos(x) * .8) * r_ for x in np.linspace(-math.pi, math.pi, 6)])); sv += [t] * 6
    P = np.concatenate(rows); PARTS.append(mesh(P, uvr('braid', np.repeat(np.linspace(0, 1, 8), 6), np.tile(np.linspace(0, 1, 6), 8)), grid_tris(8, 6), braid_weights(np.array(sv), q), 'braidfar'))
    # đuôi tóc dưới nơ: vài lọn mềm chụm lại
    def tail(offs, wd, L):
        ts = np.linspace(END - 0.02, END + (1 - END) * L, 7); rows = []; sv = []
        for i, t in enumerate(ts):
            c, tg, side, out = frame(t); f = i / 6
            sp = math.sin(min(1, f * 1.5) * math.pi / 2) * (1 - 0.35 * f)
            w = wd * np.interp(f, [0, .25, .6, .85, 1], [.55, 1, .9, .5, .10])
            c = c + side * offs[0] * sp + out * offs[1] * sp
            rows.append(np.array([c + side * o * w + out * (1 - o * o) * w * 0.55 for o in np.linspace(-1, 1, 5)])); sv += [t] * 5
        P = np.concatenate(rows)
        u = np.tile(np.linspace(.1, .5, 5), 7); v = np.repeat(np.linspace(.35, .95, 7), 5)
        PARTS.append(mesh(P, uvr('hair', u, v), grid_tris(7, 5, flip=False), braid_weights(np.array(sv), q), 'tuft'))
    for offs, wd, L in (((0, .005), .012, 1.0), ((.010, .002), .010, .88), ((-.010, .002), .010, .92), ((.004, -.006), .011, .95), ((-.005, -.005), .010, .84)):
        tail(offs, wd, L)
    # nơ đỏ cam: đai buộc, hai cánh phồng, hai đuôi ngắn
    c, tg, side, out = frame(END); w = lambda P: braid_weights(np.full(len(P), END), q)
    a = np.linspace(0, 2 * math.pi, 11)
    add_loft([np.array([c + tg * h + side * math.cos(x) * r * 1.1 + out * math.sin(x) * r for x in a]) for h, r in ((-.0065, .0096), (0, .0112), (.0065, .0096))], 'redk', w, 'ribbon')
    f0 = c + out * 0.0125
    for d in (1, -1):
        rows = []
        for f in np.linspace(0, 1, 6):  # cánh: thắt ở giữa, xòe ra mép
            hh_ = np.interp(f, [0, .35, .8, 1], [.0035, .0095, .0135, .0115]); bulge = math.sin(f * math.pi) * 0.007
            cc = f0 + side * d * f * 0.030 - tg * f * 0.004
            rows.append(np.array([cc + tg * h * hh_ + out * (bulge * (1 - h * h) + 0.001) for h in np.linspace(-1, 1, 5)]))
        add_loft(rows, 'red', w, 'ribbon', flip=d < 0)
        add_loft([f0 + r for r in [np.array([side * d * (x + e) * 1.0 + tg * y + out * z for e in (-ww, ww)]) for x, y, z, ww in ((.002, .003, 0, .002), (.008, .013, .001, .004), (.013, .025, -.001, .0055))]], 'redk', w, 'ribbon', flip=d < 0)
    disc(f0, out, 0.0062, 'redk', w, 8, 0.0055)


def build_hair():
    for q, s in (('L', 1), ('R', -1)):  # khớp bím
        path = spline([(s * x, y, z) for x, y, z in BRAID], 121)
        seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; seg /= seg[-1]
        prev = 'Bip01 Head'
        for k, t in enumerate(BRAID_AT):
            add_joint(f'Braid_{q}{k}', prev, [np.interp(t, seg, path[:, c]) for c in range(3)]); prev = f'Braid_{q}{k}'
        build_braid(s, q)
    nc = 33; rows = []  # mũ tóc lót
    for k in np.linspace(0, 1, 11):
        row = []
        for phi in np.linspace(-math.pi, math.pi, nc):
            front = smooth01(1.75, 0.6, abs(phi)); lo = -0.72 * (1 - front) + 0.62 * front
            row.append(skull(phi, math.pi / 2 - k * (math.pi / 2 - lo), 1.022))
        rows.append(np.array(row))
    P = np.concatenate(rows)
    PARTS.append(mesh(P, uvr('hair', np.tile(np.linspace(0, 1, nc), len(rows)), np.clip((HY0 - P[:, 1]) / (HY0 - HY1), 0, 1)), grid_tris(len(rows), nc, flip=True), hair_weights(P), 'haircap'))
    rad = math.radians
    for s in (1, -1):
        root = np.array([s * BRAID[0][0], BRAID[0][1], BRAID[0][2]])
        e = (root - HC) / np.array(HEAD_R)
        def sweep(a, wd, grow, off, bow=0.0):
            """Lọn chải từ đường ngôi giữa (góc a, 0 = trán, 90 = đỉnh, 180 = gáy) vòng về gốc bím."""
            st_ = np.array([-s * 0.05, math.sin(rad(a)), math.cos(rad(a))])
            pts = [dirpoint(slerp(st_, e, t) + np.array([s * bow * math.sin(t * math.pi), 0, 0]), grow * (1 + 0.03 * math.sin(t * math.pi))) for t in (0, .2, .42, .64, .84)]
            pts += [root + [s * off[0], 0.012, off[1]], root + [s * off[0] * .5, -0.016, off[1] * .5 + 0.004]]
            clump(pts, wd, 9, 0.24, 0.75, 0.42, 'hair', 4)
        for i, a in enumerate((58, 70, 84, 98, 112, 127, 142, 158, 174, 190, 206)):
            sweep(a + rng.uniform(-2, 2), 0.046, 1.035 + 0.012 * (i % 2), (0.012 * math.cos(i), 0.010 * math.sin(i * 1.7)), 0.05)
        for i, a in enumerate((78, 106, 136, 168)):  # lớp phủ tạo tầng
            sweep(a, 0.030, 1.068, (0.010 * math.sin(i), 0.006), 0.10)
        # lọn mềm hai bên mặt: trước tai, ôm má, cong nhẹ vào trong
        for a, tip_y, wd, r, g, curl in ((70, 1.352, 0.030, 0.103, 1.075, -0.010), (80, 1.330, 0.026, 0.110, 1.06, 0.006), (61, 1.392, 0.019, 0.102, 1.095, -0.012), (88, 1.398, 0.018, 0.108, 1.06, -0.010)):
            phi = s * rad(a); d_ = np.array([math.sin(phi), 0, math.cos(phi)]); at = lambda y, q_: np.array([HC[0], y, HC[2]]) + d_ * q_
            clump([skull(s * rad(18), 1.32, 1.04), skull(s * rad(a - 14), 0.86, g), skull(phi, 0.34, g * 1.01), skull(phi, -0.12, g), at((tip_y + 1.47) / 2, r + 0.004), at(tip_y + 0.026, r), at(tip_y, r + curl)], wd, 11, 0.36, 0.5, 0.10, 'hair', 4)
    # mái thưa thẳng, rẽ nhẹ ở giữa: (góc gốc, góc ngọn, độ cao ngọn, bề rộng, độ phồng)
    bangs = [(3, 4, 1.484, 0.028, 1.100), (-3, -8, 1.494, 0.034, 1.108), (8, 15, 1.490, 0.036, 1.112), (-9, -20, 1.483, 0.036, 1.104), (13, 28, 1.482, 0.036, 1.104), (-14, -31, 1.487, 0.036, 1.112),
             (18, 42, 1.462, 0.034, 1.110), (-18, -43, 1.460, 0.034, 1.104), (22, 56, 1.425, 0.028, 1.100), (-22, -57, 1.423, 0.028, 1.106)]
    bangs += [(r0, a, y, 0.040, 1.070) for r0, a, y in ((5, 11, 1.502), (-5, -13, 1.503), (11, 24, 1.502), (-11, -25, 1.500), (16, 37, 1.494), (-16, -37, 1.492), (20, 50, 1.470), (-20, -50, 1.470), (0, -1, 1.505))]
    bangs += [(6, 10, 1.478, 0.010, 1.118), (-12, -26, 1.480, 0.009, 1.118), (15, 36, 1.472, 0.010, 1.120)]
    for r0, a, tip_y, wd, grow in bangs:
        p0, p1 = rad(r0), rad(a)
        el_end = math.asin(np.clip((tip_y - HC[1]) / (HEAD_R[1] * grow), -.9, .9))
        clump([skull(rad(r0 + 150), 1.44, 1.03), skull(p0, 1.26, 1.055), skull(p0 + (p1 - p0) * .55, 0.84, grow), skull(p0 + (p1 - p0) * .88, 0.44, grow * 1.005), skull(p1, (0.44 + el_end) / 2 - .05, grow * 1.0), skull(p1 * (1.0 - 0.02), el_end, grow * 0.985)],
              wd, 10, 0.20, 0.50, 0.07, 'bang', 4 if grow > 1.08 else 3)
    for s, a, k in ((1, 96, 1.10), (-1, 104, 1.11)):  # sợi tơ rối nhẹ
        phi = s * rad(a)
        clump([skull(phi, 1.45, 1.05), skull(phi, 0.8, k), skull(phi, 0.2, k * 1.02), skull(phi, -0.35, k * 1.03), skull(phi * .97, -0.70, k * 1.10)], 0.0055, 10, 0.5, 0.6, 0.2, 'hair', 3)


# ---------- kính: hai gọng gần tròn, cầu, càng, đệm mũi
GL_C, GL_W, GL_H = np.array([0.0465, 1.4690]), 0.0375, 0.0285


def gz(x):
    return 0.1015 - 1.9 * np.asarray(x) ** 2


def tube(path, r, tex, name, seg=6, closed=False, weights=None):
    path = np.asarray(path, float); n = len(path); rows = []
    r = np.broadcast_to(r, n); ref = np.array([0, 0, 1.0])
    for i, p in enumerate(path):
        tg = (path[(i + 1) % n] - path[i - 1]) if closed else path[min(i + 1, n - 1)] - path[max(i - 1, 0)]
        tg = tg / np.linalg.norm(tg); up = ref if abs(tg @ ref) < .85 else np.array([0, 1.0, 0])
        a = np.cross(tg, up); a /= np.linalg.norm(a); b = np.cross(a, tg)
        rows.append(np.array([p + (a * math.cos(x) + b * math.sin(x)) * r[i] for x in np.linspace(0, 2 * math.pi, seg + 1)]))
    if closed:
        rows.append(rows[0])
    add_loft(rows, tex, weights or (lambda P: rigid(len(P), 'Head')), name)


def build_glasses():
    for s in (1, -1):
        a = np.linspace(0, 2 * math.pi, 26, endpoint=False)
        e = 2 / 2.5  # giữa tròn và chữ nhật bo
        x = GL_C[0] + GL_W * np.sign(np.cos(a)) * np.abs(np.cos(a)) ** e
        y = GL_C[1] + GL_H * np.sign(np.sin(a)) * np.abs(np.sin(a)) ** e
        tube(np.stack([s * x, y, gz(x)], -1), 0.00135 + 0.00055 * np.clip(np.sin(a), 0, 1), 'black', 'glasses', 5, True)
        xo = GL_C[0] + GL_W
        tube([[s * (xo - .001), 1.4775, gz(xo)], [s * (xo + .006), 1.4785, gz(xo) - .003], [s * 0.0945, 1.4785, 0.068], [s * 0.0985, 1.4775, 0.030], [s * 0.100, 1.476, -0.006]], 0.0017, 'black', 'glasses', 5)
        xi = GL_C[0] - GL_W
        tube([[s * (xi + .001), 1.460, gz(xi)], [s * (xi + .0005), 1.457, gz(xi) - .006], [s * (xi - .001), 1.453, gz(xi) - .010]], 0.0009, 'steel', 'glasses', 4)
    xi = GL_C[0] - GL_W + 0.0008
    tube([[x, 1.4745 + 0.0035 * (1 - (x / xi) ** 2), gz(x) + 0.001] for x in np.linspace(-xi, xi, 7)], 0.0018, 'black', 'glasses', 6)


# ---------- sách và bút (chỉ hiện trong động tác cần tới)
BOOK_W, BOOK_H, BOOK_T = 0.148, 0.205, 0.020


def box(c, h, tex, name, weights):
    c, h = np.asarray(c, float), np.asarray(h, float); P, I = [], []
    for ax in range(3):
        for sg in (1, -1):
            u, v = np.eye(3)[(ax + 1) % 3], np.eye(3)[(ax + 2) % 3]; b = len(P)
            for a_, b_ in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                P.append(c + (np.eye(3)[ax] * sg + u * a_ + v * b_ * sg) * h)
            I += [(b, b + 1, b + 2), (b, b + 2, b + 3)]
    P = np.array(P); PARTS.append(mesh(P, uvr(tex, np.full(len(P), .5), np.full(len(P), .5)), I, weights(P), name))


def build_props():
    add_joint('Prop_Book', 'Bip01 Spine2', world[J['Bip01 Spine2']])
    o = world[J['Prop_Book']]
    def w(P):
        Jn, W = rigid(len(P), 'Head'); Jn[:, 0] = J['Prop_Book']; return Jn, W
    b = lambda c, h, tex, name: box(o + np.array(c), h, tex, name, w)
    T_, Wd, Hh = BOOK_T / 2, BOOK_W / 2, BOOK_H / 2
    # sách đóng: mặt bìa hướng +z, gáy ở -x
    b([0, 0, T_ - .001], [Wd, Hh, .0012], 'cover', 'PROP_BookClosed'); b([0, 0, -T_ + .001], [Wd, Hh, .0012], 'cover', 'PROP_BookClosed')
    b([-Wd + .001, 0, 0], [.0014, Hh, T_], 'coverdk', 'PROP_BookClosed'); b([.001, 0, 0], [Wd - .004, Hh - .004, T_ - .002], 'paper', 'PROP_BookClosed')
    b([0.0, .045, T_ + .0004], [.042, .014, .0003], 'gold', 'PROP_BookClosed')
    # sách mở: hai trang hơi cong, bìa ở dưới; +z là mặt trang, +y là đầu trang
    for s in (1, -1):
        f = np.linspace(0, 1, 7); x = s * (f * (BOOK_W - .004)); z = 0.004 + 0.012 * np.sin(np.clip(f * 1.25, 0, 1) * math.pi) * (1 - .3 * f) + f * 0.016
        rows = [np.stack([x, np.full(7, y_), z], -1) + o for y_ in (Hh - .004, 0, -Hh + .004)]
        P = np.concatenate(rows); u = np.tile(f if s > 0 else 1 - f, 3); v = np.repeat([0, .5, 1], 7)
        PARTS.append(mesh(P, uvr('page', u, v), grid_tris(3, 7, flip=s < 0), w(P), 'PROP_BookOpen'))
        rows = [np.stack([s * f * BOOK_W, np.full(7, y_), f * 0.012 - 0.003], -1) + o for y_ in (Hh, -Hh)]
        P = np.concatenate(rows); PARTS.append(mesh(P, uvr('cover', np.full(14, .5), np.full(14, .5)), grid_tris(2, 7, flip=s < 0), w(P), 'PROP_BookOpen'))
        for y_ in (Hh - .004, -Hh + .004):  # cạnh giấy
            P = np.concatenate([np.stack([x, np.full(7, y_), z], -1) + o, np.stack([x, np.full(7, y_), f * .012 - .002], -1) + o])
            PARTS.append(mesh(P, uvr('paper', np.full(14, .5), np.full(14, .5)), grid_tris(2, 7), w(P), 'PROP_BookOpen'))
    hand = lambda P: rigid(len(P), 'R Hand')
    tip, tail_ = np.array([-0.672, 1.240, 0.050]), np.array([-0.585, 1.352, 0.040]); d = tail_ - tip
    tube([tip + d * .10, tip + d], 0.0036, 'pen', 'PROP_Pen', 6, False, hand); tube([tip, tip + d * .04, tip + d * .11], [.0006, .0018, .0036], 'steel', 'PROP_Pen', 6, False, hand)


# ================================================================= mặt và biểu cảm
def warp(P):
    """Chỉnh khuôn mặt theo ảnh mẫu: mắt to hơn, má mềm hơn, cằm bớt nhọn. Biến hình đi qua cùng một phép nên vẫn khớp."""
    P = P.copy(); q = P.copy()
    for s in (1, -1):
        d = P[:, :2] - np.array([s * 0.0425, 1.4765]); r = np.hypot(d[:, 0] / 1.15, d[:, 1])
        w = (1 - smooth01(0.026, 0.050, r)) * (P[:, 2] > 0.02) * (s * P[:, 0] > 0)
        q[:, 0] += d[:, 0] * 0.09 * w; q[:, 1] += d[:, 1] * 0.15 * w
    front = smooth01(-0.01, 0.04, P[:, 2])
    q[:, 0] *= 1 + 0.075 * np.exp(-((P[:, 1] - 1.413) / 0.017) ** 2) * front
    q[:, 1] += 0.0045 * smooth01(1.412, 1.385, P[:, 1]) * front
    return q


def build_face():
    sel = [('face_face', 'face'), ('eyewhite_eyewhite', 'eyewhite'), ('mouth_mouth', 'mouth'), ('iris_iris', 'iris'), ('eyehi_eyehi', 'eyehi'),
           ('eyeline_eyeline', 'eyeline'), ('lash_lash', 'lash'), ('brow_brow', 'brow')]
    for name, tex in sel:
        p = S[name]; n = len(p['P']); z = np.zeros((n, 3))
        M = p['M']
        g = lambda k: M.get(k, z)
        soft = g('MTH_Fun') * 0.42 + g('EYE_Joy') * 0.0  # nụ cười nhẹ có sẵn
        wink = g('EYE_Joy') * smooth01(-0.004, 0.004, p['P'][:, 0])[:, None]
        morph = {
            'blink': g('EYE_Close'),
            'vui': g('EYE_Joy') + g('BRW_Joy') + g('MTH_Fun') * 1.0,
            'ngacNhien': g('ALL_Surprised') * 0.9,
            'buon': g('BRW_Sorrow') * 0.9 + g('EYE_Sorrow') * 0.6 + g('MTH_Down') * 0.9,
            'ngaiNgung': g('EYE_Close') * 0.32 + g('BRW_Sorrow') * 0.7 + g('MTH_Sorrow') * 0.35,
            'phaCach': wink + g('MTH_Joy') * 0.8 + g('BRW_Fun') * 0.5,
            'aa': g('MTH_A'), 'oo': g('MTH_O'), 'mim': g('MTH_Fun') * 0.6,
        }
        rest = p['P'] + soft; morph = {k: warp(rest + v - (soft if k in ('vui', 'ngacNhien', 'buon', 'ngaiNgung', 'phaCach', 'oo') else 0)) - warp(rest) for k, v in morph.items()}
        PARTS.append(mesh(warp(rest), remap(p, tex), p['I'], (p['J'], p['W']), tex, morph, True))
    # vệt đỏ má, giấu trong đầu cho tới khi biểu cảm "ngại ngùng" đẩy ra
    face = S['face_face']; tris = warp(face['P'])[face['I'].reshape(-1, 3)]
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


build_body(); build_skirt(); build_blazer(); build_sleeves(); build_shirt(); build_tie(); build_hair(); build_glasses(); build_face(); build_props()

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
CAPS = {'skin': 2050, 'socks': 300, 'shoes': 350, 'haircap': 260, 'blazer': 1250, 'sleeve': 350, 'shirt': 120}
PROPS = [p for p in PARTS if p['name'].startswith('PROP_')]
FAR = [p for p in PARTS if p['name'] == 'braidfar']
PARTS = [p for p in PARTS if not p['name'].startswith('PROP_') and p['name'] != 'braidfar']
for p in PARTS:
    if p['name'] in CAPS:
        p['I'] = simplify(p, CAPS[p['name']], 0.03)
BUDGET0 = 15000
from collections import Counter
cnt = Counter()
for p in PARTS:
    cnt[p['name']] += len(p['I']) // 3
print(dict(cnt))
others = sum(len(p['I']) // 3 for p in PARTS if p['name'] not in ('hair', 'bang'))
hair = [p for p in PARTS if p['name'] in ('hair', 'bang')]
hair_tris = sum(len(p['I']) // 3 for p in hair)
if others + hair_tris > BUDGET0:
    ratio = (BUDGET0 - others - 150) / hair_tris
    for p in hair:
        p['I'] = simplify(p, max(12, len(p['I']) // 3 * ratio), 0.05)

FACE_MORPHS = ['blink', 'vui', 'ngacNhien', 'buon', 'ngaiNgung', 'phaCach', 'aa', 'oo', 'mim']
lod0_body = compact(merge([p for p in PARTS if not p['face'] and p['name'] != 'glasses'], ['sit', 'bend']))
lod0_glasses = compact(merge([p for p in PARTS if p['name'] == 'glasses']))
prop_meshes = {n: compact(merge([p for p in PROPS if p['name'] == n])) for n in sorted({p['name'] for p in PROPS})}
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
        same = [p for p in PARTS + FAR if p['name'] == name]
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
lod2 = far_lod({'skin': 210, 'socks': 70, 'shoes': 60, 'skirt': 120, 'blazer': 120, 'sleeve': 100, 'shirt': 16, 'tie': 10, 'braidfar': 140, 'ribbon': 24, 'haircap': 40, 'hair': 120, 'bang': 70, 'face': 70, 'iris': 12, 'lash': 10})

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

# ---------- động tác với sách, kính: chồng động học ngược (IK) hai tay lên động tác nền
S2 = J['Bip01 Spine2']; HD = J['Bip01 Head']; BK = J['Prop_Book']
unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)
ease = lambda x: float(smooth01(0, 1, x))


def frame3(x, y):
    """Ma trận quay có trục x cho trước, trục y gần y nhất."""
    x = unit(x); y = np.asarray(y, float); y = unit(y - x * (x @ y))
    return np.stack([x, y, np.cross(x, y)], 1)


class Pose:
    def __init__(self, clip, t):
        self.rot = [Ro.identity()] * len(joints); self.tr = local.copy()
        for nd, pa, tt, v in ANIMS[clip]:
            c = np.array([np.interp(t % max(tt[-1], 1e-6), tt, v[:, k]) for k in range(v.shape[1])]) if len(tt) > 1 else v[0]
            if pa == 'rotation':
                self.rot[nd] = Ro.from_quat(c)
            elif pa == 'translation':
                self.tr[nd] = c
        self.fk()

    def fk(self):
        self.Q, self.X = [None] * len(joints), [None] * len(joints)
        for i in joints:
            if i in par:
                p = par[i]; self.Q[i] = self.Q[p] * self.rot[i]; self.X[i] = self.X[p] + self.Q[p].apply(self.tr[i])
            else:
                self.Q[i], self.X[i] = self.rot[i], self.tr[i]

    def turn(self, bone, x=0.0, y=0.0, z=0.0):
        """Quay thêm (độ) theo trục của thân trên."""
        i = J['Bip01 ' + bone]; W_ = self.Q[S2]
        r = W_ * Ro.from_euler('YXZ', [y, x, z], degrees=True) * W_.inv()
        self.rot[i] = self.Q[par[i]].inv() * r * self.Q[i]; self.fk()

    def setw(self, i, R):
        self.rot[i] = self.Q[par[i]].inv() * R; self.fk()

    def at(self, j, p):
        """Điểm p (tọa độ lúc dựng) đi theo khớp j."""
        return self.X[j] + self.Q[j].apply(np.asarray(p, float) * K - world[j])

    def reach(self, side, wrist, fingers, palm, elbow, ref=None):
        """Đưa cổ tay tới wrist; fingers, palm, elbow là hướng trong hệ của khớp ref (mặc định thân trên)."""
        A = self.Q[S2 if ref is None else ref].apply
        fingers, palm, elbow = unit(A(fingers)), unit(A(palm)), unit(A(elbow))
        sx = 1 if side == 'L' else -1
        u, f, h = (J[f'Bip01 {side} {n}'] for n in ('UpperArm', 'Forearm', 'Hand'))
        a, b = np.linalg.norm(local[f]), np.linalg.norm(local[h]); s_ = self.X[u]
        d = wrist - s_; L = np.clip(np.linalg.norm(d), abs(a - b) + .01, (a + b) * .998); d = unit(d)
        ca = (a * a + L * L - b * b) / (2 * a * L); pole = unit(elbow - d * (elbow @ d))
        el = s_ + d * a * ca + pole * a * math.sqrt(max(0, 1 - ca * ca)); wr = s_ + d * L
        up, fo = unit(el - s_), unit(wr - el); n = np.cross(up, fo)
        n = unit(n) * (-sx)
        self.setw(u, Ro.from_matrix(frame3(up * sx, n)))
        H = frame3(fingers * sx, -palm); hy = H[:, 1] - fo * (H[:, 1] @ fo)
        self.setw(f, Ro.from_matrix(frame3(fo * sx, unit(n) * .55 + unit(hy) * .45 if np.linalg.norm(hy) > .2 else n)))
        self.setw(h, Ro.from_matrix(H))

    def curl(self, side, deg, thumb=None):
        sx = 1 if side == 'L' else -1
        for k, d in enumerate(np.broadcast_to(deg, 4)):
            for j, m in ((f'{k + 1}', 1.0), (f'{k + 1}1', 1.1), (f'{k + 1}2', .8)):
                self.rot[J[f'Bip01 {side} Finger{j}']] = Ro.from_euler('z', -sx * d * m, degrees=True)
        if thumb is not None:
            for j, m in (('0', .6), ('01', 1), ('02', 1)):
                self.rot[J[f'Bip01 {side} Finger{j}']] = Ro.from_euler('y', sx * thumb * m, degrees=True)
        self.fk()

    def book(self, pos, x, y):
        """Đặt sách: pos thế giới, trục x và y của sách trong thế giới."""
        R = Ro.from_matrix(frame3(x, y)); q = self.Q[S2]
        self.rot[BK] = q.inv() * R; self.tr[BK] = q.inv().apply(pos - self.X[S2]); self.fk()


def blend(a, b, w):
    out = Pose.__new__(Pose); out.tr = a.tr * (1 - w) + b.tr * w; out.rot = []
    for p, q in zip(a.rot, b.rot):
        out.rot.append(p * Ro.from_rotvec((p.inv() * q).as_rotvec() * w))
    out.fk(); return out


def record(name, base_, dur, fn, fps=15):
    n = int(round(dur * fps)) + 1; t = np.linspace(0, dur, n).astype(np.float32); ps = [fn(float(x)) for x in t]
    out = []
    for i in joints:
        if 'HairJoint' in names[i] or 'Braid' in names[i]:
            continue
        v = np.array([p.rot[i].as_quat() for p in ps])
        for k in range(1, n):  # giữ dấu liên tục
            if v[k] @ v[k - 1] < 0:
                v[k] = -v[k]
        out.append((i, 'rotation', t, v.astype(np.float32)))
        if i == BK or any(nd == i and pa == 'translation' for nd, pa, _, _ in ANIMS[base_]):
            out.append((i, 'translation', t, np.array([p.tr[i] for p in ps]).astype(np.float32)))
    ANIMS[name] = out


def eyes_down(p, deg):
    for e in ('LEye', 'REye'):
        p.turn(e, x=deg)


def reading(base_, c, tilt, neck, head, dur):
    """Hai tay đỡ sách mở, mắt nhìn xuống và lướt theo dòng; giữa chừng tay phải lật trang."""
    def fn(t):
        p = Pose(base_, t); s_ = t / dur
        scan = math.sin(t * 2 * math.pi / (dur / 4)); p.turn('Neck', x=neck, y=scan * 1.5); p.turn('Head', x=head, y=scan * 3.0); eyes_down(p, 7)
        Y = p.Q[S2].apply([0, math.sin(tilt), math.cos(tilt)]); X = p.Q[S2].apply([-1, 0, 0]); Zb = np.cross(X, Y)  # +X là bên phải trang sách, tức bên phải người đọc
        o_ = p.at(S2, c); p.book(o_, X, Y)
        q = lambda x, y, z: o_ + (X * x + Y * y + Zb * z) * K
        for side, sx in (('L', 1), ('R', -1)):
            bx = -sx; w = q(bx * .135, -.125, -.018); f = Y * .90 - X * (bx * .42) ; pal = Zb
            if side == 'R':  # lật trang
                k = max(0.0, 1 - abs(s_ - .62) / .13); k = ease(k); m = ease((s_ - .53) / .18)
                w = w * (1 - k) + (q(.15 - .20 * m, -.095, .085)) * k; f = unit(f * (1 - k) + (Y * .45 - X * .75 - Zb * .35) * k); pal = unit(pal * (1 - k) + (-Zb * .8 - X * .5) * k - X * .35 * math.sin(k * math.pi))
            iv = p.Q[S2].inv().apply
            p.reach(side, w, iv(f), iv(pal), [sx * .75, -1, -.25]); p.curl(side, [14, 18, 20, 24], 18)
        return p
    return fn


record('ReadStand', 'Idle', 8.0, reading('Idle', [0, 1.085, 0.285], 0.80, 13, 15, 8.0))
record('Read', 'Sit', 10.0, reading('Sit', [0, 1.045, 0.285], 0.70, 15, 17, 10.0))


def hold_book(t):
    """Ôm sách đóng trước ngực trái."""
    p = Pose('Idle', t); X = p.Q[S2].apply(unit([1, .16, 0])); Y = p.Q[S2].apply(unit([-.16, 1, -.10]))
    o_ = p.at(S2, [0.045, 1.115, 0.172]); p.book(o_, X, Y); Zb = np.cross(X, Y)
    q = lambda x, y, z: o_ + (X * x + Y * y + Zb * z) * K
    p.reach('L', q(.098, -.088, .030), [-.93, .22, .22], [-.10, .25, -1], [.9, -1, -.35]); p.curl('L', [12, 14, 18, 22], 10)
    p.reach('R', q(-.105, .012, .034), [.90, .40, .10], [.05, .05, -1], [-.9, -1, -.25]); p.curl('R', [10, 12, 14, 18], 10)
    return p


record('HoldBook', 'Idle', dur0 := float(max(t.max() for _, _, t, _ in ANIMS['Idle'])), hold_book)


def hold_side(t):
    """Đứng, tay trái cầm sách buông bên hông."""
    p = Pose('Idle', t)
    p.reach('L', p.at(S2, [0.215, 0.895, 0.030]), [.05, -1, .10], [-1, -.05, 0], [.5, 0, -1]); p.curl('L', [42, 46, 50, 54], 20)
    h = J['Bip01 L Hand']; f = p.Q[h].apply([1, 0, 0]); pal = p.Q[h].apply([0, -1, 0]); fw = p.Q[h].apply([0, 0, 1])
    p.book(p.X[h] + (f * .165 + pal * .022 + fw * .0) * K, fw, -f)
    return p


record('HoldBookSide', 'Idle', dur0, hold_side)


def write(t):
    """Sổ đặt trên tay trái, tay phải viết từng dòng."""
    p = Pose('Idle', t); D = 8.0; p.turn('Neck', x=13, y=-1); p.turn('Head', x=16, y=-2); eyes_down(p, 8)
    a = 1.02; Y = p.Q[S2].apply([0, math.cos(a), math.sin(a)]); X = p.Q[S2].apply([-1, 0, 0]); Zb = np.cross(X, Y)
    o_ = p.at(S2, [0.03, 1.075, 0.275]); p.book(o_, X, Y); q = lambda x, y, z: o_ + (X * x + Y * y + Zb * z) * K; iv = p.Q[S2].inv().apply
    p.reach('L', q(-.130, -.120, -.020), iv(Y * .85 + X * .5), iv(Zb), [.8, -1, -.2]); p.curl('L', [12, 14, 18, 22], 18)
    line = (t / D * 4) % 1; row = int(t / D * 4) % 4; go = min(1, line / .82); back = max(0, (line - .82) / .18)
    x = .030 + .085 * (go if not back else 1 - ease(back)); y = .045 - .016 * row; lift = .012 * math.sin(math.pi * back) if back else .0015 * abs(math.sin(t * 26))
    if row == 3 and back:
        y += .048 * ease(back)
    elif back:
        y -= .016 * ease(back)
    y += .0025 * math.sin(t * 24)
    f = unit(-X * .42 + Y * .62 - Zb * .42); pal = unit(-X * .72 - Zb * .62 - Y * .10); hy = -(pal - f * (pal @ f)); R = frame3(-f, hy)
    tip = (np.array([-0.672, 1.240, 0.050]) * K - world[J['Bip01 R Hand']])
    p.reach('R', q(x, y, .021 + lift) - R @ tip, iv(f), iv(pal), [-.9, -1, -.1]); p.curl('R', [24, 34, 46, 52], 26)
    return p


record('Write', 'Idle', 8.0, write)


def adjust(t):
    """Tay phải đưa lên chỉnh gọng kính rồi hạ xuống."""
    p = Pose('Idle', t); D = 3.4; w = ease(t / .9) * (1 - ease((t - 2.35) / .95)); push = ease((t - 1.0) / .35) * (1 - ease((t - 1.6) / .4))
    q = Pose('Idle', t); q.turn('Neck', x=3); q.turn('Head', x=5 - 4 * push, z=2)
    H = q.Q[HD]; f = unit([.50, .82, .16]); pal = unit([.55, -.20, -.80]); R = frame3(-H.apply(f), -H.apply(pal))
    tip = np.array([-0.668, 1.283, 0.040]) * K - world[J['Bip01 R Hand']]
    q.curl('R', [22, 34, 48, 56], 24)
    q.reach('R', q.at(HD, [-0.088, 1.462 + .003 * push, 0.094]) - R @ tip * .93, f, pal, [-.75, -1, .15], HD)
    return blend(p, q, w)


record('AdjustGlasses', 'Idle', 3.4, adjust)


def look_around(t):
    p = Pose('Idle', t); a = 34 * (ease(t / .8) - 2 * ease((t - 1.9) / 1.1) + ease((t - 4.1) / .8)); p.turn('Neck', y=a * .4); p.turn('Head', y=a * .6, x=-2)
    return p


record('LookAround', 'Idle', 5.0, look_around)
ONCE |= {'AdjustGlasses', 'LookAround'}
PROP_USE = {'ReadStand': ['PROP_BookOpen'], 'Read': ['PROP_BookOpen'], 'HoldBook': ['PROP_BookClosed'], 'HoldBookSide': ['PROP_BookClosed'], 'Write': ['PROP_BookOpen', 'PROP_Pen']}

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


LIVE = [i for i in joints if 'HairJoint' not in names[i]]
NEW = {o: k for k, o in enumerate(LIVE)}
for p in (lod0_body, lod0_face, lod0_glasses, lod1, lod2, *prop_meshes.values()):
    p['J'] = np.vectorize(lambda j: NEW.get(j, -1))(p['J']); assert (p['J'][p['W'] > 1e-4] >= 0).all()
    p['J'] = np.maximum(p['J'], 0)
ANIMS = {n: [(NEW[nd], pa, t, v) for nd, pa, t, v in tr if nd in NEW] for n, tr in ANIMS.items()}
par = {NEW[c]: NEW[q] for c, q in par.items() if c in NEW}
names = [names[i] for i in LIVE]; local = local[LIVE]; world = world[LIVE]; joints = list(range(len(LIVE)))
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
s0 = mesh_node('LOD0_glasses', lod0_glasses)
ND.append({'name': 'LOD0', 'children': [b0, f0, s0]}); g0 = len(ND) - 1
g1 = mesh_node('LOD1', lod1); g2 = mesh_node('LOD2', lod2)
pn = [mesh_node(n, p) for n, p in prop_meshes.items()]
root = len(ND); ND.append({'name': 'nu-3', 'children': [0, g0, g1, g2, *pn]})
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
doc = {'asset': {'version': '2.0', 'generator': 'interactive-3d-campus nu-3'}, 'scene': 0, 'scenes': [{'nodes': [root]}], 'nodes': ND, 'meshes': ME,
       'skins': [skin], 'animations': AN, 'accessors': AC, 'bufferViews': BV, 'buffers': [{'byteLength': len(B)}],
       'images': [{'name': 'atlas', 'mimeType': 'image/webp', 'bufferView': img}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
       'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': 0}}}],
       'materials': [{'name': 'nu3', 'doubleSided': True, 'alphaMode': 'MASK', 'alphaCutoff': 0.4, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1, 'baseColorTexture': {'index': 0}}}],
       'extensionsUsed': ['KHR_mesh_quantization', 'EXT_texture_webp'], 'extensionsRequired': ['KHR_mesh_quantization', 'EXT_texture_webp']}
js = json.dumps(doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
glb = os.path.join(HERE, 'nu-3.glb')
with open(glb, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(B)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(B), 0x004E4942) + bytes(B))

tris = lambda p: len(p['I']) // 3
allP = lod0_body['P']
size = np.concatenate([lod0_body['P'], lod0_face['P']])
dur = {n: round(float(max(t.max() for _, _, t, _ in tr)), 3) for n, tr in ANIMS.items()}
clips = {n: dict(seconds=dur[n], loop=n not in ONCE) for n in ANIMS}
clips['Walk']['speed_mps'] = round(1.214 * K, 3); clips['Run']['speed_mps'] = round(2.269 * K, 3)
module = {
    'id': 'nu-3', 'name': 'Nữ sinh viên đeo kính, tóc tết, cardigan xanh ngọc', 'version': '0.1.0', 'owner': 'a01-character', 'category': 'characters', 'unit': 'm',
    'size_m': [round(float(v), 3) for v in size.max(0) - size.min(0)], 'allow_offset': True, 'glb': 'nu-3.glb', 'interactive_nodes': [],
    'license': 'CC0 1.0 (lưới nền), MIT (chuyển động), phần còn lại của dự án', 'source': 'VRoid CC0 qua AI 3D Character Studio anime.glb; chuyển động Microsoft Rocketbox; xem LICENSE.txt',
    'shading': 'toon', 'height_m': HEIGHT,
    'lods': {'LOD0': {'node': 'LOD0', 'triangles': tris(lod0_body) + tris(lod0_face) + tris(lod0_glasses)}, 'LOD1': {'node': 'LOD1', 'triangles': tris(lod1)}, 'LOD2': {'node': 'LOD2', 'triangles': tris(lod2)}},
    'head_bone': 'Bip01 Head', 'clips': clips, 'props': PROP_USE, 'idle_extras': ['AdjustGlasses', 'ReadStand', 'LookAround', 'HoldBook', 'Write'],
    'sway': [{'anchor': 'Bip01 Spine2', 'bones': [f'Braid_{q}{k}' for k in range(5)]} for q in 'LR'], 'skirt_pitch': PITCH,
}
json.dump(module, open(os.path.join(HERE, 'module.json'), 'w'), ensure_ascii=False, indent=2)
print('tam giác', {k: v['triangles'] for k, v in module['lods'].items()}, 'KB', os.path.getsize(glb) // 1024, 'atlas KB', len(buf.getvalue()) // 1024, 'K', round(K, 3))
