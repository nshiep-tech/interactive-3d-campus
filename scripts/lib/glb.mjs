// Bộ KIỂM TRA GLB độc lập với bộ ghi GLB ở tools/glb-writer.mjs (không dùng chung mã).
import fs from 'node:fs';

const COMP = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

const mul = (a, b) => { const o = Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
function local(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}

export function inspectGlb(file) {
  const errors = [], warnings = [];
  const buf = fs.readFileSync(file);
  const fail = (m) => ({ ok: false, errors: [...errors, m], warnings, bytes: buf.length });
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) return fail('Không phải GLB (sai magic)');
  if (buf.readUInt32LE(4) !== 2) return fail('Chỉ chấp nhận glTF 2.0');
  if (buf.readUInt32LE(8) !== buf.length) errors.push('Độ dài khai báo khác kích thước file');
  let off = 12, json = null, bin = null;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    if (len % 4) errors.push('Chunk không căn 4 byte');
    if (off + 8 + len > buf.length) return fail('Chunk vượt quá cuối file');
    const body = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) { try { json = JSON.parse(body.toString('utf8')); } catch { return fail('Chunk JSON hỏng'); } }
    else if (type === 0x004e4942) bin = body;
    off += 8 + len;
  }
  if (!json) return fail('Thiếu chunk JSON');
  if (json.asset?.version !== '2.0') errors.push('asset.version phải là 2.0');
  for (const e of json.extensionsRequired ?? []) warnings.push(`Cần extension ${e}: runtime phải hỗ trợ`);
  if (json.buffers?.[0] && !json.buffers[0].uri && (!bin || json.buffers[0].byteLength > bin.length)) errors.push('Buffer ngắn hơn byteLength khai báo');

  const accessor = (i) => {
    const a = json.accessors?.[i]; if (!a) { errors.push(`Thiếu accessor ${i}`); return null; }
    const v = json.bufferViews?.[a.bufferView]; if (!v) return { a, data: null };
    if (json.buffers?.[v.buffer]?.uri) return { a, data: null };
    const n = NUM[a.type], size = COMP[a.componentType] * n, stride = v.byteStride ?? size;
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    if (!bin || start + stride * (a.count - 1) + size > bin.length) { errors.push(`Accessor ${i} đọc quá cuối buffer`); return { a, data: null }; }
    const get = (k, c = 0) => { const o = start + k * stride + c * COMP[a.componentType];
      return a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5125 ? bin.readUInt32LE(o) : a.componentType === 5123 ? bin.readUInt16LE(o) : a.componentType === 5121 ? bin.readUInt8(o) : a.componentType === 5122 ? bin.readInt16LE(o) : bin.readInt8(o); };
    return { a, get };
  };

  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let triangles = 0, vertices = 0, meshes = 0, degenerate = 0, signedVolume = 0;
  const names = [], seen = new Set();
  const visit = (i, m) => {
    const n = json.nodes?.[i]; if (!n) { errors.push(`Thiếu node ${i}`); return; }
    if (seen.has(i)) { errors.push(`Node ${i} bị tham chiếu nhiều lần`); return; } seen.add(i);
    if (n.name) names.push(n.name);
    const w = mul(m, local(n));
    if (n.mesh !== undefined) {
      const mesh = json.meshes?.[n.mesh]; if (!mesh) { errors.push(`Thiếu mesh ${n.mesh}`); return; }
      meshes++;
      for (const pr of mesh.primitives) {
        if (pr.material !== undefined && !json.materials?.[pr.material]) errors.push(`Thiếu material ${pr.material}`);
        if ((pr.mode ?? 4) !== 4) { warnings.push('Có primitive không phải tam giác'); continue; }
        const pos = accessor(pr.attributes.POSITION); if (!pos) continue;
        if (pr.attributes.NORMAL === undefined) warnings.push(`Mesh ${mesh.name ?? n.mesh} thiếu NORMAL`);
        vertices += pos.a.count;
        const idx = pr.indices !== undefined ? accessor(pr.indices) : null;
        const count = idx ? idx.a.count : pos.a.count;
        if (count % 3) errors.push('Số chỉ số không chia hết cho 3');
        triangles += Math.floor(count / 3);
        if (!pos.get || (idx && !idx.get)) { warnings.push('Hình học nén: không kiểm tra được kích thước'); continue; }
        const pts = [];
        for (let k = 0; k < pos.a.count; k++) {
          const [x, y, z] = [pos.get(k, 0), pos.get(k, 1), pos.get(k, 2)];
          const q = [0, 1, 2].map((r) => w[r] * x + w[4 + r] * y + w[8 + r] * z + w[12 + r]);
          if (q.some((v) => !Number.isFinite(v))) { errors.push('Tọa độ NaN/Infinity'); return; }
          pts.push(q); for (let r = 0; r < 3; r++) { min[r] = Math.min(min[r], q[r]); max[r] = Math.max(max[r], q[r]); }
        }
        for (let k = 0; k + 2 < count; k += 3) {
          const [a, b, c] = [0, 1, 2].map((j) => pts[idx ? idx.get(k + j) : k + j]);
          if (!a || !b || !c) { errors.push('Chỉ số đỉnh vượt phạm vi'); break; }
          const u = b.map((v, r) => v - a[r]), v = c.map((t, r) => t - a[r]);
          const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          if (Math.hypot(...cr) < 1e-12) degenerate++;
          signedVolume += (a[0] * cr[0] + a[1] * cr[1] + a[2] * cr[2]) / 6;
        }
      }
    }
    for (const c of n.children ?? []) visit(c, w);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (const r of json.scenes?.[json.scene ?? 0]?.nodes ?? []) visit(r, I);
  if (!meshes) errors.push('Scene không có mesh nào');
  if (degenerate) warnings.push(`${degenerate} tam giác suy biến`);
  if (meshes && signedVolume < 0) errors.push('Mặt tam giác quay vào trong (thể tích có dấu âm)');
  const r3 = (a) => a.map((v) => Math.round(v * 1000) / 1000);
  return { ok: !errors.length, errors, warnings, bytes: buf.length, triangles, vertices, meshes,
    materials: json.materials?.length ?? 0, animations: json.animations?.length ?? 0, skins: json.skins?.length ?? 0, nodes: names,
    bbox: meshes && min[0] !== Infinity ? { min: r3(min), max: r3(max), size: r3(max.map((v, i) => v - min[i])) } : null };
}
