/**
 * MẶT GHÉP GIỮA CÁC MODULE của ứng dụng. Mỗi Agent hiện thực một interface; E01 ghép ở src/main.ts, S01 ghép ở server/index.ts.
 * Không module nào import module anh em; chỉ import file này, protocol.ts và world-schema.ts.
 */
import type { ClientMessages, ErrorCode, PlayerState, CampusState, ServerMessages, VoiceProfile } from './protocol.ts';

export type Off = () => void;
type Req<K extends keyof ClientMessages> = Omit<ClientMessages[K], 'reqId'>;
export type Result = { ok: true; rev?: number } | { ok: false; code: ErrorCode | 'TIMEOUT' | 'OFFLINE' };

/** N01, src/net */
export interface NetClient {
  connect(o: { url: string; token: string }): Promise<void>;
  leave(): Promise<void>;
  readonly status: 'offline' | 'connecting' | 'online' | 'reconnecting';
  readonly selfId: string; // userId
  readonly state: CampusState;
  /** Gọi mỗi khung hình. Trả vị trí để vẽ (mét, radian): bản thân đã dự đoán, người khác đã nội suy. */
  frame(nowMs: number, input: { x: number; z: number; run: boolean }): Map<string, { x: number; y: number; z: number; yaw: number; player: PlayerState }>;
  /** Tự gắn reqId, trả OFFLINE hoặc TIMEOUT khi không có trả lời. */
  request<K extends 'interact' | 'emote' | 'chat' | 'social' | 'socialReply' | 'leaveSocial' | 'outfit' | 'block' | 'hostAction' | 'activity'>(k: K, m: Req<K>): Promise<Result>;
  sendVoiceState(m: ClientMessages['voiceState']): void;
  on<K extends keyof ServerMessages>(k: K, f: (m: ServerMessages[K]) => void): Off;
  onStatus(f: (s: NetClient['status']) => void): Off;
}
/** V01, src/voice. Không bao giờ ném lỗi ra ngoài sau connect; lỗi thể hiện qua status. */
export interface VoiceClient {
  connect(getToken: () => Promise<{ url: string; token: string }>): Promise<void>;
  leave(): Promise<void>;
  readonly status: 'off' | 'connecting' | 'online' | 'reconnecting' | 'failed';
  /** Phải gọi trong sự kiện bấm của người dùng. */
  setMic(m: 'off' | 'pushToTalk' | 'open'): Promise<'ok' | 'denied' | 'no-device'>;
  setTalking(down: boolean): void;
  setProfile(p: VoiceProfile): void;
  setAudience(userIds: string[]): void; // từ message voiceAudience
  /** Gọi 10 lần mỗi giây với vị trí đang vẽ. */
  update(listener: { x: number; y: number; z: number; cameraYaw: number; zone: number }, others: Map<string, { x: number; y: number; z: number; zone: number; profile: VoiceProfile; canSpeak: boolean }>): void;
  setMaster(v: number): void; setUserVolume(userId: string, v: number): void; setRangeScale(v: number): void;
  /** 0..1, để vẽ vòng sóng và cử động miệng. */
  level(userId: string): number;
  onChange(f: () => void): Off;
}
/** U01, src/ui. Chỉ nhận dữ liệu và phát ý định; không tự mở kết nối. */
export interface Ui {
  /** Hướng đi từ cần điều khiển ảo, theo màn hình: x phải, y lên, độ dài 0..1; run khi kéo hết cỡ. Bàn phím do E01 đọc. main.ts cộng hai nguồn, xoay theo camera rồi đưa vào NetClient.frame(). */
  readonly joystick: { x: number; y: number; run: boolean };
  /** Gắn phần tử HTML lên đầu nhân vật (bong bóng chat, vòng sóng đang nói, tên). E01 gọi mỗi khung hình với tọa độ màn hình đã chiếu; visible = false khi khuất. */
  overhead(userId: string, at: { left: number; top: number; visible: boolean }): void;
  showEntry(submit: (o: { displayName: string; characterId: string; outfit: number; accessCode?: string; hostCode?: string }) => Promise<string | null>): void; // trả câu báo lỗi hoặc null
  enterWorld(d: { net: NetClient; voice: VoiceClient }): void;
  prompt(p: { objectId: string; text: string } | null): void;
  panel(p: { title: string; body: string; controls?: { key: string; label: string; value: number; min: number; max: number; step: number; set(v: number): void }[]; close(): void } | null): void;
  /** Đang gõ chữ thì phím di chuyển phải tắt. */
  readonly typing: boolean;
}
/** Phía server: mỗi phần là một hàm cài vào ứng dụng HTTP hoặc phòng. */
export interface ServerDeps { env: Record<string, string | undefined>; log(event: string, data?: object): void; verify(token: string): Claims | null; }
/** Nội dung token phiên. Phòng tạo nhân vật từ đây, client không gửi lại. */
export interface Claims { userId: string; role: 'guest' | 'host'; name: string; characterId: string; outfit: number; }
/** V01, server/voice. Phòng campus gọi các hàm này; LiveKit chết thì chúng trả false, không ném lỗi. */
export interface VoiceServer {
  /** Kết quả lần kiểm tra gần nhất, làm mới tối đa mỗi 10 giây; trả ngay, không chờ mạng. */
  status(): 'up' | 'down';
  issue(userId: string, canPublish: boolean): Promise<{ url: string; token: string; expiresAtMs: number } | null>;
  setCanPublish(userId: string, can: boolean): Promise<boolean>;
  remove(userId: string): Promise<boolean>;
}
/** N01, server/rooms: những gì phần HTTP cần hỏi phòng. */
export interface RoomQuery {
  count(): number;              // cho /health và 503 khi đầy (tính cả chỗ đang giữ cho người rớt mạng)
  has(userId: string): boolean; // /api/voice-token trả 409 khi false
  isMuted(userId: string): boolean;
  isKicked(userId: string): boolean; // /api/session trả 403 khi true
}
/**
 * Ba hàm mà server/index.ts (S01, T-0017) gọi. Kiểu trả về của thư viện để unknown vì hợp đồng không phụ thuộc phiên bản Colyseus.
 *   createVoiceServer(deps)            server/voice/index.ts   V01
 *   createRoom(deps, voice)            server/rooms/index.ts   N01   trả lớp phòng để đăng ký và RoomQuery
 *   createHttpApp(deps, room, voice)   server/app/index.ts     S01   trả hàm gắn các đường dẫn vào máy chủ HTTP
 */
export type CreateVoiceServer = (deps: ServerDeps) => VoiceServer;
export type CreateRoom = (deps: ServerDeps, voice: VoiceServer) => { roomClass: unknown; query: RoomQuery };
export type CreateHttpApp = (deps: ServerDeps, room: RoomQuery, voice: VoiceServer) => (httpApp: unknown) => void;
