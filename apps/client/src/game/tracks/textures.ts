import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

let asphaltTex: CanvasTexture | null = null;
let startLineTex: CanvasTexture | null = null;
let boostTex: CanvasTexture | null = null;
let wallTex: CanvasTexture | null = null;
let chevronSignTex: CanvasTexture | null = null;
let speedSignTex: CanvasTexture | null = null;

/** Weathered Japanese mountain pass asphalt with amber center line, white shoulders, cracks & skid marks */
export function getAsphaltTexture(): CanvasTexture {
  if (asphaltTex) return asphaltTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base mountain asphalt charcoal
  ctx.fillStyle = '#23272F';
  ctx.fillRect(0, 0, 512, 512);

  // Hand-painted aggregate grain & weathered pavement patches
  let seed = 404;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < 6500; i++) {
    const x = rng() * 512;
    const y = rng() * 512;
    const shade = 28 + Math.floor(rng() * 24);
    ctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 8})`;
    ctx.fillRect(x, y, 2 + rng() * 2, 2 + rng() * 2);
  }

  // Subtle dark tar repair seams / cracks
  ctx.strokeStyle = 'rgba(14, 16, 20, 0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    let cx = 60 + rng() * 390;
    let cy = rng() * 512;
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (rng() - 0.5) * 45;
      cy += 22 + rng() * 25;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // Worn rubber tire tracks in both lanes
  ctx.fillStyle = 'rgba(14, 15, 19, 0.28)';
  ctx.fillRect(102, 0, 44, 512);
  ctx.fillRect(178, 0, 40, 512);
  ctx.fillRect(294, 0, 40, 512);
  ctx.fillRect(368, 0, 44, 512);

  // Concrete gutters / drainage edges on far left & right
  ctx.fillStyle = '#3B3F47';
  ctx.fillRect(0, 0, 24, 512);
  ctx.fillRect(488, 0, 24, 512);
  ctx.fillStyle = '#181A20';
  for (let y = 16; y < 512; y += 64) {
    ctx.fillRect(4, y, 14, 22);
    ctx.fillRect(494, y, 14, 22);
  }

  // Crisp reflective white road edge lines (slightly weathered)
  ctx.fillStyle = 'rgba(244, 240, 232, 0.85)';
  ctx.fillRect(28, 0, 10, 512);
  ctx.fillRect(474, 0, 10, 512);

  // Japanese mountain pass amber-yellow center markings (solid-dashed style)
  ctx.fillStyle = 'rgba(233, 170, 84, 0.9)';
  for (let y = 14; y < 512; y += 96) {
    ctx.fillRect(250, y, 12, 62);
  }

  asphaltTex = new CanvasTexture(canvas);
  asphaltTex.wrapS = RepeatWrapping;
  asphaltTex.wrapT = RepeatWrapping;
  asphaltTex.colorSpace = SRGBColorSpace;
  asphaltTex.anisotropy = 4;
  return asphaltTex;
}

export function getStartLineTexture(): CanvasTexture {
  if (startLineTex) return startLineTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#23272F';
  ctx.fillRect(0, 0, 512, 128);

  const sq = 24;
  for (let y = 24; y < 104; y += sq) {
    for (let x = 32; x < 480; x += sq) {
      const white = ((Math.floor(x / sq) + Math.floor(y / sq)) % 2) === 0;
      ctx.fillStyle = white ? 'rgba(244, 240, 232, 0.9)' : 'rgba(21, 23, 27, 0.85)';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  ctx.fillStyle = '#D92C32';
  ctx.fillRect(32, 14, 448, 8);
  ctx.fillRect(32, 106, 448, 8);

  startLineTex = new CanvasTexture(canvas);
  startLineTex.colorSpace = SRGBColorSpace;
  return startLineTex;
}

/** Painted amber/ivory mountain turbo-boost road chevrons */
export function getBoostPadTexture(): CanvasTexture {
  if (boostTex) return boostTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 128, 256);
  ctx.fillStyle = 'rgba(21, 23, 27, 0.55)';
  ctx.fillRect(6, 0, 116, 256);

  ctx.strokeStyle = '#E9AA54';
  ctx.lineWidth = 12;
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';

  for (let y = 44; y <= 220; y += 64) {
    ctx.beginPath();
    ctx.moveTo(22, y + 24);
    ctx.lineTo(64, y - 14);
    ctx.lineTo(106, y + 24);
    ctx.stroke();
  }

  ctx.fillStyle = '#D92C32';
  ctx.fillRect(8, 0, 6, 256);
  ctx.fillRect(114, 0, 6, 256);

  boostTex = new CanvasTexture(canvas);
  boostTex.wrapS = RepeatWrapping;
  boostTex.wrapT = RepeatWrapping;
  boostTex.colorSpace = SRGBColorSpace;
  return boostTex;
}

/** Weathered concrete mountain retaining wall blocks with subtle moss */
export function getRetainingWallTexture(): CanvasTexture {
  if (wallTex) return wallTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4B5058';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal block courses & vertical joints
  ctx.strokeStyle = '#2B2F36';
  ctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    const offset = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = offset; x < 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 32);
      ctx.stroke();
    }
  }

  // Drainage weep holes
  ctx.fillStyle = '#1C1F24';
  for (let x = 40; x < 256; x += 80) {
    ctx.beginPath();
    ctx.arc(x, 190, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dark moss near bottom
  const moss = ctx.createLinearGradient(0, 170, 0, 256);
  moss.addColorStop(0, 'rgba(38, 62, 52, 0)');
  moss.addColorStop(1, 'rgba(30, 52, 42, 0.7)');
  ctx.fillStyle = moss;
  ctx.fillRect(0, 170, 256, 86);

  wallTex = new CanvasTexture(canvas);
  wallTex.wrapS = RepeatWrapping;
  wallTex.wrapT = RepeatWrapping;
  wallTex.colorSpace = SRGBColorSpace;
  return wallTex;
}

/** Yellow & black reflective Japanese corner chevron sign */
export function getCornerSignTexture(): CanvasTexture {
  if (chevronSignTex) return chevronSignTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E9AA54';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#15171B';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(34, 24);
  ctx.lineTo(86, 64);
  ctx.lineTo(34, 104);
  ctx.stroke();

  ctx.strokeStyle = '#15171B';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 120);

  chevronSignTex = new CanvasTexture(canvas);
  chevronSignTex.colorSpace = SRGBColorSpace;
  return chevronSignTex;
}

/** Japanese red-ring 40 km/h mountain speed limit sign */
export function getSpeedSignTexture(): CanvasTexture {
  if (speedSignTex) return speedSignTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F4F0E8';
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#D92C32';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(64, 64, 51, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#17243B';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('40', 64, 67);

  speedSignTex = new CanvasTexture(canvas);
  speedSignTex.colorSpace = SRGBColorSpace;
  return speedSignTex;
}
