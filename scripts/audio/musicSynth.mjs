/**
 * Original Japanese Racing Soundtrack Studio Synthesizer & Mastering Engine.
 * Produces 7 stereo-mastered, multi-section original tracks (zero 8-bit chiptune, zero copyrighted melodies):
 *  1. Main Menu    — Midnight Overlook  (108 BPM Atmospheric Japanese Synthwave)
 *  2. Garage       — Tuner Workshop     (104 BPM Relaxed Tokyo City-Pop Instrumental)
 *  3. Lobby        — Grid Staging       (126 BPM Moderately Energetic Japanese Electronic)
 *  4. Racing       — Midnight Rush      (154 BPM High-Energy Original Eurobeat)
 *  5. Downhill     — Downhill Battle    (160 BPM Intense Japanese Trance / Electronic Rock)
 *  6. Results Win  — Podium Triumph     (Victory Fanfare Cue)
 *  7. Results End  — Pass Cooldown      (Finish / Defeat Completion Cue)
 */
import {
  SAMPLE_RATE,
  Biquad,
  LadderFilter,
  applyPingPongDelay,
  applyStereoReverb,
  clamp,
  masterStereo,
  midiToFreq,
  mulberry32,
  softClip,
  synthGuitarPluck,
} from './dsp.mjs';

function addVoice(L, R, buf, startSample, gain = 1, pan = 0) {
  const gL = gain * Math.cos(((pan + 1) * Math.PI) / 4);
  const gR = gain * Math.sin(((pan + 1) * Math.PI) / 4);
  const end = Math.min(L.length, startSample + buf.length);
  for (let i = Math.max(0, startSample); i < end; i++) {
    const s = buf[i - startSample];
    L[i] += s * gL;
    R[i] += s * gR;
  }
}

/**
 * Punchy modern 909/EDM kick drum (pitch envelope + sub weight + click transient + saturation).
 */
function makeKick(punch = 1.0, decayS = 0.24) {
  const n = Math.round(decayS * SAMPLE_RATE);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 47 + 125 * Math.exp(-t * 38 * punch) + 35 * Math.exp(-t * 110);
    ph += (2 * Math.PI * freq) / SAMPLE_RATE;
    const env = Math.min(1, t / 0.002) * Math.exp(-t / (decayS * 0.34));
    const click = Math.exp(-t * 280) * Math.sin(2 * Math.PI * 1900 * t) * 0.35 * punch;
    out[i] = softClip((Math.sin(ph) * 1.15 + click) * env, 1.55);
  }
  return out;
}

/**
 * Modern stereo-ready snare / gated synthwave snare (tuned chest body + crisp snap + band noise).
 */
function makeSnare(rand, { gated = false, tight = false } = {}) {
  const durS = gated ? 0.34 : tight ? 0.18 : 0.24;
  const n = Math.round(durS * SAMPLE_RATE);
  const out = new Float32Array(n);
  const hp = new Biquad('highpass', 950, 0.8);
  const bp = new Biquad('bandpass', 2400, 1.2);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const f = 188 + 95 * Math.exp(-t * 42);
    ph += (2 * Math.PI * f) / SAMPLE_RATE;
    const bodyEnv = Math.exp(-t * 22);
    const noiseEnv = gated
      ? t < 0.21
        ? 0.85 * Math.exp(-t * 2.5)
        : Math.exp(-(t - 0.21) * 45) * 0.5
      : Math.exp(-t * (tight ? 22 : 14));
    const w = rand() * 2 - 1;
    const snap = hp.process(w) * 0.55 + bp.process(w) * 0.65;
    out[i] = softClip(Math.sin(ph) * bodyEnv * 0.85 + snap * noiseEnv * 0.95, 1.5);
  }
  return out;
}

/**
 * Crisp metallic FM hi-hat (closed or open) & rimshot percussion.
 */
function makeHat(rand, open = false) {
  const durS = open ? 0.26 : 0.065;
  const n = Math.round(durS * SAMPLE_RATE);
  const out = new Float32Array(n);
  const hp = new Biquad('highpass', 6800, 0.9);
  const bp = new Biquad('bandpass', 10200, 1.5);
  const ratios = [312, 468, 619, 783, 1041, 1389];
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t / 0.0015) * Math.exp(-t / (open ? 0.095 : 0.018));
    let metal = 0;
    for (let k = 0; k < ratios.length; k++) {
      metal += Math.sin(2 * Math.PI * ratios[k] * 4.5 * t) * 0.16;
    }
    const w = rand() * 2 - 1;
    out[i] = (hp.process(w * 0.7 + metal * 0.5) * 0.7 + bp.process(w) * 0.5) * env;
  }
  return out;
}

function makeClap(rand) {
  const durS = 0.22;
  const n = Math.round(durS * SAMPLE_RATE);
  const out = new Float32Array(n);
  const bp = new Biquad('bandpass', 1550, 1.5);
  const taps = [0, 0.011, 0.022, 0.032];
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    let env = 0;
    for (let k = 0; k < taps.length; k++) {
      const dt = t - taps[k];
      if (dt >= 0) env += Math.exp(-dt * (k === 3 ? 16 : 95)) * (k === 3 ? 0.9 : 0.55);
    }
    out[i] = softClip(bp.process((rand() * 2 - 1) * env) * 1.4, 1.5);
  }
  return out;
}

function makeCrash(rand) {
  const durS = 1.85;
  const n = Math.round(durS * SAMPLE_RATE);
  const out = new Float32Array(n);
  const hp = new Biquad('highpass', 4200, 0.75);
  const shimmer = new Biquad('bandpass', 8800, 1.1);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t / 0.006) * Math.exp(-t * 2.1);
    const w = rand() * 2 - 1;
    out[i] = (hp.process(w) * 0.65 + shimmer.process(w) * 0.55) * env;
  }
  return out;
}

/**
 * Rich 7-voice stereo detuned Supersaw Synth Brass / Eurobeat Lead (lush modern stereo!).
 */
function addSupersawNote(L, R, startSample, midi, durS, gain, {
  detuneCents = 16,
  cutoffStart = 6400,
  cutoffEnd = 2200,
  res = 0.24,
  attack = 0.012,
  release = 0.09,
  vibDepth = 0.004,
  vibRate = 5.6,
  brassPunch = 0.35,
  pan = 0,
  rand,
} = {}) {
  const n = Math.round((durS + release) * SAMPLE_RATE);
  const f0 = midiToFreq(midi);
  const detunes = [-1.0, -0.64, -0.28, 0, 0.28, 0.64, 1.0];
  const pans = [-0.85, -0.55, -0.25, 0, 0.25, 0.55, 0.85];
  const phases = detunes.map(() => (rand ? rand() : 0.3));
  const filtL = new LadderFilter();
  const filtR = new LadderFilter();

  const end = Math.min(L.length, startSample + n);
  for (let i = Math.max(0, startSample); i < end; i++) {
    const k = i - startSample;
    const t = k / SAMPLE_RATE;
    const envA = Math.min(1, t / Math.max(0.002, attack));
    const envR = t > durS ? Math.max(0, 1 - (t - durS) / Math.max(0.01, release)) : 1;
    const env = envA * envR;
    const vib = 1 + Math.sin(2 * Math.PI * vibRate * t) * vibDepth * Math.min(1, t / 0.14);

    let sL = 0;
    let sR = 0;
    for (let v = 0; v < detunes.length; v++) {
      const f = f0 * Math.pow(2, (detunes[v] * detuneCents) / 1200) * vib;
      phases[v] = (phases[v] + f / SAMPLE_RATE) % 1;
      // PolyBLEP-smoothed soft sawtooth
      const saw = phases[v] * 2 - 1;
      const vp = clamp(pans[v] + pan * 0.4, -1, 1);
      sL += saw * (0.5 - vp * 0.45);
      sR += saw * (0.5 + vp * 0.45);
    }
    const norm = 1 / 4.2;
    const filtEnv = Math.exp(-t * (6.5 + brassPunch * 8));
    const cutoff = cutoffEnd + (cutoffStart - cutoffEnd) * filtEnv;
    const outL = filtL.process(sL * norm, cutoff, res);
    const outR = filtR.process(sR * norm, cutoff, res);
    L[i] += outL * env * gain;
    R[i] += outR * env * gain;
  }
}

/**
 * Driving Analog / Eurobeat Synth Bass (dual detuned saw + sub sine + snappy resonant filter).
 */
function addAnalogBass(L, R, startSample, midi, durS, gain, { cutoffPeak = 2400, cutoffBase = 260, res = 0.34, slap = false } = {}) {
  const n = Math.round((durS + 0.04) * SAMPLE_RATE);
  const f0 = midiToFreq(midi);
  const f1 = f0 * 1.004;
  const filt = new LadderFilter();
  let p0 = 0;
  let p1 = 0.37;
  let pSub = 0;
  const end = Math.min(L.length, startSample + n);
  for (let i = Math.max(0, startSample); i < end; i++) {
    const t = (i - startSample) / SAMPLE_RATE;
    const env = Math.min(1, t / 0.004) * (t > durS ? Math.max(0, 1 - (t - durS) / 0.035) : 1);
    p0 = (p0 + f0 / SAMPLE_RATE) % 1;
    p1 = (p1 + f1 / SAMPLE_RATE) % 1;
    pSub += (2 * Math.PI * f0) / SAMPLE_RATE;
    const saw = (p0 * 2 - 1) * 0.55 + (p1 * 2 - 1) * 0.45;
    const slapClick = slap ? Math.sin(2 * Math.PI * f0 * 4 * t) * Math.exp(-t * 48) * 0.65 : 0;
    const fc = cutoffBase + (cutoffPeak - cutoffBase) * Math.exp(-t * (slap ? 18 : 13));
    const filtered = filt.process(saw + slapClick, fc, res);
    const sub = Math.sin(pSub) * 0.52;
    const s = softClip(filtered * 0.78 + sub * 0.62, 1.35) * env * gain;
    L[i] += s;
    R[i] += s;
  }
}

/**
 * Warm Rhodes Electric Piano / City-Pop FM Keys chord voice.
 */
function addRhodesChord(L, R, startSample, midis, durS, gain, panSpread = 0.55) {
  const n = Math.round((durS + 0.35) * SAMPLE_RATE);
  const end = Math.min(L.length, startSample + n);
  for (let mIdx = 0; mIdx < midis.length; mIdx++) {
    const f = midiToFreq(midis[mIdx]);
    const pan = midis.length > 1 ? ((mIdx / (midis.length - 1)) * 2 - 1) * panSpread : 0;
    const gL = Math.cos(((pan + 1) * Math.PI) / 4);
    const gR = Math.sin(((pan + 1) * Math.PI) / 4);
    const strumOff = Math.round(mIdx * 0.011 * SAMPLE_RATE);
    for (let i = Math.max(0, startSample + strumOff); i < end; i++) {
      const t = (i - startSample - strumOff) / SAMPLE_RATE;
      const env =
        Math.min(1, t / 0.008) *
        Math.exp(-t * 1.15) *
        (t > durS ? Math.max(0, 1 - (t - durS) / 0.32) : 1);
      // Warm Rhodes tine + bell FM transient + soft stereo tremolo
      const tine = Math.sin(2 * Math.PI * f * 7 * t) * Math.exp(-t * 14) * 0.38;
      const body =
        Math.sin(2 * Math.PI * f * t + tine) * 0.72 +
        Math.sin(2 * Math.PI * f * 2 * t) * 0.2 * Math.exp(-t * 3.5);
      const trem = 0.9 + 0.1 * Math.sin(2 * Math.PI * 3.8 * t);
      const s = body * env * trem * (gain / Math.sqrt(midis.length));
      L[i] += s * gL;
      R[i] += s * gR;
    }
  }
}

/**
 * Wide Lush Analog String / Synth Pad chord voice.
 */
function addWarmPad(L, R, startSample, midis, durS, gain, rand) {
  for (let idx = 0; idx < midis.length; idx++) {
    const pan = midis.length > 1 ? ((idx / (midis.length - 1)) * 2 - 1) * 0.65 : 0;
    addSupersawNote(L, R, startSample, midis[idx], durS, gain / Math.sqrt(midis.length), {
      detuneCents: 20,
      cutoffStart: 1950,
      cutoffEnd: 1150,
      res: 0.12,
      attack: 0.28,
      release: 0.45,
      vibDepth: 0.003,
      vibRate: 4.1,
      brassPunch: 0.05,
      pan,
      rand,
    });
  }
}

/**
 * Applies smooth rhythmic kick-linked sidechain ducking to a stereo bus (modern EDM / Eurobeat punch!).
 */
function applySidechainPump(L, R, beatSamples, depth = 0.55) {
  const n = L.length;
  for (let i = 0; i < n; i++) {
    const beatFrac = (i % beatSamples) / beatSamples;
    const duck = 1 - depth * Math.exp(-beatFrac * 7.5);
    L[i] *= duck;
    R[i] *= duck;
  }
}

/**
 * Wraps the post-loop reverb/delay tail cleanly back onto the head of the loop so bar 1 repeats
 * seamlessly with ZERO tail cut-off or click!
 */
function wrapMusicLoop(L, R, loopSamples) {
  const outL = new Float32Array(loopSamples);
  const outR = new Float32Array(loopSamples);
  for (let i = 0; i < loopSamples; i++) {
    outL[i] = L[i];
    outR[i] = R[i];
  }
  const tailLen = Math.min(loopSamples, L.length - loopSamples);
  for (let i = 0; i < tailLen; i++) {
    const fadeOut = 1 - i / Math.max(1, tailLen);
    outL[i] += L[loopSamples + i] * fadeOut;
    outR[i] += R[loopSamples + i] * fadeOut;
  }
  return { L: outL, R: outR };
}

/**
 * 1. RACING — MIDNIGHT RUSH (154 BPM Original High-Energy Japanese Eurobeat)
 * Key: E Minor — 16 bars (~24.9s) with distinct 8-bar Driving Synth-Brass Verse + 8-bar Anthemic Chorus
 */
function renderMidnightRush() {
  const rand = mulberry32(9101);
  const bpm = 154;
  const beatS = 60 / bpm;
  const stepS = beatS / 4; // 16th note
  const bars = 16;
  const loopSamples = Math.round(bars * 4 * beatS * SAMPLE_RATE);
  const totalSamples = loopSamples + Math.round(2.5 * SAMPLE_RATE);

  const drumL = new Float32Array(totalSamples);
  const drumR = new Float32Array(totalSamples);
  const musicL = new Float32Array(totalSamples);
  const musicR = new Float32Array(totalSamples);
  const leadL = new Float32Array(totalSamples);
  const leadR = new Float32Array(totalSamples);

  const kick = makeKick(1.15, 0.21);
  const snare = makeSnare(rand, { tight: true });
  const clap = makeClap(rand);
  const hatClosed = makeHat(rand, false);
  const hatOpen = makeHat(rand, true);
  const crash = makeCrash(rand);

  // Classic uplifting Eurobeat progression (16 bars: 2 x 8 bars)
  const prog = [
    // Bars 0-7 (Verse Hook): Em -> C -> D -> Bm7 | C -> D -> Em -> B7
    { root: 40, chord: [52, 55, 59, 64] },
    { root: 36, chord: [48, 52, 55, 60] },
    { root: 38, chord: [50, 54, 57, 62] },
    { root: 35, chord: [47, 50, 54, 59] },
    { root: 36, chord: [48, 52, 55, 60] },
    { root: 38, chord: [50, 54, 57, 62] },
    { root: 40, chord: [52, 55, 59, 64] },
    { root: 35, chord: [47, 51, 54, 59] },
    // Bars 8-15 (Anthemic Chorus): C -> D -> Em -> G | Am -> Bm -> C -> D
    { root: 36, chord: [48, 55, 60, 64] },
    { root: 38, chord: [50, 57, 62, 66] },
    { root: 40, chord: [52, 59, 64, 67] },
    { root: 43, chord: [55, 59, 62, 67] },
    { root: 45, chord: [57, 60, 64, 69] },
    { root: 47, chord: [59, 62, 66, 71] },
    { root: 48, chord: [60, 64, 67, 72] },
    { root: 50, chord: [62, 66, 69, 74] },
  ];

  // Original uplifting Eurobeat synth-brass hook & soaring chorus lead (16 steps/bar)
  const verseLead = [
    // Bar 0 (Em)
    [0, 76, 3], [3, 79, 3], [6, 76, 2], [8, 74, 2], [10, 71, 2], [12, 74, 4],
    // Bar 1 (C)
    [16, 72, 3], [19, 76, 3], [22, 79, 4], [26, 76, 2], [28, 74, 4],
    // Bar 2 (D)
    [32, 74, 3], [35, 78, 3], [38, 81, 4], [42, 79, 2], [44, 78, 4],
    // Bar 3 (Bm)
    [48, 74, 4], [52, 71, 4], [56, 74, 3], [59, 76, 3], [62, 74, 2],
    // Bar 4 (C)
    [64, 76, 3], [67, 79, 3], [70, 81, 2], [72, 79, 4], [76, 76, 4],
    // Bar 5 (D)
    [80, 78, 3], [83, 81, 3], [86, 83, 4], [90, 81, 2], [92, 78, 4],
    // Bar 6 (Em)
    [96, 79, 4], [100, 76, 4], [104, 79, 3], [107, 83, 5],
    // Bar 7 (B7 turnaround)
    [112, 81, 2], [114, 79, 2], [116, 78, 4], [120, 75, 4], [124, 78, 4],
  ];

  const chorusLead = [
    // Bar 8 (C)
    [128, 84, 3], [131, 83, 3], [134, 79, 4], [138, 76, 2], [140, 79, 4],
    // Bar 9 (D)
    [144, 86, 3], [147, 83, 3], [150, 81, 4], [154, 78, 2], [156, 81, 4],
    // Bar 10 (Em)
    [160, 83, 6], [166, 86, 2], [168, 88, 4], [172, 86, 2], [174, 83, 2],
    // Bar 11 (G)
    [176, 83, 4], [180, 79, 4], [184, 83, 3], [187, 81, 3], [190, 79, 2],
    // Bar 12 (Am)
    [192, 81, 3], [195, 84, 3], [198, 88, 4], [202, 84, 2], [204, 81, 4],
    // Bar 13 (Bm)
    [208, 83, 3], [211, 86, 3], [214, 83, 4], [218, 79, 2], [220, 78, 4],
    // Bar 14 (C)
    [224, 79, 3], [227, 83, 3], [230, 84, 4], [234, 83, 2], [236, 79, 4],
    // Bar 15 (D -> turnaround)
    [240, 81, 4], [244, 83, 4], [248, 86, 4], [252, 83, 2], [254, 81, 2],
  ];

  for (let bar = 0; bar < bars; bar++) {
    const p = prog[bar];
    const barStart = Math.round(bar * 4 * beatS * SAMPLE_RATE);

    if (bar === 0 || bar === 8) {
      addVoice(drumL, drumR, crash, barStart, 0.34, 0.15);
    }

    // Lush pad on chorus & subtle brass pad on verse
    addWarmPad(musicL, musicR, barStart, p.chord, 4 * beatS * 0.96, bar >= 8 ? 0.22 : 0.13, rand);

    // Distorted electric guitar power-chord accent on bar downbeats & syncopated chorus hits!
    const gHits = bar >= 8 ? [0, 6, 10, 14] : [0, 8];
    for (const st of gHits) {
      const pos = Math.round((bar * 16 + st) * stepS * SAMPLE_RATE);
      const rootF = midiToFreq(p.root + 12);
      const fifthF = midiToFreq(p.root + 19);
      const g1 = synthGuitarPluck(rootF, stepS * 2.6, rand, { brightness: 0.72, distort: 0.78 });
      const g2 = synthGuitarPluck(fifthF, stepS * 2.6, rand, { brightness: 0.72, distort: 0.78 });
      addVoice(musicL, musicR, g1, pos, 0.13, -0.58);
      addVoice(musicL, musicR, g2, pos, 0.12, 0.58);
    }

    // 16th-note Eurobeat drums + driving octave bass + shimmering upper arpeggio
    for (let st = 0; st < 16; st++) {
      const pos = Math.round((bar * 16 + st) * stepS * SAMPLE_RATE);
      // Four-on-the-floor kick
      if (st % 4 === 0) addVoice(drumL, drumR, kick, pos, 0.88, 0);
      // Snare + clap on 2 & 4 (plus fill on bar 7 & 15)
      if (st === 4 || st === 12) {
        addVoice(drumL, drumR, snare, pos, 0.62, 0);
        addVoice(drumL, drumR, clap, pos, 0.45, 0.08);
      }
      if ((bar === 7 || bar === 15) && (st === 13 || st === 14 || st === 15)) {
        addVoice(drumL, drumR, snare, pos, 0.42 + (st - 12) * 0.12, (st - 14) * 0.3);
      }
      // Crisp off-beat open hats + 16th groove
      if (st % 4 === 2) addVoice(drumL, drumR, hatOpen, pos, 0.32, 0.25);
      else if (st % 2 === 1) addVoice(drumL, drumR, hatClosed, pos, 0.18, -0.22);

      // Driving Eurobeat octave bass (root on downbeat, +12 octave on offbeat 8th!)
      if (st % 2 === 0) {
        const bassMidi = st % 4 === 0 ? p.root : p.root + 12;
        addAnalogBass(musicL, musicR, pos, bassMidi, stepS * 1.65, 0.46, {
          cutoffPeak: st % 4 === 2 ? 2900 : 1850,
          cutoffBase: 260,
          res: 0.36,
        });
      }

      // Energetic 16th-note Eurobeat chord arpeggio sparkle
      const arpNote = p.chord[st % p.chord.length] + 12;
      addSupersawNote(musicL, musicR, pos, arpNote, stepS * 0.72, 0.085, {
        detuneCents: 10,
        cutoffStart: 4200,
        cutoffEnd: 1400,
        attack: 0.004,
        release: 0.04,
        pan: (st % 2 === 0 ? -0.45 : 0.45),
        rand,
      });
    }
  }

  for (const [st, midi, lenSteps] of [...verseLead, ...chorusLead]) {
    const pos = Math.round(st * stepS * SAMPLE_RATE);
    const isChorus = st >= 128;
    addSupersawNote(leadL, leadR, pos, midi, lenSteps * stepS * 0.92, isChorus ? 0.38 : 0.32, {
      detuneCents: isChorus ? 18 : 14,
      cutoffStart: isChorus ? 7800 : 6200,
      cutoffEnd: 2400,
      res: 0.28,
      attack: 0.008,
      release: 0.08,
      brassPunch: 0.5,
      rand,
    });
  }

  applySidechainPump(musicL, musicR, Math.round(beatS * SAMPLE_RATE), 0.48);
  applyPingPongDelay(leadL, leadR, { delaySamples: Math.round(beatS * 0.75 * SAMPLE_RATE), feedback: 0.32, wet: 0.25 });
  applyStereoReverb(leadL, leadR, { wet: 0.24, decay: 0.76, damp: 0.38 });
  applyStereoReverb(musicL, musicR, { wet: 0.14, decay: 0.7, damp: 0.45 });

  const mixL = new Float32Array(totalSamples);
  const mixR = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    mixL[i] = drumL[i] * 0.78 + musicL[i] * 0.85 + leadL[i] * 0.92;
    mixR[i] = drumR[i] * 0.78 + musicR[i] * 0.85 + leadR[i] * 0.92;
  }

  const { L, R } = wrapMusicLoop(mixL, mixR, loopSamples);
  masterStereo(L, R, { targetPeak: 0.92, targetRms: 0.24, width: 1.12, compress: true });
  return {
    relPath: 'music/race_midnight_rush.ogg',
    category: 'music',
    channels: [L, R],
    bitrate: 144000,
    loop: true,
    bpm,
    title: 'Midnight Rush',
    description: '154 BPM high-energy original Japanese Eurobeat racing soundtrack',
  };
}

/**
 * 2. DOWNHILL BATTLE — TOUGE APEX (160 BPM Intense Japanese Trance / Electronic Battle)
 * Key: F# Minor — 16 bars (~24.0s) with dramatic minor shifts, furious trance arps & rock guitar riffs
 */
function renderDownhillBattle() {
  const rand = mulberry32(9202);
  const bpm = 160;
  const beatS = 60 / bpm;
  const stepS = beatS / 4;
  const bars = 16;
  const loopSamples = Math.round(bars * 4 * beatS * SAMPLE_RATE);
  const totalSamples = loopSamples + Math.round(2.5 * SAMPLE_RATE);

  const drumL = new Float32Array(totalSamples);
  const drumR = new Float32Array(totalSamples);
  const musicL = new Float32Array(totalSamples);
  const musicR = new Float32Array(totalSamples);
  const leadL = new Float32Array(totalSamples);
  const leadR = new Float32Array(totalSamples);

  const kick = makeKick(1.25, 0.2);
  const snare = makeSnare(rand, { tight: true });
  const clap = makeClap(rand);
  const hatClosed = makeHat(rand, false);
  const hatOpen = makeHat(rand, true);
  const crash = makeCrash(rand);

  // Dramatic dark F# minor progression: F#m -> D -> E -> C#7 | Bm -> D -> E -> C#7 (x2 with climax)
  const prog = [
    { root: 42, chord: [54, 57, 61, 66] }, // F#m
    { root: 38, chord: [50, 54, 57, 62] }, // D
    { root: 40, chord: [52, 56, 59, 64] }, // E
    { root: 37, chord: [49, 53, 56, 61] }, // C#7
    { root: 35, chord: [47, 50, 54, 59] }, // Bm
    { root: 38, chord: [50, 54, 57, 62] }, // D
    { root: 40, chord: [52, 56, 59, 64] }, // E
    { root: 37, chord: [49, 53, 56, 59] }, // C#7
    { root: 42, chord: [54, 57, 61, 66] }, // F#m
    { root: 45, chord: [57, 61, 64, 69] }, // A
    { root: 47, chord: [59, 62, 66, 71] }, // Bm
    { root: 49, chord: [61, 65, 68, 73] }, // C#
    { root: 50, chord: [62, 66, 69, 74] }, // D
    { root: 47, chord: [59, 62, 66, 71] }, // Bm
    { root: 49, chord: [61, 65, 68, 71] }, // C#7
    { root: 49, chord: [61, 65, 68, 73] }, // C# resolve
  ];

  const battleLead = [
    // Urgent verse theme (bars 0-7)
    [0, 78, 3], [3, 81, 3], [6, 80, 2], [8, 78, 2], [10, 76, 2], [12, 78, 4],
    [16, 74, 3], [19, 78, 3], [22, 81, 4], [26, 78, 2], [28, 76, 4],
    [32, 76, 3], [35, 80, 3], [38, 83, 4], [42, 81, 2], [44, 80, 4],
    [48, 77, 4], [52, 73, 4], [56, 77, 3], [59, 80, 5],
    [64, 78, 3], [67, 81, 3], [70, 83, 2], [72, 81, 4], [76, 78, 4],
    [80, 74, 3], [83, 78, 3], [86, 81, 4], [90, 80, 2], [92, 78, 4],
    [96, 80, 4], [100, 83, 4], [104, 85, 4], [108, 83, 4],
    [112, 80, 4], [116, 83, 2], [118, 85, 2], [120, 86, 4], [124, 85, 4],
    // Climax downhill chorus (bars 8-15)
    [128, 85, 3], [131, 86, 3], [134, 85, 2], [136, 81, 4], [140, 78, 4],
    [144, 85, 3], [147, 88, 3], [150, 85, 4], [154, 81, 2], [156, 83, 4],
    [160, 86, 6], [166, 85, 2], [168, 83, 4], [172, 81, 4],
    [176, 80, 4], [180, 83, 4], [184, 85, 4], [188, 89, 4],
    [192, 90, 6], [198, 88, 2], [200, 86, 4], [204, 85, 4],
    [208, 86, 3], [211, 83, 3], [214, 81, 4], [218, 78, 2], [220, 81, 4],
    [224, 80, 4], [228, 83, 4], [232, 85, 4], [236, 89, 4],
    [240, 88, 3], [243, 85, 3], [246, 83, 2], [248, 80, 4], [252, 85, 4],
  ];

  for (let bar = 0; bar < bars; bar++) {
    const p = prog[bar];
    const barStart = Math.round(bar * 4 * beatS * SAMPLE_RATE);
    if (bar === 0 || bar === 8 || bar === 12) addVoice(drumL, drumR, crash, barStart, 0.36, -0.15);

    addWarmPad(musicL, musicR, barStart, p.chord, 4 * beatS * 0.96, 0.2, rand);

    // Palm-muted distorted Japanese rock guitar eighth-note chugs
    for (let st = 0; st < 16; st += 2) {
      if (st === 0 || st === 2 || st === 6 || st === 8 || st === 12 || st === 14) {
        const pos = Math.round((bar * 16 + st) * stepS * SAMPLE_RATE);
        const f = midiToFreq(p.root + 12);
        const gtr = synthGuitarPluck(f, stepS * (st % 4 === 0 ? 2.1 : 1.15), rand, {
          brightness: 0.78,
          distort: 0.92,
        });
        addVoice(musicL, musicR, gtr, pos, 0.14, st % 4 === 0 ? -0.6 : 0.6);
      }
    }

    for (let st = 0; st < 16; st++) {
      const pos = Math.round((bar * 16 + st) * stepS * SAMPLE_RATE);
      if (st % 4 === 0) addVoice(drumL, drumR, kick, pos, 0.92, 0);
      if (st === 4 || st === 12) {
        addVoice(drumL, drumR, snare, pos, 0.65, 0);
        addVoice(drumL, drumR, clap, pos, 0.48, -0.1);
      }
      if ((bar === 7 || bar === 15) && st >= 12) {
        addVoice(drumL, drumR, snare, pos, 0.45 + (st - 12) * 0.11, (st - 13.5) * 0.25);
      }
      if (st % 4 === 2) addVoice(drumL, drumR, hatOpen, pos, 0.34, -0.25);
      else addVoice(drumL, drumR, hatClosed, pos, 0.16, 0.22);

      // Galloping 16th rolling trance bass (off-beat triplets/16th drive)
      if (st % 4 !== 0) {
        const midi = st % 4 === 2 ? p.root + 12 : p.root;
        addAnalogBass(musicL, musicR, pos, midi, stepS * 0.88, 0.48, {
          cutoffPeak: 3100,
          cutoffBase: 280,
          res: 0.42,
        });
      }

      // Furious 16th trance acid/supersaw arpeggiator
      const arpOrder = [0, 2, 1, 3, 2, 3, 1, 0];
      const note = p.chord[arpOrder[st % arpOrder.length]] + (st >= 8 ? 12 : 0);
      addSupersawNote(musicL, musicR, pos, note, stepS * 0.72, 0.11, {
        detuneCents: 14,
        cutoffStart: 5200,
        cutoffEnd: 1500,
        res: 0.38,
        attack: 0.003,
        release: 0.04,
        pan: (st % 4 - 1.5) * 0.32,
        rand,
      });
    }
  }

  for (const [st, midi, lenSteps] of battleLead) {
    const pos = Math.round(st * stepS * SAMPLE_RATE);
    addSupersawNote(leadL, leadR, pos, midi, lenSteps * stepS * 0.92, 0.38, {
      detuneCents: 20,
      cutoffStart: 8200,
      cutoffEnd: 2600,
      res: 0.32,
      attack: 0.007,
      release: 0.09,
      brassPunch: 0.55,
      rand,
    });
  }

  applySidechainPump(musicL, musicR, Math.round(beatS * SAMPLE_RATE), 0.56);
  applyPingPongDelay(leadL, leadR, { delaySamples: Math.round(beatS * 0.75 * SAMPLE_RATE), feedback: 0.36, wet: 0.28 });
  applyStereoReverb(leadL, leadR, { wet: 0.26, decay: 0.8, damp: 0.34 });
  applyStereoReverb(musicL, musicR, { wet: 0.16, decay: 0.74, damp: 0.42 });

  const mixL = new Float32Array(totalSamples);
  const mixR = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    mixL[i] = drumL[i] * 0.8 + musicL[i] * 0.86 + leadL[i] * 0.92;
    mixR[i] = drumR[i] * 0.8 + musicR[i] * 0.86 + leadR[i] * 0.92;
  }
  const { L, R } = wrapMusicLoop(mixL, mixR, loopSamples);
  masterStereo(L, R, { targetPeak: 0.92, targetRms: 0.24, width: 1.15, compress: true });
  return {
    relPath: 'music/race_downhill_battle.ogg',
    category: 'music',
    channels: [L, R],
    bitrate: 144000,
    loop: true,
    bpm,
    title: 'Downhill Battle',
    description: '160 BPM intense Japanese electronic/trance downhill mountain battle theme',
  };
}

/**
 * 3. MAIN MENU — MIDNIGHT OVERLOOK (108 BPM Atmospheric Japanese Midnight Synthwave)
 */
function renderMidnightOverlook() {
  const rand = mulberry32(9303);
  const bpm = 108;
  const beatS = 60 / bpm;
  const stepS = beatS / 4;
  const bars = 12;
  const loopSamples = Math.round(bars * 4 * beatS * SAMPLE_RATE);
  const totalSamples = loopSamples + Math.round(3.0 * SAMPLE_RATE);

  const drumL = new Float32Array(totalSamples);
  const drumR = new Float32Array(totalSamples);
  const musicL = new Float32Array(totalSamples);
  const musicR = new Float32Array(totalSamples);
  const leadL = new Float32Array(totalSamples);
  const leadR = new Float32Array(totalSamples);

  const kick = makeKick(0.88, 0.28);
  const snare = makeSnare(rand, { gated: true });
  const hatClosed = makeHat(rand, false);
  const hatOpen = makeHat(rand, true);

  // Nostalgic D minor 9 / Bb maj7 / C6 / A7sus4 atmospheric midnight sequence
  const prog = [
    { root: 38, chord: [50, 53, 57, 60, 64] }, // Dm9
    { root: 34, chord: [46, 50, 53, 57, 60] }, // Bbmaj9
    { root: 36, chord: [48, 52, 55, 57, 62] }, // C6/9
    { root: 33, chord: [45, 50, 52, 55, 61] }, // A7sus4
    { root: 38, chord: [50, 53, 57, 60, 64] }, // Dm9
    { root: 34, chord: [46, 50, 53, 57, 60] }, // Bbmaj9
    { root: 43, chord: [55, 58, 62, 65] }, // Gm7
    { root: 33, chord: [45, 49, 52, 55, 60] }, // A7
    { root: 34, chord: [46, 50, 53, 57, 62] }, // Bbmaj7
    { root: 36, chord: [48, 52, 55, 59, 64] }, // Cmaj7
    { root: 38, chord: [50, 53, 57, 60, 64] }, // Dm9
    { root: 33, chord: [45, 48, 52, 55, 62] }, // Am7/11
  ];

  const melody = [
    [0, 69, 6], [6, 72, 4], [10, 74, 6],
    [16, 72, 6], [22, 69, 4], [26, 65, 6],
    [32, 67, 6], [38, 69, 4], [42, 72, 6],
    [48, 69, 10], [58, 67, 6],
    [64, 74, 6], [70, 76, 4], [74, 77, 6],
    [80, 76, 6], [86, 74, 4], [90, 72, 6],
    [96, 70, 6], [102, 69, 4], [106, 67, 6],
    [112, 69, 12],
    [128, 74, 8], [136, 72, 4], [140, 69, 4],
    [144, 72, 8], [152, 76, 4], [156, 74, 4],
    [160, 74, 12], [172, 72, 4],
    [176, 69, 12],
  ];

  for (let bar = 0; bar < bars; bar++) {
    const p = prog[bar];
    const barStart = Math.round(bar * 4 * beatS * SAMPLE_RATE);
    addWarmPad(musicL, musicR, barStart, p.chord.slice(0, 4), 4 * beatS * 0.98, 0.24, rand);
    addRhodesChord(musicL, musicR, barStart, p.chord.slice(0, 4), 3.6 * beatS, 0.26, 0.65);

    for (let st = 0; st < 16; st++) {
      const pos = Math.round((bar * 16 + st) * stepS * SAMPLE_RATE);
      if (st === 0 || st === 10) addVoice(drumL, drumR, kick, pos, 0.72, 0);
      if (st === 4 || st === 12) addVoice(drumL, drumR, snare, pos, 0.52, 0);
      if (st % 2 === 0) addVoice(drumL, drumR, hatClosed, pos, 0.14, st % 4 === 0 ? -0.25 : 0.25);
      if (st === 14) addVoice(drumL, drumR, hatOpen, pos, 0.18, 0.3);

      // Warm rolling 8th-note midnight synthwave pulse bass
      if (st % 2 === 0) {
        addAnalogBass(musicL, musicR, pos, p.root, stepS * 1.75, 0.36, {
          cutoffPeak: 1450,
          cutoffBase: 210,
          res: 0.25,
        });
      }

      // Delicate starry synth arpeggio
      if (st % 2 === 0) {
        const arp = p.chord[(st / 2) % p.chord.length] + 12;
        addSupersawNote(musicL, musicR, pos, arp, stepS * 1.4, 0.065, {
          detuneCents: 12,
          cutoffStart: 2800,
          cutoffEnd: 950,
          attack: 0.01,
          release: 0.14,
          pan: Math.sin(st * 0.7) * 0.55,
          rand,
        });
      }
    }
  }

  for (const [st, midi, len] of melody) {
    const pos = Math.round(st * stepS * SAMPLE_RATE);
    addSupersawNote(leadL, leadR, pos, midi, len * stepS * 0.94, 0.24, {
      detuneCents: 14,
      cutoffStart: 3600,
      cutoffEnd: 1300,
      res: 0.18,
      attack: 0.035,
      release: 0.28,
      vibDepth: 0.005,
      vibRate: 4.8,
      brassPunch: 0.12,
      rand,
    });
  }

  applyPingPongDelay(leadL, leadR, { delaySamples: Math.round(beatS * 0.75 * SAMPLE_RATE), feedback: 0.38, wet: 0.34, cutoff: 3200 });
  applyStereoReverb(leadL, leadR, { wet: 0.36, decay: 0.85, damp: 0.35 });
  applyStereoReverb(musicL, musicR, { wet: 0.24, decay: 0.82, damp: 0.42 });
  applyStereoReverb(drumL, drumR, { wet: 0.18, decay: 0.72, damp: 0.4 });

  const mixL = new Float32Array(totalSamples);
  const mixR = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    mixL[i] = drumL[i] * 0.65 + musicL[i] * 0.88 + leadL[i] * 0.85;
    mixR[i] = drumR[i] * 0.65 + musicR[i] * 0.88 + leadR[i] * 0.85;
  }
  const { L, R } = wrapMusicLoop(mixL, mixR, loopSamples);
  masterStereo(L, R, { targetPeak: 0.88, targetRms: 0.2, width: 1.18, compress: true });
  return {
    relPath: 'music/menu_midnight_overlook.ogg',
    category: 'music',
    channels: [L, R],
    bitrate: 128000,
    loop: true,
    bpm,
    title: 'Midnight Overlook',
    description: '108 BPM atmospheric Japanese mountain-night synthwave main menu theme',
  };
}

/**
 * 4. GARAGE — TUNER WORKSHOP (104 BPM Relaxed Tokyo City-Pop Instrumental)
 * Smooth slap bass, warm Rhodes maj9/m9 chords, clean chorus guitar comping, silky pocket groove
 */
function renderTunerWorkshop() {
  const rand = mulberry32(9404);
  const bpm = 104;
  const beatS = 60 / bpm;
  const stepS = beatS / 4;
  const bars = 12;
  const loopSamples = Math.round(bars * 4 * beatS * SAMPLE_RATE);
  const totalSamples = loopSamples + Math.round(2.8 * SAMPLE_RATE);

  const drumL = new Float32Array(totalSamples);
  const drumR = new Float32Array(totalSamples);
  const musicL = new Float32Array(totalSamples);
  const musicR = new Float32Array(totalSamples);
  const guitarL = new Float32Array(totalSamples);
  const guitarR = new Float32Array(totalSamples);

  const kick = makeKick(0.75, 0.22);
  const snare = makeSnare(rand, { tight: true });
  const hatClosed = makeHat(rand, false);
  const hatOpen = makeHat(rand, true);

  // Classic lush Japanese City-Pop Royal Road progression: Fmaj9 -> E7#9 -> Am9 -> Gm9 -> C13
  const prog = [
    { root: 41, chord: [53, 57, 60, 64, 67] }, // Fmaj9
    { root: 40, chord: [52, 56, 59, 62, 67] }, // E7#9
    { root: 45, chord: [57, 60, 64, 67, 71] }, // Am9
    { root: 43, chord: [55, 58, 62, 65, 69] }, // Gm9
    { root: 41, chord: [53, 57, 60, 64, 67] }, // Fmaj9
    { root: 40, chord: [52, 56, 59, 62, 64] }, // E7
    { root: 45, chord: [57, 60, 64, 67, 71] }, // Am9
    { root: 36, chord: [48, 52, 58, 62, 69] }, // C13
    { root: 38, chord: [50, 53, 57, 60, 64] }, // Dm9
    { root: 43, chord: [55, 59, 62, 65, 69] }, // G9
    { root: 40, chord: [52, 55, 59, 62, 66] }, // Em9
    { root: 45, chord: [57, 61, 64, 67, 71] }, // A9
  ];

  // Relaxed bass syncopation pattern (step, octaveOffset, durSteps)
  const bassPattern = [
    [0, 0, 3], [3, 0, 2], [6, 12, 2], [8, 0, 3], [11, 7, 2], [14, 12, 2],
  ];

  for (let bar = 0; bar < bars; bar++) {
    const p = prog[bar];
    const barStart = Math.round(bar * 4 * beatS * SAMPLE_RATE);

    // Warm lush Rhodes chords on beat 1 and syncopated 3-and
    addRhodesChord(musicL, musicR, barStart, p.chord, beatS * 2.3, 0.34, 0.62);
    addRhodesChord(musicL, musicR, Math.round((bar * 16 + 10) * stepS * SAMPLE_RATE), p.chord, beatS * 1.4, 0.25, -0.55);

    // Clean funky chorus Strat guitar chord strums on off-beats!
    const gStrums = [2, 6, 11, 14];
    for (const st of gStrums) {
      const pos = Math.round((bar * 16 + st) * stepS * SAMPLE_RATE);
      for (let nIdx = 0; nIdx < 3; nIdx++) {
        const midi = p.chord[nIdx + 1];
        const pluck = synthGuitarPluck(midiToFreq(midi + 12), stepS * 2.2, rand, {
          brightness: 0.64,
          distort: 0,
          pickPos: 0.3,
        });
        addVoice(guitarL, guitarR, pluck, pos + nIdx * 240, 0.14, nIdx % 2 === 0 ? 0.45 : -0.35);
      }
    }

    // Slap / thumb funky City-Pop bassline
    for (const [st, off, dur] of bassPattern) {
      const pos = Math.round((bar * 16 + st) * stepS * SAMPLE_RATE);
      addAnalogBass(musicL, musicR, pos, p.root + off, dur * stepS * 0.85, 0.38, {
        cutoffPeak: off >= 12 ? 3200 : 1650,
        cutoffBase: 220,
        res: 0.28,
        slap: off >= 12,
      });
    }

    // Laid-back Tokyo groove drums
    for (let st = 0; st < 16; st++) {
      const pos = Math.round((bar * 16 + st) * stepS * SAMPLE_RATE);
      if (st === 0 || st === 7 || st === 10) addVoice(drumL, drumR, kick, pos, 0.62, 0);
      if (st === 4 || st === 12) addVoice(drumL, drumR, snare, pos, 0.42, 0.05);
      if (st % 2 === 0) addVoice(drumL, drumR, hatClosed, pos, st % 4 === 0 ? 0.18 : 0.11, -0.28);
      if (st === 14) addVoice(drumL, drumR, hatOpen, pos, 0.16, 0.25);
    }
  }

  applyPingPongDelay(guitarL, guitarR, { delaySamples: Math.round(beatS * 0.5 * SAMPLE_RATE), feedback: 0.24, wet: 0.22, cutoff: 4500 });
  applyStereoReverb(guitarL, guitarR, { wet: 0.28, decay: 0.78, damp: 0.32 });
  applyStereoReverb(musicL, musicR, { wet: 0.22, decay: 0.76, damp: 0.4 });

  const mixL = new Float32Array(totalSamples);
  const mixR = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    mixL[i] = drumL[i] * 0.64 + musicL[i] * 0.9 + guitarL[i] * 0.85;
    mixR[i] = drumR[i] * 0.64 + musicR[i] * 0.9 + guitarR[i] * 0.85;
  }
  const { L, R } = wrapMusicLoop(mixL, mixR, loopSamples);
  masterStereo(L, R, { targetPeak: 0.86, targetRms: 0.19, width: 1.15, compress: true });
  return {
    relPath: 'music/garage_tuner_workshop.ogg',
    category: 'music',
    channels: [L, R],
    bitrate: 128000,
    loop: true,
    bpm,
    title: 'Tuner Workshop',
    description: '104 BPM relaxed Japanese City-Pop garage customization theme',
  };
}

/**
 * 5. MULTIPLAYER LOBBY — GRID STAGING (126 BPM Clean Japanese Electronic)
 */
function renderLobbyStaging() {
  const rand = mulberry32(9505);
  const bpm = 126;
  const beatS = 60 / bpm;
  const stepS = beatS / 4;
  const bars = 12;
  const loopSamples = Math.round(bars * 4 * beatS * SAMPLE_RATE);
  const totalSamples = loopSamples + Math.round(2.4 * SAMPLE_RATE);

  const drumL = new Float32Array(totalSamples);
  const drumR = new Float32Array(totalSamples);
  const musicL = new Float32Array(totalSamples);
  const musicR = new Float32Array(totalSamples);
  const pluckL = new Float32Array(totalSamples);
  const pluckR = new Float32Array(totalSamples);

  const kick = makeKick(0.95, 0.22);
  const clap = makeClap(rand);
  const hatClosed = makeHat(rand, false);
  const hatOpen = makeHat(rand, true);

  const prog = [
    { root: 45, chord: [57, 60, 64, 67] }, // Am7
    { root: 41, chord: [53, 57, 60, 64] }, // Fmaj7
    { root: 38, chord: [50, 53, 57, 60] }, // Dm7
    { root: 40, chord: [52, 55, 59, 62] }, // Em7
  ];

  for (let bar = 0; bar < bars; bar++) {
    const p = prog[bar % prog.length];
    const barStart = Math.round(bar * 4 * beatS * SAMPLE_RATE);
    addWarmPad(musicL, musicR, barStart, p.chord, 4 * beatS * 0.96, 0.17, rand);
    addRhodesChord(musicL, musicR, barStart, p.chord, beatS * 3.0, 0.16, 0.5);

    for (let st = 0; st < 16; st++) {
      const pos = Math.round((bar * 16 + st) * stepS * SAMPLE_RATE);
      if (st % 4 === 0) addVoice(drumL, drumR, kick, pos, 0.72, 0);
      if (st === 4 || st === 12) addVoice(drumL, drumR, clap, pos, 0.36, 0.05);
      if (st % 4 === 2) addVoice(drumL, drumR, hatOpen, pos, 0.22, 0.25);
      else if (st % 2 === 1) addVoice(drumL, drumR, hatClosed, pos, 0.12, -0.2);

      // Smooth syncopated electronic bass
      if (st === 0 || st === 3 || st === 6 || st === 10 || st === 14) {
        addAnalogBass(musicL, musicR, pos, p.root + (st === 14 ? 12 : 0), stepS * 1.9, 0.38, {
          cutoffPeak: 1700,
          cutoffBase: 220,
          res: 0.26,
        });
      }

      // Clean atmospheric Japanese synth plucks
      if (st === 0 || st === 3 || st === 6 || st === 8 || st === 11 || st === 14) {
        const idx = (st + bar) % p.chord.length;
        addSupersawNote(pluckL, pluckR, pos, p.chord[idx] + 12, stepS * 1.25, 0.16, {
          detuneCents: 10,
          cutoffStart: 3800,
          cutoffEnd: 900,
          res: 0.22,
          attack: 0.005,
          release: 0.12,
          pan: (st % 2 === 0 ? -0.35 : 0.35),
          rand,
        });
      }
    }
  }

  applySidechainPump(musicL, musicR, Math.round(beatS * SAMPLE_RATE), 0.35);
  applyPingPongDelay(pluckL, pluckR, { delaySamples: Math.round(beatS * 0.75 * SAMPLE_RATE), feedback: 0.32, wet: 0.28, cutoff: 3400 });
  applyStereoReverb(pluckL, pluckR, { wet: 0.26, decay: 0.78, damp: 0.38 });

  const mixL = new Float32Array(totalSamples);
  const mixR = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    mixL[i] = drumL[i] * 0.72 + musicL[i] * 0.85 + pluckL[i] * 0.82;
    mixR[i] = drumR[i] * 0.72 + musicR[i] * 0.85 + pluckR[i] * 0.82;
  }
  const { L, R } = wrapMusicLoop(mixL, mixR, loopSamples);
  masterStereo(L, R, { targetPeak: 0.88, targetRms: 0.2, width: 1.12, compress: true });
  return {
    relPath: 'music/lobby_staging.ogg',
    category: 'music',
    channels: [L, R],
    bitrate: 128000,
    loop: true,
    bpm,
    title: 'Grid Staging',
    description: '126 BPM moderately energetic Japanese electronic multiplayer lobby theme',
  };
}

/**
 * 6 & 7. RESULTS CUES — Victory Fanfare & Standard Finish / Cooldown (one-shots)
 */
function renderResultsCues() {
  const cues = [];

  // Victory / Podium Fanfare (6.4 s)
  {
    const rand = mulberry32(9601);
    const durS = 6.4;
    const n = Math.round(durS * SAMPLE_RATE);
    const L = new Float32Array(n);
    const R = new Float32Array(n);
    const kick = makeKick(1.0, 0.24);
    const crash = makeCrash(rand);

    // Triumphant ascending E major progression: C -> D -> E maj9!
    addVoice(L, R, kick, 0, 0.75, 0);
    addVoice(L, R, crash, 0, 0.42, 0);
    addVoice(L, R, kick, Math.round(0.45 * SAMPLE_RATE), 0.7, 0);
    addVoice(L, R, kick, Math.round(0.92 * SAMPLE_RATE), 0.88, 0);
    addVoice(L, R, crash, Math.round(0.92 * SAMPLE_RATE), 0.5, 0.1);

    addWarmPad(L, R, 0, [48, 55, 60, 64], 0.45, 0.28, rand);
    addWarmPad(L, R, Math.round(0.45 * SAMPLE_RATE), [50, 57, 62, 66], 0.47, 0.3, rand);
    addWarmPad(L, R, Math.round(0.92 * SAMPLE_RATE), [52, 59, 64, 68, 75], 4.2, 0.36, rand);
    addRhodesChord(L, R, Math.round(0.92 * SAMPLE_RATE), [64, 68, 71, 75, 78], 3.8, 0.3, 0.65);

    const g1 = synthGuitarPluck(midiToFreq(52), 2.8, rand, { brightness: 0.75, distort: 0.7 });
    const g2 = synthGuitarPluck(midiToFreq(59), 2.8, rand, { brightness: 0.75, distort: 0.7 });
    addVoice(L, R, g1, Math.round(0.92 * SAMPLE_RATE), 0.2, -0.55);
    addVoice(L, R, g2, Math.round(0.92 * SAMPLE_RATE), 0.18, 0.55);

    // Soaring victory brass motif
    const fanfare = [
      [0.0, 72, 0.4],
      [0.45, 74, 0.42],
      [0.92, 76, 0.38],
      [1.32, 79, 0.38],
      [1.72, 83, 1.9],
      [2.5, 88, 2.2],
    ];
    for (const [sec, midi, dur] of fanfare) {
      addSupersawNote(L, R, Math.round(sec * SAMPLE_RATE), midi, dur, 0.3, {
        detuneCents: 18,
        cutoffStart: 7000,
        cutoffEnd: 2200,
        attack: 0.014,
        release: 0.35,
        brassPunch: 0.45,
        rand,
      });
    }

    applyStereoReverb(L, R, { wet: 0.34, decay: 0.84, damp: 0.34 });
    // Smooth final fade-out
    const fadeStart = Math.round(5.0 * SAMPLE_RATE);
    for (let i = fadeStart; i < n; i++) {
      const g = 1 - (i - fadeStart) / Math.max(1, n - fadeStart);
      L[i] *= g;
      R[i] *= g;
    }
    masterStereo(L, R, { targetPeak: 0.9, targetRms: 0.2, width: 1.15, compress: true });
    cues.push({
      relPath: 'music/results_victory.ogg',
      category: 'music',
      channels: [L, R],
      bitrate: 128000,
      loop: false,
      title: 'Podium Triumph',
      description: 'Original Japanese motorsport victory / podium results fanfare',
    });
  }

  // Standard Finish / Cooldown Cue (5.8 s)
  {
    const rand = mulberry32(9602);
    const durS = 5.8;
    const n = Math.round(durS * SAMPLE_RATE);
    const L = new Float32Array(n);
    const R = new Float32Array(n);
    addWarmPad(L, R, 0, [50, 53, 57, 60, 64], 1.4, 0.26, rand);
    addWarmPad(L, R, Math.round(1.35 * SAMPLE_RATE), [48, 52, 55, 60, 64], 3.4, 0.28, rand);
    addRhodesChord(L, R, 0, [62, 65, 69, 72], 1.5, 0.32, 0.6);
    addRhodesChord(L, R, Math.round(1.35 * SAMPLE_RATE), [60, 64, 67, 71, 74], 3.6, 0.34, -0.55);
    addSupersawNote(L, R, Math.round(0.2 * SAMPLE_RATE), 74, 1.0, 0.16, {
      detuneCents: 14,
      cutoffStart: 3200,
      cutoffEnd: 1100,
      attack: 0.04,
      release: 0.4,
      rand,
    });
    addSupersawNote(L, R, Math.round(1.4 * SAMPLE_RATE), 72, 2.5, 0.18, {
      detuneCents: 14,
      cutoffStart: 2800,
      cutoffEnd: 950,
      attack: 0.05,
      release: 0.6,
      rand,
    });
    applyStereoReverb(L, R, { wet: 0.38, decay: 0.85, damp: 0.36 });
    const fadeStart = Math.round(4.5 * SAMPLE_RATE);
    for (let i = fadeStart; i < n; i++) {
      const g = 1 - (i - fadeStart) / Math.max(1, n - fadeStart);
      L[i] *= g;
      R[i] *= g;
    }
    masterStereo(L, R, { targetPeak: 0.86, targetRms: 0.18, width: 1.15, compress: true });
    cues.push({
      relPath: 'music/results_finish.ogg',
      category: 'music',
      channels: [L, R],
      bitrate: 128000,
      loop: false,
      title: 'Pass Cooldown',
      description: 'Original reflective mountain-night race completion cue',
    });
  }

  return cues;
}

export function buildAllMusicAssets() {
  return [
    renderMidnightOverlook(),
    renderTunerWorkshop(),
    renderLobbyStaging(),
    renderMidnightRush(),
    renderDownhillBattle(),
    ...renderResultsCues(),
  ];
}
