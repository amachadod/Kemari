// Kemari audio engine: one AudioContext, mixer channels, a master chain
// (chorus -> dark echo + plate reverb -> tape -> master -> limiter) and a record bus.
import { S, save, emit } from '../core/state.js';

export const E = { ctx: null, ch: {}, chain: null, recBus: null, analyser: null, stream: null, rec: null, recReady: null, input: null };

export const CHANNELS = [
  ['temari', 'Temari'], ['synth', 'Synth'], ['seq', 'Seq'], ['field', 'Field'], ['lib', 'Library'], ['input', 'Input'],
  ['tape1', 'Tape 1'], ['tape2', 'Tape 2'], ['tape3', 'Tape 3'], ['tape4', 'Tape 4'], ['tape5', 'Tape 5'], ['tape6', 'Tape 6'],
];

// ---------- plate reverb impulse: dense, bright start, darker tail ----------
export function plateIR(ctx, sec = 3.2) {
  const sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr), pre = Math.floor(sr * .012);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let lp = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / (n - pre), k = 0.92 - 0.8 * Math.sqrt(t); // one-pole low-pass that closes over time
      lp += k * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * Math.pow(1 - t, 2.4) * (i - pre < sr * .002 ? (i - pre) / (sr * .002) : 1);
    }
  }
  return b;
}
function satCurve(k = 1.8) { const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } return c; }

// Builds the master chain in any context (also OfflineAudioContext for exports)
export function buildChain(ctx, fx = S.fx, bpm = S.bpm, vol = S.master) {
  const input = ctx.createGain(), A = ctx.createGain(), B = ctx.createGain(), output = ctx.createGain();
  // chorus
  const cDry = ctx.createGain(), cWet = ctx.createGain(); input.connect(cDry); cDry.connect(A); cWet.connect(A);
  const lfos = [];
  [[-.8, .011, .23], [.8, .017, .37]].forEach(([pan, dt, rate]) => {
    const d = ctx.createDelay(.1), o = ctx.createOscillator(), og = ctx.createGain(), p = ctx.createStereoPanner();
    d.delayTime.value = dt; o.frequency.value = rate; og.gain.value = .0028; o.connect(og); og.connect(d.delayTime); o.start(); lfos.push(o);
    p.pan.value = pan; input.connect(d); d.connect(p); p.connect(cWet);
  });
  // dark echo
  const dSend = ctx.createGain(), delay = ctx.createDelay(3), fb = ctx.createGain(), dlp = ctx.createBiquadFilter(), dhp = ctx.createBiquadFilter(), dRet = ctx.createGain();
  dlp.type = 'lowpass'; dhp.type = 'highpass'; dhp.frequency.value = 160;
  { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = .29; g.gain.value = .002; o.connect(g); g.connect(delay.delayTime); o.start(); lfos.push(o); }
  A.connect(dSend); dSend.connect(delay); delay.connect(dlp); dlp.connect(dhp); dhp.connect(fb); fb.connect(delay); dhp.connect(dRet); dRet.connect(B);
  // plate
  const rSend = ctx.createGain(), conv = ctx.createConvolver(), rRet = ctx.createGain(); conv.buffer = plateIR(ctx);
  A.connect(rSend); dRet.connect(rSend); rSend.connect(conv); conv.connect(rRet); rRet.connect(B);
  const dry = ctx.createGain(); A.connect(dry); dry.connect(B);
  // tape
  const tDry = ctx.createGain(), tWet = ctx.createGain(), wow = ctx.createDelay(.1), sh = ctx.createWaveShaper(), tlp = ctx.createBiquadFilter(), pre = ctx.createGain();
  wow.delayTime.value = .012; sh.curve = satCurve(); tlp.type = 'lowpass'; tlp.frequency.value = 9000; tlp.Q.value = .3; pre.gain.value = .6;
  { const a = ctx.createOscillator(), ag = ctx.createGain(), b = ctx.createOscillator(), bg = ctx.createGain(); a.frequency.value = .55; ag.gain.value = .0013; b.frequency.value = 6.1; bg.gain.value = .00011; a.connect(ag); ag.connect(wow.delayTime); b.connect(bg); bg.connect(wow.delayTime); a.start(); b.start(); lfos.push(a, b); }
  B.connect(tDry); B.connect(wow); wow.connect(pre); pre.connect(sh); sh.connect(tlp); tlp.connect(tWet);
  const master = ctx.createGain(), lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -4; lim.knee.value = 2; lim.ratio.value = 18; lim.attack.value = .002; lim.release.value = .18;
  tDry.connect(master); tWet.connect(master); master.connect(lim); lim.connect(output);
  const set = (f = S.fx, tempo = bpm, vol = S.master) => {
    const t = ctx.currentTime, r = (p, v) => p.setTargetAtTime(v, t, .05);
    r(cWet.gain, f.chorus * .9); r(cDry.gain, 1 - f.chorus * .25);
    r(dSend.gain, f.delay * .8); r(fb.gain, Math.min(.78, .35 + f.delay * .45)); r(dRet.gain, .9);
    dlp.frequency.setTargetAtTime(f.dark ? 1500 : 3800, t, .1);
    delay.delayTime.setTargetAtTime(Math.min(2.5, 60 / tempo * .75), t, .2);
    r(rSend.gain, f.reverb * 1.1); r(rRet.gain, .9); r(dry.gain, 1 - f.reverb * .3);
    r(tWet.gain, f.tape); r(tDry.gain, 1 - f.tape * .85); tlp.frequency.setTargetAtTime(9000 - f.tape * 3500, t, .1);
    r(master.gain, vol * 1.0);
  };
  set(fx, bpm, vol);
  return { input, output, set, stop: () => lfos.forEach(o => { try { o.stop(); } catch (e) {} }) };
}

function makeChannel(ctx, name) {
  const input = ctx.createGain(), fader = ctx.createGain(), pan = ctx.createStereoPanner(), mute = ctx.createGain(), meter = ctx.createAnalyser();
  meter.fftSize = 512; input.connect(fader); fader.connect(pan); pan.connect(mute); mute.connect(E.chain.input); mute.connect(meter);
  const tape = name.startsWith('tape');
  if (name === 'input') input.connect(E.recBus);          // record the FM-1 even when not monitoring
  else if (!tape) mute.connect(E.recBus);                 // everything you hear (except tapes) can be recorded
  return { name, input, fader, pan, mute, meter, vol: .8, p: 0, m: false, s: false, tape };
}

export function ensure() {
  if (E.ctx) { if (E.ctx.state !== 'running') E.ctx.resume(); return E.ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = E.ctx = new AC({ latencyHint: 'interactive' });
  E.chain = buildChain(ctx);
  E.recBus = ctx.createGain();
  E.analyser = ctx.createAnalyser(); E.analyser.fftSize = 2048; E.analyser.smoothingTimeConstant = .7;
  E.chain.output.connect(ctx.destination); E.chain.output.connect(E.analyser);
  E.stream = ctx.createMediaStreamDestination(); E.chain.output.connect(E.stream);
  const mix = loadMix();
  CHANNELS.forEach(([k]) => { E.ch[k] = makeChannel(ctx, k); const m = mix[k]; if (m) Object.assign(E.ch[k], m); });
  if (!mix.input) E.ch.input.vol = 0; // monitor off until asked
  applyMix();
  E.recReady = ctx.audioWorklet ? ctx.audioWorklet.addModule(new URL('./rec-worklet.js', import.meta.url)).then(() => {
    E.rec = new AudioWorkletNode(ctx, 'kemari-recorder', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
    const sil = ctx.createGain(); sil.gain.value = 0; E.recBus.connect(E.rec); E.rec.connect(sil); sil.connect(ctx.destination);
  }).catch(e => console.warn('recorder', e)) : Promise.resolve();
  emit('audio', ctx);
  return ctx;
}
export const ctx = () => ensure();

// ---------- mixer state ----------
function loadMix() { try { return JSON.parse(localStorage.getItem('kemari1:mix') || '{}') || {}; } catch (e) { return {}; } }
export function saveMix() {
  const o = {}; for (const k in E.ch) { const c = E.ch[k]; o[k] = { vol: c.vol, p: c.p, m: c.m, s: c.s }; }
  try { localStorage.setItem('kemari1:mix', JSON.stringify(o)); } catch (e) {}
}
export function applyMix() {
  if (!E.ctx) return;
  const t = E.ctx.currentTime, solo = Object.values(E.ch).some(c => c.s);
  for (const k in E.ch) {
    const c = E.ch[k];
    c.fader.gain.setTargetAtTime(Math.pow(c.vol, 1.6) * 1.25, t, .03);
    c.pan.pan.setTargetAtTime(c.p, t, .03);
    c.mute.gain.setTargetAtTime(c.m || (solo && !c.s) ? 0 : 1, t, .03);
  }
}
export function setFx(patch) { Object.assign(S.fx, patch); save(); if (E.chain) E.chain.set(S.fx, S.bpm, S.master); }
export function setMaster(v) { S.master = v; save(); if (E.chain) E.chain.set(S.fx, S.bpm, S.master); }
export function setBpm(v) { S.bpm = Math.round(v); save(); if (E.chain) E.chain.set(S.fx, S.bpm, S.master); emit('bpm', S.bpm); }

// level 0..1 of a channel or master (for meters)
const tmp = new Float32Array(2048);
export function level(an) {
  if (!an) return 0; const n = an.fftSize, d = n <= tmp.length ? tmp.subarray(0, n) : new Float32Array(n);
  an.getFloatTimeDomainData(d); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); return m;
}
// 0..1 bands from the master (bass, mid, high, overall) for the video synth
const fbuf = new Uint8Array(1024);
export function bands() {
  if (!E.analyser) return [0, 0, 0, 0];
  E.analyser.getByteFrequencyData(fbuf); const sr = E.ctx.sampleRate, bin = sr / 2048;
  const avg = (f0, f1) => { const a = Math.floor(f0 / bin), b = Math.max(a + 1, Math.floor(f1 / bin)); let s = 0; for (let i = a; i < b; i++) s += fbuf[i]; return s / (b - a) / 255; };
  const lo = avg(30, 200), mid = avg(200, 2000), hi = avg(2000, 9000);
  return [lo, mid, hi, (lo + mid + hi) / 3];
}

// ---------- one-shot playback of a buffer into a channel ----------
export function playBuffer(buf, chan = 'lib', { loop = false, rate = 1, gain = 1, when = 0, offset = 0 } = {}) {
  const c = ensure(), s = c.createBufferSource(), g = c.createGain();
  s.buffer = buf; s.loop = loop; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g); g.connect(E.ch[chan].input);
  s.start(when || c.currentTime + .01, offset);
  return { src: s, gain: g, stop: (fade = .05) => { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); try { s.stop(t + fade + .02); } catch (e) {} } };
}

// ---------- audio input (FM-1 through an audio interface, or a mic) ----------
export async function inputOn() {
  const c = ensure(); if (E.input) return true;
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 } });
    const src = c.createMediaStreamSource(st); src.connect(E.ch.input.input); E.input = { st, src }; emit('input', true); return true;
  } catch (e) { console.warn(e); return false; }
}
export function inputOff() { if (!E.input) return; E.input.st.getTracks().forEach(t => t.stop()); E.input.src.disconnect(); E.input = null; emit('input', false); }

// ---------- record what you hear (record bus) from a precise time ----------
export async function recordStart(at) {
  ensure(); await E.recReady; if (!E.rec) throw new Error('Recording is not supported in this browser');
  const L = [], R = [];
  return new Promise(res => {
    E.rec.port.onmessage = e => {
      if (e.data.L) { L.push(...e.data.L); R.push(...e.data.R); }
      if (e.data.done) { const n = L.reduce((a, b) => a + b.length, 0), b = E.ctx.createBuffer(2, Math.max(1, n), E.ctx.sampleRate); let o = 0; L.forEach((c, i) => { b.getChannelData(0).set(c, o); b.getChannelData(1).set(R[i], o); o += c.length; }); res(b); }
    };
    E.rec.port.postMessage({ cmd: 'start', at });
  });
}
export function recordStop() { if (E.rec) E.rec.port.postMessage({ cmd: 'stop' }); }

// decode any audio/video file into an AudioBuffer
export async function decode(arrayBuffer) { const c = ensure(); return await c.decodeAudioData(arrayBuffer.slice ? arrayBuffer.slice(0) : arrayBuffer); }
