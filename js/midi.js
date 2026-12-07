// Web MIDI: notes + knobs from the FM-1 (or any controller), MIDI clock in and out.
import { emit } from './core/state.js';

export const MIDI = { access: null, inputs: [], outputs: [], clockOut: false, followClock: false, lastTick: 0, ticks: [], bpmIn: 0 };

export async function initMidi() {
  if (!navigator.requestMIDIAccess) return false;
  try {
    MIDI.access = await navigator.requestMIDIAccess({ sysex: false });
    const hook = () => {
      MIDI.inputs = []; MIDI.outputs = [];
      MIDI.access.inputs.forEach(i => { MIDI.inputs.push(i); i.onmidimessage = onMsg; });
      MIDI.access.outputs.forEach(o => MIDI.outputs.push(o));
      emit('midi:devices', MIDI.inputs.map(i => i.name));
    };
    hook(); MIDI.access.onstatechange = hook; return true;
  } catch (e) { return false; }
}
function onMsg(e) {
  const [st, d1, d2] = e.data, cmd = st & 0xf0;
  if (st === 0xF8) { // clock: 24 per quarter note
    const now = performance.now(); MIDI.ticks.push(now); if (MIDI.ticks.length > 48) MIDI.ticks.shift();
    if (MIDI.ticks.length > 24) { const dt = (MIDI.ticks[MIDI.ticks.length - 1] - MIDI.ticks[0]) / (MIDI.ticks.length - 1); MIDI.bpmIn = Math.round(60000 / (dt * 24)); }
    emit('midi:tick', now); return;
  }
  if (st === 0xFA) { emit('midi:start'); return; }
  if (st === 0xFB) { emit('midi:continue'); return; }
  if (st === 0xFC) { emit('midi:stop'); return; }
  if (cmd === 0x90 && d2 > 0) emit('midi:note', { note: d1, vel: d2 / 127, on: true, raw: e });
  else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) emit('midi:note', { note: d1, vel: 0, on: false, raw: e });
  else if (cmd === 0xB0) emit('midi:cc', { cc: d1, value: d2 / 127, raw: e });
  emit('midi:any', e);
}
// send clock ticks for one step window, timestamps in performance.now() ms
export function sendClock(msTimes) { if (!MIDI.clockOut) return; MIDI.outputs.forEach(o => msTimes.forEach(ts => { try { o.send([0xF8], ts); } catch (e) {} })); }
export function sendTransport(start) { if (!MIDI.clockOut) return; MIDI.outputs.forEach(o => { try { o.send([start ? 0xFA : 0xFC]); } catch (e) {} }); }
