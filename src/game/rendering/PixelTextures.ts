import { CanvasTexture, NearestFilter, RepeatWrapping, SRGBColorSpace } from 'three';
import { mulberry32 } from '../core/math';

export interface PixelCanvas {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
}

export function createPixelCanvas(w: number, h: number): PixelCanvas {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx, w, h };
}

export function toPixelTexture(pc: PixelCanvas, repeat = false): CanvasTexture {
  const tex = new CanvasTexture(pc.canvas);
  tex.magFilter = NearestFilter;
  tex.minFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = SRGBColorSpace;
  if (repeat) {
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
  }
  return tex;
}

export function rect(pc: PixelCanvas, x: number, y: number, w: number, h: number, color: string) {
  pc.ctx.fillStyle = color;
  pc.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function px(pc: PixelCanvas, x: number, y: number, color: string) {
  pc.ctx.fillStyle = color;
  pc.ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** Pixel disc drawn with integer steps (no anti-aliasing). */
export function disc(pc: PixelCanvas, cx: number, cy: number, r: number, color: string) {
  pc.ctx.fillStyle = color;
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y <= r * r + r * 0.6) pc.ctx.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1);
    }
  }
}

/** Adds subtle per-pixel brightness noise for a hand-pixelled feel. */
export function grime(pc: PixelCanvas, amount: number, seed = 7, x0 = 0, y0 = 0, w = pc.w, h = pc.h) {
  const rand = mulberry32(seed);
  const img = pc.ctx.getImageData(x0, y0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * amount;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  pc.ctx.putImageData(img, x0, y0);
}

// 3x5 pixel font (original glyph set, digits and a few letters)
const GLYPHS: Record<string, string> = {
  '0': '111101101101111',
  '1': '010110010010111',
  '2': '111001111100111',
  '3': '111001111001111',
  '4': '101101111001001',
  '5': '111100111001111',
  '6': '111100111101111',
  '7': '111001010010010',
  '8': '111101111101111',
  '9': '111101111001111',
  S: '111100111001111',
  K: '101110100110101',
  F: '111100110100100',
  R: '110101110101101',
  G: '111100101101111',
  E: '111100110100111',
};

export function pixelText(pc: PixelCanvas, text: string, x: number, y: number, color: string, scale = 1) {
  let cx = x;
  for (const ch of text) {
    const g = GLYPHS[ch];
    if (g) {
      for (let i = 0; i < 15; i++) {
        if (g[i] === '1') rect(pc, cx + (i % 3) * scale, y + Math.floor(i / 3) * scale, scale, scale, color);
      }
    }
    cx += 4 * scale;
  }
}

/** Runway: asphalt, threshold "piano keys", centre dashes, designators. Texture maps length along +v. */
export function makeRunwayTexture(): CanvasTexture {
  const pc = createPixelCanvas(32, 512);
  rect(pc, 0, 0, 32, 512, '#3d4047');
  grime(pc, 18, 11);
  // edge lines
  rect(pc, 1, 0, 1, 512, '#d9d4c3');
  rect(pc, 30, 0, 1, 512, '#d9d4c3');
  // thresholds
  for (const y0 of [6, 488]) {
    for (let i = 0; i < 6; i++) rect(pc, 4 + i * 4, y0, 2, 18, '#ece7d6');
  }
  pixelText(pc, '09', 10, 30, '#ece7d6', 2);
  pixelText(pc, '27', 10, 470, '#ece7d6', 2);
  // centreline dashes
  for (let y = 52; y < 460; y += 16) rect(pc, 15, y, 2, 8, '#ece7d6');
  // tyre marks
  const rand = mulberry32(3);
  for (let i = 0; i < 40; i++) {
    const y = 40 + rand() * 60 + (rand() > 0.5 ? 350 : 0);
    rect(pc, 10 + rand() * 12, y, 1, 4 + rand() * 10, 'rgba(20,20,24,0.55)');
  }
  return toPixelTexture(pc);
}

export function makeStripeTexture(a: string, b: string, bands = 6): CanvasTexture {
  const pc = createPixelCanvas(8, bands * 4);
  for (let i = 0; i < bands; i++) rect(pc, 0, i * 4, 8, 4, i % 2 === 0 ? a : b);
  grime(pc, 10, 5);
  return toPixelTexture(pc);
}

export function makeHangarTexture(): CanvasTexture {
  const pc = createPixelCanvas(32, 16);
  rect(pc, 0, 0, 32, 16, '#7f8a83');
  for (let x = 0; x < 32; x += 2) rect(pc, x, 0, 1, 16, '#6f7972');
  rect(pc, 4, 5, 24, 11, '#3a3f44');
  for (let x = 4; x < 28; x += 3) rect(pc, x, 5, 1, 11, '#2c3034');
  for (let i = 0; i < 6; i++) rect(pc, 4 + i * 4, 3, 2, 1, i % 2 ? '#e8b923' : '#222');
  grime(pc, 14, 9);
  return toPixelTexture(pc);
}

export function makeWindowTexture(wall: string, glass: string, lit: string): CanvasTexture {
  const pc = createPixelCanvas(16, 16);
  rect(pc, 0, 0, 16, 16, wall);
  const rand = mulberry32(21);
  for (let y = 2; y < 16; y += 5) {
    for (let x = 2; x < 16; x += 5) rect(pc, x, y, 2, 3, rand() > 0.7 ? lit : glass);
  }
  grime(pc, 12, 4);
  return toPixelTexture(pc, true);
}
