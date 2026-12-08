import { WORLD } from '../core/GameConfig';
import type { Terrain } from '../world/Terrain';
import { RUNWAY } from '../world/IslandDefs';

/**
 * The chart covers the archipelago plus Ochre Mesa to the north:
 * x from MAP_X0 over MAP_W metres, z from MAP_Z0 over MAP_H metres.
 */
export const MAP_X0 = -WORLD.terrainSize / 2;
export const MAP_W = WORLD.terrainSize;
export const MAP_Z0 = -8500;
export const MAP_H = WORLD.terrainSize / 2 - MAP_Z0;
/** Chart size in pixels, and pixels per metre. */
export const MAP_PX = 384;
export const MAP_PX_H = Math.round((MAP_PX * MAP_H) / MAP_W);
export const MAP_SCALE = MAP_PX / MAP_W;

/**
 * Renders a pixel-art chart of the archipelago from terrain heights, used as the
 * radar background and the logbook map. North (-Z) is up.
 */
export function buildMapCanvas(terrain: Terrain): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_PX;
  canvas.height = MAP_PX_H;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(MAP_PX, MAP_PX_H);
  const m = 1 / MAP_SCALE;
  for (let py = 0; py < MAP_PX_H; py++) {
    for (let px = 0; px < MAP_PX; px++) {
      const x = MAP_X0 + (px + 0.5) * m;
      const z = MAP_Z0 + (py + 0.5) * m;
      const h = terrain.heightAt(x, z);
      let c: [number, number, number];
      if (h < -60) c = [14, 52, 86];
      else if (h < -18) c = [22, 74, 112];
      else if (h < 0.5) c = [40, 118, 150];
      else if (h < 6) c = [226, 206, 150];
      else if (terrain.canyon.contains(x, z)) c = h < 20 ? [96, 150, 70] : h < 150 ? [176, 96, 60] : [206, 150, 102];
      else if (h < 60) c = [96, 160, 72];
      else if (h < 180) c = [70, 128, 58];
      else if (h < 380) c = [128, 112, 92];
      else c = [176, 160, 140];
      // contour every 100 m on land
      if (h > 8 && Math.floor(h / 100) !== Math.floor(terrain.heightAt(x + m, z) / 100)) c = [c[0] * 0.7, c[1] * 0.7, c[2] * 0.7];
      const o = (py * MAP_PX + px) * 4;
      img.data[o] = c[0];
      img.data[o + 1] = c[1];
      img.data[o + 2] = c[2];
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // runway strip
  ctx.fillStyle = '#3a3d42';
  const s = MAP_SCALE;
  ctx.fillRect((RUNWAY.x - RUNWAY.length / 2 - MAP_X0) * s, (RUNWAY.z - 12 - MAP_Z0) * s, RUNWAY.length * s, Math.max(2, 24 * s));
  return canvas;
}
