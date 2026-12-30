/**
 * Studio procedural foley renderer for:
 * - Dynamic tire & surface contact loops (asphalt, progressive squeal, heavy drift, gravel, grass, wet, gutter)
 * - Varied collision impacts & scrapes (car-to-car, steel guardrail, concrete retaining wall, gravel debris)
 * - Mountain night ambience, rain, wind rush, tunnel ambience, and stereo acoustic Tunnel Impulse Response
 * - 12 refined motorsport interface sound effects
 */
import {
  SAMPLE_RATE,
  Biquad,
  applyStereoReverb,
  foldSeamlessMonoLoop,
  foldSeamlessStereoLoop,
  gaussRand,
  masterMono,
  masterStereo,
  midiToFreq,
  mulberry32,
  softClip,
} from './dsp.mjs';

function renderTireAssets() {
  const assets = [];

  // 1. Normal asphalt tire rolling noise (stereo low-mid tread rumble + fine aggregate whisper)
  {
    const rand = mulberry32(5001);
    const loopS = Math.round(2.4 * SAMPLE_RATE);
    const fadeS = Math.round(0.24 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const rawL = new Float32Array(total);
    const rawR = new Float32Array(total);
    const lpL = new Biquad('lowpass', 240, 0.85);
    const lpR = new Biquad('lowpass', 248, 0.85);
    const bpL = new Biquad('bandpass', 540, 1.1);
    const bpR = new Biquad('bandpass', 565, 1.1);
    const hpL = new Biquad('bandpass', 1450, 0.9);
    const hpR = new Biquad('bandpass', 1520, 0.9);
    for (let i = 0; i < total; i++) {
      const t = i / SAMPLE_RATE;
      const treadMod = 0.88 + 0.12 * Math.sin(2 * Math.PI * 34 * t) + 0.06 * Math.sin(2 * Math.PI * 69 * t);
      const wL = rand() * 2 - 1;
      const wR = rand() * 2 - 1;
      rawL[i] = lpL.process(wL * treadMod) * 1.15 + bpL.process(wL) * 0.45 + hpL.process(wL) * 0.16;
      rawR[i] = lpR.process(wR * treadMod) * 1.15 + bpR.process(wR) * 0.45 + hpR.process(wR) * 0.16;
    }
    const { L, R } = foldSeamlessStereoLoop(rawL, rawR, loopS, fadeS);
    masterStereo(L, R, { targetPeak: 0.82, targetRms: 0.18, width: 1.05 });
    assets.push({
      relPath: 'tires/asphalt_roll_loop.ogg',
      category: 'tires',
      channels: [L, R],
      bitrate: 80000,
      loop: true,
      description: 'Coarse mountain asphalt tire rolling tread loop',
    });
  }

  // 2. Progressive light/mid slip tire squeal (organic wandering rubber stick-slip formants, NOT raw white noise!)
  {
    const rand = mulberry32(5002);
    const loopS = Math.round(2.2 * SAMPLE_RATE);
    const fadeS = Math.round(0.22 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const rawL = new Float32Array(total);
    const rawR = new Float32Array(total);
    const f1L = new Biquad('bandpass', 940, 14);
    const f2L = new Biquad('bandpass', 1520, 12);
    const f3L = new Biquad('bandpass', 2280, 10);
    const f1R = new Biquad('bandpass', 965, 14);
    const f2R = new Biquad('bandpass', 1495, 12);
    const f3R = new Biquad('bandpass', 2310, 10);
    const scrubBp = new Biquad('bandpass', 640, 1.8);

    for (let i = 0; i < total; i++) {
      const t = i / SAMPLE_RATE;
      // Gently wander stick-slip pitch every 128 samples for authentic rubber howl
      if (i % 128 === 0) {
        const mod1 = 1 + Math.sin(2 * Math.PI * 1.8 * t) * 0.045 + Math.sin(2 * Math.PI * 4.5 * t) * 0.02;
        const mod2 = 1 + Math.cos(2 * Math.PI * 2.2 * t) * 0.05;
        f1L.set('bandpass', 920 * mod1, 13);
        f2L.set('bandpass', 1510 * mod2, 11);
        f3L.set('bandpass', 2260 * mod1, 9);
        f1R.set('bandpass', 945 * mod2, 13);
        f2R.set('bandpass', 1485 * mod1, 11);
        f3R.set('bandpass', 2295 * mod2, 9);
      }
      const nL = rand() * 2 - 1;
      const nR = rand() * 2 - 1;
      const slipVib = 0.72 + 0.28 * Math.sin(2 * Math.PI * 11 * t);
      const sL = (f1L.process(nL) * 0.75 + f2L.process(nL) * 0.9 + f3L.process(nL) * 0.45) * slipVib;
      const sR = (f1R.process(nR) * 0.75 + f2R.process(nR) * 0.9 + f3R.process(nR) * 0.45) * slipVib;
      const scrub = scrubBp.process((nL + nR) * 0.5) * 0.35;
      rawL[i] = softClip(sL + scrub, 1.4);
      rawR[i] = softClip(sR + scrub, 1.4);
    }
    const { L, R } = foldSeamlessStereoLoop(rawL, rawR, loopS, fadeS);
    masterStereo(L, R, { targetPeak: 0.84, targetRms: 0.2, width: 1.15 });
    assets.push({
      relPath: 'tires/tire_squeal_light_loop.ogg',
      category: 'tires',
      channels: [L, R],
      bitrate: 80000,
      loop: true,
      description: 'Progressive rubber stick-slip tire squeal loop',
    });
  }

  // 3. Heavy sustained touge drifting scrub & carcass howl
  {
    const rand = mulberry32(5003);
    const loopS = Math.round(2.4 * SAMPLE_RATE);
    const fadeS = Math.round(0.24 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const rawL = new Float32Array(total);
    const rawR = new Float32Array(total);
    const bodyL = new Biquad('bandpass', 380, 1.5);
    const bodyR = new Biquad('bandpass', 405, 1.5);
    const midL = new Biquad('bandpass', 1120, 4.8);
    const midR = new Biquad('bandpass', 1165, 4.8);
    const gritL = new Biquad('bandpass', 2650, 2.2);
    const gritR = new Biquad('bandpass', 2740, 2.2);
    for (let i = 0; i < total; i++) {
      const t = i / SAMPLE_RATE;
      if (i % 128 === 0) {
        const w = 1 + Math.sin(2 * Math.PI * 2.5 * t) * 0.06;
        midL.set('bandpass', 1080 * w, 4.5);
        midR.set('bandpass', 1140 / w, 4.5);
      }
      const nL = rand() * 2 - 1;
      const nR = rand() * 2 - 1;
      const chug = 0.78 + 0.22 * Math.sin(2 * Math.PI * 18 * t);
      rawL[i] = softClip(bodyL.process(nL) * 0.85 * chug + midL.process(nL) * 0.8 + gritL.process(nL) * 0.45, 1.7);
      rawR[i] = softClip(bodyR.process(nR) * 0.85 * chug + midR.process(nR) * 0.8 + gritR.process(nR) * 0.45, 1.7);
    }
    const { L, R } = foldSeamlessStereoLoop(rawL, rawR, loopS, fadeS);
    masterStereo(L, R, { targetPeak: 0.86, targetRms: 0.22, width: 1.15 });
    assets.push({
      relPath: 'tires/tire_drift_heavy_loop.ogg',
      category: 'tires',
      channels: [L, R],
      bitrate: 80000,
      loop: true,
      description: 'Heavy sustained lateral drift tire scrub & howl loop',
    });
  }

  // 4. Loose mountain shoulder gravel crunch loop
  {
    const rand = mulberry32(5004);
    const loopS = Math.round(2.0 * SAMPLE_RATE);
    const fadeS = Math.round(0.2 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const rawL = new Float32Array(total);
    const rawR = new Float32Array(total);
    const baseLp = new Biquad('lowpass', 480, 0.8);
    const pingBpL = new Biquad('bandpass', 3400, 2.2);
    const pingBpR = new Biquad('bandpass', 3750, 2.2);
    for (let i = 0; i < total; i++) {
      const wL = rand() * 2 - 1;
      const wR = rand() * 2 - 1;
      const stoneL = rand() < 0.025 ? (rand() * 2 - 1) * 3.8 : 0;
      const stoneR = rand() < 0.025 ? (rand() * 2 - 1) * 3.8 : 0;
      const base = baseLp.process((wL + wR) * 0.5) * 0.8;
      rawL[i] = base + pingBpL.process(wL * 0.45 + stoneL) * 0.9;
      rawR[i] = base + pingBpR.process(wR * 0.45 + stoneR) * 0.9;
    }
    const { L, R } = foldSeamlessStereoLoop(rawL, rawR, loopS, fadeS);
    masterStereo(L, R, { targetPeak: 0.85, targetRms: 0.2, width: 1.2 });
    assets.push({
      relPath: 'tires/gravel_roll_loop.ogg',
      category: 'tires',
      channels: [L, R],
      bitrate: 80000,
      loop: true,
      description: 'Roadside loose gravel tire crunch & stone ping loop',
    });
  }

  // 5. Roadside grass / vegetation tire contact loop
  {
    const rand = mulberry32(5005);
    const loopS = Math.round(2.0 * SAMPLE_RATE);
    const fadeS = Math.round(0.2 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const raw = new Float32Array(total);
    const earthLp = new Biquad('lowpass', 220, 0.9);
    const rustleBp = new Biquad('bandpass', 2100, 1.3);
    for (let i = 0; i < total; i++) {
      const w = rand() * 2 - 1;
      const tuft = 0.65 + 0.35 * Math.sin((2 * Math.PI * 7.5 * i) / SAMPLE_RATE);
      raw[i] = earthLp.process(w) * 0.85 + rustleBp.process(w * tuft) * 0.65;
    }
    const out = foldSeamlessMonoLoop(raw, loopS, fadeS);
    masterMono(out, { targetPeak: 0.82, targetRms: 0.18 });
    assets.push({
      relPath: 'tires/grass_roll_loop.ogg',
      category: 'tires',
      channels: [out],
      bitrate: 64000,
      loop: true,
      description: 'Roadside grass and earth tire contact loop',
    });
  }

  // 6. Wet-road tire water shearing & spray hiss loop
  {
    const rand = mulberry32(5006);
    const loopS = Math.round(2.2 * SAMPLE_RATE);
    const fadeS = Math.round(0.22 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const rawL = new Float32Array(total);
    const rawR = new Float32Array(total);
    const hissL = new Biquad('bandpass', 3800, 0.75);
    const hissR = new Biquad('bandpass', 4100, 0.75);
    const splashL = new Biquad('bandpass', 1400, 1.4);
    const splashR = new Biquad('bandpass', 1520, 1.4);
    for (let i = 0; i < total; i++) {
      const wL = rand() * 2 - 1;
      const wR = rand() * 2 - 1;
      const surge = 0.82 + 0.18 * Math.sin((2 * Math.PI * 3.2 * i) / SAMPLE_RATE);
      rawL[i] = (hissL.process(wL) * 0.85 + splashL.process(wL) * 0.55) * surge;
      rawR[i] = (hissR.process(wR) * 0.85 + splashR.process(wR) * 0.55) * surge;
    }
    const { L, R } = foldSeamlessStereoLoop(rawL, rawR, loopS, fadeS);
    masterStereo(L, R, { targetPeak: 0.82, targetRms: 0.2, width: 1.15 });
    assets.push({
      relPath: 'tires/wet_spray_loop.ogg',
      category: 'tires',
      channels: [L, R],
      bitrate: 80000,
      loop: true,
      description: 'Wet asphalt tire water-shearing spray loop',
    });
  }

  // 7. Japanese mountain concrete drainage gutter channel tire rumble loop
  {
    const rand = mulberry32(5007);
    const loopS = Math.round(1.8 * SAMPLE_RATE);
    const fadeS = Math.round(0.18 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const raw = new Float32Array(total);
    const troughBp = new Biquad('bandpass', 145, 2.8);
    const slapBp = new Biquad('bandpass', 420, 2.2);
    for (let i = 0; i < total; i++) {
      const t = i / SAMPLE_RATE;
      const w = rand() * 2 - 1;
      // Concrete precast drainage slab joints ~14 Hz rhythmic thump + hollow trough resonance
      const joint = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 14 * t), 8);
      const rumble = Math.sin(2 * Math.PI * 76 * t) * 0.35 + w * (0.55 + joint * 1.45);
      raw[i] = troughBp.process(rumble) * 1.05 + slapBp.process(w * (0.3 + joint * 1.1)) * 0.55;
    }
    const out = foldSeamlessMonoLoop(raw, loopS, fadeS);
    masterMono(out, { targetPeak: 0.88, targetRms: 0.22 });
    assets.push({
      relPath: 'tires/gutter_concrete_loop.ogg',
      category: 'tires',
      channels: [out],
      bitrate: 64000,
      loop: true,
      description: 'Precast concrete roadside gutter tire rumble & slab thump loop',
    });
  }

  return assets;
}

function renderCollisionAssets() {
  const assets = [];

  // Car-to-car impacts (light bump & heavy shunt)
  for (const heavy of [false, true]) {
    const rand = mulberry32(heavy ? 6002 : 6001);
    const durS = heavy ? 0.65 : 0.38;
    const n = Math.round(durS * SAMPLE_RATE);
    const out = new Float32Array(n);
    const thudLp = new Biquad('lowpass', heavy ? 190 : 240, 1.1);
    const panelBp = new Biquad('bandpass', heavy ? 580 : 720, 2.5);
    const crunchBp = new Biquad('bandpass', 2400, 1.4);
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const w = rand() * 2 - 1;
      const thudEnv = Math.exp(-t * (heavy ? 11 : 20)) * Math.min(1, t / 0.002);
      const crunchEnv = Math.exp(-t * (heavy ? 15 : 28)) * Math.min(1, t / 0.0015);
      const pitchDrop = (heavy ? 92 : 125) * Math.exp(-t * 14) + 38;
      const body = Math.sin(2 * Math.PI * pitchDrop * t) * thudEnv;
      const sheetMetal =
        (Math.sin(2 * Math.PI * 390 * t) * 0.4 + Math.sin(2 * Math.PI * 645 * t) * 0.3 + w * 0.9) * crunchEnv;
      out[i] = softClip(
        thudLp.process(body * 1.4 + w * thudEnv * 0.9) * 1.1 +
          panelBp.process(sheetMetal) * (heavy ? 0.9 : 0.65) +
          crunchBp.process(w * crunchEnv) * (heavy ? 0.65 : 0.35),
        heavy ? 2.4 : 1.7,
      );
    }
    masterMono(out, { targetPeak: 0.92, targetRms: 0.22 });
    assets.push({
      relPath: heavy ? 'collisions/car_impact_heavy.ogg' : 'collisions/car_impact_light.ogg',
      category: 'collisions',
      channels: [out],
      bitrate: 64000,
      loop: false,
      description: heavy ? 'Heavy vehicle-to-vehicle chassis impact' : 'Light vehicle-to-vehicle body bump',
    });
  }

  // Steel W-beam guardrail impacts (2 variations)
  for (let v = 1; v <= 2; v++) {
    const rand = mulberry32(6010 + v);
    const durS = 0.58;
    const n = Math.round(durS * SAMPLE_RATE);
    const out = new Float32Array(n);
    const modes = v === 1 ? [285, 512, 845, 1390, 2180] : [252, 468, 790, 1270, 2020];
    const thudLp = new Biquad('lowpass', 210, 1.0);
    const metalBp = new Biquad('bandpass', 1100, 1.6);
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const w = rand() * 2 - 1;
      const impEnv = Math.exp(-t * 22) * Math.min(1, t / 0.0018);
      const ringEnv = Math.exp(-t * 6.8) * Math.min(1, t / 0.003);
      let ring = 0;
      for (let m = 0; m < modes.length; m++) {
        ring += Math.sin(2 * Math.PI * modes[m] * t) * Math.exp(-t * (4 + m * 2.4)) * (0.45 / (m + 1));
      }
      out[i] = softClip(
        thudLp.process(w * impEnv * 1.4 + Math.sin(2 * Math.PI * 82 * t) * impEnv) +
          metalBp.process(ring * 1.5 + w * impEnv * 0.65) * 0.9 +
          ring * ringEnv * 0.5,
        2.1,
      );
    }
    masterMono(out, { targetPeak: 0.92, targetRms: 0.22 });
    assets.push({
      relPath: `collisions/guardrail_hit_${v}.ogg`,
      category: 'collisions',
      channels: [out],
      bitrate: 64000,
      loop: false,
      description: `Galvanized steel W-beam guardrail impact variation ${v}`,
    });
  }

  // Continuous metallic guardrail scrape loop
  {
    const rand = mulberry32(6020);
    const loopS = Math.round(1.6 * SAMPLE_RATE);
    const fadeS = Math.round(0.16 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const raw = new Float32Array(total);
    const bp1 = new Biquad('bandpass', 1420, 6.5);
    const bp2 = new Biquad('bandpass', 2880, 5.0);
    const gritBp = new Biquad('bandpass', 4600, 1.8);
    for (let i = 0; i < total; i++) {
      const t = i / SAMPLE_RATE;
      const w = rand() * 2 - 1;
      const chatter = 0.65 + 0.35 * Math.sin(2 * Math.PI * 26 * t);
      raw[i] = softClip(
        (bp1.process(w) * 0.8 + bp2.process(w) * 0.7 + gritBp.process(w) * 0.55) * chatter,
        1.8,
      );
    }
    const out = foldSeamlessMonoLoop(raw, loopS, fadeS);
    masterMono(out, { targetPeak: 0.84, targetRms: 0.2 });
    assets.push({
      relPath: 'collisions/guardrail_scrape_loop.ogg',
      category: 'collisions',
      channels: [out],
      bitrate: 64000,
      loop: true,
      description: 'Continuous metallic guardrail rub and spark scrape loop',
    });
  }

  // Concrete retaining-wall impacts (2 variations)
  for (let v = 1; v <= 2; v++) {
    const rand = mulberry32(6030 + v);
    const durS = 0.48;
    const n = Math.round(durS * SAMPLE_RATE);
    const out = new Float32Array(n);
    const subLp = new Biquad('lowpass', 165, 1.2);
    const stoneBp = new Biquad('bandpass', 620 + v * 120, 1.4);
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const w = rand() * 2 - 1;
      const thud = Math.exp(-t * 14) * Math.min(1, t / 0.002);
      const crumble = Math.exp(-t * 9) * (rand() < 0.09 ? 1.8 : 0.45);
      out[i] = softClip(
        subLp.process(Math.sin(2 * Math.PI * (68 - v * 6) * t) * thud * 1.4 + w * thud) * 1.25 +
          stoneBp.process(w * crumble) * 0.65,
        2.0,
      );
    }
    masterMono(out, { targetPeak: 0.92, targetRms: 0.22 });
    assets.push({
      relPath: `collisions/concrete_thud_${v}.ogg`,
      category: 'collisions',
      channels: [out],
      bitrate: 64000,
      loop: false,
      description: `Concrete retaining wall heavy impact variation ${v}`,
    });
  }

  // Gravel / debris wheel-well scatter burst
  {
    const rand = mulberry32(6040);
    const durS = 0.72;
    const n = Math.round(durS * SAMPLE_RATE);
    const out = new Float32Array(n);
    const bp = new Biquad('bandpass', 3200, 1.7);
    const lp = new Biquad('lowpass', 6400, 0.8);
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.exp(-t * 4.2);
      const hit = rand() < 0.018 * env ? (rand() * 2 - 1) * 4.2 : 0;
      const dust = (rand() * 2 - 1) * 0.25 * env;
      out[i] = lp.process(bp.process(hit + dust));
    }
    masterMono(out, { targetPeak: 0.84, targetRms: 0.16 });
    assets.push({
      relPath: 'collisions/debris_gravel.ogg',
      category: 'collisions',
      channels: [out],
      bitrate: 64000,
      loop: false,
      description: 'Gravel & debris scatter after wall or shoulder impact',
    });
  }

  return assets;
}

function renderEnvironmentAssets() {
  const assets = [];

  // 1. Mountain Night Forest Ambience (stereo cedar pine breeze + subtle Japanese nocturnal insects)
  {
    const rand = mulberry32(7001);
    const loopS = Math.round(5.0 * SAMPLE_RATE);
    const fadeS = Math.round(0.45 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const rawL = new Float32Array(total);
    const rawR = new Float32Array(total);
    const windL = new Biquad('bandpass', 360, 0.9);
    const windR = new Biquad('bandpass', 410, 0.9);
    const leafL = new Biquad('bandpass', 1850, 1.1);
    const leafR = new Biquad('bandpass', 2050, 1.1);
    for (let i = 0; i < total; i++) {
      const t = i / SAMPLE_RATE;
      const gustL = 0.62 + 0.38 * Math.sin(2 * Math.PI * 0.2 * t);
      const gustR = 0.62 + 0.38 * Math.sin(2 * Math.PI * 0.2 * t + 1.1);
      const wL = rand() * 2 - 1;
      const wR = rand() * 2 - 1;
      // Gentle distant Japanese mountain bell-cricket (suzumushi ~4.3 kHz rhythmic trill)
      const chirpGateL = Math.max(0, Math.sin(2 * Math.PI * 0.6 * t)) * Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 24 * t), 2);
      const chirpGateR = Math.max(0, Math.sin(2 * Math.PI * 0.4 * t + 1.8)) * Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 27 * t), 2);
      const cricketL = Math.sin(2 * Math.PI * 4280 * t) * chirpGateL * 0.042;
      const cricketR = Math.sin(2 * Math.PI * 4620 * t) * chirpGateR * 0.036;
      rawL[i] = windL.process(wL) * 0.55 * gustL + leafL.process(wL) * 0.22 * gustL + cricketL;
      rawR[i] = windR.process(wR) * 0.55 * gustR + leafR.process(wR) * 0.22 * gustR + cricketR;
    }
    const { L, R } = foldSeamlessStereoLoop(rawL, rawR, loopS, fadeS);
    masterStereo(L, R, { targetPeak: 0.72, targetRms: 0.14, width: 1.25 });
    assets.push({
      relPath: 'environment/forest_night_loop.ogg',
      category: 'environment',
      channels: [L, R],
      bitrate: 80000,
      loop: true,
      description: 'Japanese nighttime cedar forest wind & distant mountain crickets loop',
    });
  }

  // 2. Light & Heavy Mountain Rain Loops (diffuse wash + realistic droplet patter + drainage trickle)
  for (const heavy of [false, true]) {
    const rand = mulberry32(heavy ? 7003 : 7002);
    const loopS = Math.round(3.6 * SAMPLE_RATE);
    const fadeS = Math.round(0.36 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const rawL = new Float32Array(total);
    const rawR = new Float32Array(total);
    const washL = new Biquad('bandpass', heavy ? 2200 : 2800, 0.65);
    const washR = new Biquad('bandpass', heavy ? 2350 : 2950, 0.65);
    const lowWash = new Biquad('lowpass', heavy ? 520 : 380, 0.8);
    const dropBpL = new Biquad('bandpass', 4800, 2.2);
    const dropBpR = new Biquad('bandpass', 5100, 2.2);
    const dropProb = heavy ? 0.022 : 0.008;
    for (let i = 0; i < total; i++) {
      const wL = rand() * 2 - 1;
      const wR = rand() * 2 - 1;
      const dL = rand() < dropProb ? (rand() * 2 - 1) * 2.8 : 0;
      const dR = rand() < dropProb ? (rand() * 2 - 1) * 2.8 : 0;
      const body = lowWash.process((wL + wR) * 0.5) * (heavy ? 0.65 : 0.35);
      rawL[i] = body + washL.process(wL) * (heavy ? 0.85 : 0.58) + dropBpL.process(dL) * 0.65;
      rawR[i] = body + washR.process(wR) * (heavy ? 0.85 : 0.58) + dropBpR.process(dR) * 0.65;
    }
    const { L, R } = foldSeamlessStereoLoop(rawL, rawR, loopS, fadeS);
    masterStereo(L, R, { targetPeak: 0.82, targetRms: 0.2, width: 1.2 });
    assets.push({
      relPath: heavy ? 'environment/rain_heavy_loop.ogg' : 'environment/rain_light_loop.ogg',
      category: 'environment',
      channels: [L, R],
      bitrate: 80000,
      loop: true,
      description: heavy ? 'Heavy mountain rainstorm & water drainage wash loop' : 'Light mountain pass rainfall patter loop',
    });
  }

  // 3. High-speed aerodynamic wind rush loop
  {
    const rand = mulberry32(7004);
    const loopS = Math.round(2.4 * SAMPLE_RATE);
    const fadeS = Math.round(0.24 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const rawL = new Float32Array(total);
    const rawR = new Float32Array(total);
    const lpL = new Biquad('bandpass', 480, 0.8);
    const lpR = new Biquad('bandpass', 515, 0.8);
    const shearL = new Biquad('bandpass', 1350, 1.3);
    const shearR = new Biquad('bandpass', 1460, 1.3);
    for (let i = 0; i < total; i++) {
      const t = i / SAMPLE_RATE;
      const buff = 0.85 + 0.15 * Math.sin(2 * Math.PI * 2.5 * t);
      const wL = rand() * 2 - 1;
      const wR = rand() * 2 - 1;
      rawL[i] = (lpL.process(wL) * 0.9 + shearL.process(wL) * 0.42) * buff;
      rawR[i] = (lpR.process(wR) * 0.9 + shearR.process(wR) * 0.42) * buff;
    }
    const { L, R } = foldSeamlessStereoLoop(rawL, rawR, loopS, fadeS);
    masterStereo(L, R, { targetPeak: 0.82, targetRms: 0.19, width: 1.15 });
    assets.push({
      relPath: 'environment/wind_rush_loop.ogg',
      category: 'environment',
      channels: [L, R],
      bitrate: 80000,
      loop: true,
      description: 'High-speed aerodynamic chassis & A-pillar wind rush loop',
    });
  }

  // 4. Tunnel air pressure & bore ambience loop
  {
    const rand = mulberry32(7005);
    const loopS = Math.round(2.6 * SAMPLE_RATE);
    const fadeS = Math.round(0.26 * SAMPLE_RATE);
    const total = loopS + fadeS;
    const rawL = new Float32Array(total);
    const rawR = new Float32Array(total);
    const boreL = new Biquad('bandpass', 140, 2.2);
    const boreR = new Biquad('bandpass', 152, 2.2);
    const airL = new Biquad('bandpass', 480, 1.6);
    const airR = new Biquad('bandpass', 510, 1.6);
    for (let i = 0; i < total; i++) {
      const wL = rand() * 2 - 1;
      const wR = rand() * 2 - 1;
      rawL[i] = boreL.process(wL) * 0.95 + airL.process(wL) * 0.45;
      rawR[i] = boreR.process(wR) * 0.95 + airR.process(wR) * 0.45;
    }
    const { L, R } = foldSeamlessStereoLoop(rawL, rawR, loopS, fadeS);
    masterStereo(L, R, { targetPeak: 0.8, targetRms: 0.18, width: 1.1 });
    assets.push({
      relPath: 'environment/tunnel_ambience_loop.ogg',
      category: 'environment',
      channels: [L, R],
      bitrate: 64000,
      loop: true,
      description: 'Mountain concrete tunnel acoustic bore resonance ambience loop',
    });
  }

  // 5. Genuine Stereo Acoustic Tunnel Impulse Response (for Web Audio ConvolverNode!)
  {
    const rand = mulberry32(7006);
    const durS = 1.35;
    const n = Math.round(durS * SAMPLE_RATE);
    const L = new Float32Array(n);
    const R = new Float32Array(n);
    // Early concrete wall slap-back reflections (8..38 ms)
    const earlyL = [
      [0.009, 0.72],
      [0.017, -0.58],
      [0.026, 0.44],
      [0.037, -0.35],
      [0.052, 0.28],
    ];
    const earlyR = [
      [0.011, 0.7],
      [0.019, -0.54],
      [0.029, 0.42],
      [0.041, -0.32],
      [0.056, 0.26],
    ];
    for (const [sec, amp] of earlyL) {
      const idx = Math.round(sec * SAMPLE_RATE);
      if (idx < n) L[idx] += amp;
    }
    for (const [sec, amp] of earlyR) {
      const idx = Math.round(sec * SAMPLE_RATE);
      if (idx < n) R[idx] += amp;
    }
    // Diffuse cylindrical-tunnel late reverberation tail with realistic high-frequency air damping
    const lpL = new Biquad('lowpass', 3200, 0.7);
    const lpR = new Biquad('lowpass', 3100, 0.7);
    const hpL = new Biquad('highpass', 95, 0.7);
    const hpR = new Biquad('highpass', 95, 0.7);
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const build = Math.min(1, t / 0.025);
      const decay = Math.exp(-t * 3.4);
      const diffL = gaussRand(rand) * 0.24 * build * decay;
      const diffR = gaussRand(rand) * 0.24 * build * decay;
      L[i] = hpL.process(lpL.process(L[i] + diffL));
      R[i] = hpR.process(lpR.process(R[i] + diffR));
    }
    masterStereo(L, R, { targetPeak: 0.85, targetRms: 0.14, width: 1.1, compress: false });
    assets.push({
      relPath: 'environment/tunnel_ir.ogg',
      category: 'environment',
      channels: [L, R],
      bitrate: 96000,
      loop: false,
      description: 'Stereo acoustic concrete mountain tunnel impulse response (ConvolverNode)',
    });
  }

  return assets;
}

/**
 * Renders 12 polished motorsport-themed UI & race event sound effects (NO cheap 8-bit square beeps!).
 */
function renderInterfaceAssets() {
  const assets = [];

  const synthChime = (notes, durS, { warm = 0.5, bright = 0.4, reverbWet = 0.26, sub = 0 } = {}) => {
    const n = Math.round(durS * SAMPLE_RATE);
    const L = new Float32Array(n);
    const R = new Float32Array(n);
    const lpL = new Biquad('lowpass', 2400 + bright * 5200, 0.8);
    const lpR = new Biquad('lowpass', 2400 + bright * 5200, 0.8);
    for (const note of notes) {
      const start = Math.round(note.at * SAMPLE_RATE);
      const len = Math.round(note.dur * SAMPLE_RATE);
      const f = midiToFreq(note.midi);
      const pan = note.pan ?? 0;
      const gL = Math.cos(((pan + 1) * Math.PI) / 4);
      const gR = Math.sin(((pan + 1) * Math.PI) / 4);
      for (let i = 0; i < len && start + i < n; i++) {
        const t = i / SAMPLE_RATE;
        const atk = Math.min(1, t / (note.atk ?? 0.005));
        const env = atk * Math.exp(-t / Math.max(0.02, note.decay ?? note.dur * 0.42));
        // Warm FM-bell + soft filtered harmonic body (modern Gran Turismo / automotive telemetry style!)
        const fm = Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-t * 14) * bright * 1.4;
        const tone =
          Math.sin(2 * Math.PI * f * t + fm) * 0.65 +
          Math.sin(2 * Math.PI * f * 2 * t) * 0.22 * warm +
          Math.sin(2 * Math.PI * f * 3 * t) * 0.1 * bright +
          (sub > 0 ? Math.sin(2 * Math.PI * f * 0.5 * t) * sub : 0);
        const s = tone * env * (note.vol ?? 0.65);
        L[start + i] += s * gL;
        R[start + i] += s * gR;
      }
    }
    lpL.processBuffer(L);
    lpR.processBuffer(R);
    if (reverbWet > 0) applyStereoReverb(L, R, { wet: reverbWet, decay: 0.68, damp: 0.35 });
    masterStereo(L, R, { targetPeak: 0.86, targetRms: 0.18, compress: false });
    return [L, R];
  };

  // 1. Menu select (crisp carbon-switch tactile pulse)
  assets.push({
    relPath: 'interface/ui_select.ogg',
    category: 'interface',
    channels: synthChime([{ midi: 74, at: 0, dur: 0.09, decay: 0.026, atk: 0.002, vol: 0.7 }], 0.11, {
      warm: 0.35,
      bright: 0.45,
      reverbWet: 0.08,
    }),
    bitrate: 64000,
    loop: false,
    description: 'Motorsport tactile menu selection tick',
  });

  // 2. Menu confirm (warm modern dual-harmonic confirmation)
  assets.push({
    relPath: 'interface/ui_confirm.ogg',
    category: 'interface',
    channels: synthChime(
      [
        { midi: 69, at: 0, dur: 0.2, decay: 0.07, pan: -0.25 },
        { midi: 76, at: 0.045, dur: 0.26, decay: 0.09, pan: 0.25 },
      ],
      0.34,
      { warm: 0.55, bright: 0.4, reverbWet: 0.22 },
    ),
    bitrate: 64000,
    loop: false,
    description: 'Menu confirmation motorsport telemetry chime',
  });

  // 3. Vehicle selection (deep garage mechanical latch + warm metallic resonance)
  {
    const rand = mulberry32(8003);
    const [L, R] = synthChime(
      [
        { midi: 57, at: 0.02, dur: 0.28, decay: 0.1, vol: 0.55 },
        { midi: 64, at: 0.06, dur: 0.32, decay: 0.12, vol: 0.5, pan: 0.2 },
      ],
      0.42,
      { warm: 0.7, bright: 0.35, reverbWet: 0.22, sub: 0.35 },
    );
    const clickBp = new Biquad('bandpass', 1800, 2.5);
    for (let i = 0; i < Math.round(0.06 * SAMPLE_RATE); i++) {
      const t = i / SAMPLE_RATE;
      const c = clickBp.process((rand() * 2 - 1) * Math.exp(-t * 55)) * 0.45;
      L[i] += c;
      R[i] += c;
    }
    masterStereo(L, R, { targetPeak: 0.86, targetRms: 0.18, compress: false });
    assets.push({
      relPath: 'interface/ui_vehicle_select.ogg',
      category: 'interface',
      channels: [L, R],
      bitrate: 64000,
      loop: false,
      description: 'Garage vehicle selection mechanical latch & resonance',
    });
  }

  // 4. Room join (pit-wall telemetry link connected)
  assets.push({
    relPath: 'interface/ui_room_join.ogg',
    category: 'interface',
    channels: synthChime(
      [
        { midi: 64, at: 0, dur: 0.22, decay: 0.08, pan: -0.3 },
        { midi: 71, at: 0.06, dur: 0.24, decay: 0.09, pan: 0.0 },
        { midi: 76, at: 0.12, dur: 0.34, decay: 0.14, pan: 0.3 },
      ],
      0.5,
      { warm: 0.5, bright: 0.5, reverbWet: 0.26 },
    ),
    bitrate: 64000,
    loop: false,
    description: 'Multiplayer room join telemetry chime',
  });

  // 5. Player ready toggle (confident grid-lock confirmation)
  assets.push({
    relPath: 'interface/ui_ready.ogg',
    category: 'interface',
    channels: synthChime(
      [
        { midi: 67, at: 0, dur: 0.18, decay: 0.06, pan: -0.2 },
        { midi: 74, at: 0.05, dur: 0.24, decay: 0.09, pan: 0.2 },
      ],
      0.32,
      { warm: 0.6, bright: 0.45, reverbWet: 0.18 },
    ),
    bitrate: 64000,
    loop: false,
    description: 'Lobby ready-up confirmation cue',
  });

  // 6. Countdown tick (3-2-1 motorsport start-gantry amber light pulse)
  assets.push({
    relPath: 'interface/ui_countdown_tick.ogg',
    category: 'interface',
    channels: synthChime(
      [
        { midi: 69, at: 0, dur: 0.28, decay: 0.09, atk: 0.003, vol: 0.8 },
        { midi: 57, at: 0, dur: 0.24, decay: 0.08, atk: 0.003, vol: 0.45 },
      ],
      0.34,
      { warm: 0.7, bright: 0.35, reverbWet: 0.22, sub: 0.3 },
    ),
    bitrate: 64000,
    loop: false,
    description: 'Race start gantry countdown pulse (3-2-1)',
  });

  // 7. Race GO! (wide triumphant green-light motorsport launch hit)
  assets.push({
    relPath: 'interface/ui_race_go.ogg',
    category: 'interface',
    channels: synthChime(
      [
        { midi: 64, at: 0, dur: 0.65, decay: 0.24, atk: 0.003, vol: 0.65, pan: -0.4 },
        { midi: 71, at: 0, dur: 0.65, decay: 0.24, atk: 0.003, vol: 0.65, pan: 0.4 },
        { midi: 76, at: 0, dur: 0.72, decay: 0.28, atk: 0.003, vol: 0.82, pan: 0 },
        { midi: 81, at: 0.015, dur: 0.68, decay: 0.25, atk: 0.004, vol: 0.55, pan: 0.15 },
      ],
      0.78,
      { warm: 0.75, bright: 0.65, reverbWet: 0.32, sub: 0.45 },
    ),
    bitrate: 80000,
    loop: false,
    description: 'Race start green-light launch chord hit',
  });

  // 8. Checkpoint split chime
  assets.push({
    relPath: 'interface/ui_checkpoint.ogg',
    category: 'interface',
    channels: synthChime(
      [
        { midi: 76, at: 0, dur: 0.22, decay: 0.075, pan: -0.2 },
        { midi: 83, at: 0.055, dur: 0.26, decay: 0.095, pan: 0.2 },
      ],
      0.34,
      { warm: 0.45, bright: 0.6, reverbWet: 0.24 },
    ),
    bitrate: 64000,
    loop: false,
    description: 'Checkpoint sector split notification chime',
  });

  // 9. Lap complete ascending telemetry chord
  assets.push({
    relPath: 'interface/ui_lap.ogg',
    category: 'interface',
    channels: synthChime(
      [
        { midi: 71, at: 0, dur: 0.25, decay: 0.09, pan: -0.35 },
        { midi: 76, at: 0.075, dur: 0.28, decay: 0.11, pan: 0 },
        { midi: 83, at: 0.15, dur: 0.42, decay: 0.18, pan: 0.35 },
      ],
      0.62,
      { warm: 0.55, bright: 0.65, reverbWet: 0.3 },
    ),
    bitrate: 64000,
    loop: false,
    description: 'Lap completion motorsport timing fanfare',
  });

  // 10. Turbo / Nitro boost activation (pressurized air turbine surge, NOT a buzzy square wave!)
  {
    const rand = mulberry32(8010);
    const durS = 0.65;
    const n = Math.round(durS * SAMPLE_RATE);
    const L = new Float32Array(n);
    const R = new Float32Array(n);
    const whooshBp = new Biquad('bandpass', 1400, 1.4);
    const subLp = new Biquad('lowpass', 240, 1.0);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const env = Math.min(1, t / 0.035) * Math.exp(-t * 3.8);
      if (i % 64 === 0) whooshBp.set('bandpass', 950 + t * 4400, 1.6);
      const freq = 110 + t * 340;
      ph += (2 * Math.PI * freq) / SAMPLE_RATE;
      const wL = rand() * 2 - 1;
      const wR = rand() * 2 - 1;
      const sub = subLp.process(Math.sin(ph) * 0.9 + Math.sin(ph * 2) * 0.4) * env;
      L[i] = softClip(sub * 0.75 + whooshBp.process(wL) * env * 1.1, 1.6);
      R[i] = softClip(sub * 0.75 + whooshBp.process(wR) * env * 1.1, 1.6);
    }
    masterStereo(L, R, { targetPeak: 0.88, targetRms: 0.22, width: 1.2 });
    assets.push({
      relPath: 'interface/ui_turbo_boost.ogg',
      category: 'interface',
      channels: [L, R],
      bitrate: 80000,
      loop: false,
      description: 'Pressurized turbo boost / boost-pad ignition surge',
    });
  }

  // 11. Race finish checkered flag chord swell
  assets.push({
    relPath: 'interface/ui_race_finish.ogg',
    category: 'interface',
    channels: synthChime(
      [
        { midi: 64, at: 0, dur: 0.95, decay: 0.36, pan: -0.5 },
        { midi: 71, at: 0.04, dur: 0.95, decay: 0.36, pan: -0.2 },
        { midi: 76, at: 0.08, dur: 1.0, decay: 0.42, pan: 0.2 },
        { midi: 80, at: 0.14, dur: 1.05, decay: 0.44, pan: 0.5 },
        { midi: 88, at: 0.2, dur: 1.1, decay: 0.48, pan: 0 },
      ],
      1.35,
      { warm: 0.75, bright: 0.65, reverbWet: 0.38, sub: 0.4 },
    ),
    bitrate: 80000,
    loop: false,
    description: 'Checkered flag race completion chord swell',
  });

  // 12. Connection notification (calm pit-radio alert)
  assets.push({
    relPath: 'interface/ui_connection_alert.ogg',
    category: 'interface',
    channels: synthChime(
      [
        { midi: 72, at: 0, dur: 0.14, decay: 0.05, vol: 0.6 },
        { midi: 67, at: 0.11, dur: 0.22, decay: 0.08, vol: 0.55 },
      ],
      0.36,
      { warm: 0.4, bright: 0.35, reverbWet: 0.15 },
    ),
    bitrate: 64000,
    loop: false,
    description: 'Network connection / host migration notification tone',
  });

  return assets;
}

export function buildAllFxAssets() {
  return [
    ...renderTireAssets(),
    ...renderCollisionAssets(),
    ...renderEnvironmentAssets(),
    ...renderInterfaceAssets(),
  ];
}
