// "Ears" for the future Claude operator: numbers that describe a sound.
import { fft } from './synth.js';

export function analyse(buf) {
  const sr = buf.sampleRate, L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L, n = L.length;
  let peak = 0, sum = 0; const win = Math.floor(sr * .4), blocks = [];
  for (let i = 0; i < n; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > peak) peak = a; sum += (L[i] * L[i] + R[i] * R[i]) / 2; }
  for (let i = 0; i + win <= n; i += win / 4) { let s = 0; for (let j = i; j < i + win; j += 2) s += (L[j] * L[j] + R[j] * R[j]) / 2; blocks.push(s / (win / 2)); }
  const gated = blocks.filter(b => 10 * Math.log10(b + 1e-12) > -70), mean = gated.length ? gated.reduce((a, b) => a + b, 0) / gated.length : 1e-12;
  const lufs = -0.691 + 10 * Math.log10(mean + 1e-12); // approximate (no K-weighting)
  // attack: time for the envelope to reach 90% of its peak
  let att = 0; const th = peak * .9; for (let i = 0; i < n; i++) if (Math.abs(L[i]) >= th) { att = i / sr; break; }
  // spectrum of the loudest 4096-sample window
  const N = 4096; let best = 0, at = 0; for (let i = 0; i + N < n; i += 2048) { let e = 0; for (let j = 0; j < N; j += 16) e += L[i + j] * L[i + j]; if (e > best) { best = e; at = i; } }
  const re = new Float32Array(N), im = new Float32Array(N); for (let i = 0; i < N; i++) re[i] = (L[at + i] || 0) * (.5 - .5 * Math.cos(2 * Math.PI * i / N)); fft(re, im);
  let num = 0, den = 0, lo = 0, mid = 0, hi = 0;
  for (let k = 1; k < N / 2; k++) { const f = k * sr / N, m = Math.hypot(re[k], im[k]); num += f * m; den += m; if (f < 250) lo += m * m; else if (f < 4000) mid += m * m; else hi += m * m; }
  const tot = lo + mid + hi + 1e-12;
  // pitch by autocorrelation
  let pitch = 0; { const seg = L.subarray(at, at + 2048); let bc = 0, bl = 0; for (let lag = Math.floor(sr / 1500); lag < Math.floor(sr / 50); lag++) { let c = 0; for (let i = 0; i + lag < seg.length; i += 2) c += seg[i] * seg[i + lag]; if (c > bc) { bc = c; bl = lag; } } if (bl) pitch = sr / bl; }
  return {
    duration: +(n / sr).toFixed(3), peakDb: +(20 * Math.log10(peak + 1e-12)).toFixed(1), lufs: +lufs.toFixed(1), rmsDb: +(10 * Math.log10(sum / n + 1e-12)).toFixed(1),
    attackMs: Math.round(att * 1000), brightnessHz: Math.round(num / (den + 1e-12)), bands: { low: +(lo / tot).toFixed(2), mid: +(mid / tot).toFixed(2), high: +(hi / tot).toFixed(2) }, pitchHz: Math.round(pitch),
  };
}
export function peaks(buf, n = 400) {
  const d = buf.getChannelData(0), out = new Float32Array(n), step = d.length / n;
  for (let i = 0; i < n; i++) { let m = 0; const a = Math.floor(i * step), b = Math.floor((i + 1) * step); for (let j = a; j < b; j += 4) m = Math.max(m, Math.abs(d[j])); out[i] = m; }
  return out;
}
