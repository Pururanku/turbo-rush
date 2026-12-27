import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

let asphaltTex: CanvasTexture | null = null;
let startLineTex: CanvasTexture | null = null;
let windowTex: CanvasTexture | null = null;
let boostTex: CanvasTexture | null = null;

export function getAsphaltTexture(): CanvasTexture {
  if (asphaltTex) return asphaltTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Base dark asphalt
  ctx.fillStyle = '#111626';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt grain
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137 + Math.floor(i / 256) * 29) % 256;
    const shade = 14 + (i % 18);
    ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 16})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle neon lane edge lines (left & right)
  ctx.fillStyle = '#00E5FF';
  ctx.fillRect(6, 0, 6, 256);
  ctx.fillStyle = '#8B5CF6';
  ctx.fillRect(244, 0, 6, 256);

  // Dashed center line
  ctx.fillStyle = 'rgba(245, 247, 250, 0.45)';
  for (let y = 0; y < 256; y += 64) {
    ctx.fillRect(124, y + 8, 8, 34);
  }

  // Subtle tire groove shading
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(58, 0, 26, 256);
  ctx.fillRect(172, 0, 26, 256);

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
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const size = 16;
  for (let y = 0; y < 64; y += size) {
    for (let x = 0; x < 256; x += size) {
      const white = ((x / size + y / size) % 2) === 0;
      ctx.fillStyle = white ? '#F5F7FA' : '#080B14';
      ctx.fillRect(x, y, size, size);
    }
  }
  startLineTex = new CanvasTexture(canvas);
  startLineTex.colorSpace = SRGBColorSpace;
  return startLineTex;
}

export function getWindowTexture(): CanvasTexture {
  if (windowTex) return windowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#090D1A';
  ctx.fillRect(0, 0, 128, 256);

  const palette = ['#00E5FF', '#8B5CF6', '#FF6B35', '#7DD3FC', '#C4B5FD'];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let y = 8; y < 248; y += 16) {
    for (let x = 8; x < 120; x += 16) {
      if (rand() > 0.42) {
        const col = palette[Math.floor(rand() * palette.length)];
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.25 + rand() * 0.7;
        ctx.fillRect(x, y, 10, 9);
      }
    }
  }
  ctx.globalAlpha = 1;

  windowTex = new CanvasTexture(canvas);
  windowTex.wrapS = RepeatWrapping;
  windowTex.wrapT = RepeatWrapping;
  windowTex.colorSpace = SRGBColorSpace;
  return windowTex;
}

export function getBoostPadTexture(): CanvasTexture {
  if (boostTex) return boostTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#140c08';
  ctx.fillRect(0, 0, 128, 256);

  // Orange glowing chevrons pointing along +V (forward)
  ctx.strokeStyle = '#FF6B35';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let y = 48; y <= 224; y += 64) {
    ctx.beginPath();
    ctx.moveTo(20, y + 26);
    ctx.lineTo(64, y - 14);
    ctx.lineTo(108, y + 26);
    ctx.stroke();
  }

  boostTex = new CanvasTexture(canvas);
  boostTex.wrapS = RepeatWrapping;
  boostTex.wrapT = RepeatWrapping;
  boostTex.colorSpace = SRGBColorSpace;
  return boostTex;
}
