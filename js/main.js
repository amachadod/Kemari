// KEMARI — the big brother of Temari. App shell: intro, side rail, looks, status capsule, keyboard + MIDI routing.
import { S, LOOKS, save, on, emit, h } from './core/state.js';
import { DotScreen, glyphDots } from './core/dots.js';
import { say, knob } from './core/ui.js';
import { E, ensure, setMaster, setBpm, level } from './audio/engine.js';
import { moodNames } from './audio/scales.js';
import { PRESETS, Poly, setSampleSource } from './audio/synth.js';
import { initMidi, MIDI } from './midi.js';
import { bufferSync, getBuffer } from './store.js';
import { getPatch, allPatches } from './patches.js';
import { IN } from './instrument.js';
import { initTemari } from './tabs/temari.js';
import { initTracks, tracksAPI } from './tabs/tracks.js';
import { initStudio, studio } from './tabs/studio.js';
import { initSound } from './tabs/sound.js';
import { initLibrary } from './tabs/library.js';
import { initVideo } from './tabs/video.js';
import { initField, field } from './tabs/field.js';
import './actions.js';
import { initBgDots, setBgDots } from './core/bgdots.js';

const ICONS = {
  temari: ['..###..', '.#...#.', '#..#..#', '#.###.#', '#..#..#', '.#...#.', '..###..'],
  keys: ['.......', '#######', '#.#.#.#', '#.#.#.#', '#######', '#######', '.......'],
  studio: ['.......', '....#..', '.#..#..', '.#..#.#', '##.##.#', '#######', '.......'],
  tracks: ['#####..', '.......', '..#####', '.......', '####...', '.......', '.######'],
  sound: ['.......', '..#....', '.#.#...', '#...#.#', '.....#.', '.......', '.......'],
  library: ['###.###', '#.#.#.#', '###.###', '.......', '###.###', '#.#.#.#', '###.###'],
  video: ['#######', '#.....#', '#.#...#', '#.##..#', '#.#...#', '#.....#', '#######'],
  field: ['##...##', '##...##', '.#...#.', '.#...#.', '..#.#..', '...#...', '.......'],
  zen: ['.......', '..###..', '.#####.', '.#####.', '.#####.', '..###..', '.......'],
};
const TABS = [['temari', 'Temari'], ['keys', 'Temari Keys'], ['studio', 'Studio'], ['tracks', 'Tracks'], ['sound', 'Sound'], ['library', 'Library'], ['video', 'Video synth'], ['field', 'Field'], ['zen', 'Zen']];
const icon = rows => `<svg viewBox="0 0 7 7" aria-hidden="true">${rows.map((r, y) => [...r].map((c, x) => c === '#' ? `<circle cx="${x + .5}" cy="${y + .5}" r=".36"/>` : '').join('')).join('')}</svg>`;
const views = {};
let soundTab = null;

// ---------- tabs ----------
function goTab(id) {
  if (!TABS.some(t => t[0] === id)) id = 'temari';
  S.tab = id; save();
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.dataset.view === id));
  document.querySelectorAll('#railTabs .rk').forEach(b => b.setAttribute('aria-current', b.dataset.tab === id ? 'true' : 'false'));
  emit('tab', id); capPick(TABS.find(t => t[0] === id)[1]);
}
function buildRail() {
  const host = document.getElementById('railTabs');
  TABS.forEach(([id, n], i) => {
    const b = h('button', { class: 'rk', 'data-tab': id, 'aria-label': n, html: icon(ICONS[id]) });
    b.append(h('span', { class: 'tip glass' }, n, h('kbd', {}, 'Alt ' + (i + 1))));
    b.addEventListener('click', () => goTab(id)); host.append(b);
  });
  // master volume, small knob at the bottom of the rail
  const mk = knob({ min: 0, max: 1, value: S.master, size: 'sm', fmt: () => '', onInput: v => { setMaster(v); capPick('VOL ' + Math.round(v * 100)); } });
  mk.querySelector('.val').remove(); mk.knob.title = 'Master volume';
  document.getElementById('masterKnob').append(mk);
  on('master', v => mk.set(v));
}

// ---------- looks ----------
function setLook(v) {
  if (!LOOKS[v]) return; S.look = v; save(); document.body.dataset.look = v;
  document.querySelector('meta[name=theme-color]').content = { glyph: '#e9e9e6', void: '#0e0e0e', alu: '#d9dadc', balu: '#1c1d20' }[v];
  document.querySelector('#lookBtn .swatch').className = 'swatch sw-' + v;
  document.querySelectorAll('#looks button').forEach(b => b.setAttribute('aria-checked', b.dataset.look === v ? 'true' : 'false'));
  emit('look', v);
}
function buildLooks() {
  const pop = document.getElementById('looks');
  Object.entries(LOOKS).forEach(([k, l]) => { const b = h('button', { role: 'menuitemradio', 'data-look': k }, h('i', { class: 'sw-' + k }), l.n); b.onclick = () => { setLook(k); pop.classList.remove('show'); capPick(l.n); }; pop.append(b); });
  const btn = document.getElementById('lookBtn');
  btn.onclick = e => { e.stopPropagation(); const r = btn.getBoundingClientRect(); pop.style.top = (r.top - 20) + 'px'; pop.classList.toggle('show'); };
  addEventListener('pointerdown', e => { if (!pop.contains(e.target) && e.target !== btn && !btn.contains(e.target)) pop.classList.remove('show'); });
}

// ---------- status capsule (dot LCD) ----------
let capDot, capPickT = 0, capPickName = '';
function capPick(name) { capPickName = String(name); capPickT = performance.now(); }
on('pick', p => capPick(p.name));
function drawCap(now) {
  const d = capDot; d.clear();
  const tab = TABS.find(t => t[0] === S.tab)[1];
  if (now - capPickT < 1400 && capPickName) d.text(capPickName.slice(0, 18), 1, 1);
  else { let x = d.text(tab.replace('Temari ', ''), 1, 1); x = d.text(S.bpm + '', x + 3, 1, .5); d.text((moodNames[S.mood] || '').slice(0, 7), x + 3, 1, .5); }
  if (tracksAPI.playing) d.set(d.cols - 12, 3, 1, 1);
  const lv = E.analyser ? Math.min(1, level(E.analyser) * 1.2) : 0;
  for (let i = 0; i < 8; i++) d.set(d.cols - 9 + i, 5, i / 8 < lv ? 1 : .08, i > 5 && i / 8 < lv ? 1 : 0);
  d.render('#050505');
}

// ---------- intro: 蹴鞠 in dots, falls and bounces like a ball ----------
async function intro() {
  const el = document.getElementById('intro'), cv = document.getElementById('introCv');
  const N = 61, size = Math.round(Math.min(innerWidth, innerHeight) * .62 * Math.min(2, devicePixelRatio || 1)); cv.width = cv.height = size;
  const g = cv.getContext('2d'), cw = size / N;
  let pts = []; try { pts = await glyphDots('蹴鞠', 49, 24); } catch (e) {}
  if (pts.length < 40) { finishSoon = true; }
  const dots = pts.map(([x, y]) => ({ x: 6 + x, y: 17 + y, v: 0, d: Math.random() * 700, b: 0 }));
  let finishSoon = false; let t0 = performance.now(), fall = 1900, chimed = false, done = false;
  const bells = new Poly(() => ensure(), () => E.ch.synth.input, () => PRESETS.bells);
  const chime = () => { if (chimed) return; chimed = true; ensure(); const c = E.ctx, t = c.currentTime + .03; [[72, 0], [76, .26], [79, .52]].forEach(([m, dt]) => bells.on(m, .5, t + dt)); const e = performance.now() - t0; if (e < fall) fall = Math.max(e + 800, 1300); };
  el.addEventListener('pointerdown', () => { if (chimed) finish(); else chime(); });
  const finish = () => { if (done) return; done = true; el.classList.add('out'); setTimeout(() => el.remove(), 700); };
  addEventListener('keydown', function k(e) { if (e.key === 'Escape' || e.key === 'Enter') { finish(); removeEventListener('keydown', k); } });
  const floor = 52; if (finishSoon) fall = 400;
  const frame = now => {
    if (done) return; const t = now - t0; g.fillStyle = '#050505'; g.fillRect(0, 0, size, size);
    const gap = cw * .16, s = cw - 2 * gap;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (Math.hypot(x + .5 - N / 2, y + .5 - N / 2) > N / 2) continue; g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(x * cw + gap, y * cw + gap, s, s); }
    const ft = t - fall;
    dots.forEach(p => {
      let a = Math.min(1, Math.max(0, (t - p.d) / 300)), y = p.y;
      if (ft > 0) { if (ft > p.d * .3) { p.v += .045 * (16 / 16); p.y += p.v; if (p.y > floor) { p.y = floor - (p.y - floor) * .4; p.v = -p.v * .45; p.b++; } } y = p.y; a *= Math.max(0, 1 - Math.max(0, ft - 900) / 700); }
      if (a > 0) { g.fillStyle = `rgba(255,255,255,${.25 + .75 * a})`; g.fillRect(p.x * cw + gap, Math.round(y) * cw + gap, s, s); }
    });
    if (ft > 1650) { finish(); return; }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

// ---------- computer keyboard ----------
function keyTarget() { if (S.tab === 'sound' && soundTab) return soundTab.keyboard; if (S.tab === 'field' && field.keyboard) return field.keyboard; return studio.keyboard; }
const held = new Set();
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
  if (e.altKey && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); goTab(TABS[+e.code.slice(5) - 1][0]); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') { document.querySelectorAll('.kmenu').forEach(m => m.remove()); document.getElementById('looks').classList.remove('show'); }
  if (['temari', 'keys', 'zen'].includes(S.tab)) return; // Temari handles its own keys
  if (S.tab === 'tracks' && e.code === 'Space') { e.preventDefault(); tracksAPI.seqPlay(); return; }
  const ch = e.key.toLowerCase();
  if (ch === 'z' || ch === 'x') { if (!e.repeat) { studio.octave(ch === 'z' ? -1 : 1); capPick('OCT ' + (IN.octave > 0 ? '+' : '') + IN.octave); } return; }
  if (e.repeat || held.has(ch)) return;
  const kb = keyTarget(); if (kb && kb.pcKey(ch, true)) { held.add(ch); ensure(); }
});
addEventListener('keyup', e => { const ch = e.key.toLowerCase(); if (!held.has(ch)) return; held.delete(ch); const kb = keyTarget(); kb && kb.pcKey(ch, false); });
addEventListener('blur', () => { held.forEach(ch => { const kb = keyTarget(); kb && kb.pcKey(ch, false); }); held.clear(); });

// ---------- boot ----------
function boot() {
  setSampleSource(bufferSync);
  document.body.dataset.look = S.look;
  initTemari(goTab);
  buildRail(); buildLooks(); setLook(S.look);
  initBgDots();
  const db = document.getElementById('dotsBtn'), syncDots = () => db.setAttribute('aria-pressed', S.bgDots ? 'true' : 'false');
  db.addEventListener('click', () => { setBgDots(!S.bgDots); capPick(S.bgDots ? 'DOTS ON' : 'DOTS OFF'); if (S.bgDots) say('Dots background: the whole desk dances with the music you make in any section.', 3500); });
  on('bgdots', syncDots); syncDots();
  const view = id => document.querySelector(`.view[data-view="${id}"]`);
  initStudio(view('studio'));
  initTracks(view('tracks'));
  soundTab = initSound(view('sound'));
  initLibrary(view('library'));
  initVideo(view('video'));
  initField(view('field'));
  capDot = new DotScreen(document.getElementById('capLcd'), { cols: 88, rows: 7, gap: .2 });
  document.getElementById('cap').addEventListener('click', () => say('Alt + 1–9 switches sections · Z / X change octave · A–\' play notes · Space plays the song in Tracks · Esc closes menus.', 6000));
  const loop = now => { drawCap(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  on('gotab', goTab); on('altdigit', n => goTab(TABS[n - 1][0])); on('setlook', setLook); on('setbpm', setBpm);
  on('look', () => {}); on('mood', v => { save(); });
  // sampler patches need their sounds decoded once audio is running
  on('audio', () => { const ids = new Set(Object.keys(allPatches()).map(k => getPatch(k)).filter(p => p.mode === 'sample' && p.sample != null).map(p => p.sample)); ids.forEach(id => getBuffer(id).catch(() => {})); });
  // MIDI (FM-1): light up the dot when something is connected
  initMidi().then(ok => { if (!ok) return; on('midi:devices', names => { const d = document.getElementById('midiDot'); d.classList.toggle('on', names.length > 0); d.title = names.length ? 'MIDI: ' + names.join(', ') : 'No MIDI device'; if (names.length) say('MIDI: ' + names.join(', '), 2500); }); const names = MIDI.inputs.map(i => i.name); emit('midi:devices', names); });
  on('midi:any', () => { const d = document.getElementById('midiDot'); d.classList.add('blink'); clearTimeout(d._t); d._t = setTimeout(() => d.classList.remove('blink'), 80); });
  // resume audio on the first gesture anywhere
  addEventListener('pointerdown', () => { if (E.ctx && E.ctx.state !== 'running') E.ctx.resume(); }, { capture: true });
  goTab(S.tab);
  intro();
  if (!S.seenIntro) { S.seenIntro = true; save(); setTimeout(() => say('Welcome to Kemari. Temari lives inside; the rail on the left opens Studio, Tracks, Sound, Library, Video, Field and Zen.', 6500), 3600); }
}
boot();
