// VIDEO SYNTH: audio-reactive visuals written from scratch (WebGL feedback shader), driven by commands, presets and knobs.
// Inspired by the idea of live-coded video synths; no code from hydra (AGPL) is used.
import { S, on, h, load, store, emit } from '../core/state.js';
import { device, key, knob, choice, say, download } from '../core/ui.js';
import { E, ensure, bands } from '../audio/engine.js';
import { tracksAPI } from './tracks.js';

const VS = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D prev; uniform vec2 res; uniform float t;
uniform int src; uniform float freq, sync, offs, kal, rot, scl, modA, pix, fb, fbz, fbr, hue, sat, con, hit;
uniform vec4 au; uniform float aud;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n2(p); p*=2.03; a*=.5; } return s; }
vec2 h22(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
float vor(vec2 p){ vec2 i=floor(p),f=fract(p); float m=8.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), q=h22(i+g); q=.5+.5*sin(t*sync*2.+6.2831*q); m=min(m,length(g+q-f)); } return m; }
vec3 hsv(vec3 c){ vec3 k=clamp(abs(mod(c.x*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.); return c.z*mix(vec3(1),k,c.y); }
mat2 R(float a){ return mat2(cos(a),-sin(a),sin(a),cos(a)); }
void main(){
  vec2 q = uv - .5; q.x *= res.x/res.y;
  float A = aud;
  q *= (scl - au.x*A*.35 - hit*.08);
  q = R(t*rot + au.y*A*.4) * q;
  if (kal > 1.5) { float a = atan(q.y,q.x), r = length(q), s = 6.2831/kal; a = mod(a, s); a = abs(a - s*.5); q = vec2(cos(a),sin(a))*r; }
  if (pix > 1.) q = floor(q*pix)/pix;
  q += modA*(1.+au.y*A) * (vec2(fbm(q*3.+t*.2), fbm(q*3.+7.+t*.17)) - .5);
  float v = 0.; vec3 c = vec3(0);
  float F = freq*(1.+au.z*A*.5);
  if (src==0) { v = .5+.5*sin(q.x*F + t*sync*3. + offs); c = vec3(v, .5+.5*sin(q.x*F*1.01+t*sync*3.+offs+1.), .5+.5*sin(q.x*F*.99+t*sync*3.+offs+2.)); }
  else if (src==1) { v = fbm(q*F*.25 + t*sync*.3); c = vec3(v); }
  else if (src==2) { v = 1.-vor(q*F*.3); c = vec3(v); }
  else if (src==3) { float r = length(q), a = atan(q.y,q.x); float sides = max(3.,floor(F*.25)); float d = cos(floor(.5+a/(6.2831/sides))*(6.2831/sides)-a)*r; v = smoothstep(.32+au.x*A*.2, .30+au.x*A*.2, d); c = vec3(v); }
  else if (src==4) { float r = length(q); v = .5+.5*sin(r*F*2. - t*sync*4. + offs); c = vec3(v); }
  else { v = step(.5, fract(q.y*F*.5 + t*sync*.5)); c = vec3(v); }
  // feedback: the previous frame, zoomed and turned slightly
  vec2 fq = (uv-.5); fq = R(fbr) * fq / fbz + .5;
  vec3 pr = texture(prev, fq).rgb;
  c = max(c*(1.-fb*.45), pr*fb*.985); // trails that fade away
  // colour
  float l = dot(c, vec3(.299,.587,.114));
  vec3 col = hsv(vec3(fract(hue + l*.35 + au.z*A*.1), sat, 1.)) * l;
  col = mix(vec3(l), col, sat);
  col = (col-.5)*con+.5 + hit*.08;
  o = vec4(clamp(col,0.,1.), 1.);
}`;
const OUT = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D img; uniform vec2 res; uniform float dots; uniform int pal;
void main(){
  vec2 u = uv; vec3 c;
  if (dots > 1.) { vec2 cells = vec2(dots, floor(dots*res.y/res.x)); vec2 g = floor(u*cells)+.5; vec2 f = fract(u*cells)-.5; c = texture(img, g/cells).rgb; float l = dot(c,vec3(.299,.587,.114)); float m = smoothstep(.36,.30,max(abs(f.x),abs(f.y)) - .05); c = (pal==1||pal==2) ? vec3(l) : c; c = mix(vec3(1.)*.055, c, step(.08,l)) * m; }
  else c = texture(img, u).rgb;
  float l = dot(c, vec3(.299,.587,.114));
  if (pal==1) c = vec3(l);
  if (pal==2) c = mix(vec3(l), vec3(1.,.16,.19)*l*1.4, smoothstep(.55,.9,l));
  if (pal==3) c = 1.-c;
  o = vec4(c,1.);
}`;

const DEF = { src: 'osc', freq: 12, sync: .2, offs: 0, kal: 0, rot: .05, scl: 1, modA: .2, pix: 0, fb: .6, fbz: 1.01, fbr: .01, hue: .0, sat: .6, con: 1.1, dots: 0, pal: 'full', aud: .7 };
const SRC = { osc: 0, noise: 1, voronoi: 2, shape: 3, rings: 4, stripes: 5 }, PAL = { full: 0, mono: 1, red: 2, invert: 3 };
export const PRESETS = {
  breath: 'rings 6 .15 . kaleid 0 . modulate .25 . feedback .85 1.005 0 . color mono . dots 64 . audio .8',
  temple: 'shape 24 .2 . kaleid 6 . rotate .04 . modulate .15 . feedback .8 1.02 .01 . hue .02 . sat .3 . color red . audio .7',
  liquid: 'noise 10 .3 . modulate .6 . feedback .9 1.01 .006 . hue .55 . sat .7 . audio .6',
  glitch: 'stripes 30 1.2 . pixelate 24 . modulate .05 . feedback .4 1 0 . color invert . audio 1',
  tide: 'osc 20 .1 . rotate .02 . modulate .45 . feedback .85 1.008 -.004 . hue .52 . sat .55 . audio .7',
  embers: 'voronoi 14 .4 . feedback .88 1.015 .02 . hue .02 . sat .9 . contrast 1.4 . audio .9',
  glyph: 'voronoi 9 .2 . kaleid 4 . feedback .7 1.01 .01 . color mono . dots 48 . audio .8',
  bloom: 'osc 8 .25 . kaleid 8 . rotate .1 . modulate .3 . feedback .75 1.03 .02 . hue .8 . sat .5 . audio .8',
};
export function parse(cmd) {
  const P = { ...DEF, kal: 0, pix: 0, dots: 0, pal: 'full' };
  cmd.split(/\s+\.\s+|\s*\|\s*|\n|;/).map(s => s.trim()).filter(Boolean).forEach(part => {
    const [w, ...a] = part.split(/\s+/), n = a.map(Number), x = i => (Number.isFinite(n[i]) ? n[i] : undefined);
    if (SRC[w] != null) { P.src = w; if (x(0) != null) P.freq = x(0); if (x(1) != null) P.sync = x(1); if (x(2) != null) P.offs = x(2); }
    else if (w === 'kaleid') P.kal = x(0) ?? 4; else if (w === 'rotate') P.rot = x(0) ?? .1; else if (w === 'scale') P.scl = x(0) ?? 1;
    else if (w === 'modulate') P.modA = x(0) ?? .3; else if (w === 'pixelate') P.pix = x(0) ?? 20;
    else if (w === 'feedback') { P.fb = x(0) ?? .8; if (x(1) != null) P.fbz = x(1); if (x(2) != null) P.fbr = x(2); }
    else if (w === 'hue') P.hue = x(0) ?? 0; else if (w === 'sat') P.sat = x(0) ?? .6; else if (w === 'contrast') P.con = x(0) ?? 1;
    else if (w === 'dots') P.dots = x(0) ?? 48; else if (w === 'audio') P.aud = x(0) ?? .7; else if (w === 'speed') P.sync = x(0) ?? .2;
    else if (w === 'color' && PAL[a[0]] != null) P.pal = a[0];
  });
  return P;
}
export function serialise(P) {
  const r = v => +(+v).toFixed(3), parts = [`${P.src} ${r(P.freq)} ${r(P.sync)}`];
  if (P.kal > 1) parts.push(`kaleid ${Math.round(P.kal)}`); if (P.rot) parts.push(`rotate ${r(P.rot)}`); if (P.scl !== 1) parts.push(`scale ${r(P.scl)}`);
  if (P.modA) parts.push(`modulate ${r(P.modA)}`); if (P.pix > 1) parts.push(`pixelate ${Math.round(P.pix)}`);
  parts.push(`feedback ${r(P.fb)} ${r(P.fbz)} ${r(P.fbr)}`); if (P.hue) parts.push(`hue ${r(P.hue)}`); if (P.sat !== .6) parts.push(`sat ${r(P.sat)}`); if (P.con !== 1.1) parts.push(`contrast ${r(P.con)}`);
  if (P.pal !== 'full') parts.push(`color ${P.pal}`); if (P.dots > 1) parts.push(`dots ${Math.round(P.dots)}`); parts.push(`audio ${r(P.aud)}`);
  return parts.join(' . ');
}

const V = { gl: null, P: parse(load('vsynth', PRESETS.breath)), cmd: load('vsynth', PRESETS.breath), aspect: load('vaspect', '16:9'), hit: 0, rec: null, t0: performance.now(), full: false };
let ui = {};
function sh(gl, type, s) { const x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; }
function prog(gl, fs) { const p = gl.createProgram(); gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }
function target(gl, w, hh) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; }
const SIZES = { '1:1': [1080, 1080], '9:16': [1080, 1920], '16:9': [1920, 1080] };
function setup() {
  const cv = ui.cv, gl = V.gl = cv.getContext('webgl2', { preserveDrawingBuffer: false, antialias: false });
  if (!gl) { say('This browser has no WebGL2: the video synth needs it.'); return false; }
  V.scene = prog(gl, FS); V.out = prog(gl, OUT);
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  [V.scene, V.out].forEach(p => { const l = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); });
  resize(); return true;
}
function resize() {
  const [w, hh] = SIZES[V.aspect], k = V.rec ? 1 : .5, gl = V.gl; ui.cv.width = Math.round(w * k); ui.cv.height = Math.round(hh * k);
  ui.screen.style.aspectRatio = V.full ? 'auto' : `${w}/${hh}`;
  if (gl) { V.A = target(gl, ui.cv.width, ui.cv.height); V.B = target(gl, ui.cv.width, ui.cv.height); }
}
function frame(now) {
  const gl = V.gl; if (!gl || S.tab !== 'video') return;
  const P = V.P, w = ui.cv.width, hh = ui.cv.height, au = E.ctx ? bands() : [0, 0, 0, 0];
  V.hit *= .9;
  gl.useProgram(V.scene); gl.bindFramebuffer(gl.FRAMEBUFFER, V.A.f); gl.viewport(0, 0, w, hh);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, V.B.t);
  const u = n => gl.getUniformLocation(V.scene, n), f = (n, v) => gl.uniform1f(u(n), v);
  gl.uniform1i(u('prev'), 0); gl.uniform2f(u('res'), w, hh); f('t', (now - V.t0) / 1000); gl.uniform1i(u('src'), SRC[P.src] ?? 0);
  f('freq', P.freq); f('sync', P.sync); f('offs', P.offs); f('kal', P.kal); f('rot', P.rot); f('scl', P.scl); f('modA', P.modA); f('pix', P.pix);
  f('fb', P.fb); f('fbz', P.fbz); f('fbr', P.fbr); f('hue', P.hue); f('sat', P.sat); f('con', P.con); f('hit', V.hit); gl.uniform4f(u('au'), au[0], au[1], au[2], au[3]); f('aud', P.aud);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.useProgram(V.out); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, hh); gl.bindTexture(gl.TEXTURE_2D, V.A.t);
  const uo = n => gl.getUniformLocation(V.out, n); gl.uniform1i(uo('img'), 0); gl.uniform2f(uo('res'), w, hh); gl.uniform1f(uo('dots'), P.dots); gl.uniform1i(uo('pal'), PAL[P.pal] ?? 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  [V.A, V.B] = [V.B, V.A];
}
function apply(cmd, fromKnob = false) { V.cmd = cmd; V.P = parse(cmd); store('vsynth', cmd); if (!fromKnob) syncKnobs(); if (ui.cmd && document.activeElement !== ui.cmd) ui.cmd.value = cmd; }
function syncKnobs() { if (!ui.k) return; ui.k.kal.set(V.P.kal); ui.k.mod.set(V.P.modA); ui.k.fb.set(V.P.fb); ui.k.hue.set(V.P.hue); ui.k.aud.set(V.P.aud); ui.k.spd.set(V.P.sync); }
const tweak = (k, v) => { V.P[k] = v; const c = serialise(V.P); V.cmd = c; store('vsynth', c); if (ui.cmd) ui.cmd.value = c; };

async function recToggle(btn) {
  if (V.rec) { V.rec.mr.stop(); return; }
  ensure(); V.rec = {}; resize();
  const vs = ui.cv.captureStream(30), st = new MediaStream([...vs.getVideoTracks(), ...E.stream.stream.getAudioTracks()]);
  const types = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'], mime = types.find(t => MediaRecorder.isTypeSupported(t)) || '';
  const mr = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: 16e6 }), chunks = [];
  V.rec = { mr, t0: performance.now() }; btn.classList.add('live'); btn.textContent = 'Stop'; ui.badge.classList.add('on');
  mr.ondataavailable = e => e.data.size && chunks.push(e.data);
  mr.onstop = () => { const ext = (mr.mimeType || mime).includes('mp4') ? 'mp4' : 'webm'; download(new Blob(chunks, { type: mr.mimeType || mime }), `kemari-visual-${V.aspect.replace(':', 'x')}-${Date.now()}.${ext}`); V.rec = null; resize(); btn.classList.remove('live'); btn.textContent = 'Rec'; ui.badge.classList.remove('on'); say(`Saved a ${ext.toUpperCase()} with sound${ext === 'webm' ? ' (DaVinci may prefer converting WebM to MP4 first)' : ''}.`, 4500); };
  mr.start(500); say(`Recording ${V.aspect} video with sound. Play something! Press Stop to save.`, 3500);
}

export function initVideo(view) {
  ui.cv = h('canvas', {}); ui.badge = h('span', { class: 'recBadge' }, 'REC');
  ui.screen = h('div', { class: 'vdScreen' }, ui.cv, ui.badge);
  ui.cmd = h('textarea', { class: 'lcdInput', rows: 3, spellcheck: 'false', style: { resize: 'none', lineHeight: '1.35', fontSize: '13px' }, 'aria-label': 'Visual commands' });
  ui.cmd.value = V.cmd;
  ui.cmd.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); apply(ui.cmd.value); say('Applied.', 900); } });
  ui.cmd.addEventListener('input', () => { V.P = parse(ui.cmd.value); });
  const pre = choice(Object.fromEntries(Object.keys(PRESETS).map(k => [k, k[0].toUpperCase() + k.slice(1)])), null, v => apply(PRESETS[v]), { main: 5 });
  ui.k = {
    kal: knob({ label: 'Kaleid', min: 0, max: 12, step: 1, value: V.P.kal, onInput: v => tweak('kal', v) }),
    mod: knob({ label: 'Liquid', min: 0, max: 1, value: V.P.modA, onInput: v => tweak('modA', v) }),
    fb: knob({ label: 'Feedback', min: 0, max: .97, value: V.P.fb, color: 'b', onInput: v => tweak('fb', v) }),
    hue: knob({ label: 'Hue', min: 0, max: 1, value: V.P.hue, onInput: v => tweak('hue', v) }),
    aud: knob({ label: 'Audio', min: 0, max: 1.5, value: V.P.aud, color: 'r', onInput: v => tweak('aud', v) }),
    spd: knob({ label: 'Speed', min: 0, max: 2, value: V.P.sync, onInput: v => tweak('sync', v) }),
  };
  const out = choice({ full: 'Colour', mono: 'Mono', red: 'Red', invert: 'Invert' }, V.P.pal, v => { tweak('pal', v); });
  const dotsK = key('Dots', { on: V.P.dots > 1, title: 'Show the picture as a dot matrix, like Temari\'s screen', onClick: (e, b) => { tweak('dots', V.P.dots > 1 ? 0 : 64); b.setOn(V.P.dots > 1); } });
  const asp = choice({ '16:9': '16:9', '9:16': '9:16', '1:1': '1:1' }, V.aspect, v => { V.aspect = v; store('vaspect', v); resize(); }, { cls: 'tabs' });
  const rec = key('Rec', { cls: 'or big nol', onClick: (e, b) => recToggle(b) });
  const full = key('Full screen', { cls: 'big nol', onClick: () => { if (ui.screen.requestFullscreen) ui.screen.requestFullscreen(); } });
  const song = key('Play song', { cls: 'dk big nol', title: 'Start the Tracks sequencer so the visuals have something to dance to', onClick: (e, b) => { tracksAPI.seqPlay(); b.textContent = tracksAPI.playing ? 'Stop song' : 'Play song'; } });
  ui.screen.addEventListener('dblclick', () => ui.screen.requestFullscreen && ui.screen.requestFullscreen());
  view.append(device({ name: 'video', sub: 'audio-reactive visual synth', cls: 'vdDev', ports: [{ t: 'audio in' }, { t: 'cmd' }, { t: 'mp4', c: 'blk' }, { t: 'out', c: 'hot' }] },
    h('div', { class: 'vdGrid' },
      h('div', {}, ui.screen, h('div', { class: 'keys mt' }, rec, song, full), h('div', { class: 'mt' }, asp)),
      h('div', { class: 'col' }, h('p', { class: 'sec' }, 'Presets'), pre, h('p', { class: 'sec mt' }, 'Commands · Enter to apply'), ui.cmd,
        h('p', { class: 'muted' }, 'Sources: osc, noise, voronoi, shape, rings, stripes (+ frequency, speed). Then: kaleid, rotate, scale, modulate, pixelate, feedback, hue, sat, contrast, color mono|red|invert, dots, audio. Join with " . "'),
        h('div', { class: 'knrow mt' }, ...Object.values(ui.k)), h('div', { class: 'row mt' }, h('div', { class: 'grow' }, out), dotsK)))));
  if (!setup()) return;
  on('note', n => { if (n.on) V.hit = 1; });
  const loop = now => { frame(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  return { apply, record: () => recToggle(rec) };
}
export const videoAPI = { apply: c => apply(c), presets: PRESETS };
