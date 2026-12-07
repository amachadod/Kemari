// Dot-matrix screens: everything is drawn natively on a dot grid (never a shrunk picture).
const F = {
  A:'.#.|#.#|###|#.#|#.#',B:'##.|#.#|##.|#.#|##.',C:'.##|#..|#..|#..|.##',D:'##.|#.#|#.#|#.#|##.',E:'###|#..|##.|#..|###',F:'###|#..|##.|#..|#..',
  G:'.##|#..|#.#|#.#|.##',H:'#.#|#.#|###|#.#|#.#',I:'#|#|#|#|#',J:'..#|..#|..#|#.#|.#.',K:'#.#|#.#|##.|#.#|#.#',L:'#..|#..|#..|#..|###',
  M:'#...#|##.##|#.#.#|#...#|#...#',N:'#..#|##.#|#.##|#..#|#..#',O:'.#.|#.#|#.#|#.#|.#.',P:'##.|#.#|##.|#..|#..',Q:'.#.|#.#|#.#|##.|.##',
  R:'##.|#.#|##.|#.#|#.#',S:'.##|#..|.#.|..#|##.',T:'###|.#.|.#.|.#.|.#.',U:'#.#|#.#|#.#|#.#|###',V:'#.#|#.#|#.#|#.#|.#.',
  W:'#...#|#...#|#.#.#|##.##|#...#',X:'#.#|#.#|.#.|#.#|#.#',Y:'#.#|#.#|.#.|.#.|.#.',Z:'###|..#|.#.|#..|###',
  0:'###|#.#|#.#|#.#|###',1:'.#|##|.#|.#|.#',2:'##.|..#|.#.|#..|###',3:'##.|..#|.#.|..#|##.',4:'#.#|#.#|###|..#|..#',5:'###|#..|##.|..#|##.',
  6:'.##|#..|###|#.#|###',7:'###|..#|.#.|.#.|.#.',8:'###|#.#|###|#.#|###',9:'###|#.#|###|..#|##.',
  '.':'.|.|.|.|#',':':'.|#|.|#|.','-':'...|...|###|...|...','+':'...|.#.|###|.#.|...','/':'..#|..#|.#.|#..|#..','%':'#.#|..#|.#.|#..|#.#',
  '·':'.|.|#|.|.','!':'#|#|#|.|#','?':'##.|..#|.#.|...|.#.','(':'.#|#.|#.|#.|.#',')':'#.|.#|.#|.#|#.','\'':'#|#|.|.|.','&':'.#.|#.#|.#.|#.#|.##',
  '>':'#..|.#.|..#|.#.|#..','<':'..#|.#.|#..|.#.|..#','=':'...|###|...|###|...','_':'...|...|...|...|###','#':'#.#|###|#.#|###|#.#','*':'...|#.#|.#.|#.#|...',
  ',':'.|.|.|#|#',
};
for (const k in F) F[k] = F[k].split('|');
export const FONT = F;

export function textWidth(t) { let w = 0; for (const ch of String(t).toUpperCase()) { const g = F[ch]; w += (g ? g[0].length : 2) + 1; } return Math.max(0, w - 1); }

export class DotScreen {
  constructor(canvas, { cols = 64, rows = 0, round = false, gap = 0.18, square = true } = {}) {
    this.cv = canvas; this.cx = canvas.getContext('2d'); this.cols = cols; this.fixedRows = rows; this.round = round; this.gap = gap; this.square = square;
    this.resize();
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas);
  }
  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1), r = this.cv.getBoundingClientRect();
    const w = Math.max(10, Math.round(r.width * dpr)), hh = Math.max(10, Math.round(r.height * dpr));
    if (this.cv.width !== w || this.cv.height !== hh) { this.cv.width = w; this.cv.height = hh; }
    this.cw = w / this.cols;
    this.rows = this.fixedRows || Math.max(1, Math.round(hh / this.cw));
    this.ch = hh / this.rows;
    const n = this.cols * this.rows;
    if (!this.A || this.A.length !== n) { this.A = new Float32Array(n); this.R = new Uint8Array(n); }
  }
  clear() { this.A.fill(0); this.R.fill(0); }
  set(c, r, a = 1, red = 0) {
    c = Math.round(c); r = Math.round(r);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return;
    const i = r * this.cols + c; if (a > this.A[i]) { this.A[i] = a; this.R[i] = red; }
  }
  text(t, c0, r0, a = 1, red = 0) {
    let c = c0;
    for (const ch of String(t).toUpperCase()) { const g = F[ch]; if (g) { g.forEach((row, y) => [...row].forEach((v, x) => { if (v === '#') this.set(c + x, r0 + y, a, red); })); c += g[0].length + 1; } else c += 3; }
    return c;
  }
  textC(t, r0, a = 1, red = 0) { return this.text(t, Math.floor((this.cols - textWidth(t)) / 2), r0, a, red); }
  line(x1, y1, x2, y2, a = 1, red = 0) { const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) * 1.5)); for (let k = 0; k <= n; k++) this.set(x1 + (x2 - x1) * k / n, y1 + (y2 - y1) * k / n, a, red); }
  circle(cx, cy, rad, a = 1, red = 0) { const n = Math.max(8, Math.ceil(rad * 8)); for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2; this.set(cx + Math.cos(t) * rad, cy + Math.sin(t) * rad, a, red); } }
  // waveform from a Float32Array (or peaks), drawn as mirrored dot columns
  wave(data, { from = 0, to = this.cols, red = 0, a = 1, playX = -1 } = {}) {
    if (!data || !data.length) return;
    const W = to - from, mid = (this.rows - 1) / 2;
    for (let c = 0; c < W; c++) {
      const s0 = Math.floor(c / W * data.length), s1 = Math.max(s0 + 1, Math.floor((c + 1) / W * data.length));
      let m = 0; for (let i = s0; i < s1; i += Math.max(1, Math.floor((s1 - s0) / 64))) m = Math.max(m, Math.abs(data[i]));
      const hgt = Math.min(mid, m * mid * 1.05);
      for (let y = -hgt; y <= hgt + .01; y++) this.set(from + c, mid + y, c === playX ? 1 : a * (0.55 + 0.45 * (1 - Math.abs(y) / (mid + 1))), c === playX || red ? 1 : 0);
    }
  }
  render(bg = '#050505') {
    const cx = this.cx, W = this.cv.width, H = this.cv.height, cw = this.cw, ch = this.ch, g = Math.min(cw, ch) * this.gap;
    cx.clearRect(0, 0, W, H);
    if (bg) { cx.fillStyle = bg; cx.fillRect(0, 0, W, H); }
    const rcx = this.cols / 2, rcy = this.rows / 2, rr = Math.min(rcx, rcy);
    const s = Math.min(cw, ch) - 2 * g, rad = Math.max(.5, s * .32);
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      if (this.round && Math.hypot(c + .5 - rcx, r + .5 - rcy) > rr) continue;
      const i = r * this.cols + c, a = this.A[i];
      const x = c * cw + (cw - s) / 2, y = r * ch + (ch - s) / 2;
      cx.fillStyle = a > 0 ? (this.R[i] ? `rgba(255,40,48,${.3 + .7 * a})` : `rgba(255,255,255,${.12 + .88 * a})`) : 'rgba(255,255,255,.055)';
      cx.beginPath(); if (cx.roundRect) cx.roundRect(x, y, s, s, rad); else cx.rect(x, y, s, s); cx.fill();
    }
  }
}

// Draw a kanji/word into a dot list by rasterising it with a real font (used by the intro and name picks)
export async function glyphDots(text, cols, rows, font = '700 100px "Noto Sans JP"') {
  try { await document.fonts.load(font, text); } catch (e) {}
  const c = document.createElement('canvas'); c.width = cols; c.height = rows;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const size = Math.floor(rows * .92); g.font = font.replace(/\d+px/, size + 'px');
  let w = g.measureText(text).width; if (w > cols * .96) { g.font = font.replace(/\d+px/, Math.floor(size * cols * .96 / w) + 'px'); }
  g.fillText(text, cols / 2, rows / 2 + 1);
  const px = g.getImageData(0, 0, cols, rows).data, out = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (px[(y * cols + x) * 4 + 3] > 100) out.push([x, y]);
  return out;
}
