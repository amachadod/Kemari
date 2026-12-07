// STUDIO: big keyboard (screen, computer keys, FM-1) + music beds for video + SFX Lab.
import { S, save, on, emit, h, load, store } from '../core/state.js';
import { device, key, knob, choice, keyboard, say, pick, download, pickFile } from '../core/ui.js';
import { DotScreen } from '../core/dots.js';
import { E, ensure, playBuffer, decode } from '../audio/engine.js';
import { moodNames, scaleKeys } from '../audio/scales.js';
import { renderBed, CURVES, LAYERS, TEXTURES, curve } from '../audio/beds.js';
import { SFX, SFX_DEFAULT, renderSfx } from '../audio/sfx.js';
import { wavFromBuffer, zip, stamp } from '../audio/wav.js';
import { allPatches, setCurrent } from '../patches.js';
import { noteOn, noteOff, IN, panic } from '../instrument.js';
import { addSound } from '../store.js';
import { peaks } from '../audio/analyse.js';

const B = load('bed', { len: 30, curve: 'arc', seed: 1, layers: { pad: true, bass: true, melody: true, texture: true, pulse: false }, texture: 'wind', lead: 'auto' });
const X = load('sfx', { type: 'whoosh', len: .9, tone: .55, size: .35, pitch: 0, grit: 0, seed: 1 });
let bed = null, sfxBuf = null, player = null, ui = {};
export const studio = {};

function stopPlayer() { if (player) { player.stop(.08); player = null; } (ui.playBtns || []).forEach(b => b.textContent = 'Play'); }
function playBuf(buf, btn, chan = 'lib') {
  if (player && player.btn === btn) { stopPlayer(); return; }
  stopPlayer(); if (!buf) return; player = playBuffer(buf, chan); player.btn = btn; if (btn) btn.textContent = 'Stop';
  player.t0 = ensure().currentTime; player.dur = buf.duration; player.src.onended = () => { if (player && player.btn === btn) { player = null; btn && (btn.textContent = 'Play'); } };
}

// ---------- beds ----------
export async function makeBed(opts = {}) {
  ensure(); Object.assign(B, opts); store('bed', B);
  say('Composing the bed…', 8000);
  const lead = B.lead === 'auto' ? null : B.lead;
  bed = await renderBed({ mood: S.mood, len: B.len, curve: B.curve, seed: B.seed, bpm: S.bpm, layers: B.layers, texture: B.texture, lead });
  ui.bedPeaks = peaks(bed.mix, 400); say(`Bed ready: ${bed.info.len.toFixed(1)} s · ${moodNames[S.mood]} · ${CURVES[B.curve]} · seed ${B.seed} · lead ${bed.info.lead}.`, 4000);
  return bed;
}
// ---------- sfx ----------
export async function makeSfx(opts = {}) {
  ensure(); Object.assign(X, opts); store('sfx', X);
  sfxBuf = await renderSfx(X.type, { ...X, mood: S.mood }); ui.sfxPeaks = peaks(sfxBuf, 300); return sfxBuf;
}

function bedPanel() {
  const cv = h('canvas', { class: 'dots', style: { height: '78px' } });
  const lenK = knob({ label: 'Length', min: 3, max: 300, step: 1, value: B.len, fmt: v => v >= 60 ? Math.floor(v / 60) + ':' + String(Math.round(v % 60)).padStart(2, '0') : Math.round(v) + 's', onInput: v => { B.len = v; store('bed', B); } });
  const seedV = h('span', { class: 'tag' }, 'SEED ' + B.seed);
  const fit = key('Fit to clip', { cls: 'nol c', title: 'Pick a video or audio file: the bed gets exactly its length', onClick: async () => {
    const f = await pickFile('video/*,audio/*'); if (!f) return; const url = URL.createObjectURL(f), v = document.createElement(f.type.startsWith('audio') ? 'audio' : 'video');
    v.preload = 'metadata'; v.src = url; v.onloadedmetadata = () => { B.len = Math.round(v.duration * 10) / 10; lenK.set(B.len); store('bed', B); URL.revokeObjectURL(url); say(`Fitted to "${f.name}": ${B.len.toFixed(1)} s.`); };
  } });
  const curveC = choice(CURVES, B.curve, v => { B.curve = v; store('bed', B); }, { main: 6 });
  const layers = h('div', { class: 'keys' }, Object.entries(LAYERS).map(([k, n]) => key(n, { on: B.layers[k], onClick: (e, b) => { B.layers[k] = !B.layers[k]; b.setOn(B.layers[k]); store('bed', B); } })));
  const tex = choice(TEXTURES, B.texture, v => { B.texture = v; store('bed', B); }, { main: 5 });
  const LEADS = { auto: 'Auto', bells: 'Bells', koto: 'Koto', glass: 'Glass', kalimba: 'Kalimba', epiano: 'E.Piano', flute: 'Flute', reed: 'Reed' };
  const leadC = key('Lead: ' + LEADS[B.lead], { cls: 'nol c', title: 'Which sound plays the melody (click to change)', onClick: (e, b) => { const ks = Object.keys(LEADS); B.lead = ks[(ks.indexOf(B.lead) + 1) % ks.length]; b.textContent = 'Lead: ' + LEADS[B.lead]; store('bed', B); } });
  const play = key('Play', { cls: 'dk nol c', onClick: (e, b) => bed ? playBuf(bed.mix, b) : say('Press Make first.') });
  (ui.playBtns ||= []).push(play);
  const make = key('Make', { cls: 'or nol c', onClick: async () => { stopPlayer(); await makeBed(); playBuf(bed.mix, play); } });
  const dice = key('Seed', { cls: 'nol c', title: 'New seed = a new variation with the same settings', onClick: async () => { B.seed = Math.floor(Math.random() * 99999) + 1; seedV.textContent = 'SEED ' + B.seed; stopPlayer(); await makeBed(); playBuf(bed.mix, play); } });
  const exp = key('WAV', { cls: 'nol c', onClick: () => { if (!bed) return say('Make a bed first.'); download(wavFromBuffer(bed.mix), `kemari-bed-${S.mood}-${Math.round(B.len)}s-seed${B.seed}.wav`); } });
  const stems = key('Stems', { cls: 'nol c', title: 'ZIP with the mix, each layer and the recipe', onClick: async () => {
    if (!bed) return say('Make a bed first.'); const n = `kemari-bed-${S.mood}-seed${B.seed}`;
    const files = [{ name: n + '/mix.wav', data: wavFromBuffer(bed.mix) }, ...Object.entries(bed.stems).map(([k, b]) => ({ name: `${n}/stems/${k}.wav`, data: wavFromBuffer(b) })), { name: n + '/recipe.json', data: JSON.stringify({ app: 'Kemari', ...bed.info, layers: B.layers, texture: B.texture }, null, 1) }];
    download(await zip(files), n + '.zip');
  } });
  const lib = key('Library', { cls: 'nol c', onClick: async () => { if (!bed) return say('Make a bed first.'); await addSound({ name: `Bed ${moodNames[S.mood]} ${Math.round(B.len)}s #${B.seed}`, kind: 'render' }, bed.mix); say('Saved in your Library.'); } });
  ui.bedDot = new DotScreen(cv, { cols: 80, rows: 13 });
  return h('div', { class: 'panelBox' }, h('p', { class: 'sec' }, 'Music bed'), cv,
    h('div', { class: 'row mt', style: { alignItems: 'flex-start' } }, lenK, h('div', { class: 'col grow' }, h('div', { class: 'keys' }, fit, dice), h('div', { class: 'row' }, seedV, h('span', { class: 'muted' }, 'mood + tempo come from the top bar')))),
    h('p', { class: 'sec mt' }, 'Energy'), curveC, h('p', { class: 'sec mt' }, 'Layers'), layers,
    h('p', { class: 'sec mt' }, 'Texture + lead'), h('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 120px', gap: '6px' } }, tex, leadC),
    h('div', { class: 'keys mt' }, make, play, exp, stems, lib));
}

function sfxPanel() {
  const cv = h('canvas', { class: 'dots', style: { height: '78px' } });
  const play = key('Play', { cls: 'dk nol c', onClick: (e, b) => sfxBuf ? playBuf(sfxBuf, b) : go() }); (ui.playBtns ||= []).push(play);
  const knobs = {};
  const go = async () => { stopPlayer(); await makeSfx(); playBuf(sfxBuf, play); pick(SFX[X.type]); };
  const types = h('div', { class: 'sfxGrid' }, Object.entries(SFX).map(([k, n]) => key(n, { on: X.type === k, onClick: (e, b) => { types.querySelectorAll('.k').forEach(x => x.setOn(false)); b.setOn(true); X.type = k; X.len = SFX_DEFAULT[k]; knobs.len.set(X.len); go(); } })));
  knobs.len = knob({ label: 'Length', min: .03, max: 8, value: X.len, fmt: v => v < 1 ? Math.round(v * 1000) + 'ms' : v.toFixed(1) + 's', onInput: v => { X.len = v; } });
  knobs.tone = knob({ label: 'Tone', value: X.tone, onInput: v => X.tone = v });
  knobs.size = knob({ label: 'Space', value: X.size, color: 'b', onInput: v => X.size = v });
  knobs.pitch = knob({ label: 'Pitch', min: -12, max: 12, step: 1, value: X.pitch, def: 0, onInput: v => X.pitch = v });
  knobs.grit = knob({ label: 'Grit', value: X.grit, color: 'r', onInput: v => X.grit = v });
  Object.values(knobs).forEach(k => k.knob.addEventListener('pointerup', go));
  const seedV = h('span', { class: 'tag' }, 'SEED ' + X.seed);
  const rnd = key('Randomise', { cls: 'nol c', onClick: () => { X.seed = Math.floor(Math.random() * 99999) + 1; X.tone = Math.random(); X.size = Math.random() * .7; X.pitch = Math.round((Math.random() - .5) * 10); X.grit = Math.random() < .3 ? Math.random() * .6 : 0; ['tone', 'size', 'pitch', 'grit'].forEach(k => knobs[k].set(X[k])); seedV.textContent = 'SEED ' + X.seed; go(); } });
  const favs = h('div', { class: 'favs' });
  const renderFavs = () => { favs.innerHTML = ''; if (!S.favs.length) favs.append(h('span', { class: 'muted' }, 'Favourites appear here. ★ keeps the current sound.')); S.favs.forEach((f, i) => favs.append(key('★ ' + f.label, { cls: 'sm', title: 'Click to load, right-click to remove', attrs: { oncontextmenu: e => { e.preventDefault(); S.favs.splice(i, 1); save(); renderFavs(); } }, onClick: () => { Object.assign(X, f.p); Object.keys(knobs).forEach(k => knobs[k].set(X[k])); seedV.textContent = 'SEED ' + X.seed; types.querySelectorAll('.k').forEach((b, j) => b.setOn(Object.keys(SFX)[j] === X.type)); go(); } }))); };
  const fav = key('★ Fav', { cls: 'nol c', onClick: () => { S.favs.push({ label: SFX[X.type] + ' ' + X.seed, p: { ...X } }); S.favs = S.favs.slice(-12); save(); renderFavs(); say('Kept in favourites.'); } });
  const exp = key('WAV', { cls: 'nol c', onClick: async () => { if (!sfxBuf) await makeSfx(); download(wavFromBuffer(sfxBuf), `kemari-${X.type}-seed${X.seed}.wav`); } });
  const lib = key('Library', { cls: 'nol c', onClick: async () => { if (!sfxBuf) await makeSfx(); await addSound({ name: `${SFX[X.type]} #${X.seed}`, kind: 'render', tags: ['sfx', X.type] }, sfxBuf); say('Saved in your Library.'); } });
  renderFavs();
  ui.sfxDot = new DotScreen(cv, { cols: 80, rows: 13 });
  return h('div', { class: 'panelBox' }, h('p', { class: 'sec' }, 'SFX Lab'), cv, h('div', { class: 'mt' }, types),
    h('div', { class: 'knrow mt' }, knobs.len, knobs.tone, knobs.size, knobs.pitch, knobs.grit),
    h('div', { class: 'row mt' }, seedV, h('span', { class: 'muted' }, 'Release a knob to hear it again')),
    h('div', { class: 'keys mt' }, play, rnd, fav, exp, lib), h('p', { class: 'sec mt' }, 'Favourites'), favs);
}

function draw() {
  const now = E.ctx ? E.ctx.currentTime : 0;
  const pp = (p, dur) => (player && p && player.dur === dur) ? Math.floor((now - player.t0) / dur * 80) : -1;
  if (ui.bedDot) { const d = ui.bedDot; d.clear(); if (ui.bedPeaks) d.wave(ui.bedPeaks, { playX: bed ? pp(ui.bedPeaks, bed.mix.duration) : -1 }); else { for (let c = 0; c < 80; c++) d.set(c, 12 - Math.round(curve(B.curve, c / 79) * 5), .6); d.text(CURVES[B.curve], 2, 1, .7); d.text(Math.round(B.len) + 'S', d.cols - 2 - 4 * String(Math.round(B.len) + 'S').length, 1, .5); } d.render(); }
  if (ui.sfxDot) { const d = ui.sfxDot; d.clear(); if (ui.sfxPeaks) d.wave(ui.sfxPeaks, { playX: sfxBuf ? pp(ui.sfxPeaks, sfxBuf.duration) : -1 }); d.text(SFX[X.type], 2, 1, .55); d.render(); }
  if (ui.kbDot) { const d = ui.kbDot; d.clear(); d.text(allPatches()[S.patch] || '', 2, 2); d.text((moodNames[S.mood] || '') + (IN.inScale ? ' · IN SCALE' : ''), 2, 9, .5); const last = [...ui.held].pop(); if (last != null) d.text(nn(last), d.cols - 16, 9, 1, 1); d.render(); }
}
const NN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nn = m => NN[m % 12] + (Math.floor(m / 12) - 1);

export function initStudio(view) {
  ui.held = new Set();
  const kb = ui.kb = keyboard({ octaves: 4, low: 36, onNote: (m, on, vel) => on ? noteOn(m, vel) : noteOff(m) });
  studio.keyboard = kb;
  on('note', n => { n.on ? ui.held.add(n.m) : ui.held.delete(n.m); });
  const mkPatch = () => choice(allPatches(), S.patch, v => { setCurrent(v); pick(allPatches()[v]); noteOn(60, .6); setTimeout(() => noteOff(60), 350); }, { main: 7 });
  let patchSel = mkPatch(); const patchC = h('div', {}, patchSel);
  on('patches', () => { patchSel = mkPatch(); patchC.replaceChildren(patchSel); }); on('patch', v => patchSel.set(v));
  const sc = key('In scale', { on: IN.inScale, title: 'White keys = notes of the mood, black keys = soft chords. No wrong notes.', onClick: (e, b) => { IN.inScale = !IN.inScale; b.setOn(IN.inScale); kb.rebuild({ scaleFn: IN.inScale ? scaleKeys(S.mood, -14) : null, octaves: IN.inScale ? 4 : 4 }); } });
  on('mood', v => { if (IN.inScale) kb.rebuild({ scaleFn: scaleKeys(v, -14) }); });
  const latch = key('Latch', { on: IN.latch, title: 'Notes keep ringing after you let go', onClick: (e, b) => { IN.latch = !IN.latch; b.setOn(IN.latch); if (!IN.latch) panic(); } });
  const octV = h('span', { class: 'lenv' }, '0');
  const oct = d => { IN.octave = Math.max(-2, Math.min(2, IN.octave + d)); octV.textContent = (IN.octave > 0 ? '+' : '') + IN.octave; };
  const kbCv = h('canvas', { class: 'dots', style: { height: '64px' } });
  view.append(device({ name: 'studio', sub: 'keyboard · beds · sfx lab', cls: 'stDev', ports: [{ t: 'midi in' }, { t: 'beds' }, { t: 'sfx', c: 'blk' }, { t: 'out', c: 'hot' }] },
    h('div', { class: 'studioTop' }, bedPanel(), sfxPanel()),
    h('div', { class: 'panelBox mt' },
      h('div', { style: { display: 'grid', gridTemplateColumns: '260px 1fr', gap: '14px', alignItems: 'center' } }, kbCv, h('div', {}, h('p', { class: 'sec' }, 'Sound'), patchC)),
      h('div', { class: 'row mt' }, h('div', { class: 'keys grow' }, sc, latch, key('Oct –', { cls: 'nol c', onClick: () => oct(-1) }), key('Oct +', { cls: 'nol c', onClick: () => oct(1) }), key('Panic', { cls: 'nol c', title: 'Stop every note', onClick: panic })), octV,
        h('span', { class: 'muted' }, 'Play with the mouse, keys A–\' (Z/X change octave) or your FM-1')),
      h('div', { class: 'mt' }, kb))));
  kb.style.height = '118px';
  ui.kbDot = new DotScreen(kbCv, { cols: 64, rows: 15 });
  studio.octave = oct;
  const loop = () => { if (S.tab === 'studio') draw(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
export { B as bedSettings, X as sfxSettings };
