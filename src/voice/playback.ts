/** Ba cách phát, đổi được để so tiếng vọng: Web Audio thẳng ra loa; Web Audio nối vòng qua WebRTC rồi ra thẻ audio; chỉ thẻ audio (không có trái phải). */
import { VOICE } from '../../shared/protocol.ts';
import { distance, split, type Ear, type Source } from './select.ts';

export type PlaybackMode = 'webaudio' | 'loopback' | 'element';
interface Voice { el: HTMLAudioElement; src?: MediaStreamAudioSourceNode; gain?: GainNode; pan?: PannerNode }
const SMOOTH = 0.1;

export class Playback {
  readonly mode: PlaybackMode;
  private ctx: AudioContext; private master: GainNode; private meter: AnalyserNode; private voices = new Map<string, Voice>(); private volume = 1; private out: HTMLAudioElement | null = null; private pcs: RTCPeerConnection[] = [];
  constructor(mode: PlaybackMode) {
    this.mode = mode; this.ctx = new AudioContext(); this.master = this.ctx.createGain(); this.meter = this.ctx.createAnalyser(); this.meter.fftSize = 2048; this.master.connect(this.meter);
    if (mode === 'loopback') void this.loop(); else if (mode === 'webaudio') this.master.connect(this.ctx.destination);
  }
  /** Trình duyệt chỉ cho phát sau khi người dùng bấm; gọi lại nhiều lần không sao. */
  resume(): void { if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {}); for (const v of this.voices.values()) if (v.el.paused) void v.el.play().catch(() => {}); if (this.out?.paused) void this.out.play().catch(() => {}); }
  private async loop(): Promise<void> {
    const dst = this.ctx.createMediaStreamDestination(); this.master.connect(dst); const a = new RTCPeerConnection(), b = new RTCPeerConnection(); this.pcs = [a, b];
    a.onicecandidate = (e) => void (e.candidate && b.addIceCandidate(e.candidate)); b.onicecandidate = (e) => void (e.candidate && a.addIceCandidate(e.candidate));
    b.ontrack = (e) => { this.out = new Audio(); this.out.srcObject = new MediaStream([e.track]); void this.out.play().catch(() => {}); };
    try {
      a.addTrack(dst.stream.getAudioTracks()[0]!, dst.stream); const offer = await a.createOffer(); offer.sdp = offer.sdp!.replace(/(a=fmtp:111 .*)/, '$1;stereo=1;sprop-stereo=1;maxaveragebitrate=128000');
      await a.setLocalDescription(offer); await b.setRemoteDescription(offer); const answer = await b.createAnswer(); answer.sdp = answer.sdp!.replace(/(a=fmtp:111 .*)/, '$1;stereo=1'); await b.setLocalDescription(answer); await a.setRemoteDescription(answer);
    } catch (e) { console.warn('voice: không nối vòng được, phát thẳng', e); this.master.connect(this.ctx.destination); }
  }
  add(id: string, track: MediaStreamTrack): void {
    this.remove(id); const stream = new MediaStream([track]), el = new Audio(); el.srcObject = stream; const v: Voice = { el };
    if (this.mode === 'element') el.volume = 0; else {
      el.muted = true; // Chromium chỉ đưa luồng WebRTC vào Web Audio khi có một thẻ audio giữ luồng đó
      v.src = this.ctx.createMediaStreamSource(stream); v.gain = this.ctx.createGain(); v.gain.gain.value = 0; v.pan = this.ctx.createPanner(); v.pan.distanceModel = 'inverse'; v.pan.panningModel = matchMedia('(pointer: coarse)').matches ? 'equalpower' : 'HRTF';
      v.src.connect(v.gain).connect(v.pan).connect(this.master);
    }
    void el.play().catch(() => {}); this.voices.set(id, v);
  }
  remove(id: string): void { const v = this.voices.get(id); if (!v) return; this.voices.delete(id); v.el.pause(); v.el.srcObject = null; v.src?.disconnect(); v.gain?.disconnect(); v.pan?.disconnect(); }
  has(id: string): boolean { return this.voices.has(id); }

  update(ear: Ear & { cameraYaw: number }, others: Map<string, Source>, userVolume: (id: string) => number, scale: number): void {
    const t = this.ctx.currentTime, l = this.ctx.listener, fx = Math.sin(ear.cameraYaw), fz = Math.cos(ear.cameraYaw), set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, SMOOTH);
    if (this.mode !== 'element') { if (l.positionX) { set(l.positionX, ear.x); set(l.positionY, ear.y); set(l.positionZ, ear.z); set(l.forwardX, fx); set(l.forwardZ, fz); set(l.forwardY, 0); } else { l.setPosition(ear.x, ear.y, ear.z); l.setOrientation(fx, 0, fz, 0, 1, 0); } }
    for (const [id, v] of this.voices) {
      const s = others.get(id); if (!s) { if (v.gain) set(v.gain.gain, 0); else v.el.volume = 0; continue; }
      const d = distance(ear, s), g = split(d, s.profile, s.zone === ear.zone, scale), u = userVolume(id);
      if (v.gain && v.pan) { v.pan.refDistance = g.ref; v.pan.rolloffFactor = g.rolloff; set(v.gain.gain, g.fade * u); if (v.pan.positionX) { set(v.pan.positionX, s.x); set(v.pan.positionY, s.y); set(v.pan.positionZ, s.z); } else v.pan.setPosition(s.x, s.y, s.z); }
      else { const want = Math.min(1, g.total * u * this.volume); v.el.volume = want; if (Math.abs(v.el.volume - want) > 0.01) v.el.muted = d > VOICE.simpleModeRange || u * this.volume === 0; } // iPhone không cho đặt âm lượng thẻ audio
    }
  }
  setMaster(v: number): void { this.volume = v; this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  /** Độ lớn (RMS) của âm thanh đang phát ra, để kiểm thử. */
  rms(): number { const a = new Float32Array(this.meter.fftSize); this.meter.getFloatTimeDomainData(a); return Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length); }
  close(): void { for (const id of [...this.voices.keys()]) this.remove(id); this.out?.pause(); for (const p of this.pcs) p.close(); void this.ctx.close(); }
}
