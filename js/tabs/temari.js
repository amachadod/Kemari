// TEMARI, TEMARI KEYS and ZEN: the real Temari instrument lives inside Kemari (one instance),
// its sound goes through Kemari's mixer ("Temari" channel) so it can be recorded on tape and exported.
import { S, on, emit } from '../core/state.js';
import { E, ensure } from '../audio/engine.js';
import { say } from '../core/ui.js';

export const T = { api: null, frame: null, slot: null, ready: null };
let readyRes; T.ready = new Promise(r => readyRes = r);

export function initTemari(goTab) {
  const frame = T.frame = document.getElementById('temariFrame');
  window.KEMARI_HOST = {
    ensure: () => ensure(),
    get temariIn() { ensure(); return E.ch.temari.input; },
    onZen: v => { if (!v && S.tab === 'zen') goTab('temari'); },
    ready: api => { T.api = api; api.setLook(S.look); readyRes(api); place(); },
  };
  frame.src = 'instruments/temari/index.html';
  frame.addEventListener('load', () => {
    const w = frame.contentWindow;
    // keys pressed while Temari has focus still reach Kemari (tab shortcuts, zen controls)
    w.addEventListener('keydown', e => {
      if (e.altKey && /^Digit[1-9]$/.test(e.code)) { e.preventDefault(); emit('altdigit', +e.code.slice(5)); return; }
      if (S.tab === 'zen') zenKeys(e);
    });
  });
  document.querySelectorAll('.view').forEach(v => v.addEventListener('animationend', place));
  const ro = new ResizeObserver(place); ['slotTemari', 'slotKeys', 'slotZen'].forEach(id => ro.observe(document.getElementById(id)));
  addEventListener('resize', place);
  on('look', v => T.api && T.api.setLook(v));
  on('tab', tab => show(tab));
  on('midi:note', m => { if (T.api && ['temari', 'keys', 'zen'].includes(S.tab)) T.api.midi({ data: m.raw.data }); });
}

function show(tab) {
  const frame = T.frame, map = { temari: 'slotTemari', keys: 'slotKeys', zen: 'slotZen' };
  if (!map[tab]) { frame.classList.remove('show'); if (T.api) T.api.setZen(false); document.body.classList.remove('immersive'); return; }
  T.slot = document.getElementById(map[tab]); frame.classList.add('show');
  T.ready.then(api => {
    api.setZen(false); api.setWide(tab === 'keys');
    if (tab === 'zen') { api.setZen(true); say('Zen: click or drag to play. Keys 1–7 change playground, Space plays, R surprises, Esc leaves.', 4200); }
    place(); frame.focus();
  });
  document.body.classList.toggle('immersive', tab === 'zen');
  requestAnimationFrame(place);
}
function place() {
  const f = T.frame; if (!T.slot || !f.classList.contains('show')) return;
  const r = T.slot.getBoundingClientRect();
  Object.assign(f.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
}
export function zenKeys(e) {
  const api = T.api; if (!api) return;
  if (e.key === 'Escape') { emit('gotab', 'temari'); return; }
  if (/^[1-7]$/.test(e.key)) { const m = api.modes[+e.key - 1]; if (m) { api.setMode(m); say(m.toUpperCase(), 1200); } }
  if (e.code === 'Space') { e.preventDefault(); api.play(); }
  if (e.key === 'r' || e.key === 'R') api.surprise();
}
