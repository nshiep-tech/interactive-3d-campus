// Đo kích thước gói trạng thái thật bằng @colyseus/schema. Không cần server.
// Chạy ở thư mục tạm, ngoài repository: npm init -y && npm i @colyseus/schema@5.0.53 && node encoding-benchmark.mjs
import { schema, Encoder, MapSchema, t } from '@colyseus/schema';
const Player = schema({ activityId: t.string(), displayName: t.string(), characterId: t.string(), outfit: t.uint32(), role: t.uint8(), x: t.int16(), y: t.int16(), z: t.int16(), yaw: t.uint8(), move: t.uint8(), emote: t.uint8(), emoteSeq: t.uint8(), seatId: t.string(), groupId: t.string(), acousticZone: t.uint8(), voice: t.uint8(), voiceProfile: t.uint8(), lastInput: t.uint16(), connected: t.boolean() }, 'Player');
const Campus = schema({ players: t.map(Player), serverTimeMs: t.uint32() }, 'Campus');
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
function run(N, moving, secs = 60, hz = 20) {
  const w = new Campus(); w.players ??= new MapSchema(); w.serverTimeMs = 0;
  const enc = new Encoder(w), ps = [], a = [], X = [], Z = [];
  for (let i = 0; i < N; i++) { const p = new Player(); Object.assign(p, { activityId: '', displayName: `Nguyễn Văn ${i}`, characterId: 'linh', outfit: i, role: 0, x: 0, y: 0, z: 0, yaw: 0, move: 0, emote: 0, emoteSeq: 0, seatId: '', groupId: '', acousticZone: 0, voice: 1, voiceProfile: 1, lastInput: 0, connected: true }); w.players.set(`u_${1e9 + i}`, p); ps.push(p); a.push(rnd() * 6.283); X.push(0); Z.push(0); }
  const full = enc.encodeAll({ offset: 0 }).byteLength; enc.encode({ offset: 0 }); enc.discardChanges(); let sum = 0, max = 0;
  for (let k = 1; k <= secs * hz; k++) { w.serverTimeMs = k * 50; for (let i = 0; i < moving; i++) { a[i] += (rnd() - 0.5) * 0.3; X[i] += Math.sin(a[i]) * 7; Z[i] += Math.cos(a[i]) * 7; Object.assign(ps[i], { x: Math.round(X[i]), z: Math.round(Z[i]), yaw: Math.floor((((a[i] / 6.2832) % 1) + 1) % 1 * 256), move: 1, lastInput: k & 65535 }); }
    const n = enc.encode({ offset: 0 }).byteLength; enc.discardChanges(); sum += n; max = Math.max(max, n); }
  return { nguoi: N, di_chuyen: moving, vao_phong_byte: full, trung_binh_byte: +(sum / (secs * hz)).toFixed(1), lon_nhat_byte: max, kbps_moi_client: +((sum / secs) * 8 / 1000).toFixed(1) };
}
console.table([[2, 2], [5, 5], [20, 0], [20, 10], [20, 20], [50, 50], [100, 100]].map((x) => run(...x)));
