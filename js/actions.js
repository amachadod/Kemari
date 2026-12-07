// Actions API: every main feature as a clean function, so a future MCP server (Claude as operator)
// or a Tauri desktop shell can drive Kemari. Try it in the browser console: kemari.actions.make_sfx({type:'whoosh'})
import { S, emit } from './core/state.js';
import { ensure, E } from './audio/engine.js';
import { makeBed, makeSfx } from './tabs/studio.js';
import { videoAPI } from './tabs/video.js';
import { fieldAPI } from './tabs/field.js';
import { tracksAPI } from './tabs/tracks.js';
import { lib } from './tabs/library.js';
import { analyse } from './audio/analyse.js';
import { listSounds, getBuffer, addSound } from './store.js';
import { wavFromBuffer } from './audio/wav.js';
import { download } from './core/ui.js';

let last = null; // last rendered buffer
const meta = b => b && { duration: +b.duration.toFixed(3), sampleRate: b.sampleRate, ...analyse(b) };

export const actions = {
  /** make_bed({mood,len,curve,seed,layers,texture,lead}) -> analysis of the rendered bed */
  async make_bed(o = {}) { ensure(); if (o.mood) { S.mood = o.mood; emit('mood', o.mood); } const r = await makeBed(o); last = r.mix; return { ...r.info, analysis: meta(r.mix) }; },
  /** make_sfx({type:'whoosh'|'riser'|'down'|'impact'|'glitch'|'click'|'chime'|'swell'|'trans'|'sparkle', len, tone, size, pitch, grit, seed}) */
  async make_sfx(o = {}) { ensure(); const b = await makeSfx(o); last = b; return meta(b); },
  /** make_visual('osc 10 .2 . kaleid 4 . feedback .8') or a preset name */
  make_visual(cmd) { videoAPI.apply(videoAPI.presets[cmd] || cmd); emit('gotab', 'video'); return { ok: true }; },
  /** connect_cable('g','out','e','in') — see field_modules() for ids */
  connect_cable(a, ap, b, bp) { return { ok: fieldAPI.connect(a, ap, b, bp) }; },
  /** field_add('echo') adds a device to the Field desk; field_scene('river'|'rain'|'forest'|'night') */
  field_add(t) { return { ok: fieldAPI.add(t) }; },
  field_scene(s) { return { scene: fieldAPI.scene(s) }; },
  field_modules() { return { modules: fieldAPI.modules(), cables: fieldAPI.cables() }; },
  /** search_freesound('river') -> list (needs your API key in Library > Freesound) */
  async search_freesound(q) { return lib.search ? lib.search(q) : []; },
  /** analyse(libraryId?) -> numbers about the last render, or a library sound */
  async analyse(id) { const b = id != null ? await getBuffer(id) : last; return b ? meta(b) : null; },
  async list_library() { return (await listSounds()).map(r => ({ id: r.id, name: r.name, kind: r.kind, author: r.author, license: r.license, duration: r.duration })); },
  /** render = keep the last result in the library */
  async render(name = 'Kemari render') { if (!last) return null; const id = await addSound({ name, kind: 'render' }, last); return { id }; },
  /** export('wav') downloads the last render; export('mix') / export('stems') exports Tracks */
  async export(kind = 'wav') { if (kind === 'mix') return tracksAPI.exportAll(false); if (kind === 'stems') return tracksAPI.exportAll(true); if (last) download(wavFromBuffer(last), 'kemari-render.wav'); return { ok: !!last }; },
  play_song(on = true) { tracksAPI.seqPlay(on); return { playing: tracksAPI.playing }; },
  set({ mood, bpm, look, tab } = {}) { if (mood) { S.mood = mood; emit('mood', mood); } if (bpm) emit('setbpm', bpm); if (look) emit('setlook', look); if (tab) emit('gotab', tab); return { mood: S.mood, bpm: S.bpm, look: S.look, tab: S.tab }; },
  state() { return { tab: S.tab, mood: S.mood, bpm: S.bpm, look: S.look, patch: S.patch, fx: S.fx, audio: !!E.ctx }; },
};
window.kemari = { version: '1.0', actions };
