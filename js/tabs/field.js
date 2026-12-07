// FIELD: an immersive place (photo background + living water), devices on a glass plate,
// wired with coiled cables. Plug the horizontal Kemari into the field recorder and record
// your music and the river at the same time. More devices come from the drawer on the right.
import { S, on, h, load, store, clamp } from '../core/state.js';
import { key, knob, keyboard, say, pick, pickFile } from '../core/ui.js';
import { DotScreen } from '../core/dots.js';
import { E, ensure, plateIR, level } from '../audio/engine.js';
import { deg2midi, scaleKeys, moodNames } from '../audio/scales.js';
import { Poly, note } from '../audio/synth.js';
import { getPatch, allPatches } from '../patches.js';
import { listSounds, getBuffer, addSound, kvGet, kvSet } from '../store.js';
import { setBgDots } from '../core/bgdots.js';

// ---------- scenes (environment backgrounds + their sound) ----------
// img: put a 16:9 picture in assets/field/ and set its path here (e.g. 'assets/field/river.jpg'); until then a gradient is used,
// and anyone can pick their own picture with "Use my picture" (kept on their computer).
export const SCENES = {
  river: { n: 'River', img: 'assets/field/river.jpg', video: 'assets/field/river.mp4', plate: [.155, .17, .845, .82], tint: ['#24312b', '#5b6b52', '#a8773a'], sound: 'river' },
  rain: { n: 'Rain', img: null, tint: ['#1c2229', '#3b4a57', '#6f7f8c'], sound: 'rain' },
  forest: { n: 'Forest', img: null, tint: ['#17241a', '#35513a', '#8a9a55'], sound: 'forest' },
  night: { n: 'Night', img: null, tint: ['#07080d', '#141a2b', '#3a3f63'], sound: 'night' },
};
const CABLES = ['#f0b3df', '#f2c230', '#f4f4f2', '#e0222a', '#7fb8ff', '#9be08f'];
const TYPES = {
  kemari: { n: 'Kemari', sub: 'horizontal synth', ins: [], outs: ['out'], one: true, desc: 'The synth with an in-scale keyboard.' },
  recorder: { n: 'Field recorder', sub: 'mics + line in', ins: ['line'], outs: ['phones'], one: true, desc: 'Hears the place, records it with your music.' },
  garden: { n: 'Garden', sub: 'generative synth', ins: [], outs: ['out'], desc: 'Plays soft notes of the mood by itself.' },
  place: { n: 'Place', sub: 'extra field sound', ins: [], outs: ['out'], desc: 'Another environment: rain, forest, wind, night, your sounds.' },
  sample: { n: 'Sample', sub: 'loop a sound', ins: [], outs: ['out'], desc: 'Loops a sound from your Library.' },
  echo: { n: 'Echo', sub: 'dark delay', ins: ['in'], outs: ['out'], desc: 'Repeats that get darker.' },
  filter: { n: 'Filter', sub: 'low-pass + sway', ins: ['in'], outs: ['out'], desc: 'Makes things softer or brighter.' },
  tape: { n: 'Tape', sub: 'wobble + drive', ins: ['in'], outs: ['out'], desc: 'Old-tape warmth.' },
  space: { n: 'Space', sub: 'plate reverb', ins: ['in'], outs: ['out'], desc: 'A big soft room.' },
  mixer: { n: 'Mixer', sub: '4 channels', ins: ['in1', 'in2', 'in3', 'in4'], outs: ['out'], desc: 'Mix up to four devices.' },
  speaker: { n: 'Speaker', sub: 'to your ears', ins: ['in'], outs: [], desc: 'Hear anything plugged in.' },
};
const PLACES = { rain: 'Rain', river: 'River', forest: 'Forest', wind: 'Wind', night: 'Night', mine: 'My sound' };

function defaults() {
  return {
    scene: 'river',
    mods: [
      { id: 'k', t: 'kemari', x: .17, y: .49, p: { vol: .8, tone: .6, echo: .35, auto: 0, patch: 'koto' } },
      { id: 'r', t: 'recorder', x: .555, y: .17, p: { mic: .8, line: .8, mon: .8 } },
    ],
    cables: [['k', 'out', 'r', 'line', 0]],
  };
}
const F = (() => { const v = load('field3', null); return v && v.mods ? v : defaults(); })();
const saveF = () => store('field3', { scene: F.scene, mods: F.mods.map(m => ({ id: m.id, t: m.t, x: m.x, y: m.y, p: m.p })), cables: F.cables });
const A = { built: false, nodes: {}, files: {}, amb: null, recorder: null };
let ui = {};
export const field = { keyboard: null };

// ---------- audio helpers ----------
async function fileBuf(name) { if (!A.files[name]) A.files[name] = fetch(`instruments/temari/${name}.mp3`).then(r => r.arrayBuffer()).then(b => E.ctx.decodeAudioData(b)).catch(() => null); return A.files[name]; }
function noiseBuf(ctx) { const b = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } return b; }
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
async function playPlace(ctx, dest, pl, libId) {
  const srcs = [], timers = [];
  const loopFile = async (f, gain = 1) => { const b = await fileBuf(f); if (!b) return; const s = ctx.createBufferSource(), gg = ctx.createGain(); s.buffer = b; s.loop = true; gg.gain.value = gain; s.connect(gg); gg.connect(dest); s.start(0, Math.random() * b.duration); srcs.push(s); };
  const wind = (q = .8, f = 500, gain = .35) => { const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = ctx.createGain(), gg = ctx.createGain(); s.buffer = noiseBuf(ctx); s.loop = true; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; lfo.frequency.value = .06; lg.gain.value = f * .6; gg.gain.value = gain; lfo.connect(lg); lg.connect(bp.frequency); s.connect(bp); bp.connect(gg); gg.connect(dest); s.start(); lfo.start(); srcs.push(s, lfo); };
  if (pl === 'river') await loopFile('river'); else if (pl === 'rain') await loopFile('rain');
  else if (pl === 'forest') { await loopFile('nature', .8); timers.push(setInterval(() => Math.random() < .35 && bird(ctx, dest), 700)); }
  else if (pl === 'wind') wind(.7, 450, .5);
  else if (pl === 'night') { wind(.5, 300, .15); timers.push(setInterval(() => cricket(ctx, dest), 900)); }
  else if (pl === 'mine' && libId != null) { const b = await getBuffer(libId); if (b) { const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(dest); s.start(); srcs.push(s); } }
  return () => { timers.forEach(clearInterval); srcs.forEach(s => { try { s.stop(); } catch (e) {} }); };
}

// ---------- device audio ----------
function build(m) {
  const ctx = E.ctx, g = (v = 1) => { const x = ctx.createGain(); x.gain.value = v; return x; }, n = { in: {}, out: null, stop: [] };
  if (m.t === 'kemari') {
    const pre = g(), lp = ctx.createBiquadFilter(), out = g(), d = ctx.createDelay(2), fb = g(.4), dl = ctx.createBiquadFilter(), send = g();
    lp.type = 'lowpass'; dl.type = 'lowpass'; dl.frequency.value = 1800; d.delayTime.value = Math.min(1.9, 60 / S.bpm * .75);
    pre.connect(lp); lp.connect(out); lp.connect(send); send.connect(d); d.connect(dl); dl.connect(fb); fb.connect(d); dl.connect(out);
    n.out = out; n.meter = ctx.createAnalyser(); n.meter.fftSize = 512; out.connect(n.meter);
    n.poly = new Poly(() => ensure(), () => pre, () => getPatch(m.p.patch));
    n.set = () => { out.gain.value = m.p.vol ?? .8; lp.frequency.value = 300 * Math.pow(60, m.p.tone ?? .6); send.gain.value = (m.p.echo ?? .35) * .8; };
    let step = 3;
    const iv = setInterval(() => { if (!m.p.auto || S.tab !== 'field') return; if (Math.random() < .15 + m.p.auto * .7) { step = clamp(step + [-2, -1, 1, 1, 2][Math.floor(Math.random() * 5)], 0, 12); const mid = deg2midi(S.mood, step); note(ctx, pre, getPatch(m.p.patch), mid, ctx.currentTime + .03, 1.4, .3 + Math.random() * .35); flashKey(mid); } }, 420);
    n.stop.push(() => clearInterval(iv));
  } else if (m.t === 'recorder') {
    // the recorder hears the place through its mics, plus whatever is plugged into LINE; you listen through its phones out
    const mic = g(), line = g(), sum = g(), mon = g(); mic.connect(sum); line.connect(sum); sum.connect(mon); mon.connect(E.ch.field.input);
    n.in.line = line; n.mic = mic; n.out = mon; n.dest = ctx.createMediaStreamDestination(); sum.connect(n.dest);
    n.mMic = ctx.createAnalyser(); n.mLine = ctx.createAnalyser(); n.mMic.fftSize = n.mLine.fftSize = 512; mic.connect(n.mMic); line.connect(n.mLine);
    n.set = () => { mic.gain.value = m.p.mic ?? .8; line.gain.value = (m.p.line ?? .8) * 1.2; mon.gain.value = m.p.mon ?? .8; };
    A.recorder = n; setTimeout(() => setScene(F.scene, true), 0);
  } else if (m.t === 'garden') {
    n.out = g(); let step = 0;
    const iv = setInterval(() => { if (m.p.on === false || S.tab !== 'field') return; if (Math.random() < .25 + (m.p.rate ?? .45) * .6) { step = clamp(step + [-2, -1, 1, 1, 2, 3][Math.floor(Math.random() * 6)], -3, 10); note(ctx, n.out, getPatch(m.p.patch || 'bells'), deg2midi(S.mood, step), ctx.currentTime + .05, 1.2, .35 + Math.random() * .35); } }, 600);
    n.stop.push(() => clearInterval(iv));
  } else if (m.t === 'place') {
    n.out = g(m.p.lvl ?? .6);
    n.play = async () => { if (n.end) n.end(); n.end = null; if (m.p.on === false) return; n.end = await playPlace(ctx, n.out, m.p.place || 'rain', m.p.id); };
    n.stop.push(() => n.end && n.end()); n.play();
  } else if (m.t === 'sample') {
    n.out = g(m.p.lvl ?? .5);
    n.play = async () => { if (n.src) { try { n.src.stop(); } catch (e) {} n.src = null; } if (!m.p.on || m.p.id == null) return; const b = await getBuffer(m.p.id); if (!b) return; const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = m.p.rate || 1; s.connect(n.out); s.start(); n.src = s; };
    n.stop.push(() => { try { n.src && n.src.stop(); } catch (e) {} }); n.play();
  } else if (m.t === 'echo') {
    const i = g(), d = ctx.createDelay(3), fb = g(), lp = ctx.createBiquadFilter(), o = g(); lp.type = 'lowpass';
    i.connect(o); i.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(o);
    n.in.in = i; n.out = o; n.set = () => { d.delayTime.value = .08 + (m.p.time ?? .45) * 1.2; fb.gain.value = (m.p.fb ?? .5) * .85; lp.frequency.value = 500 + (m.p.tone ?? .4) * 5000; };
  } else if (m.t === 'filter') {
    const i = g(), f = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = g(); f.type = 'lowpass'; lfo.frequency.value = .15; lfo.connect(lg); lg.connect(f.detune); lfo.start();
    i.connect(f); n.in.in = i; n.out = f; n.stop.push(() => lfo.stop()); n.set = () => { f.frequency.value = 80 * Math.pow(200, m.p.cut ?? .55); f.Q.value = .5 + (m.p.res ?? .3) * 14; lg.gain.value = (m.p.lfo ?? .2) * 2400; };
  } else if (m.t === 'tape') {
    const i = g(), wow = ctx.createDelay(.1), sh = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), lg = g(), o = g();
    wow.delayTime.value = .015; lfo.frequency.value = .6; lfo.connect(lg); lg.connect(wow.delayTime); lfo.start(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    i.connect(wow); wow.connect(sh); sh.connect(lp); lp.connect(o); n.in.in = i; n.out = o; n.stop.push(() => lfo.stop());
    n.set = () => { lg.gain.value = (m.p.wob ?? .4) * .004; const k = 1 + (m.p.drive ?? .3) * 8, c = new Float32Array(1024); for (let x = 0; x < 1024; x++) { const v = x / 511.5 - 1; c[x] = Math.tanh(k * v) / Math.tanh(k); } sh.curve = c; o.gain.value = 1 / (1 + (m.p.drive ?? .3) * .8); };
  } else if (m.t === 'space') {
    const i = g(), cv = ctx.createConvolver(), wet = g(), dry = g(), o = g(); cv.buffer = plateIR(ctx, 4.5); i.connect(dry); i.connect(cv); cv.connect(wet); dry.connect(o); wet.connect(o);
    n.in.in = i; n.out = o; n.set = () => { wet.gain.value = m.p.size ?? .55; dry.gain.value = 1 - (m.p.size ?? .55) * .5; };
  } else if (m.t === 'mixer') {
    const o = g(); n.out = o; n.ch = [1, 2, 3, 4].map(k => { const c = g(); c.connect(o); n.in['in' + k] = c; return c; }); n.set = () => n.ch.forEach((c, k) => c.gain.value = m.p['l' + (k + 1)] ?? .7);
  } else if (m.t === 'speaker') {
    const i = g(); i.connect(E.ch.field.input); n.in.in = i; n.set = () => i.gain.value = (m.p.lvl ?? .8) * 1.2;
  }
  if (n.set) n.set();
  return n;
}
function ensureField() {
  if (A.built) return; ensure(); A.built = true;
  F.mods.forEach(m => A.nodes[m.id] = build(m));
  F.cables.forEach(connect);
}
function connect(c) { const a = A.nodes[c[0]], b = A.nodes[c[2]]; if (a && b && a.out && b.in[c[3]]) try { a.out.connect(b.in[c[3]]); } catch (e) {} }
function disconnect(c) { const a = A.nodes[c[0]], b = A.nodes[c[2]]; if (a && b && a.out && b.in[c[3]]) try { a.out.disconnect(b.in[c[3]]); } catch (e) {} }

// ---------- scene ----------
async function setScene(id, audioOnly = false) {
  if (!SCENES[id]) id = 'river'; F.scene = id; saveF();
  if (!audioOnly) showBg(id);
  if (ui.sceneKeys) ui.sceneKeys.querySelectorAll('.k').forEach(b => b.setOn(b.dataset.s === id));
  if (A.recorder && E.ctx) { if (A.amb) A.amb(); A.amb = null; const stop = await playPlace(E.ctx, A.recorder.mic, SCENES[id].sound); if (F.scene !== id || !A.recorder) stop(); else A.amb = stop; }
}
async function showBg(id) {
  const sc = SCENES[id], [a, b, c] = sc.tint;
  ui.bg.classList.remove('photo'); ui.stageBg.style.backgroundImage = 'none';
  ui.bg.style.backgroundImage = `radial-gradient(120% 90% at 30% 20%, ${c}55, transparent 60%), radial-gradient(90% 80% at 80% 90%, ${b}, transparent 70%), linear-gradient(160deg, ${b}, ${a})`;
  let url = null;
  try { const own = await kvGet('fieldbg:' + id); if (own) url = URL.createObjectURL(own); } catch (e) {}
  if (!url && sc.img) { const ok = await new Promise(r => { const im = new Image(); im.onload = () => r(true); im.onerror = () => r(false); im.src = sc.img; }); if (ok) url = sc.img; }
  if (F.scene !== id) return;
  // the photo sits exactly inside the 16:9 stage (so devices rest on its glass plate); around it, the same photo blurred
  if (url) { ui.bg.style.backgroundImage = `url("${url}")`; ui.bg.classList.add('photo'); ui.stageBg.style.backgroundImage = `url("${url}")`; }
  // a moving scene: the looping video plays on the stage (the still frame stays as poster and blurred surround)
  const own = url && url.startsWith('blob:');
  ui.stageBg.querySelector('video')?.remove(); ui.stage.classList.remove('moving');
  if (sc.video && !own) {
    const v = h('video', { src: sc.video, poster: sc.img || '', muted: true, loop: true, autoplay: true, playsinline: true, preload: 'auto', 'aria-hidden': 'true' });
    v.muted = true; ui.stageBg.prepend(v); ui.stage.classList.add('moving'); v.play().catch(() => {});
  }
}

// ---------- coiled cables ----------
function jackPos(mid, port) { const el = ui.stage.querySelector(`.jack[data-m="${mid}"][data-p="${port}"]`); if (!el) return null; const r = el.getBoundingClientRect(), w = ui.stage.getBoundingClientRect(); return [r.left + r.width / 2 - w.left, r.top + r.height / 2 - w.top]; }
function bez(a, b) { const sag = 40 + Math.hypot(b[0] - a[0], b[1] - a[1]) * .3; return [a, [a[0], a[1] + sag], [b[0], b[1] + sag], b]; }
function bp([p0, p1, p2, p3], t) { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]; }
// a helix seen from above: small loops along the cable, straight near the plugs
function coilPath(a, b, fs = 1) {
  const B = bez(a, b); let L = 0, prev = a; for (let i = 1; i <= 60; i++) { const p = bp(B, i / 60); L += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
  const R = 6 * fs, pitch = 4.6 * fs, loops = Math.max(4, Math.floor(L / pitch)), N = loops * 10, pts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = bp(B, t), q = bp(B, Math.min(1, t + .002)), tx = q[0] - p[0], ty = q[1] - p[1], tl = Math.hypot(tx, ty) || 1, nx = -ty / tl, ny = tx / tl;
    const ends = Math.min(1, Math.min(t, 1 - t) / .06), ph = t * loops * Math.PI * 2, r = R * ends;
    pts.push([p[0] + nx * Math.sin(ph) * r + tx / tl * Math.cos(ph) * r * .55, p[1] + ny * Math.sin(ph) * r + ty / tl * Math.cos(ph) * r * .55]);
  }
  return 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L');
}
const NS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
function drawCables() {
  const svg = ui.svg; if (!svg) return; svg.innerHTML = ''; const fs = ui.fs || 1;
  F.cables.forEach((c, i) => {
    const a = jackPos(c[0], c[1]), b = jackPos(c[2], c[3]); if (!a || !b) return; const col = CABLES[c[4] % CABLES.length], d = coilPath(a, b, fs), B = bez(a, b);
    const grp = sv('g', {});
    grp.append(sv('path', { d, class: 'coilShadow', 'stroke-width': 5 * fs }), sv('path', { d, class: 'coil', stroke: col, 'stroke-width': 3.4 * fs }), sv('path', { d, class: 'coilShine', 'stroke-width': 1.1 * fs }));
    const hit = sv('path', { d: `M${a} C${B[1]} ${B[2]} ${b}`, class: 'coilHit', 'stroke-width': 22 * fs }), tt = sv('title', {}); tt.textContent = 'Click to unplug'; hit.append(tt);
    hit.addEventListener('click', () => { disconnect(c); F.cables.splice(i, 1); saveF(); drawCables(); say('Unplugged.', 1000); });
    grp.append(hit);
    [a, b].forEach(([x, y]) => grp.append(sv('rect', { x: x - 6 * fs, y: y - 9 * fs, width: 12 * fs, height: 18 * fs, rx: 3 * fs, class: 'plugBody' }), sv('rect', { x: x - 6 * fs, y: y + 2 * fs, width: 12 * fs, height: 5 * fs, rx: 1.5 * fs, fill: col, class: 'plugBand' })));
    svg.append(grp);
  });
  if (ui.temp) svg.append(ui.temp);
}

// ---------- device UI ----------
function flashKey(midi) { if (field.keyboard) { field.keyboard.flash(midi, true); setTimeout(() => field.keyboard.flash(midi, false), 180); } }
function param(m, k, label, o = {}) { return knob({ label, size: 'sm', value: m.p[k] ?? o.def ?? .5, ...o, onInput: v => { m.p[k] = v; saveF(); const n = A.nodes[m.id]; if (n) { if (n.set) n.set(); if (n.out && k === 'lvl') n.out.gain.value = v; if (k === 'rate' && n.src && n.src.playbackRate) n.src.playbackRate.value = v; } } }); }
const jack = (m, p, kind, label) => h('div', { class: 'jk' }, h('div', { class: 'jack', 'data-m': m.id, 'data-p': p, 'data-k': kind, title: kind === 'in' ? 'input: drop a cable here' : 'output: drag a cable from here' }), label || p);

function kemariEl(m) {
  const cv = h('canvas', { class: 'dots kDots' });
  const kb = keyboard({ octaves: 2, scaleFn: scaleKeys(S.mood, -7), onNote: (mid, on, vel) => { ensureField(); const n = A.nodes[m.id]; on ? n.poly.on(mid, vel) : n.poly.off(mid); } });
  kb.classList.add('kKb'); field.keyboard = kb;
  on('mood', v => kb.rebuild({ scaleFn: scaleKeys(v, -7) }));
  const snd = key(allPatches()[m.p.patch] || 'Sound', { cls: 'sm', title: 'Change the sound', onClick: (e, b) => { const ks = Object.keys(allPatches()); m.p.patch = ks[(ks.indexOf(m.p.patch) + 1) % ks.length]; b.textContent = allPatches()[m.p.patch]; saveF(); pick(allPatches()[m.p.patch]); } });
  const el = h('div', { class: 'mod hw kemariHw' },
    h('div', { class: 'kTop' }, h('span', { class: 'kBrand' }, 'kemari'), h('span', { class: 'kSub' }, 'field synth'), h('span', { class: 'sp' }), jack(m, 'out', 'out', 'out')),
    h('div', { class: 'kMid' },
      h('div', { class: 'kKnobs' }, param(m, 'vol', 'Volume', { color: 'r', def: .8 }), param(m, 'tone', 'Tone', { def: .6 })),
      cv,
      h('div', { class: 'kKnobs' }, param(m, 'echo', 'Echo', { def: .35 }), param(m, 'auto', 'Auto', { def: 0, color: 'b' }), h('div', { class: 'col', style: { gap: '6px', width: '86px' } }, snd))),
    kb);
  ui.kDot = new DotScreen(cv, { cols: 40 }); ui.kMod = m;
  return el;
}
function recorderEl(m) {
  const cv = h('canvas', { class: 'dots rDots' }), rec = key('Rec', { cls: 'or nol c', onClick: (e, b) => recToggle(b) });
  return h('div', { class: 'mod hw recHw' },
    h('div', { class: 'rTop' }, h('div', { class: 'mics' }, h('i'), h('i')), h('span', { class: 'rBrand' }, 'field recorder')),
    h('div', { class: 'rBody' }, jack(m, 'line', 'in', 'line in'), cv, jack(m, 'phones', 'out', 'phones')),
    h('div', { class: 'rCtl' }, param(m, 'mic', 'Mics', { def: .8 }), param(m, 'line', 'Line', { def: .8 }), param(m, 'mon', 'Phones', { color: 'b', def: .8 }), rec));
}
function genericEl(m) {
  const T = TYPES[m.t], body = h('div', { class: 'row', style: { gap: '6px', flexWrap: 'nowrap' } });
  const tog = (label = 'On') => key(label, { cls: 'sm', on: m.p.on !== false, onClick: (e, b) => { ensureField(); m.p.on = m.p.on === false; b.setOn(m.p.on); saveF(); const n = A.nodes[m.id]; n && n.play && n.play(); } });
  if (m.t === 'garden') body.append(param(m, 'rate', 'Notes', { def: .45 }), h('div', { class: 'col', style: { gap: '4px' } }, tog('Play'), key(allPatches()[m.p.patch || 'bells'] || 'Sound', { cls: 'sm', onClick: (e, b) => { const ks = Object.keys(allPatches()); m.p.patch = ks[(ks.indexOf(m.p.patch || 'bells') + 1) % ks.length]; b.textContent = allPatches()[m.p.patch]; saveF(); } })));
  if (m.t === 'place') body.append(param(m, 'lvl', 'Level', { def: .6 }), h('div', { class: 'col', style: { gap: '4px' } }, tog(), key(PLACES[m.p.place || 'rain'], { cls: 'sm', onClick: async (e, b) => { ensureField(); const ks = Object.keys(PLACES); m.p.place = ks[(ks.indexOf(m.p.place || 'rain') + 1) % ks.length]; if (m.p.place === 'mine') { const l = await listSounds(); if (!l.length) { m.p.place = 'rain'; say('Your Library is empty, so "My sound" is skipped.'); } else { m.p.id = l[0].id; say(`Place: "${l[0].name}".`); } } b.textContent = PLACES[m.p.place]; saveF(); A.nodes[m.id].play(); } })));
  if (m.t === 'sample') body.append(param(m, 'lvl', 'Level'), param(m, 'rate', 'Rate', { min: .25, max: 2, def: 1 }), h('div', { class: 'col', style: { gap: '4px' } }, tog(), key('Pick', { cls: 'sm', onClick: async () => { const l = await listSounds(); if (!l.length) return say('Your Library is empty.'); const i = l.findIndex(x => x.id === m.p.id); const r = l[(i + 1) % l.length]; m.p.id = r.id; m.p.on = true; saveF(); ensureField(); A.nodes[m.id].play(); say(`Sample: "${r.name}".`); } })));
  if (m.t === 'echo') body.append(param(m, 'time', 'Time', { def: .45 }), param(m, 'fb', 'Repeat'), param(m, 'tone', 'Tone', { def: .4 }));
  if (m.t === 'filter') body.append(param(m, 'cut', 'Cutoff', { def: .55 }), param(m, 'res', 'Reso', { def: .3 }), param(m, 'lfo', 'Sway', { def: .2 }));
  if (m.t === 'tape') body.append(param(m, 'wob', 'Wobble', { def: .4 }), param(m, 'drive', 'Drive', { def: .3, color: 'r' }));
  if (m.t === 'space') body.append(param(m, 'size', 'Size', { def: .55, color: 'b' }));
  if (m.t === 'mixer') body.append(...[1, 2, 3, 4].map(k => param(m, 'l' + k, String(k), { def: .7 })));
  if (m.t === 'speaker') body.append(param(m, 'lvl', 'Level', { def: .8, color: 'r' }), h('div', { class: 'grille', style: { width: '64px', height: '38px' } }));
  return h('div', { class: 'mod hw' }, h('h4', {}, h('span', {}, T.n), h('small', {}, T.sub)), body,
    h('div', { class: 'jacks' }, h('div', { class: 'row', style: { gap: '8px' } }, T.ins.map(p => jack(m, p, 'in'))), h('div', { class: 'row', style: { gap: '8px' } }, T.outs.map(p => jack(m, p, 'out')))));
}
function modEl(m) {
  const el = m.t === 'kemari' ? kemariEl(m) : m.t === 'recorder' ? recorderEl(m) : genericEl(m);
  el.dataset.id = m.id; el.style.left = m.x * 100 + '%'; el.style.top = m.y * 100 + '%';
  el.append(key('×', { cls: 'sm nol modX', title: 'Remove from the desk', onClick: () => removeMod(m.id) }));
  // drag a device by any empty part of its body
  el.addEventListener('pointerdown', e => {
    if (e.target.closest('.jack,.knob,.k,.kb,canvas,button')) return;
    const w = ui.stage.getBoundingClientRect(), r = el.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top; el.setPointerCapture(e.pointerId); el.classList.add('lift');
    const mv = ev => { m.x = clamp((ev.clientX - dx - w.left) / w.width, -.05, .95); m.y = clamp((ev.clientY - dy - w.top) / w.height, -.05, .92); el.style.left = m.x * 100 + '%'; el.style.top = m.y * 100 + '%'; drawCables(); };
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.classList.remove('lift'); saveF(); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up);
  });
  return el;
}
function addMod(t) {
  if (TYPES[t].one && F.mods.some(m => m.t === t)) { say(`There is already a ${TYPES[t].n} on the desk.`); return; }
  const id = t[0] + Math.random().toString(36).slice(2, 6), m = { id, t, x: .4 + Math.random() * .25, y: .15 + Math.random() * .35, p: t === 'place' ? { place: 'rain', lvl: .6, on: true } : t === 'garden' ? { on: true, rate: .45, patch: 'bells' } : t === 'kemari' ? { patch: 'koto' } : {} };
  F.mods.push(m); saveF(); ui.stage.insertBefore(modEl(m), ui.svg);
  if (A.built) A.nodes[id] = build(m);
  pick(TYPES[t].n); say(`${TYPES[t].n} added. Drag from a jack to plug a cable.`, 2500); requestAnimationFrame(drawCables);
}
function removeMod(id) {
  const mm = F.mods.find(m => m.id === id), n = A.nodes[id];
  F.cables.filter(c => c[0] === id || c[2] === id).forEach(disconnect);
  if (n) { (n.stop || []).forEach(f => f()); try { n.out && n.out.disconnect(); } catch (e) {} delete A.nodes[id]; }
  if (mm && mm.t === 'recorder') { if (A.amb) A.amb(); A.amb = null; A.recorder = null; }
  F.cables = F.cables.filter(c => c[0] !== id && c[2] !== id); F.mods = F.mods.filter(m => m.id !== id); saveF();
  ui.stage.querySelector(`.mod[data-id="${id}"]`)?.remove(); drawCables();
}
function cableDrag(e) {
  const j = e.target.closest('.jack'); if (!j) return; e.preventDefault(); e.stopPropagation(); ensureField();
  const start = { m: j.dataset.m, p: j.dataset.p, k: j.dataset.k }, a = jackPos(start.m, start.p), col = CABLES[F.cables.length % CABLES.length], w = ui.stage.getBoundingClientRect();
  ui.temp = sv('path', { class: 'coil', stroke: col, 'stroke-width': 3.4 * (ui.fs || 1) });
  const mv = ev => { ui.temp.setAttribute('d', coilPath(a, [ev.clientX - w.left, ev.clientY - w.top], ui.fs || 1)); if (!ui.svg.contains(ui.temp)) ui.svg.append(ui.temp); };
  const up = ev => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up); ui.temp.remove(); ui.temp = null;
    const t = document.elementsFromPoint(ev.clientX, ev.clientY).find(x => x.classList && x.classList.contains('jack'));
    if (!t || t === j) { drawCables(); return; }
    const end = { m: t.dataset.m, p: t.dataset.p, k: t.dataset.k };
    if (end.k === start.k || end.m === start.m) { say('Plug an output into an input of another device.'); drawCables(); return; }
    const [o, i] = start.k === 'out' ? [start, end] : [end, start];
    if (F.cables.some(c => c[0] === o.m && c[1] === o.p && c[2] === i.m && c[3] === i.p)) { drawCables(); return; }
    const c = [o.m, o.p, i.m, i.p, F.cables.length % CABLES.length]; F.cables.push(c); connect(c); saveF(); drawCables();
    pick(TYPES[F.mods.find(x => x.id === o.m).t].n + ' > ' + TYPES[F.mods.find(x => x.id === i.m).t].n);
  };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
}

// ---------- field recorder ----------
const R = { mr: null, t0: 0 };
function recToggle(btn) {
  ensureField(); const n = A.recorder; if (!n) return;
  if (R.mr) { R.mr.stop(); return; }
  const chunks = [], mr = new MediaRecorder(n.dest.stream); R.mr = mr; R.t0 = performance.now(); btn.classList.add('live'); btn.textContent = 'Stop';
  mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  mr.onstop = async () => {
    R.mr = null; btn.classList.remove('live'); btn.textContent = 'Rec';
    const b = await E.ctx.decodeAudioData(await new Blob(chunks, { type: mr.mimeType }).arrayBuffer());
    const nm = `Field · ${SCENES[F.scene].n} · ${new Date().toLocaleTimeString().slice(0, 5)}`;
    await addSound({ name: nm, kind: 'field', duration: b.duration }, b); say(`Saved "${nm}" (${b.duration.toFixed(1)} s) in your Library.`, 4000);
  };
  mr.start(250); say(`Recording the ${SCENES[F.scene].n.toLowerCase()} and everything plugged into LINE IN. Play something on Kemari!`, 3500);
}

// ---------- screens ----------
function draw(now) {
  const lv = an => an ? Math.min(1, level(an) * 1.6) : 0;
  const rd = ui.stage.querySelector('.rDots');
  if (rd) {
    if (!rd._ds) rd._ds = new DotScreen(rd, { cols: 44 });
    const d = rd._ds, n = A.recorder; d.clear();
    const s = R.mr ? (now - R.t0) / 1000 : 0, tm = Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
    d.text(R.mr ? 'REC' : 'STBY', 1, 1, 1, R.mr ? 1 : 0); d.text(tm, d.cols - 1 - 4 * tm.length, 1, .8);
    d.text(SCENES[F.scene].n, 1, 8, .5);
    [['M', n && n.mMic], ['L', n && n.mLine]].forEach(([l, an], k) => { const y = 15 + k * 6, v = lv(an), W = d.cols - 6; d.text(l, 1, y - 2, .5); for (let x = 0; x < W; x++) for (let yy = 0; yy < 2; yy++) d.set(5 + x, y + yy - 1, x / W < v ? 1 : .1, x > W * .82 && x / W < v ? 1 : 0); });
    d.render();
  }
  if (ui.kDot && ui.kMod && ui.stage.contains(ui.kDot.cv)) {
    const d = ui.kDot, n = A.nodes[ui.kMod.id]; d.clear();
    d.text(allPatches()[ui.kMod.p.patch] || '', 1, 1, .9); d.text(moodNames[S.mood] || '', 1, 7, .45);
    const v = n ? lv(n.meter) : 0; for (let x = 0; x < d.cols - 2; x++) { const hgt = Math.round(v * 4 * (.5 + .5 * Math.sin(x * .7 + now / 200))); for (let y = 0; y <= hgt; y++) d.set(1 + x, d.rows - 2 - y, .3 + .7 * (y / 4)); }
    d.render();
  }
}

// ---------- layout: a 16:9 stage that fills the view; devices scale with it ----------
function fit() {
  const v = ui.view.getBoundingClientRect(); if (!v.width) return;
  const padL = 96, padR = ui.panelOpen ? 310 : 30, padT = 64, padB = 16;
  const aw = v.width - padL - padR, ah = v.height - padT - padB; let w = aw, hh = aw * 9 / 16; if (hh > ah) { hh = ah; w = ah * 16 / 9; }
  Object.assign(ui.stage.style, { width: w + 'px', height: hh + 'px', left: padL + (aw - w) / 2 + 'px', top: padT + (ah - hh) / 2 + 'px' });
  ui.fs = w / 1550; ui.stage.style.setProperty('--fs', ui.fs);
  requestAnimationFrame(drawCables);
}

function panel() {
  ui.sceneKeys = h('div', { class: 'keys sceneKeys' }, Object.entries(SCENES).map(([k, s]) => { const b = key(s.n, { on: F.scene === k, onClick: () => { ensureField(); setScene(k); pick(s.n); } }); b.dataset.s = k; return b; }));
  const own = key('Use my picture', { cls: 'sm nol', title: 'Pick a 16:9 image for this place, for example the one you make with Nano Banana', onClick: async () => { const f = await pickFile('image/*'); if (!f) return; await kvSet('fieldbg:' + F.scene, f); showBg(F.scene); say('Background saved on this computer for ' + SCENES[F.scene].n + '.'); } });
  const dots = key('Dots', { cls: 'sm', on: !!S.bgDots, title: 'Swap the place picture for dots that dance with your music', onClick: (e, b) => setBgDots(!S.bgDots) });
  on('bgdots', v => dots.setOn(v));
  const clr = key('Default', { cls: 'sm nol', title: 'Back to the built-in background', onClick: async () => { await kvSet('fieldbg:' + F.scene, null); showBg(F.scene); } });
  const adds = h('div', { class: 'addList' }, Object.entries(TYPES).map(([t, T]) => h('button', { class: 'addItem', onclick: () => addMod(t) }, h('b', {}, '+ ' + T.n), h('span', {}, T.desc || T.sub))));
  const toggle = h('button', { class: 'panelTab glass', 'aria-label': 'Show or hide the devices drawer' }, 'Devices');
  const p = h('aside', { class: 'fdPanel glass' }, h('p', { class: 'sec' }, 'Place'), ui.sceneKeys, h('div', { class: 'row mt' }, own, clr, dots),
    h('p', { class: 'sec mt' }, 'Add a device'), adds,
    h('div', { class: 'row mt' },
      key('Start', { cls: 'dk sm nol', title: 'Wake up the place (sound on)', onClick: () => { ensureField(); setScene(F.scene); say('The place is alive. Play Kemari, press Rec on the recorder.', 3500); } }),
      key('Reset desk', { cls: 'sm nol', onClick: () => { if (!confirm('Put the desk back to Kemari + field recorder?')) return; [...F.mods].forEach(m => removeMod(m.id)); const d = defaults(); F.mods = d.mods; F.cables = d.cables; F.mods.forEach(m => { ui.stage.insertBefore(modEl(m), ui.svg); if (A.built) A.nodes[m.id] = build(m); }); F.cables.forEach(connect); saveF(); requestAnimationFrame(drawCables); } })),
    h('p', { class: 'muted mt' }, 'Drag from a jack to another to plug a coiled cable. Click a cable to unplug. Drag devices by their body. × removes them.'));
  toggle.onclick = () => { ui.panelOpen = !ui.panelOpen; ui.view.classList.toggle('panelOpen', ui.panelOpen); fit(); };
  return [p, toggle];
}

export function initField(view) {
  ui.view = view; view.classList.add('fieldView', 'panelOpen'); ui.panelOpen = true;
  ui.bg = h('div', { class: 'fdBg' });
  ui.svg = document.createElementNS(NS, 'svg'); ui.svg.classList.add('fdCables');
  ui.stageBg = h('div', { class: 'fdStageBg' }, h('div', { class: 'fdWater' }));
  ui.stage = h('div', { class: 'fdStage' }, ui.stageBg);
  F.mods.forEach(m => ui.stage.append(modEl(m)));
  ui.stage.append(ui.svg);
  ui.stage.addEventListener('pointerdown', e => { if (e.target.classList.contains('jack')) cableDrag(e); }, true);
  const [p, tg] = panel();
  view.append(ui.bg, h('div', { class: 'fdVignette' }), ui.stage, p, tg);
  showBg(F.scene);
  new ResizeObserver(fit).observe(view);
  on('tab', t => {
    if (t === 'field') { requestAnimationFrame(fit); if (A.built && !A.amb && A.recorder) setScene(F.scene, true); }
    if (E.ctx && E.ch.field) E.ch.field.input.gain.setTargetAtTime(t === 'field' ? 1 : 0, E.ctx.currentTime, .4); // the place goes quiet when you leave it
  });
  view.addEventListener('pointerdown', () => { if (!A.built) { ensureField(); say('Listen: the river. Play Kemari, then press Rec on the field recorder.', 3500); } }, { once: true });
  const loop = now => { if (S.tab === 'field') draw(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
export const fieldAPI = {
  connect: (fromId, fromPort, toId, toPort) => { ensureField(); if (!A.nodes[fromId] || !A.nodes[toId]) return false; const c = [fromId, fromPort || 'out', toId, toPort || 'in', F.cables.length % CABLES.length]; F.cables.push(c); connect(c); saveF(); drawCables(); return true; },
  add: t => TYPES[t] ? (addMod(t), true) : false,
  scene: s => { ensureField(); setScene(s); return F.scene; },
  modules: () => F.mods.map(m => ({ id: m.id, type: m.t, inputs: TYPES[m.t].ins, outputs: TYPES[m.t].outs })),
  cables: () => F.cables.map(c => ({ from: c[0] + '.' + c[1], to: c[2] + '.' + c[3] })),
};
