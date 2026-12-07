// Records whatever is connected to it, from a given start time, and posts the audio back in chunks.
class KemariRecorder extends AudioWorkletProcessor {
  constructor() {
    super(); this.on = false; this.start = 0; this.bufL = []; this.bufR = []; this.n = 0;
    this.port.onmessage = e => {
      const m = e.data;
      if (m.cmd === 'start') { this.on = true; this.start = m.at || 0; this.n = 0; }
      if (m.cmd === 'stop') { this.on = false; this.flush(true); }
    };
  }
  flush(done) {
    if (this.bufL.length) { this.port.postMessage({ L: this.bufL, R: this.bufR }); this.bufL = []; this.bufR = []; }
    if (done) this.port.postMessage({ done: true });
  }
  process(inputs) {
    const inp = inputs[0];
    if (this.on && currentTime >= this.start) {
      const L = inp && inp[0] ? inp[0] : new Float32Array(128), R = inp && inp[1] ? inp[1] : L;
      this.bufL.push(new Float32Array(L)); this.bufR.push(new Float32Array(R)); this.n++;
      if (this.n % 64 === 0) this.flush(false);
    }
    return true;
  }
}
registerProcessor('kemari-recorder', KemariRecorder);
