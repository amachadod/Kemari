// UI building blocks in Temari's hardware language: keys with LEDs, knobs, faders, keyboard, hints.
import { h, clamp, emit } from './state.js';

// ---------- hint (dot font, glass) ----------
let hintT;
export function say(msg, ms = 2600) {
  const el = document.getElementById('hint'); if (!el) return;
  el.textContent = msg; el.classList.add('show', 'glass'); clearTimeout(hintT);
  hintT = setTimeout(() => el.classList.remove('show'), ms);
}
// name shown in dot letters on the status capsule
export function pick(name, sub = '') { emit('pick', { name, sub, t: performance.now() }); }

// ---------- keys ----------
export function key(label, { on = null, cls = '', title = '', onClick, attrs = {} } = {}) {
  const b = h('button', { class: 'k ' + cls, title: title || null, ...attrs }, label);
  if (on !== null) b.setAttribute('aria-pressed', on ? 'true' : 'false');
  if (onClick) b.addEventListener('click', e => onClick(e, b));
  b.setOn = v => b.setAttribute('aria-pressed', v ? 'true' : 'false');
  return b;
}
export function keyRow(items, cls = 'keys') { return h('div', { class: cls }, items); }

// a row of keys where one is selected; with "More" when there are too many
export function choice(opts, cur, onPick, { main = 5, cls = '', label = null } = {}) {
  const wrap = h('div', { class: 'keys ' + cls });
  let more = false;
  const render = () => {
    wrap.innerHTML = '';
    const keysList = Object.keys(opts);
    const showList = keysList.length > main + 1 ? (more ? keysList.slice(main - 1) : keysList.slice(0, main - 1)) : keysList;
    showList.forEach(k => wrap.append(key(opts[k], { on: k === cur, onClick: () => { cur = k; more = false; render(); onPick(k); } })));
    if (keysList.length > main + 1) wrap.append(key(more ? 'Back' : 'More', { cls: 'nol c', onClick: () => { more = !more; render(); } }));
  };
  render();
  wrap.set = v => { cur = v; const ks = Object.keys(opts); more = ks.length > main + 1 && ks.indexOf(v) >= main - 1; render(); };
  wrap.get = () => cur;
  if (label) return h('div', {}, h('p', { class: 'sec' }, label), wrap);
  return wrap;
}

// ---------- knob ----------
export function knob({ label = '', min = 0, max = 1, value = 0, step = 0, color = '', size = '', fmt, onInput, def } = {}) {
  const k = h('div', { class: `knob ${color} ${size}`, role: 'slider', tabindex: '0', 'aria-label': label });
  const val = h('div', { class: 'val' }), wrap = h('div', { class: 'kn' }, label ? h('div', { class: 'lab' }, label) : null, k, val);
  let v = value; const dflt = def ?? value;
  const show = x => fmt ? fmt(x) : (max - min > 20 ? Math.round(x) : (Math.round(x * 100) / 100).toFixed(max - min > 2 ? 1 : 2));
  const set = (x, fire = true) => {
    x = clamp(x, min, max); if (step) x = Math.round((x - min) / step) * step + min; v = x;
    const p = (x - min) / (max - min);
    k.style.setProperty('--a', (-135 + 270 * p) + 'deg'); k.style.setProperty('--p', (270 * p) + 'deg');
    k.setAttribute('aria-valuenow', String(+x.toFixed(3))); val.textContent = show(x);
    if (fire && onInput) onInput(x);
  };
  let y0 = 0, v0 = 0, drag = false;
  k.addEventListener('pointerdown', e => { drag = true; y0 = e.clientY; v0 = v; k.setPointerCapture(e.pointerId); e.preventDefault(); });
  k.addEventListener('pointermove', e => { if (!drag) return; const sens = e.shiftKey ? 600 : 160; set(v0 + (y0 - e.clientY) * (max - min) / sens); });
  const end = () => { drag = false; }; k.addEventListener('pointerup', end); k.addEventListener('pointercancel', end);
  k.addEventListener('dblclick', () => set(dflt));
  k.addEventListener('wheel', e => { e.preventDefault(); set(v - Math.sign(e.deltaY) * (step || (max - min) / 60)); }, { passive: false });
  k.addEventListener('keydown', e => {
    const st = step || (max - min) / 40;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { set(v + st); e.preventDefault(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { set(v - st); e.preventDefault(); }
  });
  set(v, false);
  wrap.set = x => set(x, false); wrap.get = () => v; wrap.knob = k;
  return wrap;
}

// ---------- vertical fader ----------
export function fader({ value = .75, onInput, label = 'Volume' } = {}) {
  const thumb = h('i'), f = h('div', { class: 'fader', role: 'slider', tabindex: '0', 'aria-label': label }, thumb);
  let v = value;
  const set = (x, fire = true) => { v = clamp(x, 0, 1); f.style.setProperty('--v', v); f.setAttribute('aria-valuenow', Math.round(v * 100)); if (fire && onInput) onInput(v); };
  let drag = false, y0 = 0, v0 = 0;
  f.addEventListener('pointerdown', e => { drag = true; y0 = e.clientY; v0 = v; f.setPointerCapture(e.pointerId); e.preventDefault(); });
  f.addEventListener('pointermove', e => { if (drag) set(v0 + (y0 - e.clientY) / (f.clientHeight - 16)); });
  f.addEventListener('pointerup', () => drag = false); f.addEventListener('pointercancel', () => drag = false);
  f.addEventListener('dblclick', () => set(.75));
  f.addEventListener('wheel', e => { e.preventDefault(); set(v - Math.sign(e.deltaY) * .03); }, { passive: false });
  f.addEventListener('keydown', e => { if (e.key === 'ArrowUp') { set(v + .03); e.preventDefault(); } if (e.key === 'ArrowDown') { set(v - .03); e.preventDefault(); } });
  set(v, false); f.set = x => set(x, false); f.get = () => v;
  return f;
}

// ---------- device shell ----------
export function device({ name, sub = '', ports = [], cls = '' } = {}, ...kids) {
  return h('div', { class: 'dev ' + cls },
    h('div', { class: 'devHead' },
      h('div', { class: 'brand' }, h('b', {}, name), h('i', {}, sub)),
      h('div', { class: 'ports' }, ports.map(p => h('span', { class: p.c || '' }, p.t || p)))),
    h('span', { class: 'redsq' }), ...kids);
}

// ---------- keyboard ----------
// onNote(midi, on, vel). inScale=true: white keys are scale notes, black keys play soft in-scale chords.
export const PC_KEYS = 'awsedftgyhujkolp;\''.split('');
export function keyboard({ octaves = 3, low = 48, onNote, labels = true, scaleFn = null } = {}) {
  const el = h('div', { class: 'kb', 'aria-label': 'Keyboard' });
  let keys = [];
  const build = () => {
    el.innerHTML = ''; keys = [];
    const whites = [], blacks = [];
    if (scaleFn) {
      // in-scale mode: N white keys = scale degrees, black keys between them = chords
      const n = octaves * 7;
      for (let i = 0; i < n; i++) whites.push({ deg: i });
      for (let i = 0; i < n - 1; i++) if (i % 7 !== 2 && i % 7 !== 6) blacks.push({ deg: i, chord: true });
      const ww = 100 / n;
      whites.forEach((w, i) => { const d = h('div', { class: 'w' + (scaleFn.isRoot(w.deg) ? ' root' : ''), style: { left: i * ww + '%', width: `calc(${ww}% - 3px)` } }); el.append(d); keys.push({ el: d, notes: () => [scaleFn.note(w.deg)], deg: w.deg }); });
      blacks.forEach(b => { const d = h('div', { class: 'b', style: { left: `calc(${(b.deg + 1) * ww}% - ${ww * .3}%)`, width: ww * .6 + '%' } }); el.append(d); keys.push({ el: d, notes: () => scaleFn.chord(b.deg), chord: true, deg: b.deg }); });
    } else {
      const total = octaves * 12 + 1; let wi = 0; const wn = octaves * 7 + 1, ww = 100 / wn;
      for (let i = 0; i < total; i++) {
        const m = low + i, pc = m % 12, black = [1, 3, 6, 8, 10].includes(pc);
        if (!black) { const d = h('div', { class: 'w' + (pc === 0 ? ' root' : ''), style: { left: wi * ww + '%', width: `calc(${ww}% - 3px)` } }); if (labels && pc === 0) d.append(h('span', { class: 'kl' }, 'C' + (Math.floor(m / 12) - 1))); el.append(d); keys.push({ el: d, notes: () => [m], midi: m }); wi++; }
        else { const d = h('div', { class: 'b', style: { left: `calc(${wi * ww}% - ${ww * .32}%)`, width: ww * .62 + '%' } }); el.append(d); keys.push({ el: d, notes: () => [m], midi: m }); }
      }
    }
  };
  build();
  const held = new Map(); // pointerId -> key
  const press = (k, vel = .7) => { k.el.classList.add('on'); const ns = k.notes(); k.held = ns; ns.forEach(n => onNote && onNote(n, true, k.chord ? vel * .55 : vel)); };
  const release = k => { k.el.classList.remove('on'); (k.held || []).forEach(n => onNote && onNote(n, false)); k.held = null; };
  const keyAt = (x, y) => { const els = document.elementsFromPoint(x, y); for (const e of els) { const k = keys.find(k => k.el === e); if (k) return k; } return null; };
  el.addEventListener('pointerdown', e => { const k = keyAt(e.clientX, e.clientY); if (!k) return; el.setPointerCapture(e.pointerId); const r = k.el.getBoundingClientRect(); press(k, .35 + .6 * clamp((e.clientY - r.top) / r.height, 0, 1)); held.set(e.pointerId, k); e.preventDefault(); });
  el.addEventListener('pointermove', e => { if (!held.has(e.pointerId)) return; const k = keyAt(e.clientX, e.clientY), o = held.get(e.pointerId); if (k && k !== o) { release(o); press(k, .6); held.set(e.pointerId, k); } });
  const up = e => { const o = held.get(e.pointerId); if (o) { release(o); held.delete(e.pointerId); } };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  // light up from outside (computer keys / MIDI)
  el.flash = (midi, on) => { const k = keys.find(k => !k.chord && k.notes()[0] === midi); if (k) k.el.classList.toggle('on', on); };
  el.rebuild = (o = {}) => { if (o.octaves) octaves = o.octaves; if (o.low != null) low = o.low; if ('scaleFn' in o) scaleFn = o.scaleFn; build(); };
  // computer keys: A W S E D F T G Y H U J K O L P ; ' (chromatic), or A S D F… = scale notes and W E T Y U O P = chords (in-scale)
  el.pcKey = (ch, on, shift = 0) => {
    let k = null;
    if (scaleFn) {
      const wi = 'asdfghjkl;\''.indexOf(ch), bi = { w: 0, e: 1, t: 3, y: 4, u: 5, o: 7, p: 8 }[ch];
      const base = Math.min(7, Math.max(0, (octaves - 2) * 7)) + shift * 7;
      if (wi >= 0) k = keys.find(x => !x.chord && x.deg === base + wi); else if (bi != null) k = keys.find(x => x.chord && x.deg === base + bi);
    } else {
      const i = PC_KEYS.indexOf(ch); if (i >= 0) k = keys.find(x => x.midi === low + 12 + shift * 12 + i);
    }
    if (!k) return false; if (on) { if (!k.held) press(k, .7); } else if (k.held) release(k); return true;
  };
  return el;
}

// download helper
export function download(blob, name) {
  const u = URL.createObjectURL(blob), a = h('a', { href: u, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
}
export function pickFile(accept) {
  return new Promise(res => {
    const inp = document.getElementById('fileAny'); inp.accept = accept; inp.value = '';
    inp.onchange = () => res(inp.files && inp.files[0] || null); inp.click();
  });
}
