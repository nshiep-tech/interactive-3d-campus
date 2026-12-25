/** U01: màn hình vào, HUD, chat, micro, cần điều khiển ảo, tên và bong bóng trên đầu. Chỉ nhận dữ liệu và phát ý định. */
import './style.css';
import type { NetClient, Ui, VoiceClient } from '../../shared/app-contract.ts';
import { Emote, LIMITS, VoiceState, cleanText, type ServerMessages } from '../../shared/protocol.ts';
import { h, icon } from './dom.ts';

type Submit = Parameters<Ui['showEntry']>[0];
type Chat = ServerMessages['chat'];
export interface CampusUi extends Ui { loading(k: number): void; toast(text: string, bad?: boolean): void; /** Che màn hình: mất kết nối, bị mời ra, không có WebGL. null thì bỏ. */ veil(o: { title: string; text: string; button?: { label: string; run(): void } } | null): void; leaveWorld(): void; onLeave: () => void }

const OWNER = 'NGUYỄN SỸ HIỆP', SCHOOL = 'Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên', COLORS = [0x23527c, 0xc0392b, 0x2e9e5b, 0xe08a1e, 0x7a4fa3, 0x0f8b8d], CHARS = [['nam-1', 'Nam'], ['nu-1', 'Nữ']] as const;
const WHY: Record<string, string> = { RATE_LIMIT: 'Bạn thao tác hơi nhanh, chờ vài giây rồi thử lại', FORBIDDEN: 'Bạn chưa được phép làm việc này', NOT_FOUND: 'Không còn thấy người này', TOO_FAR: 'Bạn đứng hơi xa', BAD_INPUT: 'Nội dung chưa hợp lệ', TIMEOUT: 'Máy chủ chưa trả lời, thử lại nhé', OFFLINE: 'Đang mất kết nối' };
const hex = (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}`, store = { get(k: string) { try { return localStorage.getItem(`campus.${k}`); } catch { return null; } }, set(k: string, v: string) { try { localStorage.setItem(`campus.${k}`, v); } catch { /* chế độ riêng tư */ } } };

export function createUi(host: HTMLElement): CampusUi {
  const root = h('div', { class: 'ui' }), joystick = { x: 0, y: 0, run: false }, overs = new Map<string, { el: HTMLElement; nm: HTMLElement; say: HTMLElement; until: number }>(); host.append(root);
  let hud: HTMLElement[] = [], offs: (() => void)[] = [], link: { net: NetClient; voice: VoiceClient } | null = null, veilEl: HTMLElement | null = null, toastEl: HTMLElement | null = null, toastTimer = 0, tipEl: HTMLElement | null = null, sheet: HTMLElement | null = null, sheetClose: (() => void) | null = null, entry: HTMLElement | null = null, bar: HTMLElement | null = null;
  const typing = () => { const a = document.activeElement; return a instanceof HTMLInputElement && a.type !== 'range' || a instanceof HTMLTextAreaElement; };
  const shut = () => { sheet?.remove(); sheet = null; const f = sheetClose; sheetClose = null; f?.(); }, open = (s: HTMLElement, onclose?: () => void) => { shut(); sheet = s; sheetClose = onclose ?? null; root.append(s); };
  const head = (t: string) => h('div', { class: 'row' }, h('h2', {}, t), h('button', { class: 'btn sq', type: 'button', 'aria-label': 'Đóng', onclick: shut }, icon('x')));

  const ui: CampusUi = {
    joystick, get typing() { return typing(); }, onLeave: () => {},
    loading(k) { if (bar) { bar.style.setProperty('--v', `${Math.round(k * 100)}%`); bar.parentElement!.hidden = k >= 1; } },
    toast(text, bad = false) { toastEl?.remove(); clearTimeout(toastTimer); root.append((toastEl = h('div', { class: `toast${bad ? ' bad' : ''}`, role: 'status' }, text))); toastTimer = window.setTimeout(() => toastEl?.remove(), 5000); },
    veil(o) { veilEl?.remove(); veilEl = null; if (o) root.append((veilEl = h('div', { class: 'veil', role: 'alertdialog', 'aria-label': o.title }, h('div', {}, h('h2', {}, o.title), h('p', { class: 'hint' }, o.text), o.button ? h('button', { class: 'btn main', onclick: o.button.run }, o.button.label) : null)))); },

    showEntry(submit: Submit) {
      entry?.remove(); let old: { displayName?: string; characterId?: string; outfit?: number } = {}; try { old = JSON.parse(store.get('me') ?? '{}'); } catch { /* bỏ dữ liệu hỏng */ }
      const name = h('input', { class: 'field', id: 'name', maxLength: LIMITS.nameMax, autocomplete: 'nickname', placeholder: 'Ví dụ: Lan Anh', value: old.displayName ?? '' }), code = h('input', { class: 'field', id: 'code', autocomplete: 'off' }), hostCode = h('input', { class: 'field', id: 'hostcode', type: 'password', autocomplete: 'off' }), err = h('p', { class: 'err', role: 'alert' }), go = h('button', { class: 'btn main', type: 'submit' }, 'Vào campus'), codes = h('div', { class: 'codes', hidden: true }, h('div', {}, h('label', { class: 'lab', htmlFor: 'code' }, 'Mã vào campus'), code), h('div', {}, h('label', { class: 'lab', htmlFor: 'hostcode' }, 'Mã giảng viên (nếu có)'), hostCode));
      bar = h('i'); const pbar = h('div', { class: 'pbar', role: 'progressbar', 'aria-label': 'Đang tải campus' }, bar);
      const form = h('form', { onsubmit: async (e: Event) => {
        e.preventDefault(); const f = new FormData(form), displayName = cleanText(name.value, LIMITS.nameMax); if (!displayName || [...displayName].length < LIMITS.nameMin) { err.textContent = `Tên cần từ ${LIMITS.nameMin} đến ${LIMITS.nameMax} ký tự`; name.focus(); return; }
        const o = { displayName, characterId: String(f.get('char')), outfit: Number(f.get('color')) }; store.set('me', JSON.stringify(o)); err.textContent = ''; go.disabled = true; go.textContent = 'Đang vào...';
        const bad = await submit({ ...o, ...(code.value && { accessCode: code.value.trim() }), ...(hostCode.value && { hostCode: hostCode.value.trim() }) }); go.disabled = false; go.textContent = 'Vào campus'; if (bad) { err.textContent = bad; if (/mã/i.test(bad)) { codes.hidden = false; code.focus(); } }
      } }, h('p', { class: 'owner' }, h('b', {}, OWNER), SCHOOL), h('h1', {}, 'Interactive 3D Campus'),
        h('fieldset', { class: 'who' }, ...CHARS.map(([id, n], i) => h('label', {}, h('input', { type: 'radio', name: 'char', value: id, checked: old.characterId ? old.characterId === id : i === 0 }), h('img', { src: `./characters/${id}.webp`, alt: `Nhân vật ${n}` }), n))),
        h('fieldset', { class: 'dots' }, h('legend', {}, 'Màu nhận biết của bạn'), ...COLORS.map((c, i) => h('label', { title: `Màu ${i + 1}` }, h('input', { type: 'radio', name: 'color', value: String(c), 'aria-label': `Màu ${i + 1}`, checked: old.outfit !== undefined && COLORS.includes(old.outfit) ? old.outfit === c : i === 0 }), h('i', { style: `background:${hex(c)}` })))),
        h('div', {}, h('label', { class: 'lab', htmlFor: 'name' }, 'Tên hiển thị'), name), h('div', {}, h('button', { class: 'btn', type: 'button', onclick: () => { codes.hidden = !codes.hidden; } }, 'Tôi có mã vào hoặc mã giảng viên'), codes), err, pbar, go, h('p', { class: 'hint' }, 'Nên đeo tai nghe khi nói chuyện. Micro chỉ bật khi bạn bấm nút trong campus.'));
      entry = h('div', { class: 'entry' }, form); root.append(entry);
    },

    enterWorld(d) {
      ui.leaveWorld(); entry?.remove(); entry = null; bar = null; link = d; const { net, voice } = d, chats: Chat[] = [], muted = new Set<string>(); let pref: 'pushToTalk' | 'open' = store.get('mic') === 'open' ? 'open' : 'pushToTalk', waiting = false, on = false, tab: 'campus' | 'near' = 'campus', draw = () => {}; const touch = matchMedia('(pointer: coarse)').matches, nameOf = (id: string) => (id === net.selfId ? 'Bạn' : (net.state.players.get(id)?.displayName ?? 'Người đã rời'));
      const count = h('span'), feed = h('div', { class: 'feed', 'aria-live': 'polite' }), lvl = h('i', { class: 'lvl' }), micText = h('span'), mic = h('button', { class: 'btn mic', id: 'mic', onclick: () => void toggle() }), knob = h('i'), stick = h('div', { class: 'stick', 'aria-label': 'Cần di chuyển' }, knob);
      const say = (k: Parameters<NetClient['request']>[0], m: object) => net.request(k, m as never).then((r) => { if (!r.ok) ui.toast(WHY[r.code] ?? 'Không làm được', true); return r.ok; });

      // ---- Micro: điện thoại bấm để mở, bấm để tắt; máy tính theo lựa chọn giữ phím V hoặc mở liên tục
      const mode = () => (touch ? 'open' : pref);
      async function toggle(): Promise<void> { if (waiting) return; if (on) { on = false; await voice.setMic('off'); show(); return; } waiting = true; show(); const r = await voice.setMic(mode()); waiting = false; on = r === 'ok'; if (r === 'denied') ui.toast('Micro đang bị chặn. Bấm biểu tượng ổ khóa cạnh địa chỉ trang, cho phép micro rồi bấm lại. Bạn vẫn nghe và chat được.', true); if (r === 'no-device') ui.toast('Không tìm thấy micro. Bạn vẫn nghe và chat được.', true); show(); }
      const state = () => { const me = net.state.players.get(net.selfId); return waiting ? 'wait' : voice.status !== 'online' ? 'lost' : !on ? 'none' : me?.voice === VoiceState.Open ? 'open' : 'muted'; };
      let shown = ''; const show = () => { const s = state(), t = { wait: 'Cho phép micro', lost: voice.status === 'connecting' ? 'Đang nối voice' : 'Voice đang nối lại', none: 'Bật micro', open: 'Đang mở micro', muted: 'Giữ V để nói' }[s]; if (shown === s + t) return; shown = s + t; mic.dataset.s = s; mic.title = t; mic.setAttribute('aria-label', t); micText.textContent = t; mic.replaceChildren(icon(s === 'wait' ? 'wait' : s === 'lost' ? 'lost' : s === 'open' ? 'mic' : 'off'), micText, ...(s === 'open' ? [lvl] : [])); };

      // ---- Chat
      const line = (c: Chat) => h('p', {}, h('b', {}, nameOf(c.from)), c.scope === 'near' ? ' (ở gần): ' : ': ', c.text);
      function openChat(): void {
        const log = h('div', { class: 'log', role: 'log' }), box = h('input', { class: 'field', id: 'chatbox', maxLength: LIMITS.chatMax, autocomplete: 'off', enterKeyHint: 'send' }), tabs = (['campus', 'near'] as const).map((k) => h('button', { class: 'btn', type: 'button', role: 'tab', onclick: () => { tab = k; draw(); box.focus(); } }, k === 'campus' ? 'Cả campus' : 'Ở gần (15 m)'));
        draw = () => { tabs.forEach((b, i) => b.setAttribute('aria-selected', String((i === 0) === (tab === 'campus')))); box.placeholder = tab === 'campus' ? 'Nhắn cả campus' : 'Nhắn người ở gần'; const l = chats.filter((c) => c.scope === tab && !muted.has(c.from)); log.replaceChildren(...(l.length ? l.map(line) : [h('p', { class: 'hint' }, 'Chưa có tin nhắn nào.')])); log.scrollTop = log.scrollHeight; };
        const form = h('form', { class: 'row', onsubmit: async (e: Event) => { e.preventDefault(); const text = cleanText(box.value, LIMITS.chatMax); if (!text) { shut(); return; } box.value = ''; if (!(await say('chat', { scope: tab, text })) && !box.value) box.value = text; } }, box, h('button', { class: 'btn main sq', type: 'submit', 'aria-label': 'Gửi' }, icon('send')));
        open(h('section', { class: 'sheet chat', 'aria-label': 'Chat' }, head('Chat'), h('div', { class: 'tabs', role: 'tablist' }, ...tabs), log, form), () => { draw = () => {}; feed.hidden = false; }); feed.hidden = true; draw(); box.focus();
      }
      offs.push(net.on('chat', (c) => { if (muted.has(c.from)) return; chats.push(c); if (chats.length > 200) chats.shift(); draw(); const p = line(c); feed.append(p); while (feed.childElementCount > 3) feed.firstElementChild!.remove(); setTimeout(() => p.classList.add('old'), 8000); setTimeout(() => p.remove(), 8700); const o = overs.get(c.from); if (o) { o.say.textContent = c.text.length > 90 ? `${c.text.slice(0, 88)}...` : c.text; o.say.hidden = false; o.until = performance.now() + LIMITS.bubbleSeconds * 1000; } }),
        net.on('greeted', (g) => ui.toast(`${nameOf(g.from)} vẫy tay chào bạn`)), net.on('notice', (n) => ui.toast(n.text, n.code !== 'SERVER_RESTART')), voice.onChange(show));

      // ---- Người trong campus
      function openPeople(): void {
        const list = h('ul', { class: 'people' }), fill = () => { const host = net.state.players.get(net.selfId)?.role === 'host', rows: Node[] = []; net.state.players.forEach((p, id) => { const self = id === net.selfId, m = muted.has(id); rows.push(h('li', {}, h('i', { style: `width:12px;height:12px;border-radius:50%;background:${hex(p.outfit)}` }), h('span', { class: 'n' }, p.displayName + (self ? ' (bạn)' : '') + (p.role === 'host' ? ' - giảng viên' : '') + (p.connected ? '' : ' - đang nối lại')), !self && h('button', { class: 'btn', onclick: () => void block(id, !m).then(fill) }, m ? 'Bỏ chặn' : 'Chặn'), host && !self && p.role !== 'host' && h('button', { class: 'btn', onclick: () => void say('hostAction', { kind: 'mute', target: id }) }, 'Tắt tiếng'))); }); list.replaceChildren(...rows); }; fill(); const t = setInterval(() => { if (!list.contains(document.activeElement)) fill(); }, 2000);
        open(h('section', { class: 'sheet side', 'aria-label': 'Người trong campus' }, head('Người trong campus'), list), () => clearInterval(t));
      }
      async function block(id: string, b: boolean): Promise<void> { if (await say('block', { userId: id, blocked: b })) { if (b) muted.add(id); else muted.delete(id); voice.setUserVolume(id, b ? 0 : 1); draw(); } }
      const slide = (label: string, v: number, min: number, set: (v: number) => void) => { const i = h('input', { type: 'range', min: String(min), max: '1', step: '0.05', value: String(v), oninput: () => set(Number(i.value)) }); return h('label', {}, label, i); }; const saved = (k: string, d: number) => { const v = Number(store.get(k) ?? d); return Number.isFinite(v) ? v : d; };
      function openSettings(): void {
        const pick = h('select', { class: 'field', onchange: () => { pref = pick.value as typeof pref; store.set('mic', pref); if (on) void voice.setMic(mode()).then(show); } }, h('option', { value: 'pushToTalk', selected: pref === 'pushToTalk' }, 'Giữ phím V để nói'), h('option', { value: 'open', selected: pref === 'open' }, 'Mở liên tục'));
        open(h('section', { class: 'sheet side', 'aria-label': 'Cài đặt' }, head('Cài đặt'), !touch && h('label', {}, 'Cách nói', pick), slide('Âm lượng voice', saved('vol', 1), 0, (v) => { store.set('vol', String(v)); voice.setMaster(v); }), slide('Tầm nghe', saved('range', 1), 0.5, (v) => { store.set('range', String(v)); voice.setRangeScale(v); }), h('p', { class: 'hint' }, touch ? 'Cần bên trái để đi, kéo hết cỡ để chạy. Vuốt màn hình để xoay, chụm hai ngón để phóng to.' : 'WASD hoặc mũi tên để đi, Shift để chạy, kéo chuột để xoay, Enter để chat, V để nói, M bật tắt micro, 1 đến 3 cử chỉ.'), h('button', { class: 'btn', onclick: () => { shut(); ui.onLeave(); } }, 'Rời campus')));
      }
      voice.setMaster(saved('vol', 1)); voice.setRangeScale(saved('range', 1)); const emote = (n: Emote) => void say('emote', { emote: n });

      // ---- Cần điều khiển ảo
      let finger = -1; const drag = (e: PointerEvent) => { const r = stick.getBoundingClientRect(), m = r.width / 2 - 14; let x = (e.clientX - r.left - r.width / 2) / m, y = -(e.clientY - r.top - r.height / 2) / m; const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } if (n < 0.15) x = y = 0; Object.assign(joystick, { x, y, run: n > 0.92 }); knob.style.transform = `translate(${x * m}px,${-y * m}px)`; }, drop = (e: PointerEvent) => { if (e.pointerId !== finger) return; finger = -1; Object.assign(joystick, { x: 0, y: 0, run: false }); knob.style.transform = ''; };
      stick.addEventListener('pointerdown', (e) => { finger = e.pointerId; try { stick.setPointerCapture(e.pointerId); } catch { /* con trỏ đã nhả */ } drag(e); }); stick.addEventListener('pointermove', (e) => { if (e.pointerId === finger) drag(e); }); stick.addEventListener('pointerup', drop); stick.addEventListener('pointercancel', drop);

      const key = (e: KeyboardEvent) => { if (e.code === 'Escape' && sheet) { shut(); return; } if (typing() || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); openChat(); } else if (e.code === 'KeyV') voice.setTalking(true); else if (e.code === 'KeyM') void toggle(); else if (e.code === 'Digit1') emote(Emote.Wave); else if (e.code === 'Digit2') emote(Emote.Talk); else if (e.code === 'Digit3') emote(Emote.Look); }, keyup = (e: KeyboardEvent) => { if (e.code === 'KeyV') voice.setTalking(false); }, blur = () => voice.setTalking(false);
      addEventListener('keydown', key); addEventListener('keyup', keyup); addEventListener('blur', blur); const pop = (e: Event) => { if (sheet && !sheet.contains(e.target as Node) && !(e.target as Element).closest?.('.bar,.top,.gear,.stick')) shut(); }; addEventListener('pointerdown', pop);
      const tick = setInterval(() => { const n = net.state.players.size; count.textContent = n <= 1 ? 'Chưa có ai khác' : `${n} người trực tuyến`; lvl.style.setProperty('--v', `${Math.min(100, voice.level(net.selfId) * 160)}%`); show(); }, 150); offs.push(() => clearInterval(tick), () => { removeEventListener('keydown', key); removeEventListener('keyup', keyup); removeEventListener('blur', blur); removeEventListener('pointerdown', pop); });
      hud = [h('div', { class: 'top' }, h('div', {}, h('b', { title: `${OWNER} - ${SCHOOL}` }, `${OWNER} - ICTU`), count), h('button', { class: 'btn', onclick: openPeople }, 'Xem')), h('button', { class: 'btn gear', 'aria-label': 'Cài đặt', onclick: openSettings }, icon('gear')), feed, stick, h('div', { class: 'bar' }, mic, h('button', { class: 'btn sq', id: 'chat', 'aria-label': 'Mở chat', title: 'Chat (Enter)', onclick: openChat }, icon('chat')), h('button', { class: 'btn sq', id: 'wave', 'aria-label': 'Vẫy tay', title: 'Vẫy tay (1)', onclick: () => emote(Emote.Wave) }, icon('wave')))]; root.append(...hud); show();
      for (const e of hud) e.addEventListener('click', (q) => { if (q.detail) (document.activeElement as HTMLElement | null)?.closest('.btn') && (document.activeElement as HTMLElement).blur(); }); // bấm bằng chuột xong thì trả phím về cho nhân vật
    },
    leaveWorld() { shut(); for (const f of offs) f(); offs = []; for (const e of hud) e.remove(); hud = []; for (const o of overs.values()) o.el.remove(); overs.clear(); link = null; Object.assign(joystick, { x: 0, y: 0, run: false }); tipEl?.remove(); tipEl = null; },

    overhead(id, at) {
      const p = link?.net.state.players.get(id); let o = overs.get(id); if (!p) { o?.el.remove(); overs.delete(id); return; }
      if (!o) { const nm = h('div', { class: 'nm' }), say = h('div', { class: 'say', hidden: true }); o = { el: h('div', { class: 'over' }, say, nm), nm, say, until: 0 }; root.prepend(o.el); overs.set(id, o); }
      const vis = at.visible && (id !== link!.net.selfId || !o.say.hidden); o.el.style.display = vis ? '' : 'none'; if (o.until && performance.now() > o.until) { o.say.hidden = true; o.until = 0; } if (!vis) return;
      if (o.nm.textContent !== p.displayName) o.nm.textContent = p.displayName; const l = link!.voice.level(id); o.nm.classList.toggle('talk', l > 0.02); o.nm.style.setProperty('--v', String(Math.min(1, l * 2))); o.nm.style.color = hex(p.outfit); o.nm.hidden = id === link!.net.selfId; o.el.style.transform = `translate(${at.left.toFixed(1)}px,${at.top.toFixed(1)}px) translate(-50%,-100%)`;
    },
    prompt(p) { tipEl?.remove(); tipEl = null; if (p) root.append((tipEl = h('div', { class: 'tip' }, h('b', { class: 'key' }, 'E: '), p.text))); },
    panel(p) { if (!p) { shut(); return; } open(h('section', { class: 'sheet side', 'aria-label': p.title }, head(p.title), h('p', { style: 'margin:0;white-space:pre-wrap' }, p.body), ...(p.controls ?? []).map((c) => { const i = h('input', { type: 'range', min: String(c.min), max: String(c.max), step: String(c.step), value: String(c.value), onchange: () => c.set(Number(i.value)) }); return h('label', {}, c.label, i); })), p.close); },
  };
  return ui;
}
