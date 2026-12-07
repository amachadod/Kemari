// TRACKS: step sequencer (per-step chance, tracks of different lengths), 6-track tape recorder, mixer + master chain, export.
import { S, load, store, on, emit, h, clamp, rng } from '../core/state.js';
import { device, key, knob, fader, choice, say, pick, download } from '../core/ui.js';
import { DotScreen } from '../core/dots.js';
import { E, ensure, CHANNELS, applyMix, saveMix, setFx, setMaster, setBpm, buildChain, level, recordStart, recordStop, inputOn, inputOff } from '../audio/engine.js';
import { deg2midi, moodNames } from '../audio/scales.js';
import { note } from '../audio/synth.js';
import { perc, PERC } from '../audio/sfx.js';
import { getPatch, allPatches } from '../patches.js';
import { wavFromBuffer, zip, finish, stamp } from '../audio/wav.js';
import { kvGet, kvSet, addSound, creditsText } from '../store.js';
import { MIDI, sendClock, sendTransport } from '../midi.js';

const MAXS = 64, NT = 6;
const st = (on = false, n = 0, p = 1, v = .7) => ({ on, n, p, v });
function defaultSeq() {
  const mk = (name, inst, len, gate, oct, hits) => { const steps = Array.from({ length: MAXS }, () => st()); hits.forEach(([i, n, p = 1, v = .7]) => steps[i] = st(true, n, p, v)); return { name, inst, len, gate, oct, mute: false, steps }; };
  return {
    seed: 7, swing: 0, tracks: [
      mk('Bells', 'patch:glass', 20, 2, 0, [[0, 4], [3, 2, .7], [7, 5, .75], [10, 3, .6], [14, 7, .8], [17, 4, .5]]),
      mk('Koto', 'patch:koto', 28, 1, 0, [[2, 0, .8], [9, 2, .75], [13, 1, .6], [20, 4, .7], [24, 3, .5]]),
      mk('Pad', 'patch:pad', 44, 16, -1, [[0, 0, 1, .55], [16, 3, 1, .5], [32, 4, 1, .5]]),
      mk('Bass', 'patch:bass', 32, 6, 0, [[0, 0, 1, .7], [16, 3, 1, .6], [24, 4, .6, .5]]),
      mk('Soft Kick', 'perc:kick', 16, 1, 0, [[0, 0, 1, .7], [10, 0, .4, .4]]),
      mk('Shaker', 'perc:shaker', 12, 1, 0, [[2, 0, .7, .5], [5, 0, .5, .4], [8, 0, .8, .5], [11, 0, .4, .3]]),
    ]
  };
}
export const SEQ = load('seq', null) || defaultSeq();
const saveSeq = () => store('seq', SEQ);
const TP = { bufs: Array(NT).fill(null), mute: Array(NT).fill(false), rec: -1, playing: false, srcs: [], t0: 0, recT0: 0, loop: false };
const R = { playing: false, step: 0, next: 0, pos: Array(NT).fill(0), queue: [], timer: 0, ticks: 0, edit: 'notes' };
let ui = {};

const stepDur = () => 60 / S.bpm / 2;
function instName(inst) { const [k, id] = inst.split(':'); return k === 'perc' ? PERC[id] : (allPatches()[id] || id); }
function trigger(ctx, dest, tr, s, t, vel = 1) {
  const [k, id] = tr.inst.split(':');
  if (k === 'perc') perc(ctx, dest, id, t, s.v * vel, s.n);
  else note(ctx, dest, getPatch(id), deg2midi(S.mood, s.n, tr.oct), t, tr.gate * stepDur() * .95, s.v * vel);
}

// ---------- realtime scheduler ----------
function schedule() {
  const ctx = E.ctx; if (!ctx || !R.playing || MIDI.followClock) return;
  while (R.next < ctx.currentTime + .12) { doStep(R.next); R.next += stepDur(); }
}
function doStep(t) {
  const sd = stepDur(), sw = (R.step % 2 ? SEQ.swing * sd * .5 : 0);
  SEQ.tracks.forEach((tr, i) => {
    const idx = R.step % tr.len, s = tr.steps[idx]; R.queue.push({ t: t + sw, i, idx, hit: false });
    if (!tr.mute && s.on && Math.random() < s.p) { trigger(E.ctx, E.ch.seq.input, tr, s, t + sw); R.queue[R.queue.length - 1].hit = true; }
  });
  if (MIDI.clockOut) { const base = performance.now() + (t - E.ctx.currentTime) * 1000; sendClock(Array.from({ length: 12 }, (_, k) => base + k * sd * 1000 / 12)); }
  R.step++;
}
export function seqPlay(v = !R.playing) {
  const ctx = ensure(); if (v === R.playing) return;
  R.playing = v; R.step = 0; R.queue = [];
  if (v) { R.next = ctx.currentTime + .06; clearInterval(R.timer); R.timer = setInterval(schedule, 25); sendTransport(true); }
  else { clearInterval(R.timer); sendTransport(false); }
  ui.play && (ui.play.textContent = v ? 'Stop' : 'Play', ui.play.classList.toggle('live', false));
  emit('seq', v);
}
on('midi:start', () => { if (MIDI.followClock) { R.step = 0; R.ticks = 0; R.playing = true; ensure(); ui.play && (ui.play.textContent = 'Stop'); } });
on('midi:stop', () => { if (MIDI.followClock) seqPlay(false); });
on('midi:tick', () => { if (!MIDI.followClock || !R.playing || !E.ctx) return; if (R.ticks++ % 12 === 0) doStep(E.ctx.currentTime + .01); if (MIDI.bpmIn && Math.abs(MIDI.bpmIn - S.bpm) > 1 && R.ticks % 48 === 0) setBpm(MIDI.bpmIn); });

// ---------- offline render of the sequencer (exports) ----------
function renderSeqInto(ctx, destFor, dur, seed) {
  const r = rng(seed), sd = stepDur(); let step = 0;
  for (let t = 0; t < dur; t += sd, step++) {
    const sw = step % 2 ? SEQ.swing * sd * .5 : 0;
    SEQ.tracks.forEach((tr, i) => { const s = tr.steps[step % tr.len]; const pass = r() < s.p; const d = destFor(i); if (d && !tr.mute && s.on && pass) trigger(ctx, d, tr, s, t + sw); });
  }
}
const seqHasNotes = () => SEQ.tracks.some(t => !t.mute && t.steps.slice(0, t.len).some(s => s.on));
const seqCycle = () => Math.min(90, Math.max(...SEQ.tracks.map(t => t.len)) * stepDur() * 4);

// ---------- tape ----------
async function tapeRecord(i) {
  const ctx = ensure();
  if (TP.rec >= 0) { const was = TP.rec; await tapeStopRec(); if (was === i) return; }
  tapeStop();
  const t0 = ctx.currentTime + .12; TP.rec = i; TP.recT0 = t0;
  playTapes(t0, i);
  ui.recBtns[i].classList.add('live'); say(`Recording tape ${i + 1}: everything you hear (except other tapes). Tap ${i + 1} again to stop.`, 3500);
  TP.recP = recordStart(t0);
  TP.recTimer = setTimeout(() => TP.rec === i && tapeStopRec(), 300000);
}
async function tapeStopRec() {
  const i = TP.rec; if (i < 0) return; TP.rec = -1; clearTimeout(TP.recTimer); recordStop();
  ui.recBtns[i].classList.remove('live');
  const b = await TP.recP; tapeStop();
  if (b && b.length > 2000) { TP.bufs[i] = b; saveTape(i); say(`Tape ${i + 1}: ${b.duration.toFixed(1)} s recorded.`); }
  drawTapes();
}
function playTapes(t0, skip = -1) {
  const ctx = ensure(); tapeStopSources(); TP.playing = true; TP.t0 = t0;
  TP.bufs.forEach((b, i) => {
    if (!b || i === skip) return; const s = ctx.createBufferSource(); s.buffer = b; s.loop = TP.loop && TP.rec < 0; s.connect(E.ch['tape' + (i + 1)].input); s.start(t0); TP.srcs.push(s);
    s.onended = () => { TP.srcs = TP.srcs.filter(x => x !== s); if (!TP.srcs.length && TP.rec < 0) { TP.playing = false; ui.tPlay && (ui.tPlay.textContent = 'Play tapes'); } };
  });
  ui.tPlay && (ui.tPlay.textContent = 'Stop tapes');
}
function tapeStopSources() { TP.srcs.forEach(s => { try { s.stop(); } catch (e) {} }); TP.srcs = []; }
function tapeStop() { tapeStopSources(); TP.playing = false; ui.tPlay && (ui.tPlay.textContent = 'Play tapes'); }
async function saveTape(i) {
  const b = TP.bufs[i];
  try { await kvSet('tape' + i, b ? { sr: b.sampleRate, L: b.getChannelData(0), R: b.getChannelData(1) } : null); } catch (e) { console.warn(e); }
}
async function loadTapes() {
  for (let i = 0; i < NT; i++) { try { const v = await kvGet('tape' + i); if (v && v.L) { const b = new AudioBuffer({ length: v.L.length, numberOfChannels: 2, sampleRate: v.sr }); b.getChannelData(0).set(v.L); b.getChannelData(1).set(v.R); TP.bufs[i] = b; } } catch (e) {} }
  drawTapes();
}

// ---------- export ----------
async function exportAll(stems) {
  const tapes = TP.bufs.map((b, i) => b && { b, i }).filter(Boolean);
  if (!tapes.length && !seqHasNotes()) { say('Nothing to export yet: record a tape or add steps.'); return; }
  say('Rendering the mix… (it takes a moment, roughly a third of the song length)', 120000);
  const sr = 48000, dur = Math.max(tapes.length ? Math.max(...tapes.map(x => x.b.duration)) : 0, seqHasNotes() ? seqCycle() : 0), total = dur + 3;
  const solo = Object.values(E.ch).some(c => c.s);
  const audible = name => { const c = E.ch[name]; return !c.m && (!solo || c.s); };
  const chanGain = (ctx, name) => { const c = E.ch[name], g = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = Math.pow(c.vol, 1.6) * 1.25; p.pan.value = c.p; g.connect(p); return { g, p }; };
  // full mix through the master chain
  const mctx = new OfflineAudioContext(2, Math.ceil(total * sr), sr), chain = buildChain(mctx, S.fx, S.bpm, S.master); chain.output.connect(mctx.destination);
  tapes.forEach(({ b, i }) => { if (!audible('tape' + (i + 1))) return; const { g, p } = chanGain(mctx, 'tape' + (i + 1)); p.connect(chain.input); const s = mctx.createBufferSource(); s.buffer = b; s.connect(g); s.start(0); });
  if (seqHasNotes() && audible('seq')) { const { g, p } = chanGain(mctx, 'seq'); p.connect(chain.input); renderSeqInto(mctx, () => g, dur, SEQ.seed); }
  const mix = finish(await mctx.startRendering(), { peak: .89, fadeOut: .5 });
  const name = `kemari-${stamp()}`;
  if (!stems) { download(wavFromBuffer(mix), name + '.wav'); await addSound({ name: 'Mix ' + stamp(), kind: 'render' }, mix); say('Mix exported (WAV, 24-bit) and saved in your Library.'); return; }
  const files = [{ name: name + '/mix.wav', data: wavFromBuffer(mix) }];
  for (const { b, i } of tapes) { const c = new OfflineAudioContext(2, Math.ceil(total * sr), sr), { g, p } = chanGain(c, 'tape' + (i + 1)); p.connect(c.destination); const s = c.createBufferSource(); s.buffer = b; s.connect(g); s.start(0); files.push({ name: `${name}/stems/tape-${i + 1}.wav`, data: wavFromBuffer(await c.startRendering()) }); }
  if (seqHasNotes()) for (let k = 0; k < SEQ.tracks.length; k++) {
    const tr = SEQ.tracks[k]; if (tr.mute || !tr.steps.slice(0, tr.len).some(s => s.on)) continue;
    const c = new OfflineAudioContext(2, Math.ceil(total * sr), sr), { g, p } = chanGain(c, 'seq'); p.connect(c.destination);
    renderSeqInto(c, i => i === k ? g : null, dur, SEQ.seed);
    files.push({ name: `${name}/stems/seq-${k + 1}-${tr.name.toLowerCase().replace(/\W+/g, '-')}.wav`, data: wavFromBuffer(await c.startRendering()) });
  }
  files.push({ name: name + '/credits.txt', data: await creditsText() });
  files.push({ name: name + '/session.json', data: JSON.stringify({ app: 'Kemari', bpm: S.bpm, mood: S.mood, fx: S.fx, seq: SEQ, note: 'Recipe of this export: open it later to see the settings and seed.' }, null, 1) });
  download(await zip(files), name + '.zip'); say('Exported: mix + stems + credits (ZIP).');
}

// ---------- UI ----------
function menu(anchor, items, onPick) {
  document.querySelectorAll('.kmenu').forEach(m => m.remove());
  const r = anchor.getBoundingClientRect(), m = h('div', { class: 'kmenu glass', style: { position: 'fixed', left: r.left + 'px', top: (r.bottom + 6) + 'px', zIndex: 80, padding: '8px', borderRadius: '16px', display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: '6px', width: '360px', maxHeight: '60vh', overflow: 'auto' } });
  items.forEach(([v, label, grp]) => m.append(key(label, { cls: 'sm' + (grp ? ' dk' : ''), onClick: () => { onPick(v); m.remove(); } })));
  document.body.append(m);
  setTimeout(() => addEventListener('pointerdown', function off(e) { if (!m.contains(e.target)) { m.remove(); removeEventListener('pointerdown', off, true); } }, true), 0);
}
function buildSeq() {
  const grid = h('div', { class: 'seqGrid' }); ui.rows = [];
  SEQ.tracks.forEach((tr, i) => {
    const nameK = key(tr.name, { cls: 'nol', title: 'Choose the instrument', onClick: (e, b) => menu(b, [...Object.entries(allPatches()).map(([k, n]) => ['patch:' + k, n]), ...Object.entries(PERC).map(([k, n]) => ['perc:' + k, n, 1])], v => { tr.inst = v; tr.name = instName(v); b.textContent = tr.name; saveSeq(); ensure(); trigger(E.ctx, E.ch.seq.input, tr, { n: 2, v: .7 }, E.ctx.currentTime + .02); }) });
    const oct = key(String(tr.oct >= 0 ? '+' + tr.oct : tr.oct), { cls: 'nol', title: 'Octave (click to change)', onClick: (e, b) => { tr.oct = tr.oct >= 1 ? -2 : tr.oct + 1; b.textContent = tr.oct >= 0 ? '+' + tr.oct : tr.oct; saveSeq(); } });
    const steps = h('div', { class: 'seqSteps' }), lenV = h('span', { class: 'lenv' }, tr.len);
    const mute = key('M', { on: tr.mute, title: 'Mute', onClick: (e, b) => { tr.mute = !tr.mute; b.setOn(tr.mute); saveSeq(); } });
    const minus = key('–', { cls: 'nol', title: 'Shorter', onClick: () => setLen(-1) }), plus = key('+', { cls: 'nol', title: 'Longer', onClick: () => setLen(1) });
    const setLen = d => { tr.len = clamp(tr.len + d, 2, MAXS); lenV.textContent = tr.len; renderSteps(); saveSeq(); };
    const renderSteps = () => {
      steps.innerHTML = ''; steps.style.gridTemplateColumns = `repeat(${tr.len},minmax(0,1fr))`;
      for (let k = 0; k < tr.len; k++) { const s = tr.steps[k], c = h('div', { class: 'st' + (s.on ? ' on' : '') + (k % 4 === 0 && k ? ' bar' : ''), 'data-k': k, 'data-n': s.on ? s.n : '' }); c.style.setProperty('--p', s.p); steps.append(c); }
    };
    // click toggles; drag up/down: note (Notes), chance (Chance) or velocity (Velocity)
    let drag = null;
    steps.addEventListener('pointerdown', e => {
      const c = e.target.closest('.st'); if (!c) return; ensure();
      const k = +c.dataset.k, s = tr.steps[k]; drag = { k, c, y: e.clientY, n: s.n, p: s.p, v: s.v, moved: false, wasOn: s.on }; steps.setPointerCapture(e.pointerId);
    });
    steps.addEventListener('pointermove', e => {
      if (!drag) return; const dy = drag.y - e.clientY; if (!drag.moved && Math.abs(dy) < 5) return; drag.moved = true;
      const s = tr.steps[drag.k]; if (!s.on) { s.on = true; }
      if (R.edit === 'notes') s.n = clamp(Math.round(drag.n + dy / 9), -7, 14);
      else if (R.edit === 'chance') s.p = clamp(drag.p + dy / 80, .05, 1);
      else s.v = clamp(drag.v + dy / 80, .05, 1);
      drag.c.classList.add('on'); drag.c.dataset.n = s.n; drag.c.style.setProperty('--p', s.p);
      pick(R.edit === 'notes' ? 'NOTE ' + s.n : R.edit === 'chance' ? Math.round(s.p * 100) + '%' : 'VEL ' + Math.round(s.v * 100));
    });
    const up = () => {
      if (!drag) return; const s = tr.steps[drag.k];
      if (!drag.moved) { s.on = !s.on; drag.c.classList.toggle('on', s.on); drag.c.dataset.n = s.on ? s.n : ''; if (s.on && E.ctx) trigger(E.ctx, E.ch.seq.input, tr, s, E.ctx.currentTime + .01, .8); }
      else if (E.ctx) trigger(E.ctx, E.ch.seq.input, tr, s, E.ctx.currentTime + .01, .8);
      drag = null; saveSeq();
    };
    steps.addEventListener('pointerup', up); steps.addEventListener('pointercancel', up);
    renderSteps();
    ui.rows.push({ steps, renderSteps, nameK });
    grid.append(h('div', { class: 'seqRow' }, h('div', { class: 'seqHead' }, nameK, oct), steps, h('div', { class: 'seqTail' }, minus, lenV, plus, mute)));
  });
  const tools = h('div', { class: 'row mt' },
    choice({ notes: 'Notes', chance: 'Chance', vel: 'Velocity' }, R.edit, v => { R.edit = v; say(v === 'notes' ? 'Click to add or remove a step. Drag a step up or down to change its note.' : v === 'chance' ? 'Drag a step up or down: how likely it is to play (red fill).' : 'Drag a step up or down to change how loud it plays.', 3500); }, { cls: 'grow' }),
    h('div', { class: 'keys', style: { width: '420px' } },
      key('5·7·11', { cls: 'nol c', title: 'Set lengths 20, 28, 44 steps: loops that never line up', onClick: () => { [20, 28, 44].forEach((l, i) => SEQ.tracks[i].len = l); ui.rows.forEach(r => r.renderSteps()); rebuildLens(); saveSeq(); say('Loops of 5, 7 and 11 bars: they drift against each other, never repeating the same way.', 4000); } }),
      key('Surprise', { cls: 'nol c', onClick: surprise }),
      key('Clear', { cls: 'nol c', onClick: () => { SEQ.tracks.forEach(t => t.steps.forEach(s => s.on = false)); ui.rows.forEach(r => r.renderSteps()); saveSeq(); } }),
      key('Reset', { cls: 'nol c', title: 'Back to the example song', onClick: () => { Object.assign(SEQ, defaultSeq()); ui.seqHost.replaceChildren(buildSeq()); saveSeq(); } })));
  return h('div', {}, grid, tools);
}
function rebuildLens() { ui.seqHost.replaceChildren(buildSeq()); }
function surprise() {
  const r = Math.random; SEQ.seed = Math.floor(r() * 1e6);
  SEQ.tracks.forEach((tr, i) => { const perc = tr.inst.startsWith('perc'), dens = perc ? .3 : [.3, .22, .06, .12][i] || .2; let d = Math.floor(r() * 5);
    tr.steps.forEach((s, k) => { s.on = r() < dens * (k % 2 ? .6 : 1.3); d = clamp(d + [-2, -1, 0, 1, 1, 2][Math.floor(r() * 6)], -2, 9); s.n = perc ? 0 : d; s.p = r() < .4 ? .5 + r() * .4 : 1; s.v = .4 + r() * .45; }); });
  ui.rows.forEach(r => r.renderSteps()); saveSeq(); say('New pattern. Same instruments, new notes and chances.');
}

function buildTape() {
  ui.recBtns = []; ui.tapeCv = [];
  const rows = h('div', { class: 'col' });
  for (let i = 0; i < NT; i++) {
    const cv = h('canvas', {}), rb = key('● ' + (i + 1), { cls: 'nol c', title: `Record tape ${i + 1}`, onClick: () => tapeRecord(i) });
    const mb = key('Mute', { cls: 'sm', on: false, onClick: (e, b) => { const c = E.ch['tape' + (i + 1)]; ensure(); c.m = !c.m; b.setOn(c.m); applyMix(); saveMix(); } });
    const cb = key('Clear', { cls: 'sm', onClick: () => { if (!TP.bufs[i]) return; if (!confirm(`Clear tape ${i + 1}?`)) return; TP.bufs[i] = null; saveTape(i); drawTapes(); } });
    ui.recBtns.push(rb); ui.tapeCv.push(cv);
    rows.append(h('div', { class: 'tapeRow' }, rb, cv, mb, cb));
  }
  ui.tPlay = key('Play tapes', { cls: 'dk nol c', onClick: () => TP.playing ? tapeStop() : playTapes(ensure().currentTime + .05) });
  const inK = key('Input', { on: !!E.input, title: 'Bring in the FM-1 or any synth through an audio interface', onClick: async (e, b) => { if (E.input) { inputOff(); b.setOn(false); return; } const ok = await inputOn(); b.setOn(ok); say(ok ? 'Input on: it is recorded with everything else. Turn up the Input fader in the Mixer to hear it (use headphones).' : 'Could not open the audio input.', 5000); } });
  const loopK = key('Loop', { on: TP.loop, onClick: (e, b) => { TP.loop = !TP.loop; b.setOn(TP.loop); } });
  const saveK = key('To library', { cls: 'nol c', title: 'Save every tape as a sound in your Library', onClick: async () => { let n = 0; for (let i = 0; i < NT; i++) if (TP.bufs[i]) { await addSound({ name: `Tape ${i + 1} · ${stamp()}`, kind: 'rec' }, TP.bufs[i]); n++; } say(n ? `${n} tape(s) saved in your Library.` : 'No tapes yet.'); } });
  return h('div', {}, rows, h('div', { class: 'keys mt' }, ui.tPlay, loopK, inK, saveK,
    key('Export mix', { cls: 'or nol c', onClick: () => exportAll(false) }), key('Mix + stems', { cls: 'nol c', title: 'ZIP: mix, one WAV per tape and per sequencer track, credits and the session recipe', onClick: () => exportAll(true) })),
    h('p', { class: 'muted mt' }, 'Tap ● to record what you hear (Temari, Keys, Studio, Seq, Field, Library, Input) while the other tapes play. Up to 5 minutes per tape. Tapes are kept on this computer.'));
}
function drawTapes() {
  (ui.tapeCv || []).forEach((cv, i) => {
    const w = cv.clientWidth * 2 || 600, hh = cv.clientHeight * 2 || 84; if (cv.width !== w) { cv.width = w; cv.height = hh; }
    const g = cv.getContext('2d'); g.fillStyle = '#050505'; g.fillRect(0, 0, w, hh);
    const b = TP.bufs[i], cols = Math.floor(w / 8), rows = Math.floor(hh / 8);
    for (let c = 0; c < cols; c++) {
      let m = 0; if (b) { const d = b.getChannelData(0), a = Math.floor(c / cols * d.length), z = Math.floor((c + 1) / cols * d.length); for (let k = a; k < z; k += 32) m = Math.max(m, Math.abs(d[k])); }
      const hgt = Math.round(Math.min(1, m * 1.4) * rows / 2);
      for (let r = 0; r < rows; r++) { const on = Math.abs(r - rows / 2 + .5) < hgt; g.fillStyle = on ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.06)'; g.fillRect(c * 8 + 1.5, r * 8 + 1.5, 5, 5); }
    }
    if (!b) { g.fillStyle = 'rgba(255,255,255,.35)'; g.font = '800 22px Doto, monospace'; g.fillText('EMPTY', 14, hh / 2 + 8); }
  });
}

function buildMixer() {
  ensure(); ui.meters = [];
  const strips = h('div', { class: 'mixer' });
  CHANNELS.forEach(([k, n]) => {
    const c = E.ch[k], m = h('i'), meter = h('div', { class: 'meter' }, m); ui.meters.push([c.meter, m]);
    const fd = fader({ value: c.vol, label: n, onInput: v => { c.vol = v; applyMix(); saveMix(); } });
    const pn = knob({ min: -1, max: 1, value: c.p, size: 'sm', def: 0, fmt: v => v < -.05 ? 'L' + Math.round(-v * 100) : v > .05 ? 'R' + Math.round(v * 100) : 'C', onInput: v => { c.p = v; applyMix(); saveMix(); } });
    strips.append(h('div', { class: 'strip' }, h('div', { class: 'nm' }, n), pn, h('div', { class: 'fadRow' }, fd, meter),
      key('M', { cls: 'sm', on: c.m, onClick: (e, b) => { c.m = !c.m; b.setOn(c.m); applyMix(); saveMix(); } }),
      key('S', { cls: 'sm', on: c.s, onClick: (e, b) => { c.s = !c.s; b.setOn(c.s); applyMix(); saveMix(); } })));
  });
  const mm = h('i'); ui.meters.push([E.analyser, mm]);
  const fx = h('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 4px' } },
    knob({ label: 'Chorus', value: S.fx.chorus, onInput: v => setFx({ chorus: v }) }),
    knob({ label: 'Echo', value: S.fx.delay, onInput: v => setFx({ delay: v }) }),
    knob({ label: 'Plate', value: S.fx.reverb, onInput: v => setFx({ reverb: v }) }),
    knob({ label: 'Tape', value: S.fx.tape, color: 'r', onInput: v => setFx({ tape: v }) }),
    h('div', { style: { gridColumn: 'span 2' } }, key('Dark echo', { cls: 'sm', on: !!S.fx.dark, title: 'Dark echo: each repeat gets softer and darker', onClick: (e, b) => { setFx({ dark: S.fx.dark ? 0 : 1 }); b.setOn(S.fx.dark); } })));
  ui.masterFader = fader({ value: S.master, label: 'Master', onInput: v => { setMaster(v); emit('master', v); } });
  strips.append(h('div', { class: 'strip master' }, h('div', { class: 'nm' }, 'Master'), fx, h('div', { class: 'fadRow' }, ui.masterFader, h('div', { class: 'meter' }, mm))));
  return strips;
}

// ---------- screen ----------
function drawScreen(now) {
  const d = ui.dot; if (!d) return; d.clear();
  d.text(String(S.bpm), 1, 1); d.text('BPM', 1 + 4 * String(S.bpm).length + 1, 1, .45);
  d.text((moodNames[S.mood] || '').toUpperCase(), 1, 8, .7);
  if (TP.rec >= 0 && E.ctx) { const s = Math.max(0, E.ctx.currentTime - TP.recT0); d.text('REC ' + Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'), 1, 15, 1, 1); }
  else d.text(R.playing ? 'PLAY' : 'STOP', 1, 15, R.playing ? 1 : .4, R.playing ? 1 : 0);
  const x0 = 30, w = d.cols - x0 - 1;
  if (E.ctx) { const t = E.ctx.currentTime; while (R.queue.length && R.queue[0].t <= t) { const q = R.queue.shift(); R.pos[q.i] = q.idx; if (q.hit) R.flash = R.flash || {}, R.flash[q.i] = now; } }
  SEQ.tracks.forEach((tr, i) => {
    const y = 1 + i * 3.3; const L = tr.len, cell = w / L;
    for (let k = 0; k < L; k++) { const s = tr.steps[k], x = x0 + Math.floor(k * cell); if (s.on) d.set(x, y, tr.mute ? .2 : .55); else d.set(x, y, .12); }
    if (R.playing) { const x = x0 + Math.floor(R.pos[i] * cell), f = R.flash && R.flash[i] && now - R.flash[i] < 160; d.set(x, y, 1, 1); d.set(x, y + 1, f ? 1 : .5, 1); }
  });
  d.render();
  // highlight playing step in the grid
  if (ui.rows && R.playing) ui.rows.forEach((r, i) => { const c = r.steps.children[R.pos[i]]; if (r.last && r.last !== c) r.last.classList.remove('ph'); if (c) c.classList.add('ph'); r.last = c; });
  else if (ui.rows) ui.rows.forEach(r => { if (r.last) { r.last.classList.remove('ph'); r.last = null; } });
  (ui.meters || []).forEach(([an, el]) => { el.style.height = Math.min(100, level(an) * 110) + '%'; });
}

export function initTracks(view) {
  const cv = h('canvas', { class: 'dots', style: { height: '118px' } });
  ui.play = key('Play', { cls: 'dk big nol', onClick: () => seqPlay() });
  const bpmK = knob({ label: 'Tempo', min: 40, max: 160, value: S.bpm, step: 1, color: 'r', onInput: v => setBpm(v) });
  on('bpm', v => bpmK.set(v));
  const swing = knob({ label: 'Swing', value: SEQ.swing, onInput: v => { SEQ.swing = v; saveSeq(); } });
  const moodC = choice(moodNames, S.mood, v => { S.mood = v; emit('mood', v); pick(moodNames[v]); }, { main: 5 });
  on('mood', v => moodC.set(v));
  const sync = key('MIDI clock in', { on: MIDI.followClock, title: 'Follow the tempo and start/stop of an external MIDI clock (FM-1)', onClick: (e, b) => { MIDI.followClock = !MIDI.followClock; b.setOn(MIDI.followClock); say(MIDI.followClock ? 'Following MIDI clock: press play on the FM-1.' : 'Internal clock.'); } });
  const clk = key('Clock out', { on: MIDI.clockOut, title: 'Send MIDI clock to the FM-1 so it plays in time', onClick: (e, b) => { MIDI.clockOut = !MIDI.clockOut; b.setOn(MIDI.clockOut); } });
  ui.seqHost = h('div', {}, buildSeq());
  const pages = { seq: ui.seqHost, tape: buildTape(), mix: h('div', {}) };
  let mixBuilt = false;
  const host = h('div', { class: 'mt' }, pages.seq);
  const tabs = choice({ seq: 'Sequencer', tape: 'Tape', mix: 'Mixer' }, 'seq', v => { if (v === 'mix' && !mixBuilt) { pages.mix.append(buildMixer()); mixBuilt = true; } host.replaceChildren(pages[v]); if (v === 'tape') requestAnimationFrame(drawTapes); }, { cls: 'tabs' });
  view.append(device({ name: 'tracks', sub: 'sequencer · tape · mixer', cls: 'trDev', ports: [{ t: 'midi in' }, { t: 'clock', c: 'blk' }, { t: 'line in' }, { t: 'out', c: 'hot' }] },
    h('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto', gap: '18px', alignItems: 'center' } },
      cv, h('div', { class: 'row', style: { gap: '14px' } }, bpmK, swing, h('div', { class: 'col', style: { width: '120px' } }, ui.play))),
    h('div', { class: 'row mt' }, h('div', { class: 'grow' }, moodC), h('div', { class: 'keys', style: { width: '300px' } }, sync, clk)),
    h('div', { class: 'mt' }, tabs), host));
  ui.dot = new DotScreen(cv, { cols: 140 });
  const loop = now => { if (S.tab === 'tracks') drawScreen(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  loadTapes();
  on('tab', t => { if (t === 'tracks') requestAnimationFrame(drawTapes); });
}
export const tracksAPI = { seqPlay, exportAll, get playing() { return R.playing; }, record: tapeRecord, stopRecord: tapeStopRec, playTapes: () => playTapes(ensure().currentTime + .05), stopTapes: tapeStop, SEQ };
