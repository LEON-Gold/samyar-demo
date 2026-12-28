// The sound of a call that goes through the server (src/components/calls/voice.ts), on the browser's own sound thread.
// samyar-ear: the microphone in, pieces of 20 ms at 48 kHz out.   samyar-mouth: such pieces in, the loudspeaker out.
const RATE = 48000, PIECE = 960;

class Ear extends AudioWorkletProcessor {
  constructor() { super(); this.piece = new Float32Array(PIECE); this.n = 0; this.at = 0; this.last = 0; }
  process([input]) {
    const x = input[0]; if (!x) return true;
    const step = sampleRate / RATE;   // another device rate: read between the samples
    for (; this.at < x.length; this.at += step) {
      const i = Math.floor(this.at), f = this.at - i, a = i ? x[i - 1] : this.last;
      this.piece[this.n++] = a + (x[i] - a) * f;
      if (this.n === PIECE) { this.port.postMessage(this.piece, [this.piece.buffer]); this.piece = new Float32Array(PIECE); this.n = 0; }
    }
    this.at -= x.length; this.last = x[x.length - 1];
    return true;
  }
}

// A small store evens out what comes in bursts. It grows when it has run dry (up to half a second), shrinks slowly while all is well,
// and what has piled up beyond it is dropped, so nobody ever talks to somebody who is seconds behind.
const LEAST = 0.12, MOST = 0.5, SPARE = 0.22;
class Mouth extends AudioWorkletProcessor {
  constructor() {
    super(); this.q = []; this.have = 0; this.at = 0; this.want = 0.16; this.on = false; this.well = 0; this.loud = 0;
    this.port.onmessage = e => {
      this.q.push(e.data); this.have += e.data.length;
      if (this.have > (this.want + SPARE) * RATE) while (this.have > this.want * RATE && this.q.length > 1) { this.have -= this.q.shift().length; this.at = 0; }
    };
  }
  process(_, [out]) {
    const y = out[0], step = RATE / sampleRate;
    if (!this.on && this.have >= this.want * RATE) this.on = true;
    for (let k = 0; k < y.length; k++) {
      let v = 0;
      if (this.on) {
        while (this.q.length && this.at >= this.q[0].length) { this.at -= this.q[0].length; this.have -= this.q.shift().length; }
        if (this.q.length) v = this.q[0][Math.floor(this.at)]; else { this.on = false; this.at = 0; this.have = 0; this.want = Math.min(MOST, this.want + 0.04); this.well = 0; }
        this.at += this.on ? step : 0;
      }
      this.loud += (this.on - this.loud) * 0.005;   // no click where the sound stops and comes back
      y[k] = v * this.loud;
    }
    for (let c = 1; c < out.length; c++) out[c].set(y);
    if (this.on && ++this.well > 10 * sampleRate / y.length) { this.well = 0; this.want = Math.max(LEAST, this.want - 0.02); }
    return true;
  }
}
registerProcessor("samyar-ear", Ear);
registerProcessor("samyar-mouth", Mouth);
