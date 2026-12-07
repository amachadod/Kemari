// Dots background: the whole desk becomes a dot matrix that reacts to the music you make in any section.
// Bars follow the spectrum (mirrored from the middle), ripples bloom on notes and on loud hits.
import { S, save, on, emit } from './state.js';
import { E } from '../audio/engine.js';

const B = { cv: null, g: null, ripples: [], last: 0, lvlAvg: 0, raf: 0, ink: '0,0,0', freq: new Uint8Array(1024) };
const CELL = 16;

export function initBgDots() {
  B.cv = document.createElement('canvas'); B.cv.id = 'bgDots'; B.cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(B.cv); B.g = B.cv.getContext('2d');
  addEventListener('resize', size); size();
  on('look', readInk); readInk();
  on('note', n => { if (n.on) ripple(.2 + Math.random() * .6, .25 + Math.random() * .5, .6 + n.vel * .6); });
  apply();
}
function readInk() { const c = getComputedStyle(document.body).getPropertyValue('--ink').trim(); const m = c.match(/^#?([0-9a-f]{6})$/i); B.ink = m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)).join(',') : '27,27,27'; }
function size() { const d = Math.min(2, devicePixelRatio || 1); B.d = d; B.cv.width = innerWidth * d; B.cv.height = innerHeight * d; }
function ripple(x, y, a = 1) { B.ripples.push({ x: x * innerWidth, y: y * innerHeight, t: performance.now(), a: Math.min(1.3, a) }); if (B.ripples.length > 14) B.ripples.shift(); }

export function setBgDots(v) { S.bgDots = !!v; save(); apply(); emit('bgdots', S.bgDots); }
function apply() {
  document.body.classList.toggle('dotsBg', !!S.bgDots);
  cancelAnimationFrame(B.raf);
  if (S.bgDots) B.raf = requestAnimationFrame(draw); else B.g.clearRect(0, 0, B.cv.width, B.cv.height);
}

function draw(now) {
  B.raf = requestAnimationFrame(draw);
  if (now - B.last < 33) return; B.last = now; // ~30 fps is plenty for a background
  const g = B.g, d = B.d, W = innerWidth, H = innerHeight, cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
  g.clearRect(0, 0, B.cv.width, B.cv.height);
  // spectrum per column (log frequency, left = low, right = high), smoothed
  let spec = B.spec && B.spec.length === cols ? B.spec : (B.spec = new Float32Array(cols));
  let lvl = 0;
  if (E.analyser) {
    E.analyser.getByteFrequencyData(B.freq); const sr = E.ctx.sampleRate, bin = sr / 2048;
    for (let c = 0; c < cols; c++) {
      const f0 = 40 * Math.pow(250, c / cols), f1 = 40 * Math.pow(250, (c + 1) / cols); const a = Math.floor(f0 / bin), b = Math.max(a + 1, Math.floor(f1 / bin));
      let s = 0; for (let i = a; i < b && i < 1024; i++) s = Math.max(s, B.freq[i]); const v = Math.pow(s / 255, 1.6);
      spec[c] = Math.max(v, spec[c] * .86); lvl += v;
    }
    lvl /= cols;
    // a loud hit (from Temari, Tracks, Field…) blooms a ripple
    if (lvl > B.lvlAvg * 1.45 + .03 && now - (B.lastHit || 0) > 180) { B.lastHit = now; ripple(Math.random(), Math.random(), .5 + lvl * 2); }
    B.lvlAvg = B.lvlAvg * .95 + lvl * .05;
  }
  const mid = rows / 2, s = CELL * .34 * d, r = s * .3, rs = B.ripples;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const px = x * CELL + CELL / 2, py = y * CELL + CELL / 2;
    const bar = Math.abs(y - mid) < spec[x] * mid * .95 ? .55 + spec[x] * .45 : 0;
    let rip = 0;
    for (const q of rs) { const age = (now - q.t) / 1000, rad = age * 420, w = 28, dd = Math.abs(Math.hypot(px - q.x, py - q.y) - rad); if (dd < w) rip += (1 - dd / w) * q.a * Math.max(0, 1 - age / 2.4); }
    const v = Math.min(1, Math.max(bar, rip));
    const hot = rip > 1.05 || (bar && spec[x] > .97 && Math.abs(y - mid) < 1.5); // red only on the strongest moments
    g.fillStyle = hot ? `rgba(215,25,33,${v})` : `rgba(${B.ink},${.07 + v * .8})`;
    const X = (px * d) - s / 2, Y = (py * d) - s / 2;
    if (g.roundRect) { g.beginPath(); g.roundRect(X, Y, s, s, r); g.fill(); } else g.fillRect(X, Y, s, s);
  }
  B.ripples = rs.filter(q => now - q.t < 2400);
}
