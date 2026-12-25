/** Ai được phép nghe ai, theo khoảng cách, có khoảng đệm để không bật tắt liên tục ở ranh giới. */
import { VOICE, type VoiceProfile } from '../../shared/protocol.ts';

export interface Speaker { userId: string; x: number; y: number; z: number; profile: VoiceProfile; audience: Set<string> }
export interface Listener { userId: string; x: number; y: number; z: number }

/** Cập nhật audience tại chỗ, trả true nếu có thay đổi. */
export function updateAudience(s: Speaker, others: Iterable<Listener>, blocked: (a: string, b: string) => boolean): boolean {
  const max = VOICE.profiles[s.profile].max, near = max + VOICE.subscribeMargin, far = max + VOICE.unsubscribeMargin, next = new Set<string>();
  for (const o of others) {
    if (o.userId === s.userId || blocked(s.userId, o.userId)) continue;
    const d = Math.hypot(o.x - s.x, o.y - s.y, o.z - s.z);
    if (d < near || (d <= far && s.audience.has(o.userId))) next.add(o.userId);
  }
  const same = next.size === s.audience.size && [...next].every((u) => s.audience.has(u));
  if (!same) { s.audience.clear(); for (const u of next) s.audience.add(u); }
  return !same;
}
