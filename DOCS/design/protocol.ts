/**
 * HỢP ĐỒNG GIAO THỨC, phiên bản 1. Nguồn duy nhất cho mọi con số và dạng dữ liệu mạng.
 * Giai đoạn 2 chép nguyên file này sang shared/protocol.ts; client và server cùng import, không ai định nghĩa lại.
 * Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003).
 */
export const PROTOCOL_VERSION = 1;

export const NET = {
  maxClients: 20,
  /** Bước mô phỏng chung của client và server (mili giây): 20 Hz. */
  stepMs: 50,
  /** Server gửi thay đổi trạng thái (mili giây): 20 Hz. */
  patchMs: 50,
  /** Nhân vật người khác được vẽ trễ chừng này so với giờ server để nội suy mượt. */
  interpolationDelayMs: 120,
  /** Lệch nhỏ hơn mức này thì kéo dần về vị trí server, lớn hơn thì đặt lại ngay (mét). */
  snapDistance: 1.5,
  /** Giữ chỗ khi rớt mạng (giây). */
  reconnectSeconds: 30,
  /** Số input tối đa mỗi giây và lượng dồn cho phép. Vượt thì bỏ. */
  maxInputsPerSecond: 22,
  inputBurst: 10,
} as const;

export const MOVE = {
  walk: 1.4, run: 3.2, turnRate: 7.5,      // m/s, m/s, rad/s
  radius: 0.25, stepUp: 0.2,               // m
  /** Tốc độ gốc của clip mocap trong Character Studio, dùng để tính timeScale. */
  clipWalk: 1.214, clipRun: 2.269,
} as const;

export const VOICE = {
  /** Khoảng nghe theo kiểu nói (mét): ref = to nhất, max = im hẳn. */
  profiles: {
    whisper: { ref: 0.8, rolloff: 1.5, fadeFrom: 2, max: 3 },
    normal: { ref: 2, rolloff: 1, fadeFrom: 10, max: 15 },
    lecture: { ref: 6, rolloff: 0.5, fadeFrom: 30, max: 40 },
  },
  /** Đăng ký nhận khi gần hơn max + 3, hủy khi xa hơn max + 7, để không bật tắt liên tục ở ranh giới. */
  subscribeMargin: 3, unsubscribeMargin: 7,
  maxSubscriptions: 8,
  /** Khác vùng âm học (trong nhà với ngoài trời, hai phòng khác nhau). Vùng khai báo trong world-schema.ts. */
  crossZoneGain: 0.15,
  minGain: 0.02,
  updateHz: 10,
  /** Chế độ đơn giản cho iPhone khi không chỉnh được âm lượng: trong tầm này nghe rõ, ngoài ra im (mét). */
  simpleModeRange: 8,
  bitrate: 24_000,
} as const;

export const LIMITS = {
  nameMin: 2, nameMax: 24, chatMax: 300, chatPer10s: 5, interactPerSecond: 4, emotePer10s: 6,
  interactRange: 2.5, releaseRange: 5, socialRange: 6, nearChatRange: 15, groupMax: 10, bubbleSeconds: 6, inviteSeconds: 20,
  /** Không có trả lời sau chừng này thì client báo lỗi, không tự gửi lại. */
  requestTimeoutMs: 3000,
  voiceStatePerSecond: 2,
  /** Các yêu cầu khác (social, outfit, block, activity, hostAction), cộng lại mỗi 10 giây. */
  otherPer10s: 10,
  badMessagesPer10s: 20, sessionsPerMinutePerIp: 10, voiceTokensPerMinute: 6, kickMinutes: 10,
} as const;

// ---------- Trạng thái đồng bộ (server ghi, client chỉ đọc) ----------
// Dùng hằng số thay cho enum để Node chạy thẳng được file .ts.
export const Move = { Idle: 0, Walk: 1, Run: 2, Sit: 3 } as const;
export type Move = (typeof Move)[keyof typeof Move];
export const Emote = { None: 0, Wave: 1, Nod: 2, Talk: 3, Look: 4 } as const;
export type Emote = (typeof Emote)[keyof typeof Emote];
export const VoiceState = { Off: 0, Muted: 1, Open: 2, Speaking: 3 } as const;
export type VoiceState = (typeof VoiceState)[keyof typeof VoiceState];
export type VoiceProfile = keyof typeof VOICE.profiles;
export type Role = 'guest' | 'host';

/** x, y, z là số nguyên centimet (int16), yaw 0..255 cho một vòng. Đo được khoảng 13 byte mỗi lần đổi. */
export interface PlayerState {
  displayName: string; characterId: string; outfit: number; role: Role;
  x: number; y: number; z: number; yaw: number;
  move: Move; emote: Emote; emoteSeq: number;
  seatId: string; groupId: string; activityId: string;
  /** 0 là ngoài trời; n là vùng thứ n trong danh sách vùng xếp theo mã "<id instance>/<id vùng>", dựng giống nhau ở client và server. */
  acousticZone: number;
  voice: VoiceState; voiceProfile: VoiceProfile;
  /** seq của input cuối server đã xử lý, dùng cho reconciliation. */
  lastInput: number; connected: boolean;
}
/** Vật thể chưa ai chạm tới thì KHÔNG có mục, coi như trạng thái ban đầu với rev = 0. Đã có mục thì giữ tới khi server khởi động lại, rev chỉ tăng. */
export interface ObjectState { kind: ObjectKind; state: string; ownerId: string; rev: number; values: Record<string, number>; }
export type ObjectKind = 'seat' | 'door' | 'computer' | 'lab' | 'sign' | 'board';
/** Hoạt động chung. Server chạy kịch bản, mọi người thấy cùng một bước. */
export interface ActivityState { scenarioId: string; step: string; members: string[]; startedAtMs: number; }
/**
 * MÃ NGƯỜI: ở mọi nơi (khóa của players, from, to, target, listeners, members, ownerId, identity của LiveKit) đều là userId.
 * sessionId của Colyseus chỉ dùng trong server. Mỗi userId chỉ có một kết nối: kết nối mới thay kết nối cũ.
 */
export interface CampusState { protocol: number; serverTimeMs: number; players: Map<string, PlayerState>; objects: Map<string, ObjectState>; activities: Map<string, ActivityState>; }

// ---------- Client gửi server ----------
/** Một input cho mỗi bước 50 ms. dir là hướng đi trong hệ thế giới, 0..255; moving = false thì dir bị bỏ qua. */
export interface InputFrame { seq: number; dir: number; moving: boolean; run: boolean; }
/** Mọi message trừ input và voiceState đều có reqId và luôn được trả lời bằng result. */
export interface ClientMessages {
  input: InputFrame;
  /** to: chào đích danh một người trong 6 m, người đó nhận message greeted. */
  emote: { reqId: number; emote: Exclude<Emote, 0>; to?: string };
  interact: { reqId: number; objectId: string; action: string; expectRev: number; /** Chỉ cho action "set" của thiết bị thí nghiệm: núm nào, giá trị bao nhiêu. */ key?: string; value?: number };
  chat: { reqId: number; scope: 'campus' | 'near' | 'group' | 'private'; /** Bắt buộc khi private. */ to?: string; text: string };
  social: { reqId: number; kind: 'follow' | 'group'; to: string };
  socialReply: { reqId: number; requestId: string; accept: boolean };
  leaveSocial: { reqId: number; kind: 'follow' | 'group' };
  voiceState: { voice: VoiceState; profile: VoiceProfile };
  /** Tham gia, rời, hoặc bắt đầu một hoạt động có trong campus/scenarios. */
  activity: { reqId: number; kind: 'start' | 'join' | 'leave'; /** start: mã kịch bản. join, leave: khóa trong activities. */ id: string };
  outfit: { reqId: number; characterId: string; outfit: number };
  /** Không nhận chat, lời mời, voice của người này. Server giữ trong phiên. */
  block: { reqId: number; userId: string; blocked: boolean };
  /** Chỉ role host. mute: ngừng quyền phát voice và chat; kick: mời ra, không vào lại trong 10 phút. */
  hostAction: { reqId: number; kind: 'mute' | 'unmute' | 'kick'; target: string };
}
// ---------- Server gửi client ----------
export type ErrorCode = 'BAD_INPUT' | 'RATE_LIMIT' | 'TOO_FAR' | 'OCCUPIED' | 'STALE' | 'FORBIDDEN' | 'NOT_FOUND' | 'EXPIRED' | 'FULL';
export interface ServerMessages {
  /** Trả lời duy nhất cho mọi yêu cầu có reqId. rev chỉ có với interact. */
  result: { reqId: number; ok: true; rev?: number } | { reqId: number; ok: false; code: ErrorCode };
  chat: { id: string; from: string; /** Có khi private, để người gửi biết tin thuộc cuộc nào. */ to?: string; scope: ClientMessages['chat']['scope']; text: string; atMs: number };
  socialRequest: { requestId: string; kind: 'follow' | 'group'; from: string; expiresAtMs: number };
  socialUpdate: { kind: 'follow' | 'group'; status: 'accepted' | 'declined' | 'ended' | 'timeout'; with: string };
  /** Danh sách ĐẦY ĐỦ người được phép nghe mình. Gửi khi đổi, và gửi lại sau mỗi lần client báo voiceState. */
  voiceAudience: { listeners: string[] };
  greeted: { from: string; emote: Emote };
  notice: { code: ErrorCode | 'MUTED_BY_HOST' | 'KICKED' | 'SERVER_RESTART'; text: string };
}

// ---------- HTTP ----------
export interface HttpApi {
  'GET /health': { res: { ok: true; protocol: number; players: number; voice: 'up' | 'down' } };
  'POST /api/session': { req: { displayName: string; characterId: string; outfit: number; /** Mã vào campus, nếu server bật. */ accessCode?: string; /** Mã giảng viên: đúng thì role = host. */ hostCode?: string; /** Token lần trước, còn chữ ký đúng và dưới 30 ngày thì giữ nguyên userId. */ previousToken?: string }; res: { userId: string; role: Role; token: string; expiresAtMs: number; protocol: number } };
  'POST /api/voice-token': { auth: 'Bearer token'; res: { url: string; token: string; expiresAtMs: number } };
}

// ---------- Kiểm tra dữ liệu vào (server luôn gọi; client gọi trước khi gửi) ----------
const int = (v: unknown, lo: number, hi: number): v is number => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
export function isInputFrame(v: unknown): v is InputFrame {
  const i = v as InputFrame;
  return typeof v === 'object' && v !== null && int(i.seq, 0, 65535) && int(i.dir, 0, 255) && typeof i.moving === 'boolean' && typeof i.run === 'boolean';
}
export function cleanText(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.normalize('NFC').replace(/[\u0000-\u001f\u007f\u061c\u115f\u1160\u200b-\u200f\u202a-\u202e\u2066-\u2069\u2800\u3164\uffa0]/g, ' ').replace(/\s+/g, ' ').trim();
  return s && [...s].length <= max ? s : null;
}
/** seq quay vòng ở 65536: a mới hơn b? */
export const seqNewer = (a: number, b: number): boolean => a !== b && ((a - b) & 0xffff) < 0x8000;

/** Độ lớn âm thanh 0..1 theo khoảng cách. Xem DOCS/VOICE_ARCHITECTURE.md mục 5. */
export function voiceGain(d: number, p: VoiceProfile, sameZone = true): number {
  const { ref, rolloff, fadeFrom, max } = VOICE.profiles[p];
  if (d >= max) return 0;
  const inverse = ref / (ref + rolloff * (Math.max(d, ref) - ref));
  const t = Math.min(1, Math.max(0, (d - fadeFrom) / (max - fadeFrom)));
  const g = inverse * (1 - t * t * (3 - 2 * t)) * (sameZone ? 1 : VOICE.crossZoneGain);
  return g < VOICE.minGain ? 0 : g;
}
