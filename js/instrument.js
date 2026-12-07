// The playable instrument shared by Studio and Sound design: current patch -> "Synth" channel.
import { Poly } from './audio/synth.js';
import { E, ensure } from './audio/engine.js';
import { current } from './patches.js';
import { S, on, emit } from './core/state.js';
import { snap } from './audio/scales.js';

export const poly = new Poly(() => ensure(), () => E.ch.synth.input, () => current());
export const IN = { inScale: false, chord: false, latch: false, octave: 0, held: new Set() };

export function noteOn(m, vel = .7) {
  ensure(); if (IN.inScale) m = snap(S.mood, m);
  m += IN.octave * 12; poly.on(m, vel); emit('note', { m, on: true, vel });
}
export function noteOff(m) {
  if (IN.inScale) m = snap(S.mood, m); m += IN.octave * 12;
  if (IN.latch) return; poly.off(m); emit('note', { m, on: false });
}
export function panic() { poly.allOff(); }
// MIDI from the FM-1 plays the current patch when Temari isn't the active tab
on('midi:note', n => { if (['temari', 'keys', 'zen'].includes(S.tab)) return; n.on ? noteOn(n.note, .25 + .75 * n.vel) : noteOff(n.note); });
