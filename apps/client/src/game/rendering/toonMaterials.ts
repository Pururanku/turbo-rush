import {
  BackSide,
  CanvasTexture,
  DataTexture,
  MeshBasicMaterial,
  NearestFilter,
  RedFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';

let threeBandMap: DataTexture | null = null;
let fourBandMap: DataTexture | null = null;
let outlineMat: MeshBasicMaterial | null = null;
let beamFadeTex: CanvasTexture | null = null;
let radialGlowTex: CanvasTexture | null = null;

function makeGradientMap(levels: number[]): DataTexture {
  const data = new Uint8Array(levels);
  const tex = new DataTexture(data, levels.length, 1, RedFormat, UnsignedByteType);
  tex.minFilter = NearestFilter;
  tex.magFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** 3-band crisp cel-shading ramp for foliage, rocks, and roadside structures */
export function getToonGradient3(): DataTexture {
  if (!threeBandMap) {
    threeBandMap = makeGradientMap([95, 178, 255]);
  }
  return threeBandMap;
}

/** 4-band automotive anime cel-shading ramp with controlled shadow & crisp highlight */
export function getToonGradient4(): DataTexture {
  if (!fourBandMap) {
    fourBandMap = makeGradientMap([82, 148, 212, 255]);
  }
  return fourBandMap;
}

/** Subtle ink-charcoal inverted-hull outline material */
export function getOutlineMaterial(): MeshBasicMaterial {
  if (!outlineMat) {
    outlineMat = new MeshBasicMaterial({
      color: '#0D1017',
      side: BackSide,
    });
  }
  return outlineMat;
}

/** Soft vertical fade texture for volumetric headlight beams (no hard cone edges) */
export function getHeadlightBeamTexture(): CanvasTexture {
  if (beamFadeTex) return beamFadeTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255, 244, 214, 0.36)');
  grad.addColorStop(0.35, 'rgba(255, 244, 214, 0.14)');
  grad.addColorStop(0.75, 'rgba(255, 244, 214, 0.04)');
  grad.addColorStop(1, 'rgba(255, 244, 214, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);

  beamFadeTex = new CanvasTexture(canvas);
  beamFadeTex.colorSpace = SRGBColorSpace;
  return beamFadeTex;
}

/** Soft circular radial glow texture for warm streetlamp asphalt pools */
export function getRadialGlowTexture(): CanvasTexture {
  if (radialGlowTex) return radialGlowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(245, 193, 108, 0.34)');
  grad.addColorStop(0.45, 'rgba(233, 170, 84, 0.14)');
  grad.addColorStop(1, 'rgba(233, 170, 84, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  radialGlowTex = new CanvasTexture(canvas);
  radialGlowTex.colorSpace = SRGBColorSpace;
  return radialGlowTex;
}
