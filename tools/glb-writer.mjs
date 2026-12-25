// Tạo GLB thật từ hình khối cơ bản, không cần Blender hay npm.
// Đơn vị mét, Y hướng lên, mặt trước quay về +Z, gốc tọa độ ở giữa đáy vật thể.
//
//   const m = new GlbModel('ten-module');
//   const go = m.material('go', { color: [0.7, 0.5, 0.3], roughness: 0.7 });
//   m.box('mat_ghe', { size: [0.45, 0.03, 0.42], at: [0, 0.44, 0], material: go });
//   m.cylinder('chan', { radius: 0.015, height: 0.43, at: [0.2, 0.215, 0.2], material: go });
//   m.write('duong/dan.glb');
//
// at = tâm khối; rotate = [x, y, z] theo độ (áp dụng theo thứ tự X, Y, Z).
// parent = tên node đã tạo bằng m.group(); dùng nhóm cho phần chuyển động (mặt ghế gập, cánh cửa).
import fs from 'node:fs';
import path from 'node:path';

const quat = ([x, y, z]) => {
  const h = Math.PI / 360, [a, b, c] = [x * h, y * h, z * h];
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
  return [sx * cy * cz - cx * sy * sz, cx * sy * cz + sx * cy * sz, cx * cy * sz - sx * sy * cz, cx * cy * cz + sx * sy * sz];
};

export class GlbModel {
  constructor(name) { this.name = name; this.materials = []; this.nodes = []; this.meshes = []; this.byName = new Map(); }

  material(name, { color = [0.8, 0.8, 0.8], alpha = 1, metallic = 0, roughness = 0.8, emissive } = {}) {
    // color là sRGB 0..1 cho dễ hình dung; glTF cần giá trị tuyến tính.
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const m = { name, pbrMetallicRoughness: { baseColorFactor: [...color.map(lin), alpha], metallicFactor: metallic, roughnessFactor: roughness } };
    if (alpha < 1) m.alphaMode = 'BLEND';
    if (emissive) m.emissiveFactor = emissive.map(lin);
    return this.materials.push(m) - 1;
  }

  #node(name, node, parent) {
    if (this.byName.has(name)) throw new Error(`Trùng tên node: ${name}`);
    const i = this.nodes.push({ name, ...node }) - 1;
    this.byName.set(name, i);
    if (parent !== undefined) {
      const p = this.byName.get(parent); if (p === undefined) throw new Error(`Không có nhóm: ${parent}`);
      (this.nodes[p].children ??= []).push(i); this.nodes[i].child = true;
    }
    return name;
  }

  group(name, { at = [0, 0, 0], rotate = [0, 0, 0], parent } = {}) {
    return this.#node(name, { translation: at, rotation: quat(rotate) }, parent);
  }

  mesh(name, { positions, normals, indices, at = [0, 0, 0], rotate = [0, 0, 0], material = 0, parent }) {
    this.meshes.push({ name, positions, normals, indices, material });
    return this.#node(name, { translation: at, rotation: quat(rotate), mesh: this.meshes.length - 1 }, parent);
  }

  box(name, { size: [w, h, d], ...o }) {
    const p = [], n = [], idx = [], f = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    for (const nn of f) {
      const u = nn[1] ? [1, 0, 0] : [0, 1, 0];
      const v = [nn[1] * u[2] - nn[2] * u[1], nn[2] * u[0] - nn[0] * u[2], nn[0] * u[1] - nn[1] * u[0]];
      const b = p.length / 3;
      for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        p.push(...[w, h, d].map((q, k) => (nn[k] + s * u[k] + t * v[k]) * q / 2)); n.push(...nn);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return this.mesh(name, { positions: p, normals: n, indices: idx, ...o });
  }

  // Trục theo Y. radiusTop khác radius để làm nón cụt (thân cây, chụp đèn).
  cylinder(name, { radius, radiusTop = radius, height, segments = 16, ...o }) {
    const p = [], n = [], idx = [], h = height / 2, sl = (radius - radiusTop) / height, nl = Math.hypot(1, sl);
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      p.push(radius * c, -h, radius * s, radiusTop * c, h, radiusTop * s);
      n.push(c / nl, sl / nl, s / nl, c / nl, sl / nl, s / nl);
      if (i < segments) { const b = i * 2; if (radiusTop > 0) idx.push(b, b + 1, b + 3); if (radius > 0) idx.push(b, b + 3, b + 2); }
    }
    for (const [y, r, ny] of [[-h, radius, -1], [h, radiusTop, 1]]) {
      if (r <= 0) continue;
      const c0 = p.length / 3; p.push(0, y, 0); n.push(0, ny, 0);
      for (let i = 0; i < segments; i++) { const a = (i / segments) * Math.PI * 2; p.push(r * Math.cos(a), y, r * Math.sin(a)); n.push(0, ny, 0); }
      for (let i = 0; i < segments; i++) { const a = c0 + 1 + i, b = c0 + 1 + ((i + 1) % segments); ny > 0 ? idx.push(c0, b, a) : idx.push(c0, a, b); }
    }
    return this.mesh(name, { positions: p, normals: n, indices: idx, ...o });
  }

  sphere(name, { radius, segments = 16, rings = 10, ...o }) {
    const p = [], n = [], idx = [];
    for (let r = 0; r <= rings; r++) for (let i = 0; i <= segments; i++) {
      const t = (r / rings) * Math.PI, a = (i / segments) * Math.PI * 2, v = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)];
      n.push(...v); p.push(...v.map((q) => q * radius));
    }
    for (let r = 0; r < rings; r++) for (let i = 0; i < segments; i++) {
      const a = r * (segments + 1) + i, b = a + segments + 1;
      if (r) idx.push(a, a + 1, b + 1); if (r < rings - 1) idx.push(a, b + 1, b);
    }
    return this.mesh(name, { positions: p, normals: n, indices: idx, ...o });
  }

  toBuffer() {
    const parts = [], views = [], acc = []; let off = 0;
    const push = (buf, target) => { views.push({ buffer: 0, byteOffset: off, byteLength: buf.length, target }); parts.push(buf); off += buf.length;
      const pad = (4 - (off % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); off += pad; } return views.length - 1; };
    const meshes = this.meshes.map((m) => {
      const f = new Float32Array(m.positions), cnt = f.length / 3, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      f.forEach((v, i) => { mn[i % 3] = Math.min(mn[i % 3], v); mx[i % 3] = Math.max(mx[i % 3], v); });
      const big = cnt > 65535, ix = big ? new Uint32Array(m.indices) : new Uint16Array(m.indices);
      const b = (t) => Buffer.from(t.buffer, t.byteOffset, t.byteLength);
      const pos = acc.push({ bufferView: push(b(f), 34962), componentType: 5126, count: cnt, type: 'VEC3', min: mn, max: mx }) - 1;
      const nor = acc.push({ bufferView: push(b(new Float32Array(m.normals)), 34962), componentType: 5126, count: cnt, type: 'VEC3' }) - 1;
      const ind = acc.push({ bufferView: push(b(ix), 34963), componentType: big ? 5125 : 5123, count: ix.length, type: 'SCALAR' }) - 1;
      return { name: m.name, primitives: [{ attributes: { POSITION: pos, NORMAL: nor }, indices: ind, material: m.material }] };
    });
    if (!this.materials.length) this.material('mac_dinh');
    const roots = this.nodes.map((n, i) => [n, i]).filter(([n]) => !n.child).map(([, i]) => i);
    const nodes = this.nodes.map(({ child, ...n }) => n);
    const root = nodes.push({ name: this.name, children: roots }) - 1;
    const json = { asset: { version: '2.0', generator: 'interactive-3d-campus glb-writer' }, scene: 0, scenes: [{ name: this.name, nodes: [root] }],
      nodes, meshes, materials: this.materials, accessors: acc, bufferViews: views, buffers: [{ byteLength: off }] };
    let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
    const bin = Buffer.concat(parts), head = Buffer.alloc(20), bh = Buffer.alloc(8);
    head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + bin.length, 8);
    head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
    return Buffer.concat([head, js, bh, bin]);
  }

  write(file) { fs.mkdirSync(path.dirname(file), { recursive: true }); const b = this.toBuffer(); fs.writeFileSync(file, b); return b.length; }
}
