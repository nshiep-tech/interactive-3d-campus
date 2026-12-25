/**
 * DẠNG DỮ LIỆU CỦA THẾ GIỚI, dùng chung cho người dựng tài sản (B01, C01, C02), server và client.
 * Mọi tọa độ là mét, trong hệ của module (gốc giữa đáy, mặt trước +Z). Khi đặt vào campus thì xoay quanh Y rồi tịnh tiến
 * theo world.json, đúng công thức trong scripts/place.mjs. Góc xoay của tòa nhà chỉ nhận 0, 90, 180, 270 để hộp vẫn thẳng trục.
 */
import type { ObjectKind } from './protocol.ts';

/** Hộp cản di chuyển, nhìn từ trên. y0, y1: chỉ cản người có thân nằm trong khoảng cao này. */
export interface Collider {
  id: string; x: [number, number]; z: [number, number]; y: [number, number];
  /** Có thì hộp chỉ cản khi vật thể này ở trạng thái đó, ví dụ cánh cửa đang đóng. object là mã trong phạm vi module. */
  when?: { object: string; state: string };
}
/** Mặt đi được, hình chữ nhật nằm ngang ở độ cao y. Chồng nhau thì lấy mặt cao nhất không vượt quá chân + stepUp. */
export interface Floor { id: string; x: [number, number]; z: [number, number]; y: number; }
/** Vùng âm học: người có đầu nằm trong hộp thì thuộc vùng này. Một phòng một vùng. Không thuộc vùng nào là ngoài trời. */
export interface AcousticVolume { id: string; name: string; x: [number, number]; z: [number, number]; y: [number, number]; }

/** Hành động ghi trong module.json (của người dựng tài sản) ứng với loại vật thể và hành động của Interaction Engine. */
export const ACTION_MAP = {
  toggle_seat: { kind: 'seat', actions: ['sit', 'stand'], initial: 'free' },
  toggle_door: { kind: 'door', actions: ['open', 'close'], initial: 'open' }, // cửa mở sẵn; giai đoạn 4 mới có lệnh đóng mở
  use_board: { kind: 'board', actions: ['use', 'release'], initial: 'free' },
  use_computer: { kind: 'computer', actions: ['use', 'release'], initial: 'free' },
  use_lab: { kind: 'lab', actions: ['use', 'set', 'release'], initial: 'free' },
  read_sign: { kind: 'sign', actions: ['read'], initial: 'ready' },
} as const satisfies Record<string, { kind: ObjectKind; actions: readonly string[]; initial: string }>;

/** Tư thế: door ở 'open' thì xoay node góc angle_deg quanh axis, 'closed' thì góc 0 (đúng như GLB xuất ra). Va chạm và hình vẽ cùng đọc một trạng thái. */
export interface InteractiveNode {
  node: string; action: keyof typeof ACTION_MAP; axis?: 'x' | 'y' | 'z'; angle_deg?: number;
  /** Chỉ cho lab: các núm, công tắc. key dùng trong message interact. */
  controls?: { key: string; label: string; min: number; max: number; step: number; initial: number; unit?: string }[];
}
/** Phần module.json mà server và client cùng đọc, ngoài các trường tài sản đã có. */
export interface ModuleWorldData { interactive_nodes: InteractiveNode[]; colliders?: Collider[]; floors?: Floor[]; acousticVolumes?: AcousticVolume[]; }
export interface WorldInstance {
  id: string; module: string; position: [number, number, number]; rotation_y_deg: number; zone: string;
  /** Nội dung cho biển, máy tính, bảng: văn bản thuần, hiện trong bảng tương tác. */
  content?: { title: string; body: string };
}
/** Mã vật thể: "<id instance>" nếu module có một node tương tác, "<id instance>#<node>" nếu có nhiều. */
export const objectId = (instance: string, node: string, nodeCount: number): string => (nodeCount === 1 ? instance : `${instance}#${node}`);
