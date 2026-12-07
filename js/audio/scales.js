// Moods = scales (same as Temari). Every note Kemari plays by itself fits the mood.
export const MOODS = {
  dawn:   { n: 'Dawn',   iv: [0, 2, 4, 7, 9], root: 60 },
  dusk:   { n: 'Dusk',   iv: [0, 3, 5, 7, 10], root: 57 },
  dream:  { n: 'Dream',  iv: [0, 2, 4, 6, 7, 9, 11], root: 60 },
  kyoto:  { n: 'Kyoto',  iv: [0, 1, 5, 7, 8], root: 62 },
  snow:   { n: 'Snow',   iv: [0, 2, 3, 7, 8], root: 57 },
  cave:   { n: 'Cave',   iv: [0, 1, 5, 6, 10], root: 59 },
  island: { n: 'Island', iv: [0, 4, 5, 7, 11], root: 60 },
  mist:   { n: 'Mist',   iv: [0, 2, 3, 5, 7, 9, 10], root: 62 },
  ocean:  { n: 'Ocean',  iv: [0, 2, 3, 5, 7, 8, 10], root: 55 },
};
export const moodNames = Object.fromEntries(Object.entries(MOODS).map(([k, v]) => [k, v.n]));

// degree (can be negative or > scale length) -> midi note
export function deg2midi(mood, deg, oct = 0) {
  const m = MOODS[mood] || MOODS.dawn, n = m.iv.length;
  const o = Math.floor(deg / n), i = ((deg % n) + n) % n;
  return m.root + oct * 12 + o * 12 + m.iv[i];
}
export function chord(mood, deg, oct = 0) { return [deg2midi(mood, deg, oct), deg2midi(mood, deg + 2, oct), deg2midi(mood, deg + 4, oct)]; }
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// in-scale keyboard helper (7 white keys per octave mapped onto the scale degrees)
export function scaleKeys(mood, low = -7) {
  return {
    note: i => deg2midi(mood, low + i),
    chord: i => chord(mood, low + i).map(n => n - 12),
    isRoot: i => (((low + i) % MOODS[mood].iv.length) + MOODS[mood].iv.length) % MOODS[mood].iv.length === 0,
  };
}
// nearest in-scale note to any midi note (used by MIDI "In scale" mode)
export function snap(mood, midi) {
  const m = MOODS[mood]; let best = midi, bd = 99;
  for (let o = -3; o <= 3; o++) for (const iv of m.iv) { const n = m.root + o * 12 + iv, d = Math.abs(n - midi); if (d < bd) { bd = d; best = n; } }
  return best;
}
