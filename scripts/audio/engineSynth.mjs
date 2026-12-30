/**
 * Physical combustion-order automotive engine, turbocharger, exhaust, and transmission studio renderer.
 * Renders 5 multi-RPM seamless loops (idle, low, mid, high, decel) per vehicle across all 7 cars
 * plus mechanical starters, turbo spool/BOV/wastegate, exhaust overrun pops, and gearbox audio.
 */
import {
  SAMPLE_RATE,
  Biquad,
  asymSaturate,
  clamp,
  foldSeamlessMonoLoop,
  foldSeamlessStereoLoop,
  gaussRand,
  masterMono,
  masterStereo,
  mulberry32,
  softClip,
} from './dsp.mjs';

/**
 * Distinct mechanical combustion & acoustic resonator blueprints for all 7 vehicles.
 * Anchor RPMs are matched directly by EngineAudio.ts for natural pitch-locked crossfading.
 */
export const VEHICLE_ACOUSTIC_SPECS = {
  hachiro: {
    name: 'Hachiro NA 1.6L 16V ITB I4',
    cylinders: 4,
    firingOffsets: [0.0, 0.25, 0.5, 0.75], // 4-stroke = 2 rev cycle (0..1 = 720 deg)
    cycleRevs: 2,
    pulseSharpness: 3.4, // crisp high-compression NA combustion snap
    subOrderGain: 0.22,
    oddHarmonicBias: 0.18,
    intakeRoar: 0.58, // iconic 4-throttle ITB induction bark
    exhaustRasp: 0.48,
    valvetrainTick: 0.24,
    jitter: 0.028,
    idleLope: 0.16,
    satDrive: 1.85,
    formants: [
      { freq: 155, q: 2.0, gain: 1.0 },
      { freq: 380, q: 2.6, gain: 0.85 },
      { freq: 880, q: 3.0, gain: 0.72 },
      { freq: 1920, q: 2.8, gain: 0.58 },
    ],
    anchors: { idle: 1050, low: 2450, mid: 4700, high: 7350, decel: 4600 },
  },
  kage: {
    name: 'Kage Turbo 2.0L I4 Drift',
    cylinders: 4,
    firingOffsets: [0.0, 0.25, 0.5, 0.75],
    cycleRevs: 2,
    pulseSharpness: 2.6, // turbo turbine smooths upper transient, deepens bass
    subOrderGain: 0.34,
    oddHarmonicBias: 0.24,
    intakeRoar: 0.42,
    exhaustRasp: 0.56,
    valvetrainTick: 0.14,
    jitter: 0.032,
    idleLope: 0.22, // lumpy aftermarket drift cams at idle
    satDrive: 2.3,
    formants: [
      { freq: 122, q: 1.8, gain: 1.18 },
      { freq: 295, q: 2.2, gain: 0.92 },
      { freq: 690, q: 2.5, gain: 0.68 },
      { freq: 1580, q: 2.4, gain: 0.5 },
    ],
    anchors: { idle: 1000, low: 2350, mid: 4550, high: 7150, decel: 4400 },
  },
  raijin: {
    name: 'Raijin Turbo 2.8L Inline-6 GT',
    cylinders: 6,
    firingOffsets: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6],
    cycleRevs: 2,
    pulseSharpness: 2.9, // velvety straight-6 smooth combustion overlap
    subOrderGain: 0.28,
    oddHarmonicBias: 0.12,
    intakeRoar: 0.46,
    exhaustRasp: 0.38,
    valvetrainTick: 0.12,
    jitter: 0.018,
    idleLope: 0.1,
    satDrive: 2.05,
    formants: [
      { freq: 108, q: 1.7, gain: 1.24 },
      { freq: 255, q: 2.2, gain: 0.95 },
      { freq: 640, q: 2.4, gain: 0.78 },
      { freq: 1750, q: 2.6, gain: 0.62 },
    ],
    anchors: { idle: 950, low: 2400, mid: 4800, high: 7600, decel: 4700 },
  },
  kitsune: {
    name: 'Kitsune Twin-Rotor Wankel Rotary',
    cylinders: 3, // 3 combustion faces per eccentric shaft rev -> smooth high-order buzz
    firingOffsets: [0, 1 / 3, 2 / 3],
    cycleRevs: 1,
    pulseSharpness: 4.1, // sharp clean rotary apex-seal port opening
    subOrderGain: 0.14,
    oddHarmonicBias: 0.34,
    intakeRoar: 0.36,
    exhaustRasp: 0.64,
    valvetrainTick: 0.08, // no reciprocating valvetrain!
    jitter: 0.014,
    idleLope: 0.26, // classic subtle rotary brap-brap idle character
    satDrive: 2.2,
    isRotary: true,
    formants: [
      { freq: 190, q: 2.1, gain: 0.85 },
      { freq: 470, q: 3.1, gain: 1.08 },
      { freq: 1040, q: 3.4, gain: 0.92 },
      { freq: 2280, q: 2.9, gain: 0.68 },
    ],
    anchors: { idle: 1150, low: 2650, mid: 5200, high: 8100, decel: 5100 },
  },
  hayate: {
    name: 'Hayate AWD Boxer-4 Rally Turbo',
    cylinders: 4,
    // Unequal-length exhaust headers delay cylinders 2 & 4 -> unmistakable deep boxer throb!
    firingOffsets: [0.0, 0.205, 0.5, 0.775],
    cycleRevs: 2,
    pulseSharpness: 2.45,
    subOrderGain: 0.46, // massive deep rally sub-rumble
    oddHarmonicBias: 0.36,
    intakeRoar: 0.4,
    exhaustRasp: 0.52,
    valvetrainTick: 0.16,
    jitter: 0.036,
    idleLope: 0.24,
    satDrive: 2.35,
    formants: [
      { freq: 94, q: 1.6, gain: 1.32 },
      { freq: 225, q: 2.0, gain: 1.0 },
      { freq: 560, q: 2.3, gain: 0.68 },
      { freq: 1380, q: 2.2, gain: 0.46 },
    ],
    anchors: { idle: 960, low: 2250, mid: 4400, high: 6900, decel: 4300 },
  },
  shiden: {
    name: 'Shiden Twin-Turbo 3.2L GT',
    cylinders: 6,
    // Twin-bank slightly staggered phase for authoritative wide twin-turbo harmonic roar
    firingOffsets: [0.0, 0.158, 0.333, 0.505, 0.667, 0.842],
    cycleRevs: 2,
    pulseSharpness: 3.1,
    subOrderGain: 0.36,
    oddHarmonicBias: 0.22,
    intakeRoar: 0.52,
    exhaustRasp: 0.5,
    valvetrainTick: 0.14,
    jitter: 0.022,
    idleLope: 0.14,
    satDrive: 2.45,
    formants: [
      { freq: 98, q: 1.65, gain: 1.3 },
      { freq: 240, q: 2.1, gain: 1.02 },
      { freq: 680, q: 2.4, gain: 0.82 },
      { freq: 1860, q: 2.5, gain: 0.66 },
    ],
    anchors: { idle: 940, low: 2350, mid: 4750, high: 7500, decel: 4650 },
  },
  enso: {
    name: 'Enso Lightweight NA 1.8L Roadster',
    cylinders: 4,
    firingOffsets: [0.0, 0.25, 0.5, 0.75],
    cycleRevs: 2,
    pulseSharpness: 3.15,
    subOrderGain: 0.18,
    oddHarmonicBias: 0.14,
    intakeRoar: 0.54,
    exhaustRasp: 0.36,
    valvetrainTick: 0.22,
    jitter: 0.022,
    idleLope: 0.1,
    satDrive: 1.6, // cleaner, nimbler naturally aspirated tone
    formants: [
      { freq: 175, q: 2.1, gain: 0.96 },
      { freq: 430, q: 2.5, gain: 0.9 },
      { freq: 980, q: 2.8, gain: 0.75 },
      { freq: 2050, q: 2.7, gain: 0.52 },
    ],
    anchors: { idle: 1080, low: 2500, mid: 4800, high: 7400, decel: 4700 },
  },
};

/**
 * Renders one seamless physical-combustion engine loop for a specific vehicle & RPM band.
 * Output is stereo (subtle dual-tailpipe / intake-exhaust stereo image) and sample-exact seamless.
 */
function renderEngineBand(vehicleId, spec, bandName, rpm, seed) {
  const rand = mulberry32(seed);
  const isIdle = bandName === 'idle';
  const isDecel = bandName === 'decel';
  const isHigh = bandName === 'high';
  const isMid = bandName === 'mid';

  // Choose an exact integer number of complete combustion cycles for ~2.1s loop so phase wraps seamlessly
  const cycleFreq = rpm / 60 / spec.cycleRevs; // complete 720-deg (or 360-deg rotary) cycles/sec
  const targetSec = isIdle ? 2.4 : 1.9;
  const numCycles = Math.max(8, Math.round(targetSec * cycleFreq));
  const loopSamples = Math.round((numCycles / cycleFreq) * SAMPLE_RATE);
  const fadeSamples = Math.round(0.18 * SAMPLE_RATE);
  const totalSamples = loopSamples + fadeSamples;

  const rawL = new Float32Array(totalSamples);
  const rawR = new Float32Array(totalSamples);

  // Per-cylinder stochastic combustion amplitude & slight phase variation updated each cycle
  const cylCount = spec.firingOffsets.length;
  const cylGains = new Float32Array(cylCount);
  const cylJitter = new Float32Array(cylCount);
  const refreshCycleNoise = () => {
    for (let c = 0; c < cylCount; c++) {
      cylGains[c] = 1 + gaussRand(rand) * spec.jitter * (isIdle ? 2.6 : 1.2);
      cylJitter[c] = gaussRand(rand) * 0.004 * (isIdle ? 2.0 : 1.0);
    }
  };
  refreshCycleNoise();

  // Acoustic cavity filters (parallel exhaust/muffler/intake formant bank)
  const rpmFactor = clamp((rpm - 900) / 7000, 0, 1.15);
  const formantsL = spec.formants.map(
    (f) =>
      new Biquad(
        'bandpass',
        f.freq * (0.88 + rpmFactor * 0.34) * (isDecel ? 0.84 : 1.0),
        f.q * (isDecel ? 1.22 : 1.0),
      ),
  );
  const formantsR = spec.formants.map(
    (f) =>
      new Biquad(
        'bandpass',
        f.freq * (0.91 + rpmFactor * 0.35) * (isDecel ? 0.84 : 1.0),
        f.q * (isDecel ? 1.22 : 1.0),
      ),
  );
  const lowBodyL = new Biquad('lowpass', isDecel ? 210 : 280 + rpmFactor * 180, 0.9);
  const lowBodyR = new Biquad('lowpass', isDecel ? 215 : 290 + rpmFactor * 185, 0.9);
  const gasBpL = new Biquad('bandpass', (isDecel ? 640 : 480) + rpmFactor * 1650, 1.35);
  const gasBpR = new Biquad('bandpass', (isDecel ? 680 : 520) + rpmFactor * 1720, 1.35);
  const intakeBp = new Biquad('bandpass', 520 + rpmFactor * 1550, 1.6);
  const valveHp = new Biquad('bandpass', 3600 + rpmFactor * 1800, 2.2);
  const decelNotch = isDecel ? new Biquad('peaking', 420 + rpmFactor * 360, 2.4, -7.5) : null;
  const masterToneL = new Biquad('lowpass', isIdle ? 2400 : isDecel ? 3400 : 4600 + rpmFactor * 3200, 0.72);
  const masterToneR = new Biquad('lowpass', isIdle ? 2450 : isDecel ? 3450 : 4650 + rpmFactor * 3250, 0.72);

  let phase = 0;
  let lastCycleInt = 0;
  let lopePhase = 0;
  let burbleEnv = 0;

  for (let i = 0; i < totalSamples; i++) {
    // Organic idle lope / slight speed micro-drift on idle & decel
    lopePhase += (2 * Math.PI * (isIdle ? 2.6 : 1.4)) / SAMPLE_RATE;
    const speedWobble = isIdle
      ? 1 + Math.sin(lopePhase) * 0.018 * spec.idleLope + Math.sin(lopePhase * 2.3) * 0.009 * spec.idleLope
      : 1;
    const instCycleFreq = cycleFreq * speedWobble;
    phase += instCycleFreq / SAMPLE_RATE;

    const cycleInt = Math.floor(phase);
    if (cycleInt !== lastCycleInt) {
      lastCycleInt = cycleInt;
      refreshCycleNoise();
      if (isDecel && rand() < 0.24) {
        burbleEnv = Math.min(1.0, burbleEnv + 0.55 + rand() * 0.45);
      }
    }
    const frac = phase - cycleInt;
    burbleEnv *= 0.9991;

    // 1. Physical cylinder combustion impulse train (skewed asymmetric pressure wave per cylinder)
    let combustion = 0;
    let exhaustPulseEnv = 0;
    for (let c = 0; c < cylCount; c++) {
      let d = frac - (spec.firingOffsets[c] + cylJitter[c]);
      if (d < 0) d += 1;
      if (d >= 1) d -= 1;
      // Fast ignition rise + exponential expansion decay (models real cylinder pressure curve!)
      const rise = Math.min(1, d * cylCount * spec.pulseSharpness * 2.8);
      const decay = Math.exp(-d * cylCount * (isDecel ? 4.8 : spec.pulseSharpness));
      const pulse = rise * decay * cylGains[c];
      // Add slight cylinder-to-cylinder exhaust runner polarity/weight
      const runnerScale = c % 2 === 0 ? 1.0 : 1.0 - spec.oddHarmonicBias * 0.22;
      combustion += (pulse - 0.18 / cylCount) * runnerScale;
      exhaustPulseEnv += pulse;
    }
    exhaustPulseEnv = clamp(exhaustPulseEnv, 0, 2.2);

    // 2. Sub-order crankshaft / exhaust collector resonance (gives real chest-thump body)
    const crankAngle = 2 * Math.PI * frac;
    const subBody =
      Math.sin(crankAngle) * spec.subOrderGain * 0.55 +
      Math.sin(crankAngle * 2) * spec.subOrderGain * 0.35 +
      Math.sin(crankAngle * (cylCount * 0.5)) * 0.28 +
      (spec.isRotary ? Math.sin(crankAngle * 3) * 0.35 + Math.sin(crankAngle * 6) * 0.2 : 0);

    // 3. Pulsed turbulent exhaust gas & intake air induction noise (key to non-synthetic realism!)
    const white = rand() * 2 - 1;
    const white2 = rand() * 2 - 1;
    const gasMod = 0.28 + exhaustPulseEnv * (isDecel ? 0.55 : 0.95);
    const gasL = gasBpL.process(white * gasMod) * (0.34 + spec.exhaustRasp * 0.42 + (isHigh ? 0.22 : 0));
    const gasR = gasBpR.process(white2 * gasMod) * (0.34 + spec.exhaustRasp * 0.42 + (isHigh ? 0.22 : 0));

    // Intake induction roar (prominent under mid/high throttle load, drops on decel)
    const intakeLevel = isDecel ? 0.12 : (0.25 + rpmFactor * 0.75) * spec.intakeRoar;
    const intake = intakeBp.process((combustion * 0.45 + white * 0.65) * exhaustPulseEnv) * intakeLevel;

    // Mechanical valvetrain / timing-chain / injector micro-ticks
    const valveTick =
      valveHp.process(white * Math.pow(Math.max(0, Math.sin(crankAngle * cylCount)), 6)) *
      spec.valvetrainTick *
      (isIdle ? 0.48 : 0.32);

    // Subtle decel overrun exhaust burble crackle
    const decelBurble = isDecel
      ? asymSaturate(white * burbleEnv * exhaustPulseEnv * 1.4, 2.2, 0.1) * 0.32
      : 0;

    // Combine core excitation & push through nonlinear exhaust header saturation
    const drive = spec.satDrive * (isIdle ? 0.72 : isDecel ? 0.85 : isHigh ? 1.25 : isMid ? 1.08 : 0.95);
    const coreL = asymSaturate(combustion * 0.92 + subBody * 0.55 + decelBurble, drive, 0.08);
    const coreR = asymSaturate(combustion * 0.9 + subBody * 0.57 + decelBurble * 0.85, drive, -0.06);

    // Pass through multi-band exhaust & cabin acoustic cavity formants
    let bodyL = lowBodyL.process(coreL) * (isDecel ? 0.82 : 1.05);
    let bodyR = lowBodyR.process(coreR) * (isDecel ? 0.82 : 1.05);

    for (let f = 0; f < formantsL.length; f++) {
      const fg = spec.formants[f].gain * (f >= 2 ? 0.52 + rpmFactor * 0.62 : 0.85);
      bodyL += formantsL[f].process(coreL) * fg;
      bodyR += formantsR[f].process(coreR) * fg;
    }

    let outL = bodyL * 0.62 + gasL * 0.48 + intake * 0.46 + valveTick * 0.5 + coreL * 0.18;
    let outR = bodyR * 0.62 + gasR * 0.48 + intake * 0.42 + valveTick * 0.45 + coreR * 0.18;

    if (decelNotch) {
      outL = decelNotch.process(outL);
      outR = decelNotch.process(outR);
    }

    rawL[i] = masterToneL.process(outL);
    rawR[i] = masterToneR.process(outR);
  }

  const { L, R } = foldSeamlessStereoLoop(rawL, rawR, loopSamples, fadeSamples);
  masterStereo(L, R, {
    targetPeak: 0.88,
    targetRms: isIdle ? 0.18 : isDecel ? 0.2 : 0.24,
    width: 1.04,
    compress: true,
  });

  return { L, R, vehicleId, bandName, anchorRpm: rpm };
}

/**
 * Renders realistic mechanical engine starter motor crank -> ignition catch flare!
 */
function renderStarterCrank(isRotary, seed) {
  const rand = mulberry32(seed);
  const durS = isRotary ? 1.05 : 1.18;
  const n = Math.round(durS * SAMPLE_RATE);
  const out = new Float32Array(n);

  const motorBp = new Biquad('bandpass', isRotary ? 520 : 380, 2.4);
  const bodyLp = new Biquad('lowpass', 950, 0.9);
  const barkBp = new Biquad('bandpass', isRotary ? 820 : 320, 1.8);

  let crankPhase = 0;
  let motorPhase = 0;
  let catchPhase = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const crankEnd = isRotary ? 0.52 : 0.62;
    let sample = 0;

    if (t < crankEnd + 0.08) {
      // Rhythmic starter pinion gear whine + compression stroke pulses (~5-7 Hz)
      const crankEnv =
        t < 0.04 ? t / 0.04 : t > crankEnd ? Math.max(0, 1 - (t - crankEnd) / 0.08) : 1;
      const compRate = isRotary ? 8.2 : 5.4;
      crankPhase += (2 * Math.PI * compRate) / SAMPLE_RATE;
      const compMod = 0.55 + 0.45 * Math.sin(crankPhase);
      const gearFreq = (isRotary ? 440 : 310) * (0.92 + 0.16 * compMod);
      motorPhase += (2 * Math.PI * gearFreq) / SAMPLE_RATE;
      const pinion =
        (Math.sin(motorPhase) * 0.5 +
          Math.sin(motorPhase * 2.02) * 0.3 +
          Math.sin(motorPhase * 3.01) * 0.15 +
          (rand() * 2 - 1) * 0.25) *
        compMod;
      sample += motorBp.process(pinion) * 0.72 * crankEnv;
    }

    if (t > crankEnd - 0.09) {
      // Ignition catch flare: sudden combustion bark swelling to 2100 RPM then settling
      const dt = t - (crankEnd - 0.09);
      const flareEnv =
        dt < 0.09 ? dt / 0.09 : Math.exp(-(dt - 0.09) * 3.2);
      const rpm = 950 + 1350 * Math.exp(-dt * 2.6);
      const fireHz = (rpm / 60) * (isRotary ? 3 : 2);
      catchPhase += (2 * Math.PI * fireHz) / SAMPLE_RATE;
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(catchPhase), 3) - 0.25;
      const roar = asymSaturate(pulse * 1.4 + (rand() * 2 - 1) * 0.35, 2.2, 0.1);
      sample += (bodyLp.process(roar) * 0.75 + barkBp.process(roar) * 0.6) * flareEnv;
    }

    out[i] = sample;
  }

  masterMono(out, { targetPeak: 0.88, targetRms: 0.22 });
  return out;
}

/**
 * Renders smooth compressor-blade turbo spool air whistle + boost air rush loop (seamless).
 */
function renderTurboSpoolLoop(seed) {
  const rand = mulberry32(seed);
  const loopSamples = Math.round(1.6 * SAMPLE_RATE);
  const fadeSamples = Math.round(0.16 * SAMPLE_RATE);
  const total = loopSamples + fadeSamples;
  const raw = new Float32Array(total);

  // Subtle turbine blade harmonic + pressurized intake air rush (NOT a pure cartoon sine!)
  const airBp = new Biquad('bandpass', 2850, 2.1);
  const whistleBp = new Biquad('bandpass', 4150, 6.5);
  const subWhoosh = new Biquad('bandpass', 1150, 1.4);

  let ph1 = 0;
  let ph2 = 0;
  const f1 = 2480;
  const f2 = 4960;

  for (let i = 0; i < total; i++) {
    const t = i / SAMPLE_RATE;
    const flutter = 1 + Math.sin(2 * Math.PI * 3.125 * t) * 0.008;
    ph1 += (2 * Math.PI * f1 * flutter) / SAMPLE_RATE;
    ph2 += (2 * Math.PI * f2 * flutter) / SAMPLE_RATE;
    const n1 = rand() * 2 - 1;
    const air = airBp.process(n1) * 0.58 + subWhoosh.process(n1) * 0.32;
    const blade = whistleBp.process(Math.sin(ph1) * 0.45 + Math.sin(ph2) * 0.2 + n1 * 0.55) * 0.62;
    raw[i] = air + blade;
  }

  const out = foldSeamlessMonoLoop(raw, loopSamples, fadeSamples);
  masterMono(out, { targetPeak: 0.8, targetRms: 0.18 });
  return out;
}

/**
 * Renders atmospheric blow-off valve (BOV) pressure vent whoosh OR rally compressor-surge flutter ("stu-tu-tu").
 */
function renderBlowOffValve(isRallyFlutter, seed) {
  const rand = mulberry32(seed);
  const durS = isRallyFlutter ? 0.68 : 0.46;
  const n = Math.round(durS * SAMPLE_RATE);
  const out = new Float32Array(n);

  const bpMain = new Biquad('bandpass', isRallyFlutter ? 2150 : 3200, isRallyFlutter ? 3.2 : 1.9);
  const bpAir = new Biquad('bandpass', 5600, 1.4);
  const lpClean = new Biquad('lowpass', 7800, 0.7);

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const atk = Math.min(1, t / 0.014);
    const dec = Math.exp(-t * (isRallyFlutter ? 4.8 : 7.5));
    let mod = 1;
    if (isRallyFlutter) {
      // Classic Japanese touge/rally wastegate flutter (4-5 chopped air pulses decelerating in rate)
      const rate = 21 - t * 14;
      mod = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * rate * t), 2.4);
      bpMain.set('bandpass', 2400 - t * 1400, 3.6);
    } else {
      bpMain.set('bandpass', 3600 - t * 2400, 2.0);
    }
    const noise = rand() * 2 - 1;
    const s = (bpMain.process(noise) * 0.85 + bpAir.process(noise) * 0.45) * atk * dec * mod;
    out[i] = lpClean.process(s);
  }

  masterMono(out, { targetPeak: 0.88, targetRms: 0.2 });
  return out;
}

/**
 * Renders an authentic exhaust overrun backfire / anti-lag pop variation.
 */
function renderExhaustPop(variation, seed) {
  const rand = mulberry32(seed);
  const durS = 0.28 + variation * 0.05;
  const n = Math.round(durS * SAMPLE_RATE);
  const out = new Float32Array(n);

  const thumpLp = new Biquad('lowpass', 260 + variation * 45, 1.2);
  const crackBp = new Biquad('bandpass', 880 + variation * 210, 1.5);
  const pipeBp = new Biquad('bandpass', 320 + variation * 65, 3.2);

  // Variation 2 can be a rapid double-crackle!
  const secondAt = variation === 2 ? Math.round(0.085 * SAMPLE_RATE) : -1;

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const w = rand() * 2 - 1;
    let env = Math.exp(-t * 28) * Math.min(1, t / 0.0025);
    if (secondAt > 0 && i >= secondAt) {
      const t2 = (i - secondAt) / SAMPLE_RATE;
      env += Math.exp(-t2 * 32) * Math.min(1, t2 / 0.002) * 0.72;
    }
    const bang = asymSaturate(w * env * 2.4 + Math.sin(2 * Math.PI * (95 + variation * 14) * t) * env * 0.9, 2.8, 0.15);
    out[i] = thumpLp.process(bang) * 0.78 + crackBp.process(bang) * 0.65 + pipeBp.process(bang) * 0.45;
  }

  masterMono(out, { targetPeak: 0.9, targetRms: 0.18 });
  return out;
}

/**
 * Renders mechanical dog-box / manual transmission upshift clunk, rev-match downshift blip, and straight-cut gear whine.
 */
function renderTransmissionAssets() {
  const rand1 = mulberry32(4101);
  // 1. Upshift mechanical synchro/clutch clunk + muted driveline thump
  const upN = Math.round(0.22 * SAMPLE_RATE);
  const upshift = new Float32Array(upN);
  const upThud = new Biquad('lowpass', 240, 1.1);
  const upClick = new Biquad('bandpass', 1480, 3.4);
  for (let i = 0; i < upN; i++) {
    const t = i / SAMPLE_RATE;
    const w = rand1() * 2 - 1;
    const clickEnv = Math.exp(-t * 68) * Math.min(1, t / 0.002);
    const thudEnv = t > 0.025 ? Math.exp(-(t - 0.025) * 26) * Math.min(1, (t - 0.025) / 0.005) : 0;
    const mech =
      (Math.sin(2 * Math.PI * 1240 * t) * 0.35 + Math.sin(2 * Math.PI * 2180 * t) * 0.25 + w * 0.7) * clickEnv;
    const driveline = (Math.sin(2 * Math.PI * 96 * t) * 0.8 + w * 0.45) * thudEnv;
    upshift[i] = upClick.process(mech) * 0.65 + upThud.process(driveline) * 0.9;
  }
  masterMono(upshift, { targetPeak: 0.86, targetRms: 0.18 });

  // 2. Heel-toe rev-match downshift mechanical engagement + throttle blip resonance
  const dnN = Math.round(0.32 * SAMPLE_RATE);
  const downshift = new Float32Array(dnN);
  const dnBp = new Biquad('bandpass', 520, 1.9);
  const dnClick = new Biquad('bandpass', 1760, 3.8);
  let blipPh = 0;
  for (let i = 0; i < dnN; i++) {
    const t = i / SAMPLE_RATE;
    const w = rand1() * 2 - 1;
    const mechEnv = Math.exp(-t * 58) * Math.min(1, t / 0.003);
    const blipEnv =
      t < 0.055 ? t / 0.055 : Math.exp(-(t - 0.055) * 11.5);
    const freq = 140 + 135 * Math.sin(Math.min(Math.PI, t * Math.PI * 4.5));
    blipPh += (2 * Math.PI * freq) / SAMPLE_RATE;
    const bark = softClip(Math.sin(blipPh) * 0.7 + Math.sin(blipPh * 2) * 0.45 + w * 0.3, 2.0);
    downshift[i] = dnClick.process(w * mechEnv) * 0.55 + dnBp.process(bark) * blipEnv * 0.85;
  }
  masterMono(downshift, { targetPeak: 0.86, targetRms: 0.2 });

  // 3. Subtle motorsport transmission helical/straight-cut gear whine loop (prominent inside cockpit!)
  const loopS = Math.round(1.2 * SAMPLE_RATE);
  const fadeS = Math.round(0.12 * SAMPLE_RATE);
  const rawWhine = new Float32Array(loopS + fadeS);
  const whineBp = new Biquad('bandpass', 1620, 5.2);
  let wPh1 = 0;
  let wPh2 = 0;
  for (let i = 0; i < rawWhine.length; i++) {
    wPh1 += (2 * Math.PI * 1180) / SAMPLE_RATE;
    wPh2 += (2 * Math.PI * 2360) / SAMPLE_RATE;
    const w = rand1() * 2 - 1;
    rawWhine[i] = whineBp.process(
      Math.sin(wPh1) * 0.45 + Math.sin(wPh2) * 0.22 + w * 0.38,
    );
  }
  const gearWhine = foldSeamlessMonoLoop(rawWhine, loopS, fadeS);
  masterMono(gearWhine, { targetPeak: 0.75, targetRms: 0.16 });

  return { upshift, downshift, gearWhine };
}

/**
 * Generates the entire automotive mechanical asset catalog ready for Ogg Opus encoding.
 */
export function buildAllEngineAndMechAssets() {
  const assets = [];
  let seedCounter = 1001;

  for (const [vehicleId, spec] of Object.entries(VEHICLE_ACOUSTIC_SPECS)) {
    for (const [bandName, anchorRpm] of Object.entries(spec.anchors)) {
      const rendered = renderEngineBand(vehicleId, spec, bandName, anchorRpm, seedCounter++);
      assets.push({
        relPath: `engines/${vehicleId}/${bandName}.ogg`,
        category: 'engines',
        vehicleId,
        band: bandName,
        anchorRpm,
        channels: [rendered.L, rendered.R],
        bitrate: 96000,
        loop: true,
        description: `${spec.name} — ${bandName} band (${anchorRpm} RPM anchor)`,
      });
    }
  }

  // Shared mechanical starters
  assets.push({
    relPath: 'engines/starter_crank.ogg',
    category: 'engines',
    channels: [renderStarterCrank(false, 2001)],
    bitrate: 64000,
    loop: false,
    description: 'Piston engine starter motor crank & ignition catch',
  });
  assets.push({
    relPath: 'engines/starter_rotary.ogg',
    category: 'engines',
    channels: [renderStarterCrank(true, 2002)],
    bitrate: 64000,
    loop: false,
    description: 'High-speed rotary engine starter crank & ignition catch',
  });

  // Turbocharger & exhaust assets
  assets.push({
    relPath: 'turbochargers/turbo_spool_loop.ogg',
    category: 'turbochargers',
    channels: [renderTurboSpoolLoop(3001)],
    bitrate: 64000,
    loop: true,
    description: 'Progressive turbocharger compressor spool & air rush loop',
  });
  assets.push({
    relPath: 'turbochargers/bov_whoosh.ogg',
    category: 'turbochargers',
    channels: [renderBlowOffValve(false, 3002)],
    bitrate: 64000,
    loop: false,
    description: 'Pressurized blow-off valve throttle-lift air release',
  });
  assets.push({
    relPath: 'turbochargers/bov_flutter_rally.ogg',
    category: 'turbochargers',
    channels: [renderBlowOffValve(true, 3003)],
    bitrate: 64000,
    loop: false,
    description: 'Rally/touge wastegate compressor-surge flutter',
  });
  for (let v = 1; v <= 3; v++) {
    assets.push({
      relPath: `turbochargers/exhaust_pop_${v}.ogg`,
      category: 'turbochargers',
      channels: [renderExhaustPop(v - 1, 3010 + v)],
      bitrate: 64000,
      loop: false,
      description: `Exhaust overrun backfire pop variation ${v}`,
    });
  }

  // Transmission assets
  const trans = renderTransmissionAssets();
  assets.push({
    relPath: 'transmissions/upshift_mech.ogg',
    category: 'transmissions',
    channels: [trans.upshift],
    bitrate: 64000,
    loop: false,
    description: 'Mechanical synchro upshift & driveline engagement',
  });
  assets.push({
    relPath: 'transmissions/downshift_blip.ogg',
    category: 'transmissions',
    channels: [trans.downshift],
    bitrate: 64000,
    loop: false,
    description: 'Heel-toe rev-match downshift mechanical blip',
  });
  assets.push({
    relPath: 'transmissions/gear_whine_loop.ogg',
    category: 'transmissions',
    channels: [trans.gearWhine],
    bitrate: 64000,
    loop: true,
    description: 'Motorsport straight-cut/helical gearbox cabin whine loop',
  });

  return assets;
}
