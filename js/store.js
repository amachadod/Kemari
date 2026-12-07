// Local sound library (IndexedDB on this computer): recordings, uploads, renders, Freesound sounds (with author + licence).
import { decode } from './audio/engine.js';
import { wavFromBuffer } from './audio/wav.js';
import { emit } from './core/state.js';

let dbp = null;
function db() {
  if (!dbp) dbp = new Promise((res, rej) => {
    const r = indexedDB.open('kemari', 1);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('sounds')) d.createObjectStore('sounds', { keyPath: 'id', autoIncrement: true }); if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
const tx = async (store, mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(store, mode), s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out && 'result' in out ? out.result : out); t.onerror = () => rej(t.error); }); };

export const bufCache = new Map();
export const used = new Set(); // library sounds played in this session (for the credits file)

export async function addSound(meta, blobOrBuffer) {
  let blob = blobOrBuffer;
  if (blobOrBuffer instanceof AudioBuffer) { blob = wavFromBuffer(blobOrBuffer, 16); }
  const rec = { name: meta.name || 'Untitled', kind: meta.kind || 'rec', author: meta.author || 'Alberto', license: meta.license || 'Own', url: meta.url || '', tags: meta.tags || [], created: Date.now(), duration: meta.duration || 0, blob };
  const id = await tx('sounds', 'readwrite', s => s.add(rec));
  if (blobOrBuffer instanceof AudioBuffer) bufCache.set(id, blobOrBuffer);
  emit('library'); return id;
}
export async function listSounds() { const all = await tx('sounds', 'readonly', s => s.getAll()); return (all || []).sort((a, b) => b.created - a.created); }
export async function getSound(id) { return tx('sounds', 'readonly', s => s.get(id)); }
export async function updateSound(id, patch) { const r = await getSound(id); if (!r) return; Object.assign(r, patch); await tx('sounds', 'readwrite', s => s.put(r)); emit('library'); }
export async function removeSound(id) { await tx('sounds', 'readwrite', s => s.delete(id)); bufCache.delete(id); emit('library'); }
export async function getBuffer(id) {
  if (bufCache.has(id)) return bufCache.get(id);
  const r = await getSound(id); if (!r) return null;
  const b = await decode(await r.blob.arrayBuffer()); bufCache.set(id, b); return b;
}
export const bufferSync = id => { if (id != null) used.add(id); return bufCache.get(id) || null; };
export async function kvGet(k) { return tx('kv', 'readonly', s => s.get(k)); }
export async function kvSet(k, v) { return tx('kv', 'readwrite', s => s.put(v, k)); }

export async function creditsText(ids = [...used]) {
  const lines = ['Kemari — sound credits', `Generated ${new Date().toISOString().slice(0, 10)}`, ''];
  let n = 0;
  for (const id of ids) {
    const r = await getSound(id); if (!r || r.kind !== 'freesound') continue; n++;
    lines.push(`"${r.name}" by ${r.author} — ${r.license}${r.url ? ' — ' + r.url : ''}`);
  }
  if (!n) lines.push('All sounds are original (made in Kemari or recorded by you). No credits needed.');
  else lines.push('', 'CC0 sounds need no credit, but crediting is kind. CC BY sounds must be credited as above.');
  return lines.join('\n');
}
