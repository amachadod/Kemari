// Patch registry: factory presets + your own patches (recipes saved on this computer, exportable as JSON "engines").
import { PRESETS, newPatch } from './audio/synth.js';
import { load, store, S, save, emit } from './core/state.js';

let user = load('patches', {});
for (const k in user) user[k] = newPatch(user[k]);

export function getPatch(id) { return user[id] || PRESETS[id] || PRESETS.glass; }
export function allPatches() { const o = {}; for (const k in PRESETS) o[k] = PRESETS[k].n; for (const k in user) o[k] = user[k].n; return o; }
export const isUser = id => !!user[id];
export function savePatch(id, p) { const isNew = !user[id]; user[id] = p; store('patches', user); if (isNew) emit('patches'); }
export function deletePatch(id) { delete user[id]; store('patches', user); if (S.patch === id) { S.patch = 'glass'; save(); } emit('patches'); }
export function newId(name) { let base = 'my-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-sound', id = base, i = 2; while (user[id] || PRESETS[id]) id = base + '-' + i++; return id; }
export const current = () => getPatch(S.patch);
export function setCurrent(id) { S.patch = id; save(); emit('patch', id); }
