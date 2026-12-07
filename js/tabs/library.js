// LIBRARY: every sound you record, upload or render; found-object sampler; photo/video -> sound; Freesound browser.
import { S, save, on, emit, h, clamp } from '../core/state.js';
import { device, key, knob, choice, say, pick, download, pickFile } from '../core/ui.js';
import { DotScreen } from '../core/dots.js';
import { E, ensure, playBuffer, decode } from '../audio/engine.js';
import { moodNames } from '../audio/scales.js';
import { newPatch, wavetableFrom } from '../audio/synth.js';
import { wavFromBuffer, finish } from '../audio/wav.js';
import { peaks, analyse } from '../audio/analyse.js';
import { photoToSound, wavetableFromImage, loadImage, analyseVideo, videoToSound, grid } from '../audio/convert.js';
import { addSound, listSounds, removeSound, updateSound, getBuffer, creditsText, used } from '../store.js';
import { savePatch, newId, setCurrent, getPatch, current } from '../patches.js';

let ui = {}, playing = null, filter = 'all';
export const lib = {};

function stopPlay() { if (playing) { playing.p.stop(.05); playing.btn && playing.btn.classList.remove('on'); playing.btn && (playing.btn.textContent = '▶'); playing = null; } }
async function play(id, btn) {
  if (playing && playing.id === id) { stopPlay(); return; }
  stopPlay(); ensure(); const b = await getBuffer(id); if (!b) return; used.add(id);
  const p = playBuffer(b, 'lib'); playing = { id, p, btn }; if (btn) { btn.classList.add('on'); btn.textContent = '■'; }
  p.src.onended = () => { if (playing && playing.id === id) stopPlay(); };
}
export async function useAsInstrument(id, name) {
  await getBuffer(id); const pid = newId(name + ' keys'); const p = newPatch({ n: (name || 'Sample').slice(0, 18), mode: 'sample', sample: id, root: 60, gain: .8, aenv: { a: .005, d: 1, s: 1, r: .6 }, flt: { type: 'lowpass', cut: 16000, res: .5, env: 0, key: 0 } });
  savePatch(pid, p); setCurrent(pid); say(`"${name}" now plays across the keyboard (Studio, Sound, FM-1). C4 = its own pitch.`, 4500);
}
async function asWavetable(id, name) {
  const b = await getBuffer(id); if (!b) return; const pid = newId(name + ' wave');
  const p = newPatch({ n: (name || 'Wave').slice(0, 16) + ' wave', wt: wavetableFrom(b), osc: [{ w: 'wt', lv: .9 }, { w: 'sine', lv: .2, oct: -1 }], uni: { n: 3, det: 10, spread: .7 }, flt: { type: 'lowpass', cut: 3000, res: .6, env: 1200, key: .4 }, aenv: { a: .05, d: 1, s: .7, r: 1.8 } });
  savePatch(pid, p); setCurrent(pid); say(`New instrument "${p.n}": a wave made from your sound. Try it in Studio.`, 4500);
}

async function renderList() {
  const list = (await listSounds()).filter(r => filter === 'all' || (filter === 'mine' ? ['rec', 'upload', 'found'].includes(r.kind) : filter === 'fs' ? r.kind === 'freesound' : ['render', 'photo', 'video', 'field'].includes(r.kind)));
  ui.list.innerHTML = '';
  if (!list.length) { ui.list.append(h('p', { class: 'muted', style: { padding: '20px' } }, filter === 'all' ? 'Nothing here yet. Record a sound, upload a file, find one on Freesound, or save a bed/SFX from Studio.' : 'Nothing in this group yet.')); return; }
  for (const r of list) {
    const pl = h('button', { class: 'pl', 'aria-label': 'Play ' + r.name }, '▶'); pl.onclick = () => play(r.id, pl);
    const cv = h('canvas', {});
    const lic = r.kind === 'freesound' ? `${r.author} · ${r.license}` : r.kind === 'render' ? 'Made in Kemari' : r.kind === 'photo' ? 'From a photo' : r.kind === 'video' ? 'From a video' : r.kind === 'field' ? 'Field recording' : 'Yours';
    const more = key('···', { cls: 'nol', title: 'More', onClick: (e, b) => menu(b, r) });
    ui.list.append(h('div', { class: 'snd' }, pl, h('div', { style: { minWidth: 0 } }, h('div', { class: 'nm' }, r.name), h('div', { class: 'meta' }, `${lic}${r.duration ? ' · ' + r.duration.toFixed(1) + ' s' : ''}`), cv),
      h('div', { class: 'acts' }, key('Keys', { title: 'Play it across the keyboard', onClick: () => useAsInstrument(r.id, r.name) }), more)));
    getBuffer(r.id).then(b => { if (!b) return; if (!r.duration) updateSound(r.id, { duration: b.duration }); const w = cv.clientWidth * 2 || 300; cv.width = w; cv.height = 32; const g = cv.getContext('2d'), pk = peaks(b, Math.floor(w / 6)); g.fillStyle = getComputedStyle(document.body).getPropertyValue('--lab'); pk.forEach((v, i) => { const hh = Math.max(2, Math.round(v * 28 / 4) * 4); g.fillRect(i * 6, 16 - hh / 2, 4, hh); }); }).catch(() => {});
  }
}
function menu(anchor, r) {
  document.querySelectorAll('.kmenu').forEach(m => m.remove());
  const rc = anchor.getBoundingClientRect(), m = h('div', { class: 'kmenu glass', style: { position: 'fixed', right: (innerWidth - rc.right) + 'px', top: (rc.bottom + 6) + 'px', zIndex: 80, padding: '8px', borderRadius: '16px', display: 'grid', gap: '6px', width: '200px' } });
  const close = () => m.remove();
  [['Make wavetable', () => asWavetable(r.id, r.name)], ['Rename', async () => { const n = prompt('Name', r.name); if (n) await updateSound(r.id, { name: n.slice(0, 60) }); }],
   ['Download', async () => { const b = await getBuffer(r.id); download(r.blob.type.includes('wav') ? r.blob : wavFromBuffer(b), r.name.replace(/[^\w\- ]+/g, '').trim() + (r.blob.type.includes('mpeg') ? '.mp3' : '.wav')); }],
   ['Analyse', async () => { const b = await getBuffer(r.id); const a = analyse(b); say(`${a.duration}s · peak ${a.peakDb} dB · ~${a.lufs} LUFS · attack ${a.attackMs} ms · brightness ${a.brightnessHz} Hz${a.pitchHz ? ' · pitch ~' + a.pitchHz + ' Hz' : ''}`, 6000); }],
   ...(r.url ? [['Open source page', () => open(r.url, '_blank', 'noopener')]] : []),
   ['Delete', async () => { if (confirm(`Delete "${r.name}"?`)) { stopPlay(); await removeSound(r.id); } }]].forEach(([t, f]) => m.append(key(t, { cls: 'sm', onClick: () => { close(); f(); } })));
  document.body.append(m);
  setTimeout(() => addEventListener('pointerdown', function off(e) { if (!m.contains(e.target)) { m.remove(); removeEventListener('pointerdown', off, true); } }, true), 0);
}

// ---------- record / found object ----------
const REC = { mr: null, chunks: [], t0: 0, last: null };
function trimSilence(b, thr = .02) {
  const d = b.getChannelData(0); let a = 0, z = d.length - 1; while (a < d.length && Math.abs(d[a]) < thr) a++; while (z > a && Math.abs(d[z]) < thr * .5) z--;
  a = Math.max(0, a - Math.floor(b.sampleRate * .005)); z = Math.min(d.length, z + Math.floor(b.sampleRate * .05));
  const o = new AudioBuffer({ length: Math.max(1, z - a), numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
  for (let c = 0; c < b.numberOfChannels; c++) o.getChannelData(c).set(b.getChannelData(c).subarray(a, z)); return finish(o, { peak: .9, fadeOut: .03 });
}
async function recToggle(btn, found) {
  if (REC.mr) { REC.mr.stop(); return; }
  ensure();
  let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); } catch (e) { say('Microphone blocked. Allow it in the browser to record.'); return; }
  REC.chunks = []; REC.mr = new MediaRecorder(st); REC.t0 = performance.now(); btn.classList.add('live'); btn.textContent = 'Stop';
  REC.mr.ondataavailable = e => e.data.size && REC.chunks.push(e.data);
  REC.mr.onstop = async () => {
    st.getTracks().forEach(t => t.stop()); btn.classList.remove('live'); btn.textContent = found ? 'Record object' : 'Record'; const mr = REC.mr; REC.mr = null;
    const blob = new Blob(REC.chunks, { type: mr.mimeType || 'audio/webm' }); let b = await decode(await blob.arrayBuffer());
    if (found) b = trimSilence(b);
    const name = (found ? 'Found ' : 'Recording ') + new Date().toLocaleTimeString().slice(0, 5);
    const id = await addSound({ name, kind: found ? 'found' : 'rec', duration: b.duration }, b); REC.last = id;
    if (found) { await useAsInstrument(id, name); say('Your object is now an instrument: play it in Studio or with the FM-1.', 4500); } else say('Saved in your Library.');
  };
  REC.mr.start(250); if (found) setTimeout(() => REC.mr && REC.mr.stop(), 3000);
  say(found ? 'Tap, knock or ring an object near the mic (3 seconds).' : 'Recording… press Stop when you are done.');
}
function recPanel() {
  const cv = h('canvas', { class: 'dots', style: { height: '90px' } });
  const rec = key('Record', { cls: 'or big nol' }); rec.onclick = () => recToggle(rec, false);
  const obj = key('Record object', { cls: 'big nol' }); obj.onclick = () => recToggle(obj, true);
  const up = key('Upload', { cls: 'big nol', title: 'Audio or video files (only the sound is kept)', onClick: async () => { const f = await pickFile('audio/*,video/*'); if (!f) return; ensure(); try { const b = await decode(await f.arrayBuffer()); await addSound({ name: f.name.replace(/\.[^.]+$/, ''), kind: 'upload', duration: b.duration }, f.type.startsWith('audio') ? f : b); say('Added to your Library.'); } catch (e) { say('This file could not be read.'); } } });
  ui.recDot = new DotScreen(cv, { cols: 64, rows: 12 });
  return h('div', {}, cv, h('div', { class: 'keys mt' }, rec, obj, up),
    h('p', { class: 'muted mt' }, 'Record: anything, as long as you like. Record object: 3 seconds of a found object (a glass, a pan, keys); it is trimmed and becomes a playable instrument straight away. Upload: audio or video files.'));
}
function drawRec(now) {
  const d = ui.recDot; if (!d) return; d.clear();
  if (REC.mr) { const s = (now - REC.t0) / 1000; d.text('REC ' + s.toFixed(1), 2, 2, 1, 1); for (let c = 0; c < 64; c++) { const v = Math.abs(Math.sin(c * .7 + now / 120) * Math.sin(now / 300 + c * .13)); for (let y = 0; y < v * 4; y++) { d.set(c, 9 - y, .7); d.set(c, 9 + y, .4); } } }
  else { d.text('READY', 2, 2, .6); d.text('MIC', 2, 8, .3); }
  d.render();
}

// ---------- Freesound ----------
const FS = { results: [], hover: -1, sel: -1, audio: null };
const licName = u => /zero/.test(u) ? 'CC0' : /by-nc/.test(u) ? 'CC BY-NC' : /\/by\//.test(u) ? 'CC BY' : /sampling/i.test(u) ? 'Sampling+' : u;
const LIC_FILTER = { cc0: 'license:"Creative Commons 0"', by: '(license:"Creative Commons 0" OR license:"Attribution")', all: '' };
async function fsSearch(q) {
  if (!S.fsKey) { say('Add your free Freesound API key first (link below the box).'); return []; }
  const f = LIC_FILTER[S.fsLic] || '', url = `https://freesound.org/apiv2/search/text/?query=${encodeURIComponent(q)}&page_size=80&fields=id,name,username,license,duration,previews,url,num_downloads,tags,avg_rating${f ? '&filter=' + encodeURIComponent(f) : ''}&token=${encodeURIComponent(S.fsKey)}`;
  say('Searching Freesound…', 2000);
  try {
    const r = await fetch(url); if (r.status === 401) { say('Freesound says the API key is not valid.'); return []; } if (!r.ok) throw new Error(r.status);
    const j = await r.json(); return j.results || [];
  } catch (e) { say('Could not reach Freesound. Check your internet connection.'); return []; }
}
function fsLayout() {
  const R = FS.results; if (!R.length) return;
  const ld = R.map(r => Math.log(.2 + r.duration)), mn = Math.min(...ld), mx = Math.max(...ld) + 1e-6;
  const tags = {}; R.forEach(r => { const t = (r.tags || [])[0] || 'misc'; tags[t] = (tags[t] || 0) + 1; }); const order = Object.keys(tags).sort((a, b) => tags[b] - tags[a]);
  const maxDl = Math.max(...R.map(r => r.num_downloads || 1));
  R.forEach((r, i) => { const ti = order.indexOf((r.tags || [])[0] || 'misc'); r._x = .06 + .88 * (ld[i] - mn) / (mx - mn); r._y = .1 + .8 * ((ti % 8) / 7) + (Math.sin(i * 7.3) * .04); r._s = .4 + .6 * Math.sqrt((r.num_downloads || 1) / maxDl); r._t = (r.tags || [])[0] || ''; });
}
function drawFs() {
  const cv = ui.fsCv; if (!cv) return; const w = cv.clientWidth * 2, hh = cv.clientHeight * 2; if (!w) return; if (cv.width !== w) { cv.width = w; cv.height = hh; }
  const g = cv.getContext('2d'), cell = 14; g.fillStyle = '#050505'; g.fillRect(0, 0, w, hh);
  g.fillStyle = 'rgba(255,255,255,.05)'; for (let y = cell / 2; y < hh; y += cell) for (let x = cell / 2; x < w; x += cell) g.fillRect(x - 2, y - 2, 4, 4);
  if (!FS.results.length) { g.fillStyle = 'rgba(255,255,255,.45)'; g.font = '800 26px Doto, monospace'; g.fillText(S.fsKey ? 'SEARCH A SOUND: RIVER, TEMPLE BELL…' : 'ADD YOUR FREESOUND KEY TO START', 30, hh / 2); return; }
  g.font = '800 18px Doto, monospace';
  FS.results.forEach((r, i) => {
    const x = Math.round(r._x * w / cell) * cell + cell / 2, y = Math.round(r._y * hh / cell) * cell + cell / 2, s = 4 + r._s * 7, hot = i === FS.hover || i === FS.sel;
    g.fillStyle = hot ? '#ff2a33' : `rgba(255,255,255,${.45 + .55 * r._s})`; g.beginPath(); g.roundRect ? g.roundRect(x - s, y - s, s * 2, s * 2, s * .5) : g.rect(x - s, y - s, s * 2, s * 2); g.fill();
    if (hot) { g.fillStyle = '#fff'; g.fillText(r.name.slice(0, 32).toUpperCase(), Math.min(x + 14, w - 340), y - 12); }
  });
  g.fillStyle = 'rgba(255,255,255,.3)'; g.font = '800 15px Doto, monospace'; g.fillText('SHORT', 14, hh - 12); g.fillText('LONG', w - 60, hh - 12);
}
function fsAt(e) { const cv = ui.fsCv, rc = cv.getBoundingClientRect(), x = (e.clientX - rc.left) / rc.width, y = (e.clientY - rc.top) / rc.height; let best = -1, bd = .03; FS.results.forEach((r, i) => { const d = Math.hypot(r._x - x, (r._y - y) * .6); if (d < bd) { bd = d; best = i; } }); return best; }
function fsInfo() {
  const r = FS.results[FS.sel]; if (!r) { ui.fsInfo.innerHTML = '<span>Hover a dot to read it, click to hear it. Similar sounds (same first tag) sit on the same line; left is short, right is long.</span>'; return; }
  ui.fsInfo.replaceChildren(h('b', {}, r.name), h('br'), `${r.username} · ${licName(r.license)} · ${r.duration.toFixed(1)} s · ${(r.tags || []).slice(0, 5).join(', ')}`);
}
async function fsAdd(asKeys) {
  const r = FS.results[FS.sel]; if (!r) return say('Click a sound on the map first.');
  try {
    const res = await fetch(r.previews['preview-hq-mp3']); if (!res.ok) throw new Error(res.status); const blob = await res.blob(); ensure();
    const b = await decode(await blob.arrayBuffer());
    const id = await addSound({ name: r.name, kind: 'freesound', author: r.username, license: licName(r.license), url: r.url, tags: r.tags || [], duration: b.duration }, blob);
    say(`Added "${r.name}" by ${r.username} (${licName(r.license)}). Credits are kept for your exports.`, 4000);
    if (asKeys) useAsInstrument(id, r.name);
  } catch (e) { say('Could not download that preview.'); }
}
function fsPanel() {
  ui.fsCv = h('canvas', { class: 'fsMap' }); ui.fsInfo = h('div', { class: 'fsInfo mt' });
  const q = h('input', { class: 'lcdInput', placeholder: 'river · rain on tin roof · temple bell', 'aria-label': 'Search Freesound' });
  q.addEventListener('keydown', async e => { e.stopPropagation(); if (e.key === 'Enter' && q.value.trim()) { FS.results = await fsSearch(q.value.trim()); FS.sel = -1; fsLayout(); drawFs(); fsInfo(); if (FS.results.length) say(`${FS.results.length} sounds. Click a dot to listen.`); } });
  ui.fsCv.addEventListener('pointermove', e => { const i = fsAt(e); if (i !== FS.hover) { FS.hover = i; drawFs(); } });
  ui.fsCv.addEventListener('click', e => { const i = fsAt(e); if (i < 0) return; FS.sel = i; fsInfo(); drawFs(); if (FS.audio) FS.audio.pause(); FS.audio = new Audio(FS.results[i].previews['preview-hq-mp3']); FS.audio.volume = S.master; FS.audio.play().catch(() => {}); });
  const keyIn = h('input', { class: 'fld grow', type: 'password', placeholder: 'Freesound API key', value: S.fsKey, 'aria-label': 'Freesound API key' });
  keyIn.addEventListener('keydown', e => e.stopPropagation());
  keyIn.addEventListener('change', () => { S.fsKey = keyIn.value.trim(); save(); say(S.fsKey ? 'Key saved on this computer.' : 'Key removed.'); drawFs(); });
  const lic = choice({ cc0: 'CC0 only', by: 'CC0 + CC BY', all: 'All' }, S.fsLic, v => { S.fsLic = v; save(); say(v === 'cc0' ? 'CC0: free for anything, no credit needed.' : v === 'by' ? 'CC BY: free to use, but you must credit the author (Kemari writes the credits file).' : 'All licences, including non-commercial ones. Check each sound before using it in paid work.', 4500); });
  requestAnimationFrame(drawFs); fsInfo();
  return h('div', {}, q, h('div', { class: 'mt' }, lic), h('div', { class: 'mt' }, ui.fsCv), ui.fsInfo,
    h('div', { class: 'keys mt' }, key('Add to library', { cls: 'or nol c', onClick: () => fsAdd(false) }), key('Add + play on keys', { cls: 'nol c', onClick: () => fsAdd(true) })),
    h('div', { class: 'row mt' }, keyIn, h('a', { href: 'https://freesound.org/apiv2/apply', target: '_blank', rel: 'noopener', class: 'muted' }, 'Get a free key')),
    h('p', { class: 'muted' }, 'Previews are high-quality MP3s from freesound.org. Personal use of the API is free; selling Kemari would need a Freesound commercial licence.'));
}

// ---------- photo + video ----------
function photoPanel() {
  const cv = h('canvas', { class: 'dots', style: { height: '150px' } }); const d = new DotScreen(cv, { cols: 64, rows: 20 }); ui.photoDot = d;
  let img = null, res = null, mode = 'notes', len = 12;
  const show = () => { d.clear(); if (img) { const g = grid(img, 64, 20); for (let r = 0; r < 20; r++) for (let c = 0; c < 64; c++) { const v = g.lum[r * 64 + c]; if (v > .12) d.set(c, r, v); } } else d.textC('PICK A PHOTO', 8, .5); d.render(); };
  const pickK = key('Pick photo', { cls: 'or nol c', onClick: async () => { const f = await pickFile('image/*'); if (!f) return; img = await loadImage(f); show(); go(); } });
  const playK = key('Play', { cls: 'dk nol c', onClick: () => { if (!res) return; stopPlay(); ensure(); const p = playBuffer(res.buf, 'lib'); playing = { p }; } });
  const go = async () => { if (!img) return; ensure(); say('Turning the photo into sound…'); res = await photoToSound(img, { mode, len, patch: current() }); S.mood = res.mood; emit('mood', res.mood); stopPlay(); playing = { p: playBuffer(res.buf, 'lib') }; say(`Mood from its colours: ${moodNames[res.mood]}. ${mode === 'notes' ? 'Bright spots became notes.' : 'Every row of the picture became a tone.'}`, 4000); };
  const saveK = key('Library', { cls: 'nol c', onClick: async () => { if (!res) return say('Pick a photo first.'); await addSound({ name: 'Photo ' + moodNames[res.mood] + ' ' + new Date().toLocaleTimeString().slice(0, 5), kind: 'photo' }, res.buf); say('Saved in your Library.'); } });
  const wtK = key('As instrument', { cls: 'nol c', title: 'Rows of brightness become the harmonics of a new wave', onClick: () => { if (!img) return say('Pick a photo first.'); const id = newId('photo wave'); savePatch(id, newPatch({ n: 'Photo wave', wt: wavetableFromImage(img), osc: [{ w: 'wt', lv: .9 }, { w: 'sine', lv: .15, oct: -1 }], uni: { n: 3, det: 8, spread: .7 }, flt: { type: 'lowpass', cut: 3500, res: .6, env: 900, key: .4 }, aenv: { a: .04, d: 1, s: .7, r: 2 } })); setCurrent(id); say('New instrument "Photo wave" is selected: play it in Studio.'); } });
  requestAnimationFrame(show);
  return h('div', {}, cv, h('div', { class: 'row mt' }, choice({ notes: 'Notes', spectrum: 'Spectrogram' }, mode, v => { mode = v; go(); }, { cls: 'grow' }), knob({ label: 'Length', min: 4, max: 60, step: 1, value: len, size: 'sm', fmt: v => v + 's', onInput: v => len = v })),
    h('div', { class: 'keys mt' }, pickK, playK, wtK, saveK), h('p', { class: 'muted mt' }, 'Notes: the brightest spots of each column play in the mood its colours suggest, with your current sound. Spectrogram: the picture is read left to right as a sound. As instrument: the picture becomes a wave.'));
}
function videoPanel() {
  const cv = h('canvas', { class: 'dots', style: { height: '120px' } }); const d = new DotScreen(cv, { cols: 80, rows: 16 });
  let a = null, res = null, hits = true;
  const show = (prog = -1) => { d.clear(); if (prog >= 0) { d.textC('READING ' + Math.round(prog * 100) + '%', 6, .8); } else if (a) { for (let c = 0; c < 80; c++) { const i = Math.floor(c / 80 * a.N), b = a.bright[i], m = Math.min(1, a.motion[i] * 6); for (let y = 0; y < Math.round(b * 7); y++) d.set(c, 7 - y, .55); for (let y = 0; y < Math.round(m * 7); y++) d.set(c, 9 + y, .8); } a.cuts.forEach(cu => { const c = Math.floor(cu.t / a.D * 80); for (let y = 0; y < 16; y++) d.set(c, y, 1, 1); }); } else d.textC('PICK A VIDEO', 6, .5); d.render(); };
  const pickK = key('Pick video', { cls: 'or nol c', onClick: async () => { const f = await pickFile('video/*'); if (!f) return; try { a = await analyseVideo(f, p => show(p)); show(); say(`${a.D.toFixed(1)} s · ${a.cuts.length} cuts found (red). Top: brightness, bottom: motion.`, 4000); await go(); } catch (e) { say(e.message || 'Could not read that video.'); } } });
  const go = async () => { if (!a) return; ensure(); say('Scoring your video…', 6000); res = await videoToSound(a, { hits, patch: current(), padPatch: getPatch('pad'), bpm: S.bpm }); stopPlay(); playing = { p: playBuffer(res.buf, 'lib') }; say(`Soundtrack ready: ${moodNames[res.mood]} mood, chords change on the cuts${hits ? ', whoosh + hit on every cut' : ''}.`, 4500); };
  const saveK = key('Library', { cls: 'nol c', onClick: async () => { if (!res) return say('Pick a video first.'); await addSound({ name: 'Video score ' + new Date().toLocaleTimeString().slice(0, 5), kind: 'video' }, res.buf); say('Saved in your Library.'); } });
  const wavK = key('WAV', { cls: 'nol c', onClick: () => res ? download(wavFromBuffer(res.buf), 'kemari-video-score.wav') : say('Pick a video first.') });
  requestAnimationFrame(() => show());
  return h('div', {}, cv, h('div', { class: 'keys mt' }, pickK, key('Remake', { cls: 'nol c', onClick: go }), key('Hits on cuts', { on: hits, onClick: (e, b) => { hits = !hits; b.setOn(hits); } }), wavK, saveK),
    h('p', { class: 'muted mt' }, 'Kemari watches the clip (brightness, motion, cuts) and writes a bed that follows the edit: chords change on cuts, the sound opens when the picture is bright, air rises with motion. Same length as the video, ready to drop in DaVinci.'));
}

export function initLibrary(view) {
  ui.list = h('div', { class: 'libList' });
  const filt = choice({ all: 'All', mine: 'Mine', fs: 'Freesound', made: 'Made' }, 'all', v => { filter = v; renderList(); }, { cls: 'tabs' });
  const credits = key('Credits', { cls: 'nol c', title: 'Download a credits file for every Freesound sound in your Library', onClick: async () => { const l = await listSounds(); download(new Blob([await creditsText(l.map(r => r.id))], { type: 'text/plain' }), 'kemari-credits.txt'); } });
  const pages = { rec: recPanel(), fs: fsPanel(), photo: photoPanel(), video: videoPanel() };
  const host = h('div', { class: 'mt' }, pages.rec);
  const tabs = choice({ rec: 'Record', fs: 'Freesound', photo: 'Photo', video: 'Video' }, 'rec', v => { host.replaceChildren(pages[v]); if (v === 'fs') requestAnimationFrame(drawFs); }, { cls: 'tabs' });
  view.append(device({ name: 'library', sub: 'your sounds · freesound · photo · video', cls: 'libDev', ports: [{ t: 'mic' }, { t: 'files' }, { t: 'freesound', c: 'blk' }, { t: 'out', c: 'hot' }] },
    h('div', { class: 'libGrid' },
      h('div', { class: 'panelBox' }, h('div', { class: 'row' }, h('div', { class: 'grow' }, filt), credits), h('div', { class: 'mt' }, ui.list)),
      h('div', { class: 'panelBox' }, tabs, host))));
  on('library', () => renderList()); renderList();
  // drop audio files anywhere on the library
  view.addEventListener('dragover', e => { e.preventDefault(); view.classList.add('drop'); });
  view.addEventListener('dragleave', () => view.classList.remove('drop'));
  view.addEventListener('drop', async e => { e.preventDefault(); view.classList.remove('drop'); ensure(); for (const f of e.dataTransfer.files) { try { const b = await decode(await f.arrayBuffer()); await addSound({ name: f.name.replace(/\.[^.]+$/, ''), kind: 'upload', duration: b.duration }, f.type.startsWith('audio') ? f : b); } catch (er) { say(`Could not read ${f.name}.`); } } });
  const loop = now => { if (S.tab === 'library') drawRec(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  lib.search = async q => { FS.results = await fsSearch(q); fsLayout(); drawFs(); return FS.results.map(r => ({ id: r.id, name: r.name, author: r.username, license: licName(r.license), duration: r.duration, url: r.url })); };
}
