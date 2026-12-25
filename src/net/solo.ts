/** Tham quan một mình: cùng giao diện NetClient nhưng không có máy chủ, không gửi gì ra ngoài. Dùng chung luật di chuyển và va chạm. */
import type { NetClient, Result, VoiceClient } from '../../shared/app-contract.ts';
import { MOVE, PROTOCOL_VERSION, type CampusState, type PlayerState } from '../../shared/protocol.ts';
import { dirToRad, radToDir, toCm } from '../../shared/step.ts';
import type { World } from '../../shared/world.ts';
import type { CampusNet } from './index.ts';
import { turn } from './interpolate.ts';
import { Predictor } from './predict.ts';

export function createSoloClient(world: World, who: { displayName: string; characterId: string; outfit: number }): CampusNet {
  const id = 'solo', at = world.spawnFor(id), me = new Predictor(world.nav, { ...at, move: 0 }), fns = new Set<(s: NetClient['status']) => void>(); let status: NetClient['status'] = 'offline', last: number | null = null, yaw = dirToRad(at.yaw);
  const p: PlayerState = { displayName: who.displayName, characterId: who.characterId, outfit: who.outfit, role: 'guest', x: toCm(at.x), y: toCm(at.y), z: toCm(at.z), yaw: at.yaw, move: 0, emote: 0, emoteSeq: 0, seatId: '', groupId: '', activityId: '', acousticZone: 0, voice: 0, voiceProfile: 'normal', lastInput: 0, connected: true };
  const state: CampusState = { protocol: PROTOCOL_VERSION, serverTimeMs: 0, players: new Map([[id, p]]), objects: new Map(), activities: new Map() }, set = (s: NetClient['status']) => { status = s; for (const f of fns) f(s); };
  return {
    async connect() { set('online'); }, async leave() { set('offline'); }, get status() { return status; }, selfId: id, state, stats: { corrections: 0, lastError: 0 },
    frame(now, input) {
      const dt = Math.min(1000, Math.max(0, now - (last ?? now))); last = now; const moving = Math.hypot(input.x, input.z) > 0.05, sent = me.advance(dt, { dir: moving ? radToDir(Math.atan2(input.x, input.z)) : 0, moving, run: input.run }), v = me.view(); if (sent.length) me.acknowledge(sent.at(-1)!.seq);
      yaw = turn(yaw, dirToRad(v.yaw), (MOVE.turnRate * dt) / 1000); Object.assign(p, { x: toCm(v.x), y: toCm(v.y), z: toCm(v.z), yaw: v.yaw, move: v.move, acousticZone: world.zoneAt(v.x, v.y, v.z) }); return new Map([[id, { x: v.x, y: v.y, z: v.z, yaw, player: p }]]);
    },
    async request(k, m): Promise<Result> { if (k === 'emote') { p.emote = (m as unknown as { emote: PlayerState['emote'] }).emote; p.emoteSeq = (p.emoteSeq + 1) & 255; return { ok: true }; } return { ok: false, code: 'OFFLINE' }; },
    sendVoiceState() {}, on: () => () => {}, onStatus(f) { fns.add(f); return () => void fns.delete(f); },
  };
}
export const silentVoice: VoiceClient = { async connect() {}, async leave() {}, status: 'off', setMic: async () => 'no-device', setTalking() {}, setProfile() {}, setAudience() {}, update() {}, setMaster() {}, setUserVolume() {}, setRangeScale() {}, level: () => 0, onChange: () => () => {} };
