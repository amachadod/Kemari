// FIELD: devices on a desk, wired with colourful patch cables you drag and plug, plus a field recorder for places.
import { S, on, h, load, store, clamp } from '../core/state.js';
import { key, knob, choice, say, pick } from '../core/ui.js';
import { E, ensure, plateIR } from '../audio/engine.js';
import { deg2midi } from '../audio/scales.js';
import { note } from '../audio/synth.js';
import { getPatch, allPatches } from '../patches.js';
import { listSounds, getBuffer, addSound } from '../store.js';

const COLORS = ['#e0222a', '#f2c230', '#2f7de1', '#3fae5b', '#ff7a2f', '#ff8fc8', '#f4f4f2', '#7b5cff'];
const TYPES = {
  garden: { n: 'Garden', sub: 'generative synth', ins: [], outs: ['out'] },
  place: { n: 'Place', sub: 'field sounds', ins: [], outs: ['out'] },
  sample: { n: 'Sample', sub: 'loop a sound', ins: [], outs: ['out'] },
  echo: { n: 'Echo', sub: 'dark delay', ins: ['in'], outs: ['out'] },
  filter: { n: 'Filter', sub: 'low-pass + lfo', ins: ['in'], outs: ['out'] },
  tape: { n: 'Tape', sub: 'wobble + drive', ins: ['in'], outs: ['out'] },
  space: { n: 'Space', sub: 'plate reverb', ins: ['in'], outs: ['out'] },
  mixer: { n: 'Mixer', sub: '4 channels', ins: ['in1', 'in2', 'in3', 'in4'], outs: ['out'] },
  rec: { n: 'Recorder', sub: 'to library', ins: ['in'], outs: [] },
  out: { n: 'Speaker', sub: 'to kemari', ins: ['in'], outs: [] },
};
const PLACES = { river: 'River', rain: 'Rain', forest: 'Forest', wind: 'Wind', night: 'Night', mine: 'My sound' };
function defaults() {
  return {
    mods: [
      { id: 'g', t: 'garden', x: .02, y: .03, p: { rate: .45, patch: 'koto', on: true } },
      { id: 'p', t: 'place', x: .245, y: .03, p: { place: 'river', lvl: .55, on: true } },
      { id: 's', t: 'sample', x: .47, y: .03, p: { lvl: .5, rate: 1, id: null, on: false } },
      { id: 'r', t: 'rec', x: .8, y: .03, p: {} },
      { id: 'e', t: 'echo', x: .02, y: .42, p: { time: .45, fb: .5, tone: .4 } },
      { id: 'f', t: 'filter', x: .2, y: .42, p: { cut: .55, res: .3, lfo: .2 } },
      { id: 't', t: 'tape', x: .38, y: .42, p: { wob: .4, drive: .3 } },
      { id: 'm', t: 'mixer', x: .58, y: .4, p: { l1: .8, l2: .7, l3: .6, l4: .6 } },
      { id: 'v', t: 'space', x: .4, y: .76, p: { size: .55 } },
      { id: 'o', t: 'out', x: .8, y: .72, p: { lvl: .8 } },
    ],
    cables: [['g', 'out', 'e', 'in', 0], ['e', 'out', 'm', 'in1', 1], ['p', 'out', 'm', 'in2', 2], ['m', 'out', 'v', 'in', 3], ['v', 'out', 'o', 'in', 4], ['v', 'out', 'r', 'in', 5]],
  };
}
const F = load('field', null) || defaults();
const saveF = () => store('field', { mods: F.mods.map(m => ({ id: m.id, t: m.t, x: m.x, y: m.y, p: m.p })), cables: F.cables });
const A = { built: false, nodes: {}, timers: [], files: {} };
let ui = {};

// ---------- audio ----------
async function fileBuf(name) { if (!A.files[name]) A.files[name] = fetch(`instruments/temari/${name}.mp3`).then(r => r.arrayBuffer()).then(b => E.ctx.decodeAudioData(b)).catch(() => null); return A.files[name]; }
function noiseBuf(ctx) { const b = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return b; }
function build(m) {
  const ctx = E.ctx, g = () => ctx.createGain(), n = { in: {}, out: null, stop: [] };
  if (m.t === 'garden') {
    n.out = g(); let step = 0;
    const tick = () => { if (!m.p.on || S.tab !== 'field' && !ui.keep) return; const t = ctx.currentTime + .05; if (Math.random() < .25 + m.p.rate * .6) { step += [-2, -1, 1, 1, 2, 3][Math.floor(Math.random() * 6)]; step = clamp(step, -3, 10); note(ctx, n.out, getPatch(m.p.patch), deg2midi(S.mood, step), t, 1.2, .35 + Math.random() * .35); flash(m.id); } };
    const iv = setInterval(tick, 600); n.stop.push(() => clearInterval(iv)); n.setRate = () => {}; n.tickIv = iv;
  } else if (m.t === 'place') {
    n.out = g(); n.out.gain.value = m.p.lvl; n.src = null;
    n.play = async () => {
      if (n.src) { n.src.forEach(s => { try { s.stop(); } catch (e) {} }); n.src = null; } clearInterval(n.birds);
      if (!m.p.on) return; const pl = m.p.place, srcs = [];
      const loopFile = async (f, gain = 1) => { const b = await fileBuf(f); if (!b) return; const s = ctx.createBufferSource(), gg = g(); s.buffer = b; s.loop = true; gg.gain.value = gain; s.connect(gg); gg.connect(n.out); s.start(0, Math.random() * b.duration); srcs.push(s); };
      const wind = (q = .8, f = 500, gain = .35) => { const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = g(), gg = g(); s.buffer = noiseBuf(ctx); s.loop = true; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; lfo.frequency.value = .06; lg.gain.value = f * .6; gg.gain.value = gain; lfo.connect(lg); lg.connect(bp.frequency); s.connect(bp); bp.connect(gg); gg.connect(n.out); s.start(); lfo.start(); srcs.push(s, lfo); };
      if (pl === 'river') await loopFile('river'); else if (pl === 'rain') await loopFile('rain');
      else if (pl === 'forest') { await loopFile('nature', .8); n.birds = setInterval(() => { if (Math.random() < .35) bird(ctx, n.out); }, 700); }
      else if (pl === 'wind') wind(.7, 450, .5);
      else if (pl === 'night') { wind(.5, 300, .15); n.birds = setInterval(() => cricket(ctx, n.out), 900); }
      else if (pl === 'mine' && m.p.id != null) { const b = await getBuffer(m.p.id); if (b) { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(n.out); s.start(); srcs.push(s); } }
      n.src = srcs;
    };
    n.stop.push(() => { clearInterval(n.birds); (n.src || []).forEach(s => { try { s.stop(); } catch (e) {} }); });
    n.play();
  } else if (m.t === 'sample') {
    n.out = g(); n.out.gain.value = m.p.lvl;
    n.play = async () => { if (n.src) { try { n.src.stop(); } catch (e) {} n.src = null; } if (!m.p.on || m.p.id == null) return; const b = await getBuffer(m.p.id); if (!b) return; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = m.p.rate; s.connect(n.out); s.start(); n.src = s; };
    n.stop.push(() => { try { n.src && n.src.stop(); } catch (e) {} }); n.play();
  } else if (m.t === 'echo') {
    const i = g(), d = ctx.createDelay(3), fb = g(), lp = ctx.createBiquadFilter(), o = g(); lp.type = 'lowpass';
    i.connect(o); i.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(o);
    n.in.in = i; n.out = o; n.set = () => { d.delayTime.value = .08 + m.p.time * 1.2; fb.gain.value = m.p.fb * .85; lp.frequency.value = 500 + m.p.tone * 5000; };
  } else if (m.t === 'filter') {
    const i = g(), f = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = g(); f.type = 'lowpass'; lfo.frequency.value = .15; lfo.connect(lg); lg.connect(f.detune); lfo.start();
    i.connect(f); n.in.in = i; n.out = f; n.stop.push(() => lfo.stop()); n.set = () => { f.frequency.value = 80 * Math.pow(200, m.p.cut); f.Q.value = .5 + m.p.res * 14; lg.gain.value = m.p.lfo * 2400; };
  } else if (m.t === 'tape') {
    const i = g(), wow = ctx.createDelay(.1), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = g(), o = g();
    wow.delayTime.value = .015; lfo.frequency.value = .6; lfo.connect(lg); lg.connect(wow.delayTime); lfo.start(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    i.connect(wow); wow.connect(sh); sh.connect(lp); lp.connect(o); n.in.in = i; n.out = o; n.stop.push(() => lfo.stop());
    n.set = () => { lg.gain.value = m.p.wob * .004; const k = 1 + m.p.drive * 8, c = new Float32Array(1024); for (let x = 0; x < 1024; x++) { const v = x / 511.5 - 1; c[x] = Math.tanh(k * v) / Math.tanh(k); } sh.curve = c; o.gain.value = 1 / (1 + m.p.drive * .8); };
  } else if (m.t === 'space') {
    const i = g(), cv = ctx.createConvolver(), wet = g(), dry = g(), o = g(); cv.buffer = plateIR(ctx, 4.5); i.connect(dry); i.connect(cv); cv.connect(wet); dry.connect(o); wet.connect(o);
    n.in.in = i; n.out = o; n.set = () => { wet.gain.value = m.p.size; dry.gain.value = 1 - m.p.size * .5; };
  } else if (m.t === 'mixer') {
    const o = g(); n.out = o; n.ch = [1, 2, 3, 4].map(k => { const c = g(); c.connect(o); n.in['in' + k] = c; return c; }); n.set = () => n.ch.forEach((c, k) => c.gain.value = m.p['l' + (k + 1)]);
  } else if (m.t === 'out') {
    const i = g(); i.connect(E.ch.field.input); n.in.in = i; n.set = () => i.gain.value = (m.p.lvl ?? .8) * 1.2;
  } else if (m.t === 'rec') {
    const i = g(); n.in.in = i; n.dest = ctx.createMediaStreamDestination(); i.connect(n.dest);
  }
  if (n.set) n.set();
  return n;
}
function bird(ctx, dest) {
  const t = ctx.currentTime + .02, o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), f0 = 2200 + Math.random() * 2400, k = 2 + Math.floor(Math.random() * 4);
  p.pan.value = Math.random() * 1.6 - .8; o.connect(g); g.connect(p); p.connect(dest); g.gain.value = 0;
  for (let i = 0; i < k; i++) { const s = t + i * (.09 + Math.random() * .06); o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f0 * (1.2 + Math.random() * .6), s + .05); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.05, s + .01); g.gain.linearRampToValueAtTime(0, s + .07); }
  o.start(t); o.stop(t + k * .16 + .1);
}
function cricket(ctx, dest) {
  const t = ctx.currentTime + .02, o = ctx.createOscillator(), g = ctx.createGain(), am = ctx.createOscillator(), ag = ctx.createGain();
  o.frequency.value = 4300 + Math.random() * 400; am.frequency.value = 38; ag.gain.value = .02; am.connect(ag); ag.connect(g.gain); g.gain.value = 0;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.015, t + .02); g.gain.setValueAtTime(.015, t + .25); g.gain.linearRampToValueAtTime(0, t + .3);
  o.connect(g); g.connect(dest); o.start(t); am.start(t); o.stop(t + .32); am.stop(t + .32);
}
function ensureField() {
  if (A.built) return; ensure(); A.built = true;
  F.mods.forEach(m => A.nodes[m.id] = build(m));
  F.cables.forEach(c => connect(c));
}
function connect(c) { const a = A.nodes[c[0]], b = A.nodes[c[2]]; if (a && b && a.out && b.in[c[3]]) try { a.out.connect(b.in[c[3]]); } catch (e) {} }
function disconnect(c) { const a = A.nodes[c[0]], b = A.nodes[c[2]]; if (a && b && a.out && b.in[c[3]]) try { a.out.disconnect(b.in[c[3]]); } catch (e) {} }

// ---------- recorder ----------
function recToggle(m, btn) {
  ensureField(); const n = A.nodes[m.id];
  if (n.mr) { n.mr.stop(); return; }
  const chunks = [], mr = new MediaRecorder(n.dest.stream); n.mr = mr; n.t0 = performance.now(); btn.classList.add('live'); btn.textContent = 'Stop';
  mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  mr.onstop = async () => {
    n.mr = null; btn.classList.remove('live'); btn.textContent = 'Rec';
    const blob = new Blob(chunks, { type: mr.mimeType }), b = await E.ctx.decodeAudioData(await blob.arrayBuffer());
    const place = F.mods.find(x => x.t === 'place'), nm = `Field · ${place ? PLACES[place.p.place] : 'desk'} · ${new Date().toLocaleTimeString().slice(0, 5)}`;
    await addSound({ name: nm, kind: 'field', duration: b.duration }, b); say(`Saved "${nm}" (${b.duration.toFixed(1)} s) in your Library.`);
  };
  mr.start(250); say('The field recorder is recording everything plugged into it.');
}

// ---------- UI ----------
function jackPos(mid, port) { const el = ui.wrap.querySelector(`.jack[data-m="${mid}"][data-p="${port}"]`); if (!el) return [0, 0]; const r = el.getBoundingClientRect(), w = ui.wrap.getBoundingClientRect(); return [r.left + r.width / 2 - w.left, r.top + r.height / 2 - w.top]; }
const pathD = ([x1, y1], [x2, y2]) => { const sag = 30 + Math.hypot(x2 - x1, y2 - y1) * .28; return `M${x1},${y1} C${x1},${y1 + sag} ${x2},${y2 + sag} ${x2},${y2}`; };
function drawCables() {
  const svg = ui.svg; svg.innerHTML = '';
  F.cables.forEach((c, i) => {
    const a = jackPos(c[0], c[1]), b = jackPos(c[2], c[3]), col = COLORS[c[4] % COLORS.length];
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', pathD(a, b)); p.setAttribute('class', 'cable'); p.setAttribute('stroke', col);
    p.addEventListener('click', () => { disconnect(c); F.cables.splice(i, 1); saveF(); drawCables(); say('Cable removed.', 1200); });
    p.innerHTML = '<title>Click to unplug</title>';
    svg.append(p);
    [a, b].forEach(([x, y]) => { const k = document.createElementNS('http://www.w3.org/2000/svg', 'circle'); k.setAttribute('cx', x); k.setAttribute('cy', y); k.setAttribute('r', 7); k.setAttribute('fill', col); k.setAttribute('class', 'plug'); k.style.pointerEvents = 'none'; svg.append(k); });
  });
  if (ui.temp) svg.append(ui.temp);
}
function flash(id) { const el = ui.wrap && ui.wrap.querySelector(`.mod[data-id="${id}"] .led`); if (el) { el.style.background = 'var(--red)'; el.style.boxShadow = '0 0 8px var(--red)'; setTimeout(() => { el.style.background = ''; el.style.boxShadow = ''; }, 120); } }
function param(m, k, label, o = {}) { return knob({ label, size: 'sm', value: m.p[k] ?? o.min ?? 0, ...o, onInput: v => { m.p[k] = v; saveF(); const n = A.nodes[m.id]; if (n) { if (n.set) n.set(); if (n.out && k === 'lvl') n.out.gain.value = v; if (k === 'rate' && n.src && n.src.playbackRate) n.src.playbackRate.value = v; } } }); }
function modEl(m) {
  const T = TYPES[m.t], body = h('div', { class: 'row', style: { gap: '6px', flexWrap: 'nowrap' } });
  const tog = (label = 'On') => key(label, { cls: 'sm', on: !!m.p.on, onClick: (e, b) => { ensureField(); m.p.on = !m.p.on; b.setOn(m.p.on); saveF(); const n = A.nodes[m.id]; n && n.play && n.play(); } });
  if (m.t === 'garden') body.append(param(m, 'rate', 'Notes'), h('div', { class: 'col', style: { gap: '4px' } }, tog('Play'), key(allPatches()[m.p.patch] || 'Sound', { cls: 'sm', onClick: (e, b) => { const ks = Object.keys(allPatches()); m.p.patch = ks[(ks.indexOf(m.p.patch) + 1) % ks.length]; b.textContent = allPatches()[m.p.patch]; saveF(); } })));
  if (m.t === 'place') { const pc = key(PLACES[m.p.place], { cls: 'sm', onClick: async (e, b) => { ensureField(); const ks = Object.keys(PLACES); m.p.place = ks[(ks.indexOf(m.p.place) + 1) % ks.length]; if (m.p.place === 'mine') { const l = await listSounds(); if (!l.length) { m.p.place = 'river'; say('Your Library is empty, so "My sound" is skipped.'); } else { const r = l.find(x => x.kind === 'field' || x.kind === 'rec' || x.kind === 'freesound') || l[0]; m.p.id = r.id; say(`Place: "${r.name}" from your Library.`); } } b.textContent = PLACES[m.p.place]; saveF(); A.nodes[m.id].play(); } }); body.append(param(m, 'lvl', 'Level'), h('div', { class: 'col', style: { gap: '4px' } }, tog(), pc)); }
  if (m.t === 'sample') body.append(param(m, 'lvl', 'Level'), param(m, 'rate', 'Rate', { min: .25, max: 2, def: 1 }), h('div', { class: 'col', style: { gap: '4px' } }, tog(), key('Pick', { cls: 'sm', onClick: async () => { const l = await listSounds(); if (!l.length) return say('Your Library is empty.'); const i = l.findIndex(x => x.id === m.p.id); const r = l[(i + 1) % l.length]; m.p.id = r.id; m.p.on = true; saveF(); ensureField(); A.nodes[m.id].play(); say(`Sample: "${r.name}". Click Pick again for the next one.`); } })));
  if (m.t === 'echo') body.append(param(m, 'time', 'Time'), param(m, 'fb', 'Repeat'), param(m, 'tone', 'Tone'));
  if (m.t === 'filter') body.append(param(m, 'cut', 'Cutoff'), param(m, 'res', 'Reso'), param(m, 'lfo', 'Sway'));
  if (m.t === 'tape') body.append(param(m, 'wob', 'Wobble'), param(m, 'drive', 'Drive', { color: 'r' }));
  if (m.t === 'space') body.append(param(m, 'size', 'Size', { color: 'b' }));
  if (m.t === 'mixer') body.append(...[1, 2, 3, 4].map(k => param(m, 'l' + k, String(k))));
  if (m.t === 'out') body.append(param(m, 'lvl', 'Level', { color: 'r' }), h('div', { class: 'grille', style: { width: '70px', height: '40px' } }));
  if (m.t === 'rec') { const t = h('div', { class: 'fdRec' }, '0:00'); m._t = t; body.append(t, key('Rec', { cls: 'or sm nol', onClick: (e, b) => recToggle(m, b) })); }
  const jacks = h('div', { class: 'jacks' }, h('div', { class: 'row', style: { gap: '8px' } }, T.ins.map(p => h('div', { class: 'jk' }, h('div', { class: 'jack', 'data-m': m.id, 'data-p': p, 'data-k': 'in', title: 'input' }), p))),
    h('div', { class: 'row', style: { gap: '8px' } }, T.outs.map(p => h('div', { class: 'jk' }, h('div', { class: 'jack', 'data-m': m.id, 'data-p': p, 'data-k': 'out', title: 'output' }), p))));
  const el = h('div', { class: 'mod', 'data-id': m.id, style: { left: m.x * 100 + '%', top: m.y * 100 + '%' } },
    h('h4', {}, h('span', {}, T.n), h('small', {}, T.sub), h('i', { class: 'led', style: { width: '6px', height: '6px', borderRadius: '1px', background: 'rgba(127,127,127,.35)', alignSelf: 'center' } })), body, jacks);
  // drag the module by its title
  el.querySelector('h4').addEventListener('pointerdown', e => {
    const w = ui.wrap.getBoundingClientRect(), r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; el.setPointerCapture(e.pointerId);
    const mv = ev => { m.x = clamp((ev.clientX - dx - w.left) / w.width, 0, .92); m.y = clamp((ev.clientY - dy - w.top) / w.height, 0, .9); el.style.left = m.x * 100 + '%'; el.style.top = m.y * 100 + '%'; drawCables(); };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); saveF(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
  });
  return el;
}
function cableDrag(e) {
  const j = e.target.closest('.jack'); if (!j) return; e.preventDefault(); ensureField();
  const start = { m: j.dataset.m, p: j.dataset.p, k: j.dataset.k }, a = jackPos(start.m, start.p), col = COLORS[(F.cables.length + 1) % COLORS.length], w = ui.wrap.getBoundingClientRect();
  ui.temp = document.createElementNS('http://www.w3.org/2000/svg', 'path'); ui.temp.setAttribute('class', 'cable'); ui.temp.setAttribute('stroke', col); ui.temp.style.opacity = .85;
  const mv = ev => { ui.temp.setAttribute('d', pathD(a, [ev.clientX - w.left, ev.clientY - w.top])); if (!ui.svg.contains(ui.temp)) ui.svg.append(ui.temp); };
  const up = ev => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up); ui.temp.remove(); ui.temp = null;
    const t = document.elementsFromPoint(ev.clientX, ev.clientY).find(x => x.classList && x.classList.contains('jack'));
    if (!t || t === j) { drawCables(); return; }
    const end = { m: t.dataset.m, p: t.dataset.p, k: t.dataset.k };
    if (end.k === start.k || end.m === start.m) { say('Plug an output into an input of another device.'); drawCables(); return; }
    const [o, i] = start.k === 'out' ? [start, end] : [end, start];
    if (F.cables.some(c => c[0] === o.m && c[1] === o.p && c[2] === i.m && c[3] === i.p)) { drawCables(); return; }
    const c = [o.m, o.p, i.m, i.p, (F.cables.length + 1) % COLORS.length]; F.cables.push(c); connect(c); saveF(); drawCables(); pick(TYPES[F.mods.find(x => x.id === o.m).t].n + ' > ' + TYPES[F.mods.find(x => x.id === i.m).t].n);
  };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}

export function initField(view) {
  ui.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ui.wrap = h('div', { class: 'fdWrap' });
  F.mods.forEach(m => ui.wrap.append(modEl(m)));
  ui.wrap.append(ui.svg);
  ui.wrap.addEventListener('pointerdown', e => { if (e.target.classList.contains('jack')) cableDrag(e); });
  const bar = h('div', { class: 'glass', style: { position: 'absolute', right: '0', bottom: '0', borderRadius: '18px', padding: '8px', display: 'flex', gap: '6px', zIndex: 3 } },
    key('Start', { cls: 'dk sm nol', title: 'Wake up the desk', onClick: () => { ensureField(); say('The desk is live. Drag from a jack to another to plug a cable; click a cable to unplug it; drag devices by their name.', 5000); } }),
    key('Keep playing', { cls: 'sm', on: false, title: 'Keep the generative synth going in other tabs', onClick: (e, b) => { ui.keep = !ui.keep; b.setOn(ui.keep); } }),
    key('Reset desk', { cls: 'sm nol', onClick: () => { if (!confirm('Put every device and cable back where they started?')) return; Object.values(A.nodes).forEach(n => (n.stop || []).forEach(f => f())); Object.values(A.nodes).forEach(n => { try { n.out && n.out.disconnect(); } catch (e) {} }); A.built = false; A.nodes = {}; Object.assign(F, defaults()); saveF(); ui.wrap.querySelectorAll('.mod').forEach(x => x.remove()); F.mods.forEach(m => ui.wrap.insertBefore(modEl(m), ui.svg)); requestAnimationFrame(drawCables); } }));
  ui.wrap.append(bar);
  view.append(ui.wrap);
  new ResizeObserver(() => drawCables()).observe(ui.wrap);
  on('tab', t => {
    if (t === 'field') requestAnimationFrame(() => { drawCables(); });
    if (E.ctx && E.ch.field) E.ch.field.input.gain.setTargetAtTime(t === 'field' || ui.keep ? 1 : 0, E.ctx.currentTime, .4); // the desk goes quiet when you leave it
  });
  view.addEventListener('pointerdown', () => { if (!A.built) ensureField(); }, { once: true });
  const loop = now => { if (S.tab === 'field') F.mods.forEach(m => { if (m.t === 'rec' && m._t) { const n = A.nodes[m.id]; const s = n && n.mr ? (now - n.t0) / 1000 : 0; m._t.textContent = Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); } }); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
export const fieldAPI = {
  connect: (fromId, fromPort, toId, toPort) => { ensureField(); if (!A.nodes[fromId] || !A.nodes[toId]) return false; const c = [fromId, fromPort || 'out', toId, toPort || 'in', F.cables.length % COLORS.length]; F.cables.push(c); connect(c); saveF(); drawCables(); return true; },
  modules: () => F.mods.map(m => ({ id: m.id, type: m.t, inputs: TYPES[m.t].ins, outputs: TYPES[m.t].outs })),
  cables: () => F.cables.map(c => ({ from: c[0] + '.' + c[1], to: c[2] + '.' + c[3] })),
};
