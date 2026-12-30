/**
 * High-precision 48 kHz studio DSP library for offline audio asset rendering.
 * 100% original zero-dependency pure JavaScript floating-point synthesis & mastering.
 */

export const SAMPLE_RATE = 48000;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussRand(rand) {
  const u1 = Math.max(1e-7, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function softClip(x, drive = 1) {
  return Math.tanh(x * drive) / Math.tanh(Math.max(drive, 1e-4));
}

export function asymSaturate(x, drive = 1.6, bias = 0.08) {
  const v = x * drive + bias;
  return Math.tanh(v) - Math.tanh(bias);
}

/**
 * Second-order IIR Biquad filter (Audio EQ Cookbook).
 */
export class Biquad {
  constructor(type = 'lowpass', freq = 1000, q = 0.707, gainDb = 0, sr = SAMPLE_RATE) {
    this.x1 = 0;
    this.x2 = 0;
    this.y1 = 0;
    this.y2 = 0;
    this.sr = sr;
    this.set(type, freq, q, gainDb);
  }

  set(type, freq, q = 0.707, gainDb = 0) {
    const f = clamp(freq, 12, this.sr * 0.47);
    const w0 = (2 * Math.PI * f) / this.sr;
    const cosW = Math.cos(w0);
    const sinW = Math.sin(w0);
    const alpha = sinW / (2 * Math.max(0.05, q));
    const A = Math.pow(10, gainDb / 40);

    let b0 = 1;
    let b1 = 0;
    let b2 = 0;
    let a0 = 1;
    let a1 = 0;
    let a2 = 0;

    switch (type) {
      case 'lowpass':
        b0 = (1 - cosW) * 0.5;
        b1 = 1 - cosW;
        b2 = (1 - cosW) * 0.5;
        a0 = 1 + alpha;
        a1 = -2 * cosW;
        a2 = 1 - alpha;
        break;
      case 'highpass':
        b0 = (1 + cosW) * 0.5;
        b1 = -(1 + cosW);
        b2 = (1 + cosW) * 0.5;
        a0 = 1 + alpha;
        a1 = -2 * cosW;
        a2 = 1 - alpha;
        break;
      case 'bandpass':
        b0 = alpha;
        b1 = 0;
        b2 = -alpha;
        a0 = 1 + alpha;
        a1 = -2 * cosW;
        a2 = 1 - alpha;
        break;
      case 'peaking':
        b0 = 1 + alpha * A;
        b1 = -2 * cosW;
        b2 = 1 - alpha * A;
        a0 = 1 + alpha / A;
        a1 = -2 * cosW;
        a2 = 1 - alpha / A;
        break;
      case 'lowshelf': {
        const sq = 2 * Math.sqrt(A) * alpha;
        b0 = A * (A + 1 - (A - 1) * cosW + sq);
        b1 = 2 * A * (A - 1 - (A + 1) * cosW);
        b2 = A * (A + 1 - (A - 1) * cosW - sq);
        a0 = A + 1 + (A - 1) * cosW + sq;
        a1 = -2 * (A - 1 + (A + 1) * cosW);
        a2 = A + 1 + (A - 1) * cosW - sq;
        break;
      }
      case 'highshelf': {
        const sq = 2 * Math.sqrt(A) * alpha;
        b0 = A * (A + 1 + (A - 1) * cosW + sq);
        b1 = -2 * A * (A - 1 + (A + 1) * cosW);
        b2 = A * (A + 1 + (A - 1) * cosW - sq);
        a0 = A + 1 - (A - 1) * cosW + sq;
        a1 = 2 * (A - 1 - (A + 1) * cosW);
        a2 = A + 1 - (A - 1) * cosW - sq;
        break;
      }
      default:
        break;
    }

    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = a1 / a0;
    this.a2 = a2 / a0;
  }

  process(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }

  processBuffer(buf) {
    for (let i = 0; i < buf.length; i++) {
      buf[i] = this.process(buf[i]);
    }
    return buf;
  }
}

/**
 * 24 dB/oct nonlinear virtual-analog ladder lowpass filter for rich synth leads & basses.
 */
export class LadderFilter {
  constructor(sr = SAMPLE_RATE) {
    this.sr = sr;
    this.s1 = 0;
    this.s2 = 0;
    this.s3 = 0;
    this.s4 = 0;
  }

  process(x, cutoffHz, resonance = 0.25) {
    const fc = clamp(cutoffHz, 35, this.sr * 0.42);
    const g = 1 - Math.exp((-2 * Math.PI * fc) / this.sr);
    const k = clamp(resonance, 0, 0.92) * 3.6;
    const fb = x - k * this.s4;
    this.s1 += g * (Math.tanh(fb) - Math.tanh(this.s1));
    this.s2 += g * (Math.tanh(this.s1) - Math.tanh(this.s2));
    this.s3 += g * (Math.tanh(this.s2) - Math.tanh(this.s3));
    this.s4 += g * (Math.tanh(this.s3) - Math.tanh(this.s4));
    return this.s4;
  }
}

/**
 * Stereo Schroeder/Freeverb-inspired algorithmic hall/plate reverb.
 */
export function applyStereoReverb(L, R, { wet = 0.22, decay = 0.78, damp = 0.35 } = {}) {
  const n = L.length;
  const combDelaysL = [1557, 1617, 1491, 1422, 1277, 1356];
  const combDelaysR = [1580, 1640, 1514, 1445, 1300, 1379];
  const apDelays = [225, 556, 441, 341];

  const makeCombs = (delays) =>
    delays.map((len) => ({
      buf: new Float32Array(len),
      idx: 0,
      lp: 0,
      fb: clamp(decay, 0.1, 0.94),
    }));

  const makeAllpasses = (delays, shift = 0) =>
    delays.map((len) => ({
      buf: new Float32Array(len + shift),
      idx: 0,
    }));

  const combsL = makeCombs(combDelaysL);
  const combsR = makeCombs(combDelaysR);
  const apsL = makeAllpasses(apDelays, 0);
  const apsR = makeAllpasses(apDelays, 23);

  const outL = new Float32Array(n);
  const outR = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const inMono = (L[i] + R[i]) * 0.5;
    let sumL = 0;
    let sumR = 0;
    for (let c = 0; c < combsL.length; c++) {
      const cl = combsL[c];
      const dL = cl.buf[cl.idx];
      cl.lp = dL * (1 - damp) + cl.lp * damp;
      cl.buf[cl.idx] = inMono + cl.lp * cl.fb;
      cl.idx = (cl.idx + 1) % cl.buf.length;
      sumL += dL;

      const cr = combsR[c];
      const dR = cr.buf[cr.idx];
      cr.lp = dR * (1 - damp) + cr.lp * damp;
      cr.buf[cr.idx] = inMono + cr.lp * cr.fb;
      cr.idx = (cr.idx + 1) % cr.buf.length;
      sumR += dR;
    }

    let wL = sumL * 0.18;
    let wR = sumR * 0.18;
    for (let a = 0; a < apsL.length; a++) {
      const al = apsL[a];
      const dL = al.buf[al.idx];
      al.buf[al.idx] = wL + dL * 0.5;
      wL = dL - wL * 0.5;
      al.idx = (al.idx + 1) % al.buf.length;

      const ar = apsR[a];
      const dR = ar.buf[ar.idx];
      ar.buf[ar.idx] = wR + dR * 0.5;
      wR = dR - wR * 0.5;
      ar.idx = (ar.idx + 1) % ar.buf.length;
    }

    outL[i] = L[i] * (1 - wet * 0.35) + wL * wet;
    outR[i] = R[i] * (1 - wet * 0.35) + wR * wet;
  }

  L.set(outL);
  R.set(outR);
}

/**
 * Tempo-synced stereo ping-pong delay (for synth leads & clean guitars).
 */
export function applyPingPongDelay(L, R, { delaySamples = 14000, feedback = 0.34, wet = 0.24, cutoff = 4200 } = {}) {
  const n = L.length;
  const dBufL = new Float32Array(delaySamples);
  const dBufR = new Float32Array(delaySamples);
  const lpL = new Biquad('lowpass', cutoff, 0.707);
  const lpR = new Biquad('lowpass', cutoff, 0.707);
  let idx = 0;

  for (let i = 0; i < n; i++) {
    const tapL = dBufL[idx];
    const tapR = dBufR[idx];
    const inL = L[i];
    const inR = R[i];
    dBufL[idx] = lpL.process(inL + tapR * feedback);
    dBufR[idx] = lpR.process(inR * 0.8 + tapL * feedback);
    L[i] = inL + tapL * wet;
    R[i] = inR + tapR * wet;
    idx = (idx + 1) % delaySamples;
  }
}

/**
 * Seamless equal-power overlap-add loop fold:
 * Takes a buffer of length `loopSamples + fadeSamples` and folds the tail seamlessly onto the head
 * using cosine-squared equal-power crossfading so looping produces zero clicks or pops.
 */
export function foldSeamlessStereoLoop(srcL, srcR, loopSamples, fadeSamples) {
  const outL = new Float32Array(loopSamples);
  const outR = new Float32Array(loopSamples);
  for (let i = 0; i < loopSamples; i++) {
    if (i < fadeSamples && i + loopSamples < srcL.length) {
      const t = i / fadeSamples;
      const gHead = Math.sin(t * Math.PI * 0.5);
      const gTail = Math.cos(t * Math.PI * 0.5);
      outL[i] = srcL[i] * gHead + srcL[i + loopSamples] * gTail;
      outR[i] = srcR[i] * gHead + srcR[i + loopSamples] * gTail;
    } else {
      outL[i] = srcL[i];
      outR[i] = srcR[i];
    }
  }
  return { L: outL, R: outR };
}

export function foldSeamlessMonoLoop(src, loopSamples, fadeSamples) {
  const out = new Float32Array(loopSamples);
  for (let i = 0; i < loopSamples; i++) {
    if (i < fadeSamples && i + loopSamples < src.length) {
      const t = i / fadeSamples;
      const gHead = Math.sin(t * Math.PI * 0.5);
      const gTail = Math.cos(t * Math.PI * 0.5);
      out[i] = src[i] * gHead + src[i + loopSamples] * gTail;
    } else {
      out[i] = src[i];
    }
  }
  return out;
}

/**
 * Mastering bus processor: DC-blocking highpass, gentle bus compression, stereo width,
 * and smooth peak normalization/limiting to target ceiling.
 */
export function masterStereo(L, R, { targetPeak = 0.9, targetRms = 0.22, width = 1.08, compress = true } = {}) {
  const n = L.length;
  const dcL = new Biquad('highpass', 24, 0.707);
  const dcR = new Biquad('highpass', 24, 0.707);
  for (let i = 0; i < n; i++) {
    let l = dcL.process(L[i]);
    let r = dcR.process(R[i]);
    if (width !== 1) {
      const mid = (l + r) * 0.5;
      const side = (l - r) * 0.5 * width;
      l = mid + side;
      r = mid - side;
    }
    L[i] = l;
    R[i] = r;
  }

  // Gentle RMS loudness scaling before compression
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    sumSq += L[i] * L[i] + R[i] * R[i];
  }
  const curRms = Math.sqrt(sumSq / (2 * Math.max(1, n)));
  if (curRms > 1e-6 && targetRms > 0) {
    const preGain = clamp(targetRms / curRms, 0.2, 6.0);
    for (let i = 0; i < n; i++) {
      L[i] *= preGain;
      R[i] *= preGain;
    }
  }

  // Bus glue compressor + soft brickwall limiter
  if (compress) {
    let env = 0;
    const atk = 1 - Math.exp(-1 / (0.008 * SAMPLE_RATE));
    const rel = 1 - Math.exp(-1 / (0.11 * SAMPLE_RATE));
    const thresh = 0.55;
    const ratio = 3.2;
    for (let i = 0; i < n; i++) {
      const pk = Math.max(Math.abs(L[i]), Math.abs(R[i]));
      env += (pk - env) * (pk > env ? atk : rel);
      let g = 1;
      if (env > thresh) {
        const over = env / thresh;
        g = Math.pow(over, 1 / ratio - 1);
      }
      L[i] = Math.tanh(L[i] * g * 1.12) * 0.94;
      R[i] = Math.tanh(R[i] * g * 1.12) * 0.94;
    }
  }

  let maxAbs = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(L[i]);
    const b = Math.abs(R[i]);
    if (a > maxAbs) maxAbs = a;
    if (b > maxAbs) maxAbs = b;
  }
  if (maxAbs > 1e-6) {
    const norm = Math.min(targetPeak / maxAbs, 2.5);
    if (maxAbs > targetPeak || !compress) {
      for (let i = 0; i < n; i++) {
        L[i] *= norm;
        R[i] *= norm;
      }
    }
  }
}

export function masterMono(buf, { targetPeak = 0.88, targetRms = 0.2 } = {}) {
  const n = buf.length;
  const dc = new Biquad('highpass', 24, 0.707);
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    buf[i] = dc.process(buf[i]);
    sumSq += buf[i] * buf[i];
  }
  const curRms = Math.sqrt(sumSq / Math.max(1, n));
  if (curRms > 1e-6 && targetRms > 0) {
    const g = clamp(targetRms / curRms, 0.2, 6.0);
    for (let i = 0; i < n; i++) {
      buf[i] = Math.tanh(buf[i] * g * 1.05);
    }
  }
  let maxAbs = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(buf[i]);
    if (a > maxAbs) maxAbs = a;
  }
  if (maxAbs > 1e-6) {
    const norm = targetPeak / maxAbs;
    if (maxAbs > targetPeak || norm < 2.2) {
      for (let i = 0; i < n; i++) {
        buf[i] *= norm;
      }
    }
  }
}

/**
 * Karplus-Strong plucked electric guitar string synthesis (supports clean funk/city-pop & distorted rock).
 */
export function synthGuitarPluck(freq, durationS, rand, { brightness = 0.55, distort = 0, pickPos = 0.24 } = {}) {
  const n = Math.max(64, Math.round(durationS * SAMPLE_RATE));
  const out = new Float32Array(n);
  const period = Math.max(16, Math.round(SAMPLE_RATE / clamp(freq, 55, 2200)));
  const ring = new Float32Array(period);
  const lpInit = new Biquad('lowpass', 1800 + brightness * 5200, 0.8);

  // Pick excitation with comb notch for realistic bridge/neck pickup timbre
  const pickDelay = Math.max(1, Math.round(period * pickPos));
  for (let i = 0; i < period; i++) {
    const raw = (rand() * 2 - 1) * 0.9;
    ring[i] = lpInit.process(raw);
  }
  const combCopy = new Float32Array(ring);
  for (let i = 0; i < period; i++) {
    ring[i] -= combCopy[(i + period - pickDelay) % period] * 0.55;
  }

  const damp = 0.9945 + brightness * 0.0042;
  const blend = 0.35 + (1 - brightness) * 0.35;
  const cabLp = distort > 0 ? new Biquad('lowpass', 3600, 0.85) : null;
  const cabHp = distort > 0 ? new Biquad('highpass', 110, 0.707) : null;
  const cabPeak = distort > 0 ? new Biquad('peaking', 1650, 1.4, 4.5) : null;

  let idx = 0;
  for (let i = 0; i < n; i++) {
    const curr = ring[idx];
    const next = ring[(idx + 1) % period];
    ring[idx] = (curr * (1 - blend) + next * blend) * damp;
    idx = (idx + 1) % period;

    let s = curr;
    if (distort > 0) {
      s = asymSaturate(s, 1 + distort * 9.5, 0.14);
      s = cabPeak.process(cabLp.process(cabHp.process(s)));
    }
    const envTail = i > n - 1200 ? (n - i) / 1200 : 1;
    out[i] = s * envTail;
  }
  return out;
}
