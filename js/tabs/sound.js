// SOUND DESIGN: full voice editor (oscillators, unison, filter + envelopes + LFO, 4-op / 6-op FM, sampler).
// Patches are recipes (JSON) you can save, export and later load as "engines".
import { S, on, emit, h } from '../core/state.js';
import { device, key, knob, choice, keyboard, say, pick, download, pickFile } from '../core/ui.js';
import { DotScreen } from '../core/dots.js';
import { WAVES, ALG4, ALG6, newPatch, wavetableFrom } from '../audio/synth.js';
import { getPatch, allPatches, isUser, savePatch, deletePatch, newId, setCurrent, current } from '../patches.js';
import { noteOn, noteOff } from '../instrument.js';
import { listSounds, getBuffer } from '../store.js';

let ui = {}, selOp = 0;
const P = () => current();
// first edit of a factory preset makes your own copy ("My Glass") so presets stay intact
function editable() {
  if (isUser(S.patch)) return P();
  const src = P(), id = newId(src.n), p = newPatch(structuredClone(src)); p.n = 'My ' + src.n;
  savePatch(id, p); ui.forking = true; setCurrent(id); ui.forking = false; ui.patchHost.replaceChildren(ui.mkPatch()); say(`Editing your copy: "${p.n}". The original preset stays as it was.`, 3500); return p;
}
const setv = (path, v) => { const p = editable(); const ks = path.split('.'); let o = p; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks.at(-1)] = v; savePatch(S.patch, p); };
const getv = path => path.split('.').reduce((o, k) => o?.[k], P());
const K = (label, path, o = {}) => knob({ label, value: getv(path) ?? o.min ?? 0, ...o, onInput: v => setv(path, v) });
const secs = v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(1) + 's';
const env = (pre, title) => h('div', { class: 'panelBox' }, h('p', { class: 'sec' }, title), h('div', { class: 'knrow' },
  K('Attack', pre + '.a', { min: .001, max: 6, fmt: secs }), K('Decay', pre + '.d', { min: .01, max: 8, fmt: secs }), K('Sustain', pre + '.s', { min: 0, max: 1 }), K('Release', pre + '.r', { min: .01, max: 10, fmt: secs })));

function oscPanel(i) {
  const o = `osc.${i}`;
  return h('div', { class: 'panelBox' }, h('p', { class: 'sec' }, 'Oscillator ' + (i + 1)),
    choice(WAVES, getv(o + '.w'), v => { setv(o + '.w', v); if (v === 'wt' && !P().wt) say('Table: pick a sound from your Library with "Table from sound" (Voice panel).', 4000); }, { main: 6 }),
    h('div', { class: 'knrow mt' }, K('Level', o + '.lv', { min: 0, max: 1 }), K('Octave', o + '.oct', { min: -2, max: 2, step: 1, def: 0 }), K('Semi', o + '.semi', { min: -12, max: 12, step: 1, def: 0 }), K('Fine', o + '.fine', { min: -50, max: 50, step: 1, def: 0 }), K('Width', o + '.pw', { min: .05, max: .95, def: .5, color: 'b' })));
}
function fmPanel() {
  const p = P(), n = p.fm.ops === 6 ? 6 : 4, algs = n === 6 ? ALG6 : ALG4;
  const opKeys = h('div', { class: 'keys opSel' }, Array.from({ length: n }, (_, i) => key('OP ' + (i + 1), { on: i === selOp, onClick: () => { selOp = i; render(); } })));
  const o = `fm.op.${selOp}`, car = algs[p.fm.algo % algs.length].c.includes(selOp);
  return h('div', { class: 'panelBox', style: { gridColumn: 'span 2' } }, h('p', { class: 'sec' }, `FM · ${n} operators · ${algs[p.fm.algo % algs.length].n}`),
    choice(Object.fromEntries(algs.map((a, i) => [i, a.n])), String(p.fm.algo % algs.length), v => { setv('fm.algo', +v); render(); }, { main: 5 }),
    h('div', { class: 'mt' }, opKeys),
    h('p', { class: 'muted mt' }, `Operator ${selOp + 1} is a ${car ? 'carrier (you hear it)' : 'modulator (it shapes the tone of another operator)'}.`),
    h('div', { class: 'knrow' }, K('Ratio', o + '.r', { min: .25, max: 16, def: 1, fmt: v => v.toFixed(2) }), K('Detune', o + '.det', { min: -50, max: 50, step: 1, def: 0 }), K(car ? 'Level' : 'Index', o + '.lv', { min: 0, max: 1, color: car ? '' : 'r' }),
      K('Attack', o + '.a', { min: .001, max: 4, fmt: secs }), K('Decay', o + '.d', { min: .01, max: 8, fmt: secs }), K('Sustain', o + '.s', { min: 0, max: 1 }), K('Release', o + '.rl', { min: .01, max: 8, fmt: secs })));
}
async function tableFromSound() {
  const list = await listSounds(); if (!list.length) return say('Your Library is empty. Record or upload a sound there first.');
  document.querySelectorAll('.kmenu').forEach(m => m.remove());
  const m = h('div', { class: 'kmenu glass', style: { position: 'fixed', left: '50%', top: '20%', transform: 'translateX(-50%)', zIndex: 80, padding: '12px', borderRadius: '18px', display: 'grid', gap: '6px', width: '340px', maxHeight: '60vh', overflow: 'auto' } },
    h('p', { class: 'sec' }, 'Make a wavetable from…'), list.slice(0, 30).map(r => key(r.name, { cls: 'sm', onClick: async () => { m.remove(); const b = await getBuffer(r.id); if (!b) return; setv('wt', wavetableFrom(b)); const p = P(); p.osc[0].w = 'wt'; savePatch(S.patch, p); render(); say(`Oscillator 1 now plays a wave made from "${r.name}".`); } })),
    key('Cancel', { cls: 'sm', onClick: () => m.remove() }));
  document.body.append(m);
}
async function sampleFromSound() {
  const list = await listSounds(); if (!list.length) return say('Your Library is empty. Record or upload a sound there first.');
  const m = h('div', { class: 'kmenu glass', style: { position: 'fixed', left: '50%', top: '20%', transform: 'translateX(-50%)', zIndex: 80, padding: '12px', borderRadius: '18px', display: 'grid', gap: '6px', width: '340px', maxHeight: '60vh', overflow: 'auto' } },
    h('p', { class: 'sec' }, 'Play this sound across the keys'), list.slice(0, 30).map(r => key(r.name, { cls: 'sm', onClick: async () => { m.remove(); await getBuffer(r.id); setv('sample', r.id); setv('mode', 'sample'); render(); say(`"${r.name}" is now an instrument. C4 plays it at its own pitch.`); } })),
    key('Cancel', { cls: 'sm', onClick: () => m.remove() }));
  document.body.append(m);
}

function render() {
  const p = P(), mode = p.mode === 'fm' ? (p.fm.ops === 6 ? 'fm6' : 'fm4') : p.mode;
  ui.modeC.set(mode); ui.patchHost.replaceChildren(ui.mkPatch());
  const g = h('div', { class: 'sdGrid' });
  if (p.mode === 'sub') g.append(oscPanel(0), oscPanel(1),
    h('div', { class: 'panelBox' }, h('p', { class: 'sec' }, 'Unison · sub · noise'), h('div', { class: 'knrow' }, K('Voices', 'uni.n', { min: 1, max: 9, step: 1, def: 1 }), K('Detune', 'uni.det', { min: 0, max: 50, step: 1 }), K('Spread', 'uni.spread', { min: 0, max: 1 }), K('Sub', 'sub', { min: 0, max: 1, color: 'b' }), K('Noise', 'noise', { min: 0, max: 1 }))));
  if (p.mode === 'fm') g.append(fmPanel());
  if (p.mode === 'sample') g.append(h('div', { class: 'panelBox', style: { gridColumn: 'span 2' } }, h('p', { class: 'sec' }, 'Sampler'),
    h('p', { class: 'muted' }, p.sample != null ? 'Plays a sound from your Library across the keys.' : 'No sound chosen yet.'),
    h('div', { class: 'row' }, key('Choose sound', { cls: 'or nol c', onClick: sampleFromSound }), key('Loop', { on: !!p.loop, onClick: (e, b) => { setv('loop', !P().loop); b.setOn(P().loop); } }), K('Root', 'root', { min: 36, max: 84, step: 1, def: 60, fmt: v => ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][v % 12] + (Math.floor(v / 12) - 1) }))));
  g.append(
    h('div', { class: 'panelBox' }, h('p', { class: 'sec' }, 'Filter'), choice({ lowpass: 'Low', bandpass: 'Band', highpass: 'High' }, p.flt.type, v => setv('flt.type', v)),
      h('div', { class: 'knrow mt' }, K('Cutoff', 'flt.cut', { min: 40, max: 16000, fmt: v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : Math.round(v) }), K('Reso', 'flt.res', { min: .1, max: 15 }), K('Env', 'flt.env', { min: 0, max: 8000, color: 'r', fmt: v => Math.round(v) }), K('Key', 'flt.key', { min: 0, max: 1 }))),
    env('fenv', 'Filter envelope'), env('aenv', 'Amp envelope'),
    h('div', { class: 'panelBox' }, h('p', { class: 'sec' }, 'LFO'), h('div', { class: 'knrow' }, K('Rate', 'lfo.rate', { min: .02, max: 12, fmt: v => v.toFixed(2) + 'Hz' }), K('→ Cutoff', 'lfo.cut', { min: 0, max: 1 }), K('→ Pitch', 'lfo.pitch', { min: 0, max: 60, step: 1 }), K('→ Amp', 'lfo.amp', { min: 0, max: 1 }))),
    h('div', { class: 'panelBox' }, h('p', { class: 'sec' }, 'Voice'), h('div', { class: 'knrow' }, K('Poly', 'poly', { min: 1, max: 16, step: 1, def: 12 }), K('Gain', 'gain', { min: .05, max: 1, color: 'r' }), K('Octave', 'oct', { min: -3, max: 3, step: 1, def: 0 }), K('Strike', 'strike', { min: 0, max: 1, color: 'b' })),
      h('div', { class: 'keys mt' }, key('Table from sound', { cls: 'sm', onClick: tableFromSound }), key('Sampler', { cls: 'sm', onClick: sampleFromSound }))));
  ui.host.replaceChildren(g);
}

function drawScreen() {
  const d = ui.dot; if (!d) return; d.clear(); const p = P();
  d.text(p.n, 1, 1); d.text(p.mode === 'fm' ? `FM ${p.fm.ops} OP` : p.mode === 'sample' ? 'SAMPLER' : 'SYNTH', 1, 8, .5, 1);
  const x0 = 46, W = d.cols - x0 - 2, H = d.rows - 2;
  if (p.mode === 'fm') {
    const n = p.fm.ops === 6 ? 6 : 4, A = (n === 6 ? ALG6 : ALG4)[p.fm.algo % (n === 6 ? 8 : 6)], depth = Array(n).fill(-1);
    A.c.forEach(c => depth[c] = 0); for (let it = 0; it < 6; it++) A.e.forEach(([m, c]) => { if (depth[c] >= 0) depth[m] = Math.max(depth[m], depth[c] + 1); });
    for (let i = 0; i < n; i++) if (depth[i] < 0) depth[i] = 0;
    const lv = {}, pos = []; for (let i = 0; i < n; i++) (lv[depth[i]] ||= []).push(i);
    const maxD = Math.max(...depth), R = d.rows;
    // carriers on the right, modulators flow in from the left
    for (const dd in lv) lv[dd].forEach((i, j) => { pos[i] = [x0 + W - 4 - Math.round((maxD ? dd / maxD : 0) * (W - 8)), Math.round((j + .5) / lv[dd].length * R)]; });
    A.e.forEach(([m, c]) => d.line(pos[m][0] + 3, pos[m][1], pos[c][0] - 3, pos[c][1], .45));
    A.c.forEach(c => d.line(pos[c][0] + 3, pos[c][1], d.cols - 1, pos[c][1], .2));
    for (let i = 0; i < n; i++) { const [x, y] = pos[i]; d.text(String(i + 1), x - 1, y - 2, 1, i === selOp ? 1 : 0); }
  } else {
    // amp envelope shape
    const e = p.aenv, tot = e.a + e.d + 1 + e.r, sx = t => x0 + Math.round(t / tot * W), sy = v => 1 + Math.round((1 - v) * H);
    d.line(sx(0), sy(0), sx(e.a), sy(1), .9); d.line(sx(e.a), sy(1), sx(e.a + e.d), sy(e.s), .9); d.line(sx(e.a + e.d), sy(e.s), sx(e.a + e.d + 1), sy(e.s), .9); d.line(sx(e.a + e.d + 1), sy(e.s), sx(tot), sy(0), .9);
    if (p.flt.env) { const f = p.fenv, ft = f.a + f.d + 1 + f.r, fx = t => x0 + Math.round(t / ft * W); d.line(fx(0), sy(0), fx(f.a), sy(1), .5, 1); d.line(fx(f.a), sy(1), fx(f.a + f.d), sy(f.s), .5, 1); d.line(fx(f.a + f.d), sy(f.s), fx(ft - f.r), sy(f.s), .5, 1); }
  }
  d.render();
}

export function initSound(view) {
  const cv = h('canvas', { class: 'dots', style: { height: '120px' } });
  ui.mkPatch = () => choice(allPatches(), S.patch, v => { setCurrent(v); pick(allPatches()[v]); render(); noteOn(60, .6); setTimeout(() => noteOff(60), 400); }, { main: 7 });
  ui.patchHost = h('div', {}, ui.mkPatch());
  ui.modeC = choice({ sub: 'Synth', fm4: 'FM 4-op', fm6: 'FM 6-op', sample: 'Sampler' }, 'sub', v => {
    const p = editable(); if (v === 'sub') p.mode = 'sub'; else if (v === 'sample') p.mode = 'sample'; else { p.mode = 'fm'; p.fm.ops = v === 'fm6' ? 6 : 4; p.fm.algo = Math.min(p.fm.algo, (v === 'fm6' ? 8 : 6) - 1); }
    savePatch(S.patch, p); selOp = 0; render();
  }, { cls: 'tabs' });
  const actions = h('div', { class: 'keys' },
    key('New', { cls: 'nol c', title: 'Start from a clean voice', onClick: () => { const id = newId('sound'); const p = newPatch({ n: 'My sound ' + (Object.keys(allPatches()).length) }); savePatch(id, p); setCurrent(id); render(); } }),
    key('Rename', { cls: 'nol c', onClick: () => { const p = editable(); const n = prompt('Name', p.n); if (n) { p.n = n.slice(0, 24); savePatch(S.patch, p); render(); } } }),
    key('Delete', { cls: 'nol c', onClick: () => { if (!isUser(S.patch)) return say('Presets can\'t be deleted. Your own sounds can.'); if (confirm(`Delete "${P().n}"?`)) { deletePatch(S.patch); render(); } } }),
    key('Export', { cls: 'nol c', title: 'Save this recipe as a .json file (an engine you can share)', onClick: () => download(new Blob([JSON.stringify({ kemari: 'patch', v: 1, patch: P() }, null, 1)], { type: 'application/json' }), (P().n || 'sound').replace(/\W+/g, '-').toLowerCase() + '.kemari.json') }),
    key('Import', { cls: 'nol c', onClick: async () => { const f = await pickFile('.json,application/json'); if (!f) return; try { const j = JSON.parse(await f.text()), p = newPatch(j.patch || j); const id = newId(p.n || 'imported'); savePatch(id, p); setCurrent(id); render(); say(`Imported "${p.n}".`); } catch (e) { say('That file is not a Kemari patch.'); } } }));
  const kb = keyboard({ octaves: 3, low: 48, onNote: (m, on, vel) => on ? noteOn(m, vel) : noteOff(m) });
  ui.host = h('div', { class: 'mt' });
  view.append(device({ name: 'sound', sub: 'voice editor · fm · recipes', cls: 'sdDev', ports: [{ t: 'osc' }, { t: 'fm' }, { t: 'filter', c: 'blk' }, { t: 'out', c: 'hot' }] },
    h('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.3fr)', gap: '16px', alignItems: 'start' } }, cv,
      h('div', { class: 'col' }, ui.patchHost, ui.modeC, actions)),
    ui.host, h('div', { class: 'panelBox mt' }, kb)));
  ui.dot = new DotScreen(cv, { cols: 96, rows: 24 });
  on('patch', () => { if (S.tab === 'sound' && !ui.forking) render(); });
  on('tab', t => { if (t === 'sound') render(); });
  render();
  const loop = () => { if (S.tab === 'sound') drawScreen(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  return { keyboard: kb };
}
