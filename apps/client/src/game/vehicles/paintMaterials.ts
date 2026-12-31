import {
  CanvasTexture,
  Color,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Vector2,
  type Texture,
} from 'three';
import type {
  DecalLayer,
  ExhaustFinish,
  PaintConfig,
  TeamEmblem,
  TireLetteringStyle,
  WheelFinish,
  ZonePaintValue,
} from '@turbo-rush/shared';
import type { PbrTextureSet } from '../assets/pbrTextures';

// ─────────────────────────── Cached Procedural Micro-Surface Normal Maps ───────────────────────────

let cachedFlakeNormal: CanvasTexture | null = null;
let cachedBrushedNormal: CanvasTexture | null = null;
const tireSidewallCache = new Map<TireLetteringStyle, CanvasTexture>();

/** Deterministic PRNG for zero-flicker micro-metallic flake orientation map */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getMetallicFlakeNormalMap(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedFlakeNormal) return cachedFlakeNormal;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rand = mulberry32(90754106);

  for (let i = 0; i < size * size; i++) {
    // Mostly flat clearcoat normal (128, 128, 255) with subtle sparkling micro-flake tilts
    const hasFlake = rand() < 0.32;
    let nx = 0;
    let ny = 0;
    let nz = 1;
    if (hasFlake) {
      nx = (rand() - 0.5) * 0.42;
      ny = (rand() - 0.5) * 0.42;
      nz = Math.sqrt(Math.max(0.2, 1 - nx * nx - ny * ny));
    }
    const idx = i * 4;
    data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
    data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
    data[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = NoColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.needsUpdate = true;
  cachedFlakeNormal = tex;
  return tex;
}

export function getBrushedMetalNormalMap(): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  if (cachedBrushedNormal) return cachedBrushedNormal;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const img = ctx.createImageData(size, size);
  const data = img.data;
  const rand = mulberry32(424242);

  for (let y = 0; y < size; y++) {
    const streakBias = (rand() - 0.5) * 0.34;
    for (let x = 0; x < size; x++) {
      const micro = (rand() - 0.5) * 0.08;
      const ny = streakBias + micro;
      const nx = (rand() - 0.5) * 0.04;
      const nz = Math.sqrt(Math.max(0.2, 1 - nx * nx - ny * ny));
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = NoColorSpace;
  tex.wrapS = RepeatWrapping;
  tex.wrapT = RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.needsUpdate = true;
  cachedBrushedNormal = tex;
  return tex;
}

// ─────────────────────────── Physically Based Automotive Paint Engine ───────────────────────────

export interface AutomotivePaintParams {
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  iridescence: number;
  iridescenceIOR: number;
  iridescenceThicknessRange: [number, number];
  sheen: number;
  sheenRoughness: number;
  sheenColor: string;
  envMapIntensity: number;
  useFlakes: boolean;
  useBrushed: boolean;
  normalScale: number;
  flakeRepeat: number;
}

/**
 * Pure deterministic calculation of PBR material parameters for all 8 automotive finishes.
 * Explicitly tuned so Midnight Sapphire Metallic (#0754A6) achieves rich deep cobalt base tones,
 * bright cobalt-blue highlights under direct light, subtle metallic flakes, and glossy clearcoat.
 */
export function computeAutomotivePaintParams(
  paint: PaintConfig,
  zoneColorHex?: string,
): AutomotivePaintParams {
  const baseHex = zoneColorHex ?? paint.primaryColor;
  const mi = Math.max(0, Math.min(1, paint.metallicIntensity));
  const cc = Math.max(0, Math.min(1, paint.clearcoatStrength));
  const fs = Math.max(0.5, Math.min(2.0, paint.flakeScale));

  const baseColor = new Color(baseHex);
  const brightTint = baseColor.clone().lerp(new Color('#FFFFFF'), 0.42);
  const secondary = paint.secondaryColor || `#${brightTint.getHexString()}`;

  switch (paint.finish) {
    case 'metallic': {
      const metalness = 0.65 + mi * 0.2; // 0.65..0.85 (Midnight Sapphire default: 0.806)
      const roughness = 0.30 - mi * 0.085; // 0.215..0.30
      const clearcoat = 0.88 + cc * 0.12; // 0.88..1.0
      const clearcoatRoughness = 0.18 - cc * 0.095; // 0.085..0.18
      return {
        color: baseHex,
        metalness,
        roughness,
        clearcoat,
        clearcoatRoughness,
        iridescence: 0.08,
        iridescenceIOR: 1.32,
        iridescenceThicknessRange: [120, 260],
        sheen: 0.24,
        sheenRoughness: 0.34,
        sheenColor: secondary,
        envMapIntensity: 1.55 + mi * 0.22,
        useFlakes: true,
        useBrushed: false,
        normalScale: 0.055 + mi * 0.055,
        flakeRepeat: 7 * fs,
      };
    }

    case 'pearlescent':
      return {
        color: baseHex,
        metalness: 0.42 + mi * 0.32,
        roughness: 0.21,
        clearcoat: 0.9 + cc * 0.1,
        clearcoatRoughness: 0.08,
        iridescence: 0.78,
        iridescenceIOR: 1.38,
        iridescenceThicknessRange: [190, 440],
        sheen: 0.58,
        sheenRoughness: 0.28,
        sheenColor: secondary,
        envMapIntensity: 1.55,
        useFlakes: true,
        useBrushed: false,
        normalScale: 0.045,
        flakeRepeat: 8.5 * fs,
      };

    case 'iridescent':
      return {
        color: baseHex,
        metalness: 0.68 + mi * 0.18,
        roughness: 0.18,
        clearcoat: 0.95 + cc * 0.05,
        clearcoatRoughness: 0.07,
        iridescence: 1.0,
        iridescenceIOR: 1.58,
        iridescenceThicknessRange: [150, 580],
        sheen: 0.85,
        sheenRoughness: 0.24,
        sheenColor: secondary,
        envMapIntensity: 1.7,
        useFlakes: true,
        useBrushed: false,
        normalScale: 0.04,
        flakeRepeat: 9 * fs,
      };

    case 'candy':
      return {
        color: baseHex,
        metalness: 0.52 + mi * 0.22,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        iridescence: 0.18,
        iridescenceIOR: 1.35,
        iridescenceThicknessRange: [140, 280],
        sheen: 0.52,
        sheenRoughness: 0.22,
        sheenColor: `#${brightTint.getHexString()}`,
        envMapIntensity: 1.72,
        useFlakes: true,
        useBrushed: false,
        normalScale: 0.035,
        flakeRepeat: 10 * fs,
      };

    case 'matte':
      return {
        color: baseHex,
        metalness: 0.05,
        roughness: 0.78,
        clearcoat: 0.0,
        clearcoatRoughness: 0.82,
        iridescence: 0,
        iridescenceIOR: 1.3,
        iridescenceThicknessRange: [100, 200],
        sheen: 0.12,
        sheenRoughness: 0.85,
        sheenColor: baseHex,
        envMapIntensity: 0.42,
        useFlakes: false,
        useBrushed: false,
        normalScale: 0,
        flakeRepeat: 6,
      };

    case 'satin':
      return {
        color: baseHex,
        metalness: 0.22 + mi * 0.18,
        roughness: 0.42,
        clearcoat: 0.24 + cc * 0.18,
        clearcoatRoughness: 0.36,
        iridescence: 0.05,
        iridescenceIOR: 1.3,
        iridescenceThicknessRange: [120, 220],
        sheen: 0.22,
        sheenRoughness: 0.52,
        sheenColor: secondary,
        envMapIntensity: 0.92,
        useFlakes: false,
        useBrushed: false,
        normalScale: 0,
        flakeRepeat: 6,
      };

    case 'brushed-metal':
      return {
        color: baseHex,
        metalness: 0.9,
        roughness: 0.28,
        clearcoat: 0.25 + cc * 0.2,
        clearcoatRoughness: 0.24,
        iridescence: 0,
        iridescenceIOR: 1.3,
        iridescenceThicknessRange: [100, 200],
        sheen: 0.15,
        sheenRoughness: 0.4,
        sheenColor: '#E5ECF4',
        envMapIntensity: 1.55,
        useFlakes: false,
        useBrushed: true,
        normalScale: 0.14,
        flakeRepeat: 5,
      };

    case 'gloss':
    default:
      return {
        color: baseHex,
        metalness: 0.14 + mi * 0.2,
        roughness: 0.17,
        clearcoat: 0.88 + cc * 0.12,
        clearcoatRoughness: 0.07,
        iridescence: 0,
        iridescenceIOR: 1.3,
        iridescenceThicknessRange: [100, 200],
        sheen: 0.08,
        sheenRoughness: 0.35,
        sheenColor: `#${brightTint.getHexString()}`,
        envMapIntensity: 1.42,
        useFlakes: false,
        useBrushed: false,
        normalScale: 0,
        flakeRepeat: 6,
      };
  }
}

/**
 * Applies either carbon-fiber PBR or full automotive paint finish onto an independent MeshPhysicalMaterial.
 */
export function applyZonePaintMaterial(
  mat: MeshPhysicalMaterial,
  paint: PaintConfig,
  zoneValue: ZonePaintValue,
  carbonPbr: PbrTextureSet,
): void {
  if (zoneValue === 'carbon') {
    mat.color.set('#222730');
    mat.map = carbonPbr.map;
    mat.normalMap = carbonPbr.normalMap ?? null;
    mat.normalScale.set(0.45, 0.45);
    mat.metalness = 0.24;
    mat.roughness = 0.30;
    mat.clearcoat = 0.88;
    mat.clearcoatRoughness = 0.14;
    mat.iridescence = 0;
    mat.sheen = 0;
    mat.envMapIntensity = 1.25;
    mat.needsUpdate = true;
    return;
  }

  const hex = zoneValue === 'match' ? paint.primaryColor : zoneValue;
  const p = computeAutomotivePaintParams(paint, hex);

  mat.color.set(p.color);
  mat.map = null;
  mat.metalness = p.metalness;
  mat.roughness = p.roughness;
  mat.clearcoat = p.clearcoat;
  mat.clearcoatRoughness = p.clearcoatRoughness;
  mat.iridescence = p.iridescence;
  mat.iridescenceIOR = p.iridescenceIOR;
  mat.iridescenceThicknessRange = p.iridescenceThicknessRange;
  mat.sheen = p.sheen;
  mat.sheenRoughness = p.sheenRoughness;
  mat.sheenColor.set(p.sheenColor);
  mat.envMapIntensity = p.envMapIntensity;

  const flakeMap = p.useFlakes ? getMetallicFlakeNormalMap() : null;
  const brushMap = p.useBrushed ? getBrushedMetalNormalMap() : null;
  const activeNormal = brushMap ?? flakeMap;
  mat.normalMap = activeNormal;
  if (activeNormal) {
    activeNormal.repeat.set(p.flakeRepeat, p.flakeRepeat);
    mat.normalScale.set(p.normalScale, p.normalScale);
  } else {
    mat.normalScale.set(0, 0);
  }
  mat.needsUpdate = true;
}

/** Apply realistic wheel alloy finish parameters independently per car instance */
export function applyWheelFinishMaterial(
  mat: MeshStandardMaterial,
  finish: WheelFinish,
  colorHex: string,
): void {
  mat.color.set(colorHex);
  switch (finish) {
    case 'chrome':
      mat.metalness = 0.98;
      mat.roughness = 0.08;
      mat.envMapIntensity = 1.85;
      break;
    case 'polished-silver':
      mat.metalness = 0.92;
      mat.roughness = 0.16;
      mat.envMapIntensity = 1.55;
      break;
    case 'bronze':
    case 'gold':
      mat.metalness = 0.86;
      mat.roughness = 0.22;
      mat.envMapIntensity = 1.48;
      break;
    case 'gunmetal':
      mat.metalness = 0.82;
      mat.roughness = 0.28;
      mat.envMapIntensity = 1.32;
      break;
    case 'gloss-black':
      mat.metalness = 0.45;
      mat.roughness = 0.14;
      mat.envMapIntensity = 1.4;
      break;
    case 'matte-black':
      mat.metalness = 0.22;
      mat.roughness = 0.68;
      mat.envMapIntensity = 0.55;
      break;
    case 'white':
      mat.metalness = 0.16;
      mat.roughness = 0.22;
      mat.envMapIntensity = 1.15;
      break;
    case 'custom':
    default:
      mat.metalness = 0.78;
      mat.roughness = 0.24;
      mat.envMapIntensity = 1.4;
      break;
  }
  mat.needsUpdate = true;
}

export function getExhaustFinishProps(finish: ExhaustFinish): {
  color: string;
  tipColor: string;
  metalness: number;
  roughness: number;
} {
  switch (finish) {
    case 'titanium-burnt':
      return { color: '#C8CFD9', tipColor: '#4E6AF2', metalness: 0.95, roughness: 0.14 };
    case 'black-chrome':
      return { color: '#262B34', tipColor: '#1B1F27', metalness: 0.92, roughness: 0.18 };
    case 'carbon-tip':
      return { color: '#9DA6B2', tipColor: '#1D2129', metalness: 0.45, roughness: 0.3 };
    case 'stainless':
    default:
      return { color: '#DDE3EC', tipColor: '#E8EEF5', metalness: 0.96, roughness: 0.13 };
  }
}

// ─────────────────────────── Dynamic License Plate, Tire & Decal Textures ───────────────────────────

function drawEmblemIcon(
  ctx: CanvasRenderingContext2D,
  emblem: TeamEmblem,
  cx: number,
  cy: number,
  r: number,
): void {
  if (emblem === 'none') return;
  ctx.save();
  ctx.translate(cx, cy);
  if (emblem === 'kuroyama-crest') {
    ctx.strokeStyle = '#D92C32';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.65);
    ctx.lineTo(-r * 0.2, -r * 0.7);
    ctx.lineTo(r * 0.25, 0);
    ctx.lineTo(r * 0.55, -r * 0.45);
    ctx.lineTo(r, r * 0.65);
    ctx.closePath();
    ctx.stroke();
  } else if (emblem === 'midnight-sun') {
    ctx.fillStyle = '#D92C32';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E9AA54';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r, r * 0.2);
    ctx.lineTo(r, r * 0.2);
    ctx.stroke();
  } else if (emblem === 'red-torii') {
    ctx.fillStyle = '#D92C32';
    ctx.fillRect(-r, -r * 0.7, r * 2, r * 0.24);
    ctx.fillRect(-r * 0.75, -r * 0.28, r * 1.5, r * 0.16);
    ctx.fillRect(-r * 0.58, -r * 0.55, r * 0.2, r * 1.25);
    ctx.fillRect(r * 0.38, -r * 0.55, r * 0.2, r * 1.25);
  } else if (emblem === 'touge-wing') {
    ctx.strokeStyle = '#0754A6';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.3);
    ctx.quadraticCurveTo(0, r * 0.8, r, -r * 0.5);
    ctx.stroke();
    ctx.strokeStyle = '#D92C32';
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, r * 0.2);
    ctx.quadraticCurveTo(0, r * 0.9, r * 0.8, 0);
    ctx.stroke();
  } else if (emblem === 'apex-star') {
    ctx.fillStyle = '#E9AA54';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a1 = (i * 2 * Math.PI) / 5 - Math.PI / 2;
      const a2 = a1 + Math.PI / 5;
      const x1 = Math.cos(a1) * r * 0.85;
      const y1 = Math.sin(a1) * r * 0.85;
      const x2 = Math.cos(a2) * r * 0.36;
      const y2 = Math.sin(a2) * r * 0.36;
      if (i === 0) ctx.moveTo(x1, y1);
      else ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function createLicensePlateTexture(
  plateText: string,
  teamName: string,
  emblem: TeamEmblem,
): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 224;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Classic Japanese white enamel vanity plate with dark green motorsport numerals
  ctx.fillStyle = '#F3F1E8';
  ctx.fillRect(0, 0, 512, 224);

  // Subtle metallic stamped border
  ctx.strokeStyle = '#1D4D37';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 204);

  // Mounting bolts
  ctx.fillStyle = '#8A929E';
  for (const bx of [118, 394]) {
    ctx.beginPath();
    ctx.arc(bx, 34, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Header: Japanese mountain pass prefecture & class code
  ctx.fillStyle = '#145335';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const headerText = teamName ? `黒山 · ${teamName.slice(0, 12)}` : '黒山 300';
  ctx.fillText(headerText, 256, 48);

  // Main stamped plate text
  ctx.fillStyle = '#0F472D';
  ctx.font = 'bold 92px monospace';
  ctx.fillText((plateText || 'TR-86').slice(0, 8), 266, 146);

  // Team emblem seal on left corner
  drawEmblemIcon(ctx, emblem, 54, 146, 26);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getTireSidewallTexture(style: TireLetteringStyle): Texture | null {
  if (style === 'none' || typeof document === 'undefined') return null;
  const existing = tireSidewallCache.get(style);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;

  if (style === 'redline') {
    ctx.strokeStyle = '#E12D39';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, 102, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const label = style === 'turbo-rush' ? 'TURBO RUSH  ·  TOUGE SPEC  ·' : 'KUROYAMA PRO  ·  S-COMPOUND  ·';
    ctx.fillStyle = style === 'turbo-rush' ? '#F4F0E8' : '#F4C44E';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Draw two curved brand arcs opposite each other around sidewall
    for (const baseStart of [0, Math.PI]) {
      const chars = label.split('');
      const step = (Math.PI * 0.82) / chars.length;
      for (let i = 0; i < chars.length; i++) {
        const ang = baseStart + i * step;
        ctx.save();
        ctx.translate(cx + Math.cos(ang) * 102, cy + Math.sin(ang) * 102);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillText(chars[i], 0, 0);
        ctx.restore();
      }
    }
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  tireSidewallCache.set(style, tex);
  return tex;
}

export function createDecalCanvasTexture(
  layer: DecalLayer,
  racingNumber: string,
): CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 256);
  ctx.fillStyle = layer.color;
  ctx.strokeStyle = layer.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  switch (layer.type) {
    case 'racing-number': {
      // Crisp motorsport roundel with bold italic racing number
      ctx.fillStyle = '#F4F0E8';
      ctx.beginPath();
      ctx.arc(256, 128, 102, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = layer.color;
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.fillStyle = layer.color;
      ctx.font = 'italic 900 112px sans-serif';
      ctx.fillText((racingNumber || '86').slice(0, 3), 252, 134);
      break;
    }
    case 'sponsor-kanji':
      ctx.font = '900 84px sans-serif';
      ctx.fillText('黒山峠', 256, 108);
      ctx.font = 'italic bold 32px sans-serif';
      ctx.fillText('MIDNIGHT PASS WORKS', 256, 186);
      break;
    case 'sponsor-apex':
      ctx.font = 'italic 900 72px sans-serif';
      ctx.fillText('APEX WORKS', 256, 114);
      ctx.fillRect(68, 158, 376, 12);
      ctx.font = 'bold 26px monospace';
      ctx.fillText('FORGED PERFORMANCE · JPN', 256, 198);
      break;
    case 'sponsor-kuroyama':
      ctx.font = 'italic 900 66px sans-serif';
      ctx.fillText('KUROYAMA', 256, 104);
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText('TOUGE RACING DIVISION', 256, 168);
      break;
    case 'sponsor-touge':
      ctx.lineWidth = 8;
      ctx.strokeRect(36, 48, 440, 160);
      ctx.font = 'italic 900 68px sans-serif';
      ctx.fillText('TURBO RUSH', 256, 116);
      ctx.font = 'bold 28px monospace';
      ctx.fillText('STREET CIRCUIT SPEC', 256, 174);
      break;
    case 'stripe-band':
      ctx.fillRect(16, 72, 480, 56);
      ctx.fillRect(16, 148, 480, 20);
      break;
    case 'chevron-geo':
      for (let i = 0; i < 4; i++) {
        const ox = 60 + i * 105;
        ctx.beginPath();
        ctx.moveTo(ox, 44);
        ctx.lineTo(ox + 68, 44);
        ctx.lineTo(ox + 116, 128);
        ctx.lineTo(ox + 68, 212);
        ctx.lineTo(ox, 212);
        ctx.lineTo(ox + 48, 128);
        ctx.closePath();
        ctx.fill();
      }
      break;
    case 'carbon-panel':
      ctx.fillStyle = '#191D24';
      ctx.fillRect(24, 34, 464, 188);
      ctx.strokeStyle = layer.color;
      ctx.lineWidth = 6;
      ctx.strokeRect(24, 34, 464, 188);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 3;
      for (let x = -180; x < 512; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, 34);
        ctx.lineTo(x + 188, 222);
        ctx.stroke();
      }
      break;
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const PAINT_V2_VECTOR = new Vector2(0.08, 0.08);
