/** Trạng thái đồng bộ của phòng, theo PlayerState và CampusState trong shared/protocol.ts. Khóa của players là userId. */
import { schema, t, type SchemaType } from '@colyseus/schema';

export const PlayerS = schema({
  displayName: t.string(), characterId: t.string(), outfit: t.uint32(), role: t.string(),
  x: t.int16(), y: t.int16(), z: t.int16(), yaw: t.uint8(), move: t.uint8(), emote: t.uint8(), emoteSeq: t.uint8(),
  seatId: t.string(), groupId: t.string(), activityId: t.string(), acousticZone: t.uint8(),
  voice: t.uint8(), voiceProfile: t.string(), lastInput: t.uint16(), connected: t.boolean(),
}, 'Player');
export type PlayerS = SchemaType<typeof PlayerS>;

export const CampusS = schema({ protocol: t.uint8(), serverTimeMs: t.float64(), players: t.map(PlayerS) }, 'Campus');
export type CampusS = SchemaType<typeof CampusS>;
