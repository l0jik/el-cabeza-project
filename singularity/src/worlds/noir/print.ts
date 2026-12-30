/** Everything lettered, on one sheet: coordinates painted on the kerb, the hotel's sign, the papers. */
import type { CanvasTexture } from 'three';
import { painted } from '../../scene/kit';

const W = 1024, H = 512, CELL = 64;
type Box = readonly [number, number, number, number];
/** A place on the sheet in pixels, as texture coordinates [left, bottom, right, top]. */
const uv = (x: number, y: number, w: number, h: number): Box => [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H];

const SHEETS = ['EXTRA', 'MURDER', 'STRIKE', 'FOG', 'RAID', 'FINAL'];
export const PRINT = {
  hotel: uv(0, 192, 64, 320),
  news: uv(72, 192, 256, 64),
  taxi: uv(336, 192, 128, 56),
  sheets: SHEETS.map((_, i) => uv(72 + i * 104, 264, 96, 120)),
};

export async function printSheet(): Promise<CanvasTexture> {
  await document.fonts.load("48px 'Bebas Neue'").catch(() => {});
  return painted(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const text = (s: string, x: number, y: number, size: number, colour: string, most = 999) => { g.font = `${size}px 'Bebas Neue', Impact, sans-serif`; g.fillStyle = colour; g.fillText(s, x, y + size * 0.05, most); };
    // Sixteen to a row: 0-25 are letters, then the numbers from 1.
    for (let i = 0; i < 48; i++) text(i < 26 ? String.fromCharCode(65 + i) : String(i - 25), ((i % 16) + 0.5) * CELL, (Math.floor(i / 16) + 0.5) * CELL, 58, '#fff', 58);
    // The tubes: white where they burn, and the glow they throw on the enamel.
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(5, 197, 54, 310);
    'HOTEL'.split('').forEach((l, i) => { const y = 226 + i * 63; g.shadowColor = '#fff'; g.shadowBlur = 10; text(l, 32, y, 58, '#fff'); g.shadowBlur = 0; });
    g.fillStyle = '#e8e8e8'; g.fillRect(72, 192, 256, 64); text('NEWS', 200, 224, 62, '#0a0a0a');
    g.fillStyle = '#f4f4f4'; g.fillRect(336, 192, 128, 56); text('TAXI', 400, 220, 52, '#0a0a0a');
    SHEETS.forEach((s, i) => {
      const x = 72 + i * 104;
      g.fillStyle = '#ddd'; g.fillRect(x, 264, 96, 120);
      g.fillStyle = '#222'; g.fillRect(x + 6, 270, 84, 5);
      text(s, x + 48, 296, 38, '#050505', 86);
      g.fillStyle = '#777'; g.fillRect(x + 8, 318, 42, 56);
      for (let l = 0; l < 8; l++) { g.fillStyle = '#999'; g.fillRect(x + 56, 320 + l * 7, 32, 3); }
    });
  });
}
