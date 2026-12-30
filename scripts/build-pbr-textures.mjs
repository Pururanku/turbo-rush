/**
 * Offline PBR Texture & Botanical Foliage Atlas Generator for Turbo Rush: Midnight Pass.
 * Generates tileable 1024x1024 / 512x512 multi-channel PBR maps (Albedo, Tangent-Space Normal,
 * Roughness, Wet-Puddle Roughness, AO) and alpha-tested Japanese mountain vegetation atlases
 * using deterministic procedural synthesis + Sobel height-to-normal baking.
 *
 * All generated outputs are 100% original project assets (MIT License).
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../apps/client/public/assets/textures');
fs.mkdirSync(OUT_DIR, { recursive: true });

// ─────────────────────────── Fast PNG Encoder ───────────────────────────
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function writePng(filename, width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    const srcStart = y * stride;
    raw[rowStart] = 1; // Sub filter for much tighter PNG compression
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? rgba[srcStart + x - 4] : 0;
      raw[rowStart + 1 + x] = (rgba[srcStart + x] - left) & 0xff;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 7 });
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, png);
  return { filename, bytes: png.length, width, height };
}

function downsampleRgba(rgba, w, h) {
  const nw = w >> 1;
  const nh = h >> 1;
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const i00 = ((y * 2) * w + (x * 2)) * 4;
      const i10 = ((y * 2) * w + (x * 2 + 1)) * 4;
      const i01 = ((y * 2 + 1) * w + (x * 2)) * 4;
      const i11 = ((y * 2 + 1) * w + (x * 2 + 1)) * 4;
      const o = (y * nw + x) * 4;
      for (let c = 0; c < 4; c++) {
        out[o + c] = (rgba[i00 + c] + rgba[i10 + c] + rgba[i01 + c] + rgba[i11 + c]) >> 2;
      }
    }
  }
  return out;
}

// ─────────────────────────── Seamless Noise Math ───────────────────────────
function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileValueNoise(u, v, periodX, periodY, seed) {
  const x = ((u % 1) + 1) % 1 * periodX;
  const y = ((v % 1) + 1) % 1 * periodY;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const x0 = ix % periodX;
  const x1 = (ix + 1) % periodX;
  const y0 = iy % periodY;
  const y1 = (iy + 1) % periodY;
  const n00 = hash2(x0, y0, seed);
  const n10 = hash2(x1, y0, seed);
  const n01 = hash2(x0, y1, seed);
  const n11 = hash2(x1, y1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function tileFbm(u, v, basePeriodX, basePeriodY, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePeriodX;
  let py = basePeriodY;
  for (let o = 0; o < octaves; o++) {
    sum += tileValueNoise(u, v, px, py, seed + o * 131) * amp;
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / norm;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Bake tangent-space normal map from tileable heightfield (0..1) via Sobel filter */
function heightToNormalRgba(height, w, h, strength) {
  const out = new Uint8Array(w * h * 4);
  const at = (x, y) => height[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = at(x - 1, y - 1);
      const t = at(x, y - 1);
      const tr = at(x + 1, y - 1);
      const l = at(x - 1, y);
      const r = at(x + 1, y);
      const bl = at(x - 1, y + 1);
      const b = at(x, y + 1);
      const br = at(x + 1, y + 1);
      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      const idx = (y * w + x) * 4;
      out[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function scalarToGrayRgba(arr, w, h) {
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = Math.round(clamp(arr[i], 0, 1) * 255);
    out[i * 4] = v;
    out[i * 4 + 1] = v;
    out[i * 4 + 2] = v;
    out[i * 4 + 3] = 255;
  }
  return out;
}

const manifest = [];

// ═══════════════════════════════════════════════════════════════════════
// 1. WEATHERED MOUNTAIN TOUGE ASPHALT PBR SET (1024 x 1024)
//    Includes: fine mineral aggregate, tar crack seams, worn tire tracks,
//    faded gravel shoulders, reflective white edge stripes & double amber centerline,
//    dry roughness, wet-puddle roughness, AO, and crisp tangent normal map.
// ═══════════════════════════════════════════════════════════════════════
{
  const W = 1024;
  const H = 1024;
  const albedo = new Uint8Array(W * H * 4);
  const height = new Float32Array(W * H);
  const roughDry = new Float32Array(W * H);
  const roughWet = new Float32Array(W * H);
  const ao = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const i = y * W + x;

      // Multi-scale asphalt aggregate + macro weathering
      const macro = tileFbm(u, v, 4, 4, 4, 11);
      const med = tileFbm(u, v, 18, 18, 3, 29);
      const grain = tileValueNoise(u, v, 192, 192, 53);
      const micro = hash2(x, y, 71);
      const speckle = grain * 0.65 + micro * 0.35;

      // Subtle hairline tar repair cracks (sparse & natural, not heavy marble loops)
      const crackField = Math.abs(tileFbm(u, v, 8, 12, 4, 103) - 0.5);
      const crackRegion = smoothstep(0.58, 0.78, tileFbm(u, v, 3, 4, 3, 149));
      const crackMask = (1 - smoothstep(0.0025, 0.009, crackField)) * crackRegion;

      // Subtle tire wear ruts in both left & right driving lanes
      const rutLeft = Math.exp(-Math.pow((u - 0.27) / 0.085, 2));
      const rutRight = Math.exp(-Math.pow((u - 0.73) / 0.085, 2));
      const rut = Math.max(rutLeft, rutRight);

      // Gravel / dirt shoulder near u < 0.055 and u > 0.945
      const edgeDist = Math.min(u, 1 - u);
      const shoulderMask = 1 - smoothstep(0.028, 0.068, edgeDist + (med - 0.5) * 0.015);

      // Base weathered mountain asphalt tone (warm charcoal with mineral flecks)
      let baseLum = 44 + macro * 18 + med * 10 + (speckle - 0.5) * 24;
      // Tire tracks slightly darker/smoother from rubber polish
      baseLum = lerp(baseLum, baseLum * 0.84, rut * 0.65);
      let r = baseLum * 1.01;
      let g = baseLum * 1.02;
      let b = baseLum * 1.07;

      // Subtle weathered dark bitumen tar repair seams
      r = lerp(r, 24, crackMask * 0.52);
      g = lerp(g, 25, crackMask * 0.52);
      b = lerp(b, 28, crackMask * 0.52);

      // Gravel/soil roadside verge blending smoothly into terrain
      const gravelTone = 58 + med * 30 + (speckle - 0.5) * 32;
      r = lerp(r, gravelTone * 1.08, shoulderMask);
      g = lerp(g, gravelTone * 1.02, shoulderMask);
      b = lerp(b, gravelTone * 0.91, shoulderMask);

      // Crisp weathered Japanese mountain road markings
      // Solid white outer lane lines at u = 0.078 and u = 0.922
      const whiteEdge =
        Math.max(
          1 - smoothstep(0.008, 0.014, Math.abs(u - 0.078)),
          1 - smoothstep(0.008, 0.014, Math.abs(u - 0.922)),
        ) * (0.76 + speckle * 0.24 - crackMask * 0.4);
      const whiteMask = clamp(whiteEdge, 0, 1);
      r = lerp(r, 232, whiteMask * 0.92);
      g = lerp(g, 228, whiteMask * 0.92);
      b = lerp(b, 218, whiteMask * 0.92);

      // Dashed amber-gold Japanese touge centerline at u = 0.5
      const dashPhase = (v * 3) % 1;
      const dashOn = smoothstep(0.04, 0.08, dashPhase) * (1 - smoothstep(0.56, 0.6, dashPhase));
      const centerLine =
        (1 - smoothstep(0.009, 0.015, Math.abs(u - 0.5))) *
        dashOn *
        (0.8 + speckle * 0.2 - crackMask * 0.35);
      const yellowMask = clamp(centerLine, 0, 1);
      r = lerp(r, 232, yellowMask * 0.94);
      g = lerp(g, 174, yellowMask * 0.94);
      b = lerp(b, 68, yellowMask * 0.94);

      albedo[i * 4] = clamp(Math.round(r), 0, 255);
      albedo[i * 4 + 1] = clamp(Math.round(g), 0, 255);
      albedo[i * 4 + 2] = clamp(Math.round(b), 0, 255);
      albedo[i * 4 + 3] = 255;

      // Heightfield: aggregate bumps, recessed cracks, slightly raised gravel shoulder
      let hVal = 0.5 + (med - 0.5) * 0.24 + (speckle - 0.5) * 0.36;
      hVal -= crackMask * 0.38;
      hVal += shoulderMask * (speckle - 0.3) * 0.25;
      height[i] = clamp(hVal, 0, 1);

      // Dry roughness: matte mineral asphalt (~0.84), slightly smoother worn ruts (~0.70), glossy tar (~0.38)
      let rd = 0.85 - rut * 0.14 + (speckle - 0.5) * 0.12;
      rd = lerp(rd, 0.42, crackMask * 0.8);
      rd = lerp(rd, 0.64, Math.max(whiteMask, yellowMask) * 0.65);
      rd = lerp(rd, 0.94, shoulderMask);
      roughDry[i] = clamp(rd, 0.15, 0.98);

      // Wet-weather puddle roughness map: distinct standing water puddles (roughness ~0.07!)
      // concentrated in low spots & tire tracks, surrounded by damp satin asphalt (~0.34)
      const puddleNoise = tileFbm(u, v, 5, 6, 4, 211);
      const puddleMask = smoothstep(0.46, 0.66, puddleNoise + rut * 0.18 - shoulderMask * 0.35);
      let rw = lerp(0.38, 0.06, puddleMask);
      rw = lerp(rw, 0.72, shoulderMask);
      roughWet[i] = clamp(rw, 0.05, 0.9);

      // Ambient occlusion: darker in cracks and coarse shoulder crevices
      ao[i] = clamp(0.95 - crackMask * 0.45 - (1 - speckle) * 0.14 - shoulderMask * 0.12, 0.3, 1);
    }
  }

  manifest.push(writePng('asphalt_albedo.png', W, H, albedo));
  manifest.push(writePng('asphalt_normal.png', W >> 1, H >> 1, downsampleRgba(heightToNormalRgba(height, W, H, 2.2), W, H)));
  manifest.push(writePng('asphalt_roughness.png', W >> 1, H >> 1, downsampleRgba(scalarToGrayRgba(roughDry, W, H), W, H)));
  manifest.push(writePng('asphalt_wet_roughness.png', W >> 1, H >> 1, downsampleRgba(scalarToGrayRgba(roughWet, W, H), W, H)));
  manifest.push(writePng('asphalt_ao.png', W >> 1, H >> 1, downsampleRgba(scalarToGrayRgba(ao, W, H), W, H)));
}

// ═══════════════════════════════════════════════════════════════════════
// 2. STRATIFIED MOUNTAIN CLIFF + CONCRETE RETAINING WALL PBR SET (1024 x 1024)
//    Bottom u (0..0.32): weathered Japanese concrete retaining blocks + weep holes
//    Upper u (0.32..1.0): layered volcanic basalt rock cliff blended with moss & forest soil
// ═══════════════════════════════════════════════════════════════════════
{
  const W = 1024;
  const H = 1024;
  const albedo = new Uint8Array(W * H * 4);
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const i = y * W + x;

      const rockMacro = tileFbm(u, v, 6, 8, 5, 307);
      const ridgeA = 1 - Math.abs(tileFbm(u, v, 10, 12, 4, 313) * 2 - 1);
      const ridgeB = 1 - Math.abs(tileFbm(u, v, 18, 22, 3, 317) * 2 - 1);
      const strata = clamp(ridgeA * 0.62 + ridgeB * 0.38, 0, 1);
      const detail = tileFbm(u, v, 24, 24, 4, 331);
      const grain = hash2(x, y, 353);

      // Retaining wall occupies u in [0, 0.30] with organic transition into rock slope
      const wallEdge = 0.29 + (rockMacro - 0.5) * 0.03;
      const wallMask = 1 - smoothstep(wallEdge - 0.025, wallEdge + 0.025, u);

      // Concrete masonry blocks (running bond)
      const row = Math.floor(u * 26);
      const colCoord = v * 14 + (row % 2) * 0.5;
      const rowFrac = (u * 26) % 1;
      const colFrac = colCoord % 1;
      const mortar =
        (rowFrac < 0.07 || rowFrac > 0.93 || colFrac < 0.04 || colFrac > 0.96) ? 1 : 0;
      const blockVar = hash2(row, Math.floor(colCoord), 379) * 18 - 9;
      // Water stain streaks dripping downward from upper wall edge
      const streak = smoothstep(0.55, 0.85, tileFbm(u * 0.3, v * 3.0, 2, 16, 3, 401));

      const concBase = 104 + blockVar + (detail - 0.5) * 26 + (grain - 0.5) * 12 - streak * 24;
      let cR = concBase * 0.98;
      let cG = concBase * 0.99;
      let cB = concBase * 0.95;
      if (mortar) {
        cR *= 0.58;
        cG *= 0.58;
        cB *= 0.56;
      }

      // Natural stratified Japanese mountain rock + moss + dark forest soil near crest
      const mossMask = smoothstep(0.46, 0.72, tileFbm(u, v, 8, 10, 4, 419) + (u - 0.55) * 0.45);
      const soilMask = smoothstep(0.66, 0.94, u + (rockMacro - 0.5) * 0.25);

      const rockVal = 54 + strata * 34 + detail * 28 + (grain - 0.5) * 16;
      let rR = rockVal * 0.96;
      let rG = rockVal * 0.98;
      let rB = rockVal * 1.03;

      // Damp forest moss patches
      rR = lerp(rR, 38 + detail * 22, mossMask * 0.78);
      rG = lerp(rG, 62 + detail * 30, mossMask * 0.78);
      rB = lerp(rB, 42 + detail * 16, mossMask * 0.78);

      // Rich forest loam & grass near upper hillside
      rR = lerp(rR, 44 + detail * 20, soilMask * 0.72);
      rG = lerp(rG, 56 + detail * 24, soilMask * 0.72);
      rB = lerp(rB, 36 + detail * 14, soilMask * 0.72);

      albedo[i * 4] = clamp(Math.round(lerp(rR, cR, wallMask)), 0, 255);
      albedo[i * 4 + 1] = clamp(Math.round(lerp(rG, cG, wallMask)), 0, 255);
      albedo[i * 4 + 2] = clamp(Math.round(lerp(rB, cB, wallMask)), 0, 255);
      albedo[i * 4 + 3] = 255;

      const concH = 0.62 - mortar * 0.34 + (detail - 0.5) * 0.14;
      const rockH = clamp(0.32 + strata * 0.34 + detail * 0.28 + rockMacro * 0.2, 0, 1);
      height[i] = lerp(rockH, concH, wallMask);

      rough[i] = clamp(lerp(0.88 - mossMask * 0.12, 0.82 - streak * 0.18, wallMask), 0.45, 0.97);
    }
  }

  manifest.push(writePng('cliff_rock_albedo.png', W, H, albedo));
  manifest.push(writePng('cliff_rock_normal.png', W >> 1, H >> 1, downsampleRgba(heightToNormalRgba(height, W, H, 3.8), W, H)));
  manifest.push(writePng('cliff_rock_roughness.png', W >> 1, H >> 1, downsampleRgba(scalarToGrayRgba(rough, W, H), W, H)));
}

// ═══════════════════════════════════════════════════════════════════════
// 3. FOREST TERRAIN GROUND BLEND PBR SET (1024 x 1024)
//    Blends pine-needle loam, moss, forest grass, and scattered pebbles.
// ═══════════════════════════════════════════════════════════════════════
{
  const W = 1024;
  const H = 1024;
  const albedo = new Uint8Array(W * H * 4);
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const i = y * W + x;
      const macro = tileFbm(u, v, 5, 5, 4, 503);
      const patch = tileFbm(u, v, 12, 12, 4, 521);
      const micro = tileFbm(u, v, 48, 48, 3, 541);
      const grit = hash2(x, y, 563);

      // Soil vs moss vs woodland grass blend
      const grassMask = smoothstep(0.38, 0.68, macro);
      const pebbleMask = smoothstep(0.66, 0.78, patch * 0.7 + micro * 0.3);

      // Rich pine-needle earth
      let r = 46 + micro * 24 + (grit - 0.5) * 14;
      let g = 42 + micro * 22 + (grit - 0.5) * 12;
      let b = 32 + micro * 16 + (grit - 0.5) * 10;

      // Deep mossy Japanese mountain grass
      r = lerp(r, 34 + micro * 26, grassMask);
      g = lerp(g, 60 + micro * 34, grassMask);
      b = lerp(b, 38 + micro * 18, grassMask);

      // Exposed gravel / rock chips
      const st = 76 + micro * 36;
      r = lerp(r, st, pebbleMask * 0.65);
      g = lerp(g, st * 0.99, pebbleMask * 0.65);
      b = lerp(b, st * 0.96, pebbleMask * 0.65);

      albedo[i * 4] = clamp(Math.round(r), 0, 255);
      albedo[i * 4 + 1] = clamp(Math.round(g), 0, 255);
      albedo[i * 4 + 2] = clamp(Math.round(b), 0, 255);
      albedo[i * 4 + 3] = 255;

      height[i] = clamp(0.45 + patch * 0.25 + micro * 0.22 + pebbleMask * 0.18, 0, 1);
      rough[i] = clamp(0.92 - pebbleMask * 0.14 + (grit - 0.5) * 0.06, 0.68, 0.98);
    }
  }
  manifest.push(writePng('terrain_forest_albedo.png', W >> 1, H >> 1, downsampleRgba(albedo, W, H)));
  manifest.push(writePng('terrain_forest_normal.png', W >> 1, H >> 1, downsampleRgba(heightToNormalRgba(height, W, H, 2.8), W, H)));
  manifest.push(writePng('terrain_forest_roughness.png', W >> 1, H >> 1, downsampleRgba(scalarToGrayRgba(rough, W, H), W, H)));
}

// ═══════════════════════════════════════════════════════════════════════
// 4. GALVANIZED STEEL W-BEAM GUARDRAIL PBR SET (512 x 512)
// ═══════════════════════════════════════════════════════════════════════
{
  const W = 512;
  const H = 512;
  const albedo = new Uint8Array(W * H * 4);
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    // W-beam corrugation profile across v
    const wWave = Math.sin(v * Math.PI * 4) * 0.5 + 0.5;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const i = y * W + x;
      const spangle = tileFbm(u, v, 32, 12, 3, 601);
      const grime = tileFbm(u, v, 6, 4, 4, 617);
      const rustMask = smoothstep(0.68, 0.86, grime + Math.abs(v - 0.5) * 0.25);

      // Lap joint seam & bolts every 0.5 u
      const seam = 1 - smoothstep(0.004, 0.012, Math.abs(((u + 0.02) % 0.5) - 0.02));
      const base = 186 + (spangle - 0.5) * 28 - grime * 28 - seam * 38;
      let r = base;
      let g = base * 1.01;
      let b = base * 1.03;
      // Subtle weathered oxidation near lower lip & joints
      r = lerp(r, 122, rustMask * 0.55);
      g = lerp(g, 82, rustMask * 0.55);
      b = lerp(b, 58, rustMask * 0.55);

      albedo[i * 4] = clamp(Math.round(r), 0, 255);
      albedo[i * 4 + 1] = clamp(Math.round(g), 0, 255);
      albedo[i * 4 + 2] = clamp(Math.round(b), 0, 255);
      albedo[i * 4 + 3] = 255;

      height[i] = clamp(0.3 + wWave * 0.5 - seam * 0.25 + (spangle - 0.5) * 0.08, 0, 1);
      rough[i] = clamp(0.36 + grime * 0.24 + rustMask * 0.34, 0.25, 0.92);
    }
  }
  manifest.push(writePng('guardrail_albedo.png', W, H, albedo));
  manifest.push(writePng('guardrail_normal.png', W, H, heightToNormalRgba(height, W, H, 3.0)));
  manifest.push(writePng('guardrail_roughness.png', W, H, scalarToGrayRgba(rough, W, H)));
}

// ═══════════════════════════════════════════════════════════════════════
// 5. SEMI-SLICK SPORT TIRE TREAD PBR SET (512 x 512)
// ═══════════════════════════════════════════════════════════════════════
{
  const W = 512;
  const H = 512;
  const albedo = new Uint8Array(W * H * 4);
  const height = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H; // circumference
    for (let x = 0; x < W; x++) {
      const u = x / W; // across tire width (0..1)
      const i = y * W + x;
      const centerDist = Math.abs(u - 0.5) * 2; // 0 center, 1 sidewall
      const rubberGrain = hash2(x, y, 701) * 8;

      // 3 circumferential rain channels + directional V-shaped sport sipes
      const mainGroove =
        Math.abs(u - 0.5) < 0.025 ||
        Math.abs(u - 0.33) < 0.02 ||
        Math.abs(u - 0.67) < 0.02;
      const chevronPhase = ((v * 18 + Math.abs(u - 0.5) * 3.2) % 1 + 1) % 1;
      const sipe = centerDist > 0.14 && centerDist < 0.86 && chevronPhase < 0.14;
      const isGroove = mainGroove || sipe;

      const base = isGroove ? 16 : 30 + rubberGrain;
      albedo[i * 4] = Math.round(base);
      albedo[i * 4 + 1] = Math.round(base + 1);
      albedo[i * 4 + 2] = Math.round(base + 3);
      albedo[i * 4 + 3] = 255;

      height[i] = isGroove ? 0.12 : 0.86 + (rubberGrain / 8) * 0.08;
    }
  }
  manifest.push(writePng('tire_tread_albedo.png', W, H, albedo));
  manifest.push(writePng('tire_tread_normal.png', W, H, heightToNormalRgba(height, W, H, 3.6)));
}

// ═══════════════════════════════════════════════════════════════════════
// 6. 2x2 TWILL CARBON FIBER PBR SET (512 x 512)
// ═══════════════════════════════════════════════════════════════════════
{
  const W = 512;
  const H = 512;
  const albedo = new Uint8Array(W * H * 4);
  const height = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const cellX = Math.floor(x / 8);
      const cellY = Math.floor(y / 8);
      const lx = (x % 8) / 8;
      const ly = (y % 8) / 8;
      const over = ((cellX + cellY) % 4) < 2;
      const sheen = over ? Math.sin(lx * Math.PI) : Math.sin(ly * Math.PI);
      const base = over ? 26 + sheen * 28 : 18 + sheen * 18;
      albedo[i * 4] = Math.round(base);
      albedo[i * 4 + 1] = Math.round(base + 2);
      albedo[i * 4 + 2] = Math.round(base + 5);
      albedo[i * 4 + 3] = 255;
      height[i] = over ? 0.55 + sheen * 0.35 : 0.25 + sheen * 0.25;
    }
  }
  manifest.push(writePng('carbon_albedo.png', W, H, albedo));
  manifest.push(writePng('carbon_normal.png', W, H, heightToNormalRgba(height, W, H, 2.2)));
}

// ═══════════════════════════════════════════════════════════════════════
// 7. JAPANESE TUNER WORKSHOP CONCRETE BAY FLOOR PBR SET (1024 x 1024)
// ═══════════════════════════════════════════════════════════════════════
{
  const W = 1024;
  const H = 1024;
  const albedo = new Uint8Array(W * H * 4);
  const height = new Float32Array(W * H);
  const rough = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const i = y * W + x;
      const cloud = tileFbm(u, v, 6, 6, 4, 809);
      const fine = tileFbm(u, v, 32, 32, 3, 823);
      const grit = hash2(x, y, 839);

      // Concrete slab expansion joints (4x4 slabs)
      const jx = Math.min((u * 4) % 1, 1 - ((u * 4) % 1));
      const jy = Math.min((v * 4) % 1, 1 - ((v * 4) % 1));
      const joint = 1 - smoothstep(0.004, 0.011, Math.min(jx, jy));

      // Painted safety amber-yellow work bay border
      const inOuter = u > 0.09 && u < 0.91 && v > 0.09 && v < 0.91;
      const inInner = u > 0.115 && u < 0.885 && v > 0.115 && v < 0.885;
      const bayLine = inOuter && !inInner ? 1 - (1 - fine) * 0.25 : 0;

      // Subtle tire rubber track & oil patina under center lift area
      const oilDist = Math.hypot((u - 0.5) * 1.1, (v - 0.48) * 1.4);
      const oilPatina = (1 - smoothstep(0.08, 0.26, oilDist)) * (0.4 + cloud * 0.5);

      let base = 68 + cloud * 22 + (fine - 0.5) * 16 + (grit - 0.5) * 8;
      base -= joint * 30;
      base -= oilPatina * 22;
      let r = base * 0.98;
      let g = base * 1.0;
      let b = base * 1.04;

      r = lerp(r, 224, bayLine * 0.88);
      g = lerp(g, 166, bayLine * 0.88);
      b = lerp(b, 66, bayLine * 0.88);

      albedo[i * 4] = clamp(Math.round(r), 0, 255);
      albedo[i * 4 + 1] = clamp(Math.round(g), 0, 255);
      albedo[i * 4 + 2] = clamp(Math.round(b), 0, 255);
      albedo[i * 4 + 3] = 255;

      height[i] = clamp(0.58 - joint * 0.42 + (fine - 0.5) * 0.14, 0, 1);
      // Sealed epoxy garage floor: semi-glossy reflection (~0.28..0.46), glossier over oil patina
      rough[i] = clamp(0.36 + (cloud - 0.5) * 0.18 + joint * 0.4 - oilPatina * 0.16, 0.16, 0.9);
    }
  }
  manifest.push(writePng('workshop_floor_albedo.png', W, H, albedo));
  manifest.push(writePng('workshop_floor_normal.png', W >> 1, H >> 1, downsampleRgba(heightToNormalRgba(height, W, H, 2.0), W, H)));
  manifest.push(writePng('workshop_floor_roughness.png', W >> 1, H >> 1, downsampleRgba(scalarToGrayRgba(rough, W, H), W, H)));
}

// ═══════════════════════════════════════════════════════════════════════
// 8. JAPANESE SUGI CEDAR BARK PBR SET (512 x 512)
// ═══════════════════════════════════════════════════════════════════════
{
  const W = 512;
  const H = 512;
  const albedo = new Uint8Array(W * H * 4);
  const height = new Float32Array(W * H);

  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const i = y * W + x;
      const ridge = tileFbm(u, v, 18, 4, 4, 907);
      const fiber = tileFbm(u, v, 40, 8, 3, 929);
      const furrow = smoothstep(0.32, 0.65, ridge);
      const r = 48 + furrow * 34 + (fiber - 0.5) * 16;
      const g = 34 + furrow * 25 + (fiber - 0.5) * 12;
      const b = 26 + furrow * 18 + (fiber - 0.5) * 10;
      albedo[i * 4] = clamp(Math.round(r), 0, 255);
      albedo[i * 4 + 1] = clamp(Math.round(g), 0, 255);
      albedo[i * 4 + 2] = clamp(Math.round(b), 0, 255);
      albedo[i * 4 + 3] = 255;
      height[i] = clamp(furrow * 0.72 + fiber * 0.28, 0, 1);
    }
  }
  manifest.push(writePng('bark_albedo.png', W, H, albedo));
  manifest.push(writePng('bark_normal.png', W, H, heightToNormalRgba(height, W, H, 3.6)));
}

// ═══════════════════════════════════════════════════════════════════════
// 9. BOTANICAL ALPHA-CUTOUT JAPANESE FOLIAGE ATLASES (512 x 512 RGBA)
//    Draws genuine multi-branch, multi-needle/leaf silhouettes with color
//    depth so instanced foliage cards look like lush trees instead of cones!
// ═══════════════════════════════════════════════════════════════════════
function createRgbaCanvas(w, h) {
  return { w, h, data: new Uint8Array(w * h * 4) };
}

function blendPixel(buf, x, y, r, g, b, a) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= buf.w || iy < 0 || iy >= buf.h || a <= 0) return;
  const idx = (iy * buf.w + ix) * 4;
  const srcA = clamp(a, 0, 1);
  const dstA = buf.data[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0.001) return;
  buf.data[idx] = Math.round((r * srcA + buf.data[idx] * dstA * (1 - srcA)) / outA);
  buf.data[idx + 1] = Math.round((g * srcA + buf.data[idx + 1] * dstA * (1 - srcA)) / outA);
  buf.data[idx + 2] = Math.round((b * srcA + buf.data[idx + 2] * dstA * (1 - srcA)) / outA);
  buf.data[idx + 3] = Math.round(clamp(outA, 0, 1) * 255);
}

function drawTaperedStroke(buf, x0, y0, x1, y1, r0, r1, col0, col1) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(2, Math.ceil(dist * 1.4));
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const cx = lerp(x0, x1, t);
    const cy = lerp(y0, y1, t);
    const rad = lerp(r0, r1, t);
    const cr = lerp(col0[0], col1[0], t);
    const cg = lerp(col0[1], col1[1], t);
    const cb = lerp(col0[2], col1[2], t);
    const ir = Math.ceil(rad + 1);
    for (let dy = -ir; dy <= ir; dy++) {
      for (let dx = -ir; dx <= ir; dx++) {
        const d = Math.hypot(dx, dy);
        if (d <= rad + 0.8) {
          const alpha = clamp(1 - (d - rad + 0.3) / 1.1, 0, 1);
          blendPixel(buf, cx + dx, cy + dy, cr, cg, cb, alpha);
        }
      }
    }
  }
}

function drawLeaf(buf, cx, cy, angle, len, wid, colDark, colLight) {
  // Exact bounding-box rasterizer in leaf-local coordinates (zero pinhole gaps!)
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pad = Math.ceil(Math.max(len, wid) + 4);
  const minX = Math.max(0, Math.floor(cx - pad));
  const maxX = Math.min(buf.w - 1, Math.ceil(cx + pad));
  const minY = Math.max(0, Math.floor(cy - pad));
  const maxY = Math.min(buf.h - 1, Math.ceil(cy + pad));
  for (let py = minY; py <= maxY; py++) {
    const dy = py - cy;
    for (let px = minX; px <= maxX; px++) {
      const dx = px - cx;
      const along = dx * cos + dy * sin;
      if (along < -0.5 || along > len + 0.5) continue;
      const t = clamp(along / Math.max(1, len), 0, 1);
      const profile = Math.sin(t * Math.PI) * wid;
      const perp = Math.abs(-dx * sin + dy * cos);
      if (perp <= profile + 0.7) {
        const a = clamp(1 - (perp - profile) / 0.85, 0, 1);
        const vein = 0.86 + 0.22 * (1 - perp / Math.max(1, profile));
        const r = lerp(colDark[0], colLight[0], t) * vein;
        const g = lerp(colDark[1], colLight[1], t) * vein;
        const b = lerp(colDark[2], colLight[2], t) * vein;
        blendPixel(buf, px, py, r, g, b, a);
      }
    }
  }
}

function makeRng(seedInit) {
  let s = seedInit >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967295;
  };
}

// 9a. Japanese Sugi Cedar Bough (feathery cascading evergreen needles)
{
  const buf = createRgbaCanvas(512, 512);
  const rng = makeRng(1001);
  // Central dark woody branch rising upward
  drawTaperedStroke(buf, 256, 495, 256, 44, 11, 2.5, [54, 38, 28], [64, 48, 34]);
  // Layered feathery lateral boughs
  for (let b = 0; b < 34; b++) {
    const t = b / 34;
    const side = b % 2 === 0 ? 1 : -1;
    const by = lerp(465, 62, t);
    const span = lerp(195, 42, Math.pow(t, 0.85)) * (0.82 + rng() * 0.32);
    const ex = 256 + side * span;
    const ey = by - lerp(20, 52, t) + (rng() - 0.5) * 18;
    drawTaperedStroke(buf, 256, by, ex, ey, 4.5 * (1 - t * 0.6), 1.4, [48, 36, 26], [42, 68, 44]);
    const needlePairs = Math.floor(14 + (1 - t) * 14);
    for (let n = 0; n < needlePairs; n++) {
      const nt = (n + 0.3) / needlePairs;
      const nx = lerp(256, ex, nt);
      const ny = lerp(by, ey, nt);
      const baseAng = Math.atan2(ey - by, ex - 256);
      for (const ns of [-1, 1]) {
        const ang = baseAng + ns * (0.55 + rng() * 0.45);
        const len = lerp(32, 16, nt) * (0.75 + rng() * 0.5);
        const vShade = 0.78 + rng() * 0.42;
        drawLeaf(
          buf,
          nx,
          ny,
          ang,
          len,
          4.2,
          [24 * vShade, 52 * vShade, 36 * vShade],
          [48 * vShade, 92 * vShade, 58 * vShade],
        );
      }
    }
  }
  manifest.push(writePng('foliage_cedar.png', 512, 512, buf.data));
}

// 9b. Japanese Black Pine (Akamatsu / Kuromatsu tufted needle sunbursts)
{
  const buf = createRgbaCanvas(512, 512);
  const rng = makeRng(2002);
  drawTaperedStroke(buf, 256, 488, 256, 130, 12, 3, [62, 44, 32], [72, 54, 38]);
  for (let cl = 0; cl < 28; cl++) {
    const a = (cl / 28) * Math.PI * 2 + rng() * 0.3;
    const rad = 45 + rng() * 145;
    const cx = 256 + Math.cos(a) * rad * 1.1;
    const cy = 245 + Math.sin(a) * rad * 0.85;
    drawTaperedStroke(buf, 256, 300, cx, cy, 4, 1.5, [58, 42, 30], [50, 44, 30]);
    for (let k = 0; k < 22; k++) {
      const na = (k / 22) * Math.PI * 2 + rng() * 0.25;
      const nLen = 24 + rng() * 26;
      const s = 0.75 + rng() * 0.48;
      drawLeaf(
        buf,
        cx,
        cy,
        na,
        nLen,
        3.2,
        [28 * s, 58 * s, 38 * s],
        [62 * s, 108 * s, 64 * s],
      );
    }
  }
  manifest.push(writePng('foliage_pine.png', 512, 512, buf.data));
}

// 9c. Japanese Autumn Maple (dense lush Momiji canopy with woody branches)
{
  const buf = createRgbaCanvas(512, 512);
  const rng = makeRng(3003);
  drawTaperedStroke(buf, 256, 495, 256, 120, 11, 2.5, [56, 38, 30], [66, 44, 34]);
  for (let b = 0; b < 8; b++) {
    const side = b % 2 === 0 ? 1 : -1;
    const sy = 380 - b * 32;
    drawTaperedStroke(buf, 256, sy, 256 + side * (95 + rng() * 75), sy - 55 - rng() * 35, 5.5, 1.5, [54, 36, 28], [62, 42, 32]);
  }
  const palettes = [
    [[132, 26, 24], [198, 52, 32]],
    [[158, 44, 24], [226, 98, 36]],
    [[112, 22, 22], [174, 42, 30]],
    [[168, 66, 24], [234, 134, 42]],
  ];
  for (let l = 0; l < 175; l++) {
    const a = rng() * Math.PI * 2;
    const rDist = Math.sqrt(rng()) * 195;
    const cx = 256 + Math.cos(a) * rDist * 1.05;
    const cy = 225 + Math.sin(a) * rDist * 0.88;
    const pal = palettes[Math.floor(rng() * palettes.length)];
    const baseRot = rng() * Math.PI * 2;
    const leafScale = 0.65 + rng() * 0.55;
    for (let lobe = -2; lobe <= 2; lobe++) {
      const ang = baseRot + lobe * 0.54;
      const len = (lobe === 0 ? 40 : Math.abs(lobe) === 1 ? 34 : 24) * leafScale;
      drawLeaf(buf, cx, cy, ang, len, 6.8 * leafScale, pal[0], pal[1]);
    }
  }
  manifest.push(writePng('foliage_maple.png', 512, 512, buf.data));
}

// 9d. Japanese Mountain Bamboo Leaf Sprays (delicate pointed lance leaves)
{
  const buf = createRgbaCanvas(512, 512);
  const rng = makeRng(4004);
  for (let stalk = -1; stalk <= 1; stalk++) {
    const bx = 256 + stalk * 62;
    drawTaperedStroke(buf, bx, 505, bx + stalk * 20, 38, 7, 2.5, [62, 92, 46], [86, 122, 58]);
    for (let node = 0; node < 7; node++) {
      const ny = lerp(440, 75, node / 7);
      const nx = lerp(bx, bx + stalk * 20, node / 7);
      for (let leaf = 0; leaf < 7; leaf++) {
        const side = leaf % 2 === 0 ? 1 : -1;
        const ang = (side > 0 ? 0.25 : Math.PI - 0.25) + (rng() - 0.5) * 0.9;
        const len = 46 + rng() * 44;
        const s = 0.8 + rng() * 0.35;
        drawLeaf(
          buf,
          nx,
          ny,
          ang,
          len,
          5.8,
          [42 * s, 84 * s, 38 * s],
          [88 * s, 138 * s, 62 * s],
        );
      }
    }
  }
  manifest.push(writePng('foliage_bamboo.png', 512, 512, buf.data));
}

// 9e. Woodland Ferns & Roadside Mountain Grass Tufts
{
  const buf = createRgbaCanvas(512, 512);
  const rng = makeRng(5005);
  for (let f = 0; f < 18; f++) {
    const baseX = 110 + (f / 17) * 292;
    const tilt = ((f / 17) - 0.5) * 1.15 + (rng() - 0.5) * 0.2;
    const tipX = baseX + Math.sin(tilt) * (240 + rng() * 140);
    const tipY = 498 - Math.cos(tilt * 0.65) * (280 + rng() * 140);
    const s = 0.78 + rng() * 0.42;
    drawTaperedStroke(
      buf,
      baseX,
      504,
      tipX,
      tipY,
      5.5,
      1.2,
      [36 * s, 68 * s, 34 * s],
      [76 * s, 118 * s, 54 * s],
    );
    // Fern leaflets along every second stem
    if (f % 2 === 0) {
      const stemAng = Math.atan2(tipY - 504, tipX - baseX);
      for (let k = 2; k < 14; k++) {
        const t = k / 14;
        const px = lerp(baseX, tipX, t);
        const py = lerp(504, tipY, t);
        const fl = lerp(34, 12, t);
        drawLeaf(buf, px, py, stemAng + 1.05, fl, 4.5, [34 * s, 68 * s, 36 * s], [68 * s, 112 * s, 52 * s]);
        drawLeaf(buf, px, py, stemAng - 1.05, fl, 4.5, [34 * s, 68 * s, 36 * s], [68 * s, 112 * s, 52 * s]);
      }
    }
  }
  manifest.push(writePng('foliage_fern.png', 512, 512, buf.data));
}

// ═══════════════════════════════════════════════════════════════════════
// 10. VFX & LIGHTING MAPS:
//     - Soft billowing radial tire smoke / water spray puff (256x256 RGBA)
//     - Asymmetric automotive low-beam road illumination pool (512x512 RGBA)
//     - Soft vehicle underbody ambient occlusion contact shadow (256x256 RGBA)
// ═══════════════════════════════════════════════════════════════════════
{
  // 10a. Soft billowing cloud puff
  const S = 256;
  const rgba = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const d = Math.hypot(u - 0.5, v - 0.5) * 2;
      const puff = tileFbm(u, v, 4, 4, 4, 6001);
      const alpha = clamp((1 - smoothstep(0.18, 0.96, d + (puff - 0.5) * 0.34)) * 0.95, 0, 1);
      const shade = Math.round(215 + puff * 40);
      const idx = (y * S + x) * 4;
      rgba[idx] = shade;
      rgba[idx + 1] = shade;
      rgba[idx + 2] = Math.min(255, shade + 4);
      rgba[idx + 3] = Math.round(alpha * 255);
    }
  }
  manifest.push(writePng('smoke_puff.png', S, S, rgba));
}

{
  // 10b. Realistic dual-projector automotive low-beam road light projection
  const W = 512;
  const H = 512;
  const rgba = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    const v = y / H; // 0 = near bumper, 1 = far ahead
    for (let x = 0; x < W; x++) {
      const u = x / W; // 0.5 = center of car
      // Dual overlapping soft headlamp fan beams that widen naturally with distance
      const spread = 0.09 + v * 0.34;
      const leftDist = Math.abs(u - (0.5 - 0.055 - v * 0.08)) / spread;
      const rightDist = Math.abs(u - (0.5 + 0.055 + v * 0.08)) / spread;
      const beamL = Math.exp(-leftDist * leftDist * 2.1);
      const beamR = Math.exp(-rightDist * rightDist * 2.1);
      const combined = Math.min(1, beamL + beamR);
      // Smooth longitudinal intensity curve: soft start at bumper, bright sweet spot, gentle far falloff
      const nearFade = smoothstep(0.01, 0.14, v);
      const farFade = Math.pow(clamp(1 - v, 0, 1), 1.45);
      const hotCore = Math.exp(-Math.pow((u - 0.5) / (0.14 + v * 0.18), 2)) * 0.35;
      const lum = clamp((combined * 0.85 + hotCore) * nearFade * farFade, 0, 1);

      const idx = (y * W + x) * 4;
      rgba[idx] = 255;
      rgba[idx + 1] = 248;
      rgba[idx + 2] = 235;
      rgba[idx + 3] = Math.round(lum * 255);
    }
  }
  manifest.push(writePng('headlight_projection.png', W, H, rgba));
}

{
  // 10c. Soft vehicle underbody contact shadow (eliminates any "floating car" look)
  const S = 256;
  const rgba = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    const ny = (y / (S - 1)) * 2 - 1;
    for (let x = 0; x < S; x++) {
      const nx = (x / (S - 1)) * 2 - 1;
      // Rounded-rectangle SDF for realistic car chassis footprint shadow
      const rx = Math.max(0, Math.abs(nx) - 0.42);
      const ry = Math.max(0, Math.abs(ny) - 0.56);
      const dist = Math.hypot(rx, ry);
      const core = 1 - smoothstep(0.05, 0.42, dist);
      const penumbra = (1 - smoothstep(0.0, 0.56, dist)) * 0.45;
      const a = clamp(Math.max(core * 0.86, penumbra), 0, 0.88);
      const idx = (y * S + x) * 4;
      rgba[idx] = 6;
      rgba[idx + 1] = 8;
      rgba[idx + 2] = 12;
      rgba[idx + 3] = Math.round(a * 255);
    }
  }
  manifest.push(writePng('car_contact_shadow.png', S, S, rgba));
}

console.log(`Generated ${manifest.length} PBR texture assets in ${OUT_DIR}:`);
let totalBytes = 0;
for (const m of manifest) {
  totalBytes += m.bytes;
  console.log(`  - ${m.filename.padEnd(30)} ${m.width}x${m.height}  ${(m.bytes / 1024).toFixed(1)} KB`);
}
console.log(`Total texture pack size: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
