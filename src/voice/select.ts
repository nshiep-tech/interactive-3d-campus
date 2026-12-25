/** Chọn ai để nghe và tính âm lượng. Hàm thuần, kiểm thử được bằng Node. */
import { VOICE, voiceGain, type VoiceProfile } from '../../shared/protocol.ts';

export interface Source { x: number; y: number; z: number; zone: number; profile: VoiceProfile; canSpeak: boolean }
export interface Ear { x: number; y: number; z: number; zone: number }
export const distance = (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Người đang nói trước, rồi gần hơn trước, tối đa 8. Khoảng đệm 4 m để không bật tắt liên tục. */
export function choose(ear: Ear, others: Map<string, Source>, current: ReadonlySet<string>, speaking: (id: string) => boolean, silenced: (id: string) => boolean, max: number = VOICE.maxSubscriptions): Set<string> {
  const near: { id: string; d: number; talk: boolean }[] = [];
  for (const [id, s] of others) { if (!s.canSpeak || silenced(id)) continue; const d = distance(ear, s), m = VOICE.profiles[s.profile].max; if (d < m + VOICE.subscribeMargin || (current.has(id) && d <= m + VOICE.unsubscribeMargin)) near.push({ id, d, talk: speaking(id) }); }
  near.sort((a, b) => Number(b.talk) - Number(a.talk) || a.d - b.d); return new Set(near.slice(0, max).map((n) => n.id));
}
/** Tách âm lượng thành phần PannerNode tự tính (nghịch đảo) và phần còn lại cho GainNode. scale: tầm nghe người dùng chọn, 0,5 đến 1. */
export function split(d: number, profile: VoiceProfile, sameZone: boolean, scale: number): { total: number; fade: number; ref: number; rolloff: number } {
  const p = VOICE.profiles[profile], total = voiceGain(d / scale, profile, sameZone), ref = p.ref * scale, inverse = ref / (ref + p.rolloff * (Math.max(d, ref) - ref));
  return { total, fade: total / inverse, ref, rolloff: p.rolloff };
}
