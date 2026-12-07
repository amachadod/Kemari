// Shared settings, saved on this computer (localStorage) + a tiny event bus.
const KEY = 'kemari1';

export const LOOKS = {
  glyph: { n: 'Glyph' },        // names are configurable (Glyph may be renamed before a public release)
  void:  { n: 'Void' },
  alu:   { n: 'Aluminium' },
  balu:  { n: 'Black Alu' },
};

const defaults = {
  look: 'glyph', tab: 'temari', mood: 'dawn', bpm: 72, master: 0.8,
  fx: { chorus: 0.25, delay: 0.22, reverb: 0.35, tape: 0.0, dark: 1 },
  patch: 'glass', fsKey: '', fsLic: 'cc0', favs: [], seenIntro: false, bgDots: false,
};

let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { saved = {}; }

export const S = structuredClone(defaults);
for (const k in saved) if (k in S && typeof saved[k] === typeof S[k]) S[k] = saved[k];
S.fx = { ...defaults.fx, ...(saved.fx || {}) };
if (!LOOKS[S.look]) S.look = 'glyph';

// Extra per-module blobs (sequencer pattern, mixer, field patch, video params, patches...)
export function load(name, fallback) {
  try { const v = JSON.parse(localStorage.getItem(KEY + ':' + name)); return v ?? fallback; } catch (e) { return fallback; }
}
const timers = {};
export function store(name, value) {
  clearTimeout(timers[name]);
  timers[name] = setTimeout(() => { try { localStorage.setItem(KEY + ':' + name, JSON.stringify(value)); } catch (e) {} }, 250);
}
let st;
export function save() {
  clearTimeout(st);
  st = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 250);
}

// event bus
const subs = {};
export const on = (ev, fn) => { (subs[ev] ||= []).push(fn); return () => { subs[ev] = subs[ev].filter(f => f !== fn); }; };
export const emit = (ev, data) => { (subs[ev] || []).forEach(f => { try { f(data); } catch (e) { console.error(e); } }); };

// seeded random (mulberry32) for beds, SFX and visuals: same seed = same result
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const k in attrs) {
    const v = attrs[k];
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
