/** V01: voice theo khoảng cách qua LiveKit. Mọi lỗi thể hiện qua status, không ném ra ngoài; voice hỏng thì campus vẫn chạy. */
import { AudioPresets, DisconnectReason, Room, RoomEvent, Track, createLocalAudioTrack, type LocalAudioTrack, type RemoteTrackPublication } from 'livekit-client';
import type { NetClient, VoiceClient } from '../../shared/app-contract.ts';
import { VoiceState, type VoiceProfile } from '../../shared/protocol.ts';
import { Playback, type PlaybackMode } from './playback.ts';
import { choose, type Source } from './select.ts';

export type { PlaybackMode } from './playback.ts';
type Mic = Parameters<VoiceClient['setMic']>[0];
export interface CampusVoice extends VoiceClient { readonly voiceState: VoiceState; readonly profile: VoiceProfile; readonly mode: PlaybackMode; readonly mic: Mic; subscribed(): string[]; rms(): number }

export function createVoiceClient(o: { mode?: PlaybackMode; rawMic?: boolean } = {}): CampusVoice {
  const mode = o.mode ?? 'webaudio', subs = new Set<(() => void)>(), volumes = new Map<string, number>();
  let life = 0, status: VoiceClient['status'] = 'off', room: Room | null = null, play: Playback | null = null, wanted = false, mic: Mic = 'off', talking = false, track: LocalAudioTrack | null = null, published = false, profile: VoiceProfile = 'normal', audience: string[] = [], scale = 1, master = 1, chosen = new Set<string>(), micJob: Promise<unknown> = Promise.resolve();
  const changed = () => { for (const f of subs) f(); }, set = (s: typeof status) => { if (s !== status) { status = s; changed(); } };
  const live = () => mic === 'open' || (mic === 'pushToTalk' && talking);
  const safe = async (f: () => unknown) => { try { await f(); } catch (e) { console.warn('voice', e); } };
  /** Người nói quyết định ai được nghe mình. Phải gọi trước khi có luồng nào được phát. */
  const lock = () => { try { room?.localParticipant.setTrackSubscriptionPermissions(false, audience.map((u) => ({ participantIdentity: u, allowAll: true }))); } catch (e) { console.warn('voice', e); } };
  async function applyMute(): Promise<void> { const t = track; if (!t) return; t.mediaStreamTrack.enabled = live(); // im ngay lập tức, không chờ LiveKit
    if (live()) { if (t.isMuted) await t.unmute(); } else if (!t.isMuted) await t.mute(); if (track === t && live() === t.isMuted) await applyMute(); }
  async function publish(): Promise<void> {
    const r = room, t = track; if (!r || !t || published || status !== 'online' || r.localParticipant.permissions?.canPublish === false) return; published = true;
    try { await applyMute(); lock(); await r.localParticipant.publishTrack(t, { source: Track.Source.Microphone, audioPreset: AudioPresets.speech, dtx: true, red: true, stopMicTrackOnMute: false }); } catch (e) { published = false; console.warn('voice: chưa phát được micro', e); }
  }
  const pubs = (id: string): RemoteTrackPublication[] => [...(room?.remoteParticipants.get(id)?.audioTrackPublications.values() ?? [])] as RemoteTrackPublication[];

  async function open(getToken: () => Promise<{ url: string; token: string }>): Promise<void> {
    const t = await getToken(); if (!wanted) return; const r = new Room({ stopLocalTrackOnUnpublish: false, disconnectOnPageLeave: true, publishDefaults: { audioPreset: AudioPresets.speech } }); room = r; published = false; chosen = new Set();
    r.on(RoomEvent.TrackSubscribed, (tr, _p, who) => { if (tr.kind === Track.Kind.Audio) play?.add(who.identity, tr.mediaStreamTrack); }).on(RoomEvent.TrackUnsubscribed, (tr, _p, who) => { if (tr.kind === Track.Kind.Audio) play?.remove(who.identity); });
    r.on(RoomEvent.Reconnecting, () => set('reconnecting')).on(RoomEvent.Reconnected, () => { lock(); set('online'); changed(); void publish(); });
    r.on(RoomEvent.ParticipantPermissionsChanged, () => { if (r.localParticipant.permissions?.canPublish === false) published = false; else void publish(); }).on(RoomEvent.ActiveSpeakersChanged, changed);
    r.on(RoomEvent.LocalTrackUnpublished, () => { published = false; });
    r.on(RoomEvent.Disconnected, (why) => { if (room !== r) return; room = null; published = false; for (const id of chosen) play?.remove(id); chosen = new Set(); if (!wanted || why === DisconnectReason.DUPLICATE_IDENTITY) set('failed'); else void retry(getToken); });
    try { await r.connect(t.url, t.token, { autoSubscribe: false }); } catch (e) { if (room === r) room = null; throw e; }
    if (!wanted) { void r.disconnect(); return; } lock(); set('online'); await publish();
  }
  async function retry(getToken: () => Promise<{ url: string; token: string }>): Promise<void> {
    set('reconnecting'); for (let wait = 3000; wanted; wait = Math.min(wait * 1.8, 20_000)) { await new Promise((r) => setTimeout(r, wait)); if (!wanted) return; try { await open(getToken); return; } catch (e) { console.warn('voice: chưa nối được', (e as Error).message); set('reconnecting'); } }
  }
  const wake = () => play?.resume();

  return {
    async connect(getToken) { if (wanted) return; wanted = true; set('connecting'); try { play = new Playback(mode); play.setMaster(master); play.resume(); addEventListener('pointerdown', wake); addEventListener('keydown', wake); await open(getToken); } catch (e) { console.warn('voice: chưa nối được', (e as Error).message); if (wanted) void retry(getToken); } },
    async leave() { wanted = false; life++; removeEventListener('pointerdown', wake); removeEventListener('keydown', wake); const r = room; room = null; track?.stop(); track = null; mic = 'off'; talking = false; published = false; chosen = new Set(); if (r) await safe(() => r.disconnect()); play?.close(); play = null; set('off'); },
    get status() { return status; }, get mode() { return mode; }, get mic() { return mic; }, get profile() { return profile; },
    get voiceState() { return !track ? VoiceState.Off : live() ? VoiceState.Open : VoiceState.Muted; },
    setMic(m) {
      const run0 = life, run = async (): Promise<'ok' | 'denied' | 'no-device'> => { if (run0 !== life) return 'ok';
        if (m === 'off') { mic = 'off'; talking = false; const t = track; track = null; if (t) t.mediaStreamTrack.enabled = false; changed(); if (t) { if (published && room) await new Promise((r) => setTimeout(r, 250)); /* gửi nốt khoảng lặng, nếu cắt ngay bên nghe sẽ kéo dài âm cuối */ if (published && room) await safe(() => room!.localParticipant.unpublishTrack(t, true)); published = false; t.stop(); } return 'ok'; }
        if (!track) {
          const raw = o.rawMic ? { echoCancellation: false, noiseSuppression: false, autoGainControl: false } : { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
          try { track = await createLocalAudioTrack(raw); } catch (e) { const n = (e as DOMException).name; console.warn('voice: không mở được micro', n); changed(); return n === 'NotFoundError' || n === 'NotReadableError' || !navigator.mediaDevices ? 'no-device' : 'denied'; }
        }
        if (run0 !== life) { track?.stop(); track = null; return 'ok'; } // đã rời campus trong lúc chờ cấp quyền: tắt micro ngay
        mic = m; await safe(applyMute); changed(); await publish(); return 'ok';
      };
      const p = micJob.then(run, run); micJob = p; return p;
    },
    setTalking(down) { if (talking === down) return; talking = down; changed(); void safe(applyMute); },
    setProfile(p) { if (p !== profile) { profile = p; changed(); } },
    setAudience(ids) { audience = [...ids]; lock(); },
    update(ear, others) {
      if (!room || !play) return; const next = choose(ear, others as Map<string, Source>, chosen, (id) => room!.remoteParticipants.get(id)?.isSpeaking ?? false, (id) => volumes.get(id) === 0);
      for (const id of chosen) if (!next.has(id)) for (const p of pubs(id)) p.setSubscribed(false);
      for (const id of next) for (const p of pubs(id)) if (!p.isDesired) p.setSubscribed(true); // mỗi lần cập nhật, vì người kia có thể vừa phát luồng mới
      chosen = next; play.update(ear, others as Map<string, Source>, (id) => volumes.get(id) ?? 1, scale);
    },
    setMaster(v) { master = Math.min(1, Math.max(0, v)); play?.setMaster(master); }, setUserVolume(id, v) { volumes.set(id, Math.min(2, Math.max(0, v))); }, setRangeScale(v) { scale = Math.min(1, Math.max(0.5, v)); },
    level(id) { if (!room) return 0; if (id === room.localParticipant.identity) return live() ? room.localParticipant.audioLevel : 0; return play?.has(id) ? (room.remoteParticipants.get(id)?.audioLevel ?? 0) : 0; },
    onChange(f) { subs.add(f); return () => void subs.delete(f); },
    subscribed: () => [...(room?.remoteParticipants.values() ?? [])].filter((p) => [...p.audioTrackPublications.values()].some((q) => q.track)).map((p) => p.identity), rms: () => play?.rms() ?? 0,
  };
}

/** Báo trạng thái micro cho phòng campus: gộp, tối đa 2 lần mỗi giây, luôn gửi bản mới nhất; gửi lại sau mỗi lần nối lại. Server trả lời bằng voiceAudience. */
export function reportVoice(net: NetClient, voice: CampusVoice): () => void {
  let sent = '', at = 0, timer: ReturnType<typeof setTimeout> | null = null, lastStatus = voice.status;
  const push = () => { timer = null; if (net.status !== 'online') return; const m = { voice: voice.voiceState, profile: voice.profile }, k = JSON.stringify(m); if (k === sent) return; sent = k; at = Date.now(); net.sendVoiceState(m); };
  const plan = () => { if (voice.status !== lastStatus) { lastStatus = voice.status; if (lastStatus === 'online') sent = ''; } if (!timer) timer = setTimeout(push, Math.max(0, at + 550 - Date.now())); };
  const offs = [voice.onChange(plan), net.onStatus((s) => { if (s === 'online') sent = ''; plan(); }), net.on('voiceAudience', (m) => voice.setAudience(m.listeners))]; plan();
  return () => { for (const f of offs) f(); if (timer) clearTimeout(timer); };
}
