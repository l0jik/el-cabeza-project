/** Everything printed in the store, on one sheet: signs, box fronts, record sleeves, lettering, photographs. */
import type { CanvasTexture } from 'three';
import { painted, seeded } from '../../scene/kit';

export type Cell = readonly [u0: number, v0: number, u1: number, v1: number];
type G = CanvasRenderingContext2D;
type Draw = (g: G, w: number, h: number) => void;

const SIGN = "'Libre Franklin', 'Helvetica Neue', Arial, sans-serif", TYPED = "'Courier Prime', 'Courier New', monospace", SERIF = "'Bodoni Moda', 'Bodoni MT', Didot, serif", LOGO = "'Caprasimo', 'Cooper Black', serif";
export const STRIPES = ['#6b3a1e', '#b4451f', '#e07b22', '#e9b23a'] as const;
const S = 2048;

interface Type { size: number; color: string; font?: string; weight?: number; italic?: boolean; spacing?: number; max?: number; align?: CanvasTextAlign }
export function letter(g: G, words: string, x: number, y: number, t: Type): void {
  g.font = `${t.italic ? 'italic ' : ''}${t.weight ?? 800} ${t.size}px ${t.font ?? SIGN}`;
  g.fillStyle = t.color; g.textAlign = t.align ?? 'center'; g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = `${(t.spacing ?? 0) * t.size}px`;
  g.fillText(words, x, y, t.max);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
}

interface Product { name: string; note: string; ground: string; band: string; ink: string; art: string }
const p = (name: string, note: string, ground: string, band: string, ink: string, art: string): Product => ({ name, note, ground, band, ink, art });
export const GOODS = {
  games: [
    p('EL CABEZA', 'A Game of Unparalleled Intention', '#3b2618', '#d3a13b', '#efe4cb', 'cabeza'), p('FAMILY BINGO', '75 Cards · 2 to 12 Players', '#c0632c', '#efe4cb', '#3b2618', 'dots'),
    p('WORD HUNT', 'The Crossword Game', '#6b7536', '#d3a13b', '#f0eadb', 'tiles'), p('STOCK EXCHANGE', 'Buy · Sell · Trade', '#2f4f5e', '#efe4cb', '#f0eadb', 'bars'),
    p('SPACE STATION', 'Ages 8 to Adult', '#1f2a3a', '#c0632c', '#f3e3b5', 'rocket'), p('CROSSROADS', 'A Game of Travel', '#d3a13b', '#5a3e2b', '#3b2618', 'roads'),
    p('DETECTIVE', 'Solve the Mystery', '#3e3a36', '#a33f33', '#efe4cb', 'glass'), p('BASEBALL', 'All-Star Edition', '#4e7c78', '#efe4cb', '#f0eadb', 'diamond'),
    p('AUTO RACE', 'Electric Track Set', '#a33f33', '#f0eadb', '#f0eadb', 'checks'), p('CHINESE CHECKERS', 'Metal Board · Marbles', '#7d95a6', '#3b2618', '#f0eadb', 'star'),
    p('DOMINOES', 'Double Six · 28 Pieces', '#efe4cb', '#3b2618', '#3b2618', 'domino'), p('JIGSAW PUZZLE', '1000 Pieces · Mountain Lake', '#5e6130', '#efe4cb', '#f0eadb', 'lake'),
    p('MAGIC SET', '50 Tricks', '#5a2e4a', '#d3a13b', '#f3e3b5', 'wand'),
  ],
  toys: [
    p('BLOCKS', '48 Hardwood Blocks', '#d3a13b', '#a33f33', '#3b2618', 'blocks'), p('DUMP TRUCK', 'Pressed Steel', '#c0632c', '#f0eadb', '#f0eadb', 'truck'), p('TRAIN SET', 'HO Scale', '#2f4f5e', '#d3a13b', '#f0eadb', 'train'),
    p('SPINNING TOP', 'It Hums!', '#a33f33', '#e9c46a', '#f0eadb', 'top'), p('FARM SET', '32 Animals', '#6b7536', '#efe4cb', '#f0eadb', 'barn'), p('DOLL HOUSE', 'Six Rooms · Furnished', '#efe4cb', '#c0632c', '#5a3e2b', 'house'),
  ],
  home: [
    p('TOASTER', '2-Slice · Harvest Gold', '#d3a13b', '#5a3e2b', '#3b2618', 'toaster'), p('HAND MIXER', '5 Speeds · Avocado', '#6b7536', '#efe4cb', '#f0eadb', 'mixer'), p('PERCOLATOR', '10 Cup · Automatic', '#9c4a26', '#efe4cb', '#f0eadb', 'pot'),
    p('TABLE LAMP', 'With Shade', '#d8c6a5', '#7a5230', '#3b2618', 'lamp'), p('FONDUE SET', 'Eight Forks', '#c0632c', '#efe4cb', '#f0eadb', 'pot'), p('CANISTERS', 'Set of Four', '#efe4cb', '#6b7536', '#5a3e2b', 'blocks'),
  ],
  sound: [
    p('CLOCK RADIO', 'AM · FM', '#3e3a36', '#d3a13b', '#efe4cb', 'radio'), p('PHONOGRAPH', '3 Speeds · Solid State', '#7a5230', '#efe4cb', '#f0eadb', 'disc'), p('CASSETTES', 'Pack of Three', '#2f4f5e', '#e07b22', '#f0eadb', 'tape'),
    p('CAMERA', 'Takes 126 Film', '#b8ae9c', '#a33f33', '#2e2118', 'camera'), p('CALCULATOR', 'Adds · Subtracts · Remembers', '#efe4cb', '#2f4f5e', '#2e2118', 'tiles'), p('HEADPHONES', 'Stereo', '#5a2e4a', '#e9c46a', '#f0eadb', 'disc'),
  ],
} as const satisfies Record<string, readonly Product[]>;
export type Shelf = keyof typeof GOODS;

const DEPTS = {
  toys: ['TOYS', 'DOLLS · TRUCKS · BIKES', '#8e3a2e', '#f2e7d0'], games: ['GAMES · PUZZLES', 'HOBBY · CRAFT', '#b7572b', '#f1e6ce'],
  home: ['HOUSEWARES', 'SMALL APPLIANCES', '#6e7a3e', '#efe5c8'], sound: ['RECORDS · TAPES', 'TELEVISION · RADIO', '#4f6f7a', '#f0e8d2'],
} as const satisfies Record<Shelf, readonly string[]>;
/** Aisle 9 is board games, as every flyer says. */
const AISLES: Record<Shelf, { first: number; lines: readonly string[] }> = {
  toys: { first: 1, lines: ['DOLLS|DOLL CLOTHES', 'TRUCKS · CARS|TRACK SETS', 'OUTDOOR TOYS|BALLS · BATS', 'PRESCHOOL|BLOCKS', 'BIKES|WAGONS', 'MODELS|KITES', "BABY|INFANTS' WEAR"] },
  games: { first: 9, lines: ['BOARD GAMES|PUZZLES · CARDS', 'HOBBY KITS|MODELS · PAINT', 'CRAFTS|YARN · FELT', 'PARTY GOODS|GIFT WRAP', 'BOOKS|COLORING BOOKS', 'SEASONAL|', 'STATIONERY|SCHOOL SUPPLIES'] },
  home: { first: 16, lines: ['SMALL APPLIANCES|', 'COOKWARE|BAKEWARE', 'GLASSWARE|DISHES', 'TABLE LINENS|TOWELS', 'CLEANING|MOPS · PAILS', 'STORAGE|PLASTICWARE', 'LAMPS|LIGHT BULBS'] },
  sound: { first: 23, lines: ['RECORDS|LP · 45', '8-TRACK TAPES|CASSETTES', 'RADIOS|PHONOGRAPHS', 'TELEVISION|ANTENNAS', 'CAMERAS|FILM · FLASH', 'CALCULATORS|BATTERIES', 'CLOCKS|WATCHES'] },
};
export const WALL_WORDS = ['LAYAWAY', 'CATALOG DESK', 'SPORTING GOODS', 'AUTOMOTIVE', 'HARDWARE · PAINT', 'FABRICS · NOTIONS', 'APPAREL', 'SHOES'] as const;
export const SLEEVES = 10;

export interface Atlas { texture: CanvasTexture; cell(name: string): Cell; dispose(): void }

export function printAtlas(photo: { couple: HTMLImageElement; box: HTMLImageElement }, small: boolean): Atlas {
  const cells = new Map<string, Cell>(), jobs: [string, number, number, Draw][] = [];
  const add = (name: string, w: number, h: number, draw: Draw) => jobs.push([name, w, h, draw]);
  const r = seeded(31);

  add('white', 24, 24, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); });
  add('couple', 230, 512, (g, w, h) => g.drawImage(photo.couple, 0, 0, w, h));
  add('lid', 560, 280, (g, w, h) => lid(g, w, h, photo.box));
  add('mural', 700, 250, mural);
  for (const [k, [a, b, ground, ink]] of Object.entries(DEPTS)) add(`dept-${k}`, 512, 128, plaque(a, b, ground, ink));
  add('service', 512, 96, plaque('CUSTOMER SERVICE', 'LAYAWAY · CREDIT · RETURNS', '#5a3e2b', '#e9c46a'));
  for (const [k, a] of Object.entries(AISLES)) a.lines.forEach((l, i) => add(`aisle-${k}-${i}`, 176, 88, aisle(a.first + i, l.split('|'))));
  for (const [i, [top, price, note, color]] of ([['SALE', '97¢', 'Rubber balls · all sizes', '#a33f33'], ['SPECIAL', '$3.97', 'LP records · this week', '#4f6b78'], ['SAVE', '2 for $5', 'Board games · selected', '#9c4a26'], ['NEW!', '$7.97', 'El Cabeza · Aisle 9', '#3b2618']] as const).entries())
    add(`sale-${i}`, 208, 156, (g, w, h) => {
      g.fillStyle = '#f4eedc'; g.fillRect(0, 0, w, h); g.fillStyle = color; g.fillRect(0, 0, w, h * 0.3);
      letter(g, top, w / 2, h * 0.165, { size: h * 0.2, color: '#f4eedc', weight: 900, spacing: 0.08 });
      letter(g, price, w / 2, h * 0.56, { size: h * 0.36, color, weight: 900, max: w * 0.9 });
      letter(g, note, w / 2, h * 0.86, { size: h * 0.1, color: '#3b2618', weight: 600, max: w * 0.9 });
    });
  add('tent', 272, 204, (g, w, h) => {
    g.fillStyle = '#f4eedc'; g.fillRect(0, 0, w, h); g.fillStyle = '#a33f33'; g.fillRect(0, 0, w, h * 0.3);
    letter(g, 'TRY IT!', w / 2, h * 0.165, { size: h * 0.21, color: '#f6eeda', weight: 900, spacing: 0.04, italic: true });
    letter(g, 'El Cabeza', w / 2, h * 0.44, { size: h * 0.17, color: '#3b2618', font: SERIF, weight: 700 });
    letter(g, 'Demonstration Game', w / 2, h * 0.6, { size: h * 0.085, color: '#a33f33', weight: 800 });
    letter(g, 'Please leave pieces on the board.', w / 2, h * 0.74, { size: h * 0.06, color: '#3b2618', font: TYPED, weight: 400 });
    letter(g, 'Complete set $7.97 · Aisle 9', w / 2, h * 0.88, { size: h * 0.066, color: '#3b2618', font: TYPED, weight: 700 });
  });
  add('standee', 256, 116, (g, w, h) => {
    g.fillStyle = '#efe4cb'; g.fillRect(0, 0, w, h);
    letter(g, 'NOW IN STOCK', w / 2, h * 0.34, { size: h * 0.2, color: '#a33f33', spacing: 0.1, max: w * 0.84 });
    letter(g, 'Games Dept. · Aisle 9', w / 2, h * 0.7, { size: h * 0.15, color: '#3b2618', font: TYPED, weight: 700, max: w * 0.8 });
  });
  add('exit', 128, 48, (g, w, h) => { g.fillStyle = '#2a2420'; g.fillRect(0, 0, w, h); letter(g, 'EXIT', w / 2, h * 0.54, { size: h * 0.7, color: '#e8513f', spacing: 0.1 }); });
  add('hours', 176, 140, (g, w, h) => {
    g.fillStyle = '#f4eedc'; g.fillRect(0, 0, w, h);
    letter(g, 'STORE HOURS', w / 2, h * 0.16, { size: h * 0.12, color: '#3b2618', spacing: 0.08 });
    ['Mon – Fri  9:30 – 9:30', 'Saturday  9:30 – 9:30', 'Sunday  12:00 – 6:00'].forEach((l, i) => letter(g, l, w / 2, h * (0.42 + i * 0.18), { size: h * 0.09, color: '#3b2618', font: TYPED, weight: 700, max: w * 0.9 }));
  });
  add('soda', 128, 256, (g, w, h) => {
    g.fillStyle = '#a8322a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4eedc'; g.fillRect(w * 0.08, h * 0.05, w * 0.84, h * 0.3);
    letter(g, 'ICE COLD', w / 2, h * 0.13, { size: h * 0.065, color: '#a8322a', weight: 900, spacing: 0.08 });
    letter(g, 'Soft Drinks', w / 2, h * 0.25, { size: h * 0.075, color: '#3b2618', font: SERIF, weight: 700, italic: true });
    ['#6b2a22', '#d3a13b', '#6b7536', '#2f4f5e', '#c0632c', '#5a3e2b'].forEach((c, i) => { g.fillStyle = c; g.fillRect(w * 0.12, h * (0.41 + i * 0.07), w * 0.5, h * 0.05); g.fillStyle = '#d8d2c4'; g.fillRect(w * 0.7, h * (0.41 + i * 0.07), w * 0.16, h * 0.05); });
    letter(g, '25¢', w / 2, h * 0.92, { size: h * 0.08, color: '#f4eedc' });
  });
  for (let n = 1; n <= 8; n++) add(`lane-${n}`, 56, 56, (g, w, h) => { const open = n === 3; g.fillStyle = open ? '#fbf6e6' : '#6e675c'; g.fillRect(0, 0, w, h); letter(g, String(n), w / 2, h * 0.55, { size: h * 0.74, color: open ? '#a33f33' : '#3a352e' }); });
  for (const words of WALL_WORDS) add(words, 480, 56, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); letter(g, words, w / 2, h * 0.55, { size: h * 0.82, color: '#8f6640', spacing: 0.08, max: w }); });
  add('restrooms', 220, 40, (g, w, h) => { g.fillStyle = '#5a3e2b'; g.fillRect(0, 0, w, h); letter(g, 'REST ROOMS  →', w / 2, h * 0.55, { size: h * 0.56, color: '#efe4cb', weight: 700, spacing: 0.06, max: w * 0.9 }); });
  add('night', 250, 230, (g, w, h) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#141a28'); f.addColorStop(0.6, '#1b2230'); f.addColorStop(1, '#141414');
    g.fillStyle = f; g.fillRect(0, 0, w, h);
    for (const [x, y] of [[0.2, 0.32], [0.55, 0.42], [0.84, 0.36]] as const) {
      const o = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, w * 0.16);
      o.addColorStop(0, '#ffe3b4'); o.addColorStop(0.08, 'rgba(255,205,130,.8)'); o.addColorStop(1, 'rgba(255,160,70,0)');
      g.fillStyle = o; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,170,80,.12)'; g.beginPath(); g.ellipse(x * w, h * 0.8, w * 0.16, h * 0.03, 0, 0, 7); g.fill();
    }
    g.fillStyle = '#0b0c10';
    for (const x of [0.08, 0.42, 0.7]) { g.beginPath(); g.roundRect(x * w, h * 0.76, w * 0.24, h * 0.08, 6); g.fill(); g.beginPath(); g.roundRect((x + 0.05) * w, h * 0.7, w * 0.13, h * 0.09, 8); g.fill(); }
  });
  add('peg', 96, 96, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(60,46,30,.5)'; for (let y = 6; y < h; y += 12) for (let x = 6; x < w; x += 12) g.fillRect(x, y, 3, 3); });
  add('tags', 256, 12, (g, w, h) => { g.fillStyle = '#c4baa8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { g.fillStyle = r() < 0.25 ? '#f2d26b' : '#f7f2e6'; g.fillRect(10 + i * 42 + r() * 10, 1, 22, h - 2); g.fillStyle = '#4a3a2c'; g.fillRect(14 + i * 42, 5, 9, 2); } });
  add('kraft', 96, 80, (g, w, h) => { g.fillStyle = '#b08a5a'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(214,186,136,.7)'; g.fillRect(0, h * 0.44, w, h * 0.12); g.fillStyle = 'rgba(70,45,25,.75)'; g.fillRect(w * 0.12, h * 0.66, w * 0.4, h * 0.06); g.fillRect(w * 0.12, h * 0.77, w * 0.28, h * 0.05); g.strokeStyle = 'rgba(80,54,28,.4)'; g.strokeRect(1, 1, w - 2, h - 2); });
  for (const [shelf, list] of Object.entries(GOODS)) list.forEach((b, i) => { add(`${shelf}-${i}`, 192, 128, (g, w, h) => front(g, w, h, b, r)); add(`${shelf}-${i}-end`, 192, 30, (g, w, h) => end(g, w, h, b)); });
  for (let i = 0; i < SLEEVES; i++) add(`sleeve-${i}`, 100, 100, (g, w, h) => sleeve(g, w, h, i));

  jobs.sort((a, b) => b[2] - a[2] || b[1] - a[1]);
  const texture = painted(small ? S / 2 : S, small ? S / 2 : S, (g) => {
    if (small) g.scale(0.5, 0.5);
    let x = 4, y = 4, row = 0;
    for (const [name, w, h, draw] of jobs) {
      if (x + w + 8 > S) { x = 4; y += row + 8; row = 0; }
      row = Math.max(row, h);
      g.save();
      g.translate(x, y);
      // A rim of its own colours, so nothing bleeds in at a distance.
      for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3], [0, 0]] as const) {
        g.save(); g.translate(dx, dy); g.beginPath(); g.rect(-(dx < 0 ? 1 : 0), 0, w + 1, h); g.clip();
        if (dx || dy) { if (w * h < 140_000) draw(g, w, h); } else draw(g, w, h);
        g.restore();
      }
      g.restore();
      cells.set(name, [(x + 0.5) / S, 1 - (y + h - 0.5) / S, (x + w - 0.5) / S, 1 - (y + 0.5) / S]);
      x += w + 8;
    }
    if (y + row > S) throw new Error('The store has more to print than the sheet holds');
  }, { anisotropy: 12 });
  return { texture, cell(name) { const c = cells.get(name); if (!c) throw new Error(`Nothing printed as "${name}"`); return c; }, dispose: () => texture.dispose() };
}

const plaque = (a: string, b: string, ground: string, ink: string): Draw => (g, w, h) => {
  g.fillStyle = ground; g.fillRect(0, 0, w, h);
  g.strokeStyle = ink; g.globalAlpha = 0.55; g.lineWidth = h * 0.02; g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h * 0.86); g.globalAlpha = 1;
  letter(g, a, w / 2, h * 0.42, { size: h * 0.42, color: ink, weight: 800, spacing: 0.05, max: w * 0.88 });
  letter(g, b, w / 2, h * 0.77, { size: h * 0.17, color: ink, weight: 600, spacing: 0.14, max: w * 0.86 });
};

const aisle = (n: number, lines: string[]): Draw => (g, w, h) => {
  g.fillStyle = '#efe8d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#4f6b78'; g.fillRect(0, 0, w, h * 0.4);
  letter(g, `AISLE ${n}`, w / 2, h * 0.215, { size: h * 0.3, color: '#f4eedc', weight: 800, spacing: 0.06 });
  const said = lines.filter(Boolean);
  said.forEach((l, i) => letter(g, l, w / 2, h * (said.length > 1 ? 0.57 + i * 0.25 : 0.7), { size: h * 0.17, color: '#3b2618', weight: 700, max: w * 0.92 }));
};

function lid(g: G, w: number, h: number, photo: HTMLImageElement): void {
  g.fillStyle = '#3b2618'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(211,161,59,.8)'; g.lineWidth = 2; g.strokeRect(9, 9, w - 18, h - 18);
  const s = h * 0.84;
  g.drawImage(photo, 0, photo.height * 0.2, photo.width, photo.width, h * 0.08, h * 0.08, s, s);
  g.lineWidth = 4; g.strokeStyle = '#d3a13b'; g.strokeRect(h * 0.08, h * 0.08, s, s);
  const x = h * 1.02;
  letter(g, '2 PLAYERS · AGES 10 TO ADULT', x, h * 0.15, { size: h * 0.045, color: '#d3a13b', weight: 700, spacing: 0.1, align: 'left' });
  letter(g, 'EL', x, h * 0.33, { size: h * 0.22, color: '#efe4cb', font: SERIF, weight: 700, spacing: 0.04, align: 'left' });
  letter(g, 'CABEZA', x, h * 0.54, { size: h * 0.22, color: '#efe4cb', font: SERIF, weight: 700, spacing: 0.02, align: 'left', max: w - x - 20 });
  g.fillStyle = '#d3a13b'; g.fillRect(x, h * 0.67, w * 0.3, 3);
  letter(g, 'A Game of Unparalleled Intention', x, h * 0.76, { size: h * 0.062, color: '#efe4cb', font: SERIF, weight: 500, italic: true, align: 'left', max: w - x - 20 });
  g.save(); g.translate(w - 52, 34); g.rotate(0.05); g.fillStyle = '#f6f0e0'; g.fillRect(-34, -14, 68, 28); letter(g, '$7.97', 0, 1, { size: 19, color: '#a33f33', font: TYPED, weight: 700 }); g.restore();
}

/** Four stripes rise from one door, arch over, and come down at the other. */
function mural(g: G, w: number, h: number): void {
  g.fillStyle = '#efe4cb'; g.fillRect(0, 0, w, h);
  STRIPES.forEach((c, i) => {
    const o = 6 + i * 11;
    g.strokeStyle = c; g.lineWidth = 8.5; g.beginPath(); g.moveTo(o, h); g.lineTo(o, 62); g.quadraticCurveTo(o, o, 62, o); g.lineTo(w - 62, o); g.quadraticCurveTo(w - o, o, w - o, 62); g.lineTo(w - o, h); g.stroke();
  });
  letter(g, 'Thank you for shopping at', w / 2, h * 0.4, { size: h * 0.11, color: '#b4451f', italic: true });
  letter(g, 'Big Glutts!', w / 2 + 4, h * 0.69 + 4, { size: h * 0.33, color: '#e9b23a', font: LOGO, weight: 400 });
  letter(g, 'Big Glutts!', w / 2, h * 0.69, { size: h * 0.33, color: '#6b3a1e', font: LOGO, weight: 400 });
}

function end(g: G, w: number, h: number, b: Product): void {
  g.fillStyle = b.ground; g.fillRect(0, 0, w, h);
  g.fillStyle = b.band; g.fillRect(0, h * 0.86, w, h * 0.14); g.fillRect(w * 0.88, 0, w * 0.12, h);
  letter(g, b.name, w * 0.05, h * 0.47, { size: h * 0.62, color: b.ink, weight: 900, align: 'left', max: w * 0.78, ...(b.art === 'cabeza' ? { font: SERIF, weight: 700 } : {}) });
}

function sleeve(g: G, w: number, h: number, i: number): void {
  const [a, b, c] = ([['#2f4f5e', '#e9c46a', '#efe4cb'], ['#a33f33', '#efe4cb', '#3b2618'], ['#d3a13b', '#3b2618', '#a33f33'], ['#6b7536', '#efe4cb', '#d3a13b'], ['#c0632c', '#f3e3b5', '#5a2e4a'], ['#5a2e4a', '#e07b22', '#efe4cb'], ['#efe4cb', '#4e7c78', '#a33f33'], ['#7d95a6', '#efe4cb', '#2f4f5e'], ['#1f2a3a', '#c0632c', '#efe4cb'], ['#4e7c78', '#f0eadb', '#d3a13b']] as const)[i]!;
  g.fillStyle = a; g.fillRect(0, 0, w, h);
  g.fillStyle = b;
  if (i % 5 === 0) { for (let k = 5; k > 0; k--) { g.fillStyle = k % 2 ? b : a; g.beginPath(); g.arc(w / 2, h * 0.62, k * w * 0.075, 0, 7); g.fill(); } }
  else if (i % 5 === 1) for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? c : b; g.fillRect(w * (0.12 + k * 0.155), h * (0.86 - 0.11 * ((k * 2) % 5) - 0.2), w * 0.11, h * (0.11 * ((k * 2) % 5) + 0.2)); }
  else if (i % 5 === 2) { g.beginPath(); g.moveTo(0, h * 0.85); g.quadraticCurveTo(w * 0.3, h * 0.3, w * 0.55, h * 0.7); g.quadraticCurveTo(w * 0.8, h, w, h * 0.45); g.lineTo(w, h); g.lineTo(0, h); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(w * 0.72, h * 0.42, w * 0.1, 0, 7); g.fill(); }
  else if (i % 5 === 3) for (let k = 0; k < 9; k++) { g.fillStyle = k % 2 ? b : c; g.beginPath(); g.arc(w * (0.2 + 0.3 * (k % 3)), h * (0.42 + 0.22 * Math.floor(k / 3)), w * 0.08, 0, 7); g.fill(); }
  else { g.beginPath(); g.ellipse(w * 0.5, h * 0.66, w * 0.2, h * 0.27, 0, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(w * 0.5, h * 0.6, w * 0.13, 0, 7); g.fill(); }
  letter(g, ['MOONGLOW', 'EASY BRASS', 'SAMBA', 'PRAIRIE', 'VELVET', 'ORBIT', 'STRINGS', 'HARBOR', 'AFTER TEN', 'MEADOW'][i]!, w / 2, h * 0.14, { size: h * 0.135, color: i === 6 ? '#3b2618' : '#f6eeda', weight: 900, max: w * 0.9 });
}

/** The front of a box: a title over one flat printed picture. */
function front(g: G, w: number, h: number, b: Product, r: () => number): void {
  g.fillStyle = b.ground; g.fillRect(0, 0, w, h);
  const x = w / 2, y = h * 0.7, s = h, disc = (cx: number, cy: number, k: number) => { g.beginPath(); g.arc(cx, cy, k, 0, 7); g.fill(); };
  const shape = (...pts: number[]) => { g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(x + pts[i]! * s, y + pts[i + 1]! * s); g.closePath(); g.fill(); };
  const bar = (a: number, c: number, wide: number, high: number, color?: string) => { if (color) g.fillStyle = color; g.fillRect(x + a * s, y + c * s, wide * s, high * s); };
  g.fillStyle = g.strokeStyle = b.band; g.lineWidth = s * 0.035;
  switch (b.art) {
    case 'dots': for (let i = 0; i < 15; i++) disc(w * (0.2 + 0.15 * (i % 5)), h * (0.54 + 0.15 * Math.floor(i / 5)), s * 0.05); break;
    case 'tiles': for (let i = 0; i < 10; i++) g.fillRect(w * (0.16 + 0.14 * (i % 5)), h * (0.5 + 0.21 * Math.floor(i / 5)), w * 0.11, h * 0.16); break;
    case 'bars': for (let i = 0; i < 6; i++) { const v = 0.1 + 0.05 * i + 0.06 * r(); g.fillRect(w * (0.17 + 0.115 * i), h * (0.92 - v), w * 0.08, h * v); } break;
    case 'rocket': shape(0, -0.24, 0.07, -0.06, 0.07, 0.12, 0.14, 0.2, -0.14, 0.2, -0.07, 0.12, -0.07, -0.06); g.fillStyle = b.ink; for (let i = 0; i < 26; i++) g.fillRect(r() * w, h * (0.42 + 0.55 * r()), 2, 2); break;
    case 'roads': g.lineWidth = s * 0.07; g.beginPath(); g.moveTo(w * 0.08, h * 0.9); g.lineTo(w * 0.92, h * 0.52); g.moveTo(w * 0.28, h * 0.46); g.lineTo(w * 0.72, h * 0.97); g.stroke(); break;
    case 'glass': g.lineWidth = s * 0.05; g.beginPath(); g.arc(x - s * 0.05, y - s * 0.05, s * 0.14, 0, 7); g.moveTo(x + s * 0.05, y + s * 0.05); g.lineTo(x + s * 0.2, y + s * 0.2); g.stroke(); break;
    case 'diamond': shape(0, -0.24, 0.28, 0, 0, 0.24, -0.28, 0); g.fillStyle = b.ground; shape(0, -0.13, 0.15, 0, 0, 0.13, -0.15, 0); break;
    case 'checks': for (let i = 0; i < 30; i++) if ((i + Math.floor(i / 10)) % 2) g.fillRect((w / 10) * (i % 10), h * (0.7 + 0.1 * Math.floor(i / 10)), w / 10, h * 0.1); break;
    case 'star': shape(0, -0.26, 0.22, 0.12, -0.22, 0.12); shape(0, 0.25, 0.22, -0.13, -0.22, -0.13); break;
    case 'domino': for (let i = -1; i < 2; i++) { bar(i * 0.3 - 0.09, -0.2, 0.18, 0.4, b.band); g.fillStyle = b.ground; bar(i * 0.3 - 0.08, -0.008, 0.16, 0.016); for (const c of [-0.1, 0.1]) disc(x + i * 0.3 * s, y + c * s, s * 0.025); } break;
    case 'lake': shape(-0.8, 0.1, -0.35, -0.22, -0.05, 0.04, 0.25, -0.16, 0.8, 0.08, 0.8, 0.2, -0.8, 0.2); g.fillStyle = '#7d95a6'; g.fillRect(0, h * 0.84, w, h * 0.16); break;
    case 'wand': g.beginPath(); g.moveTo(x - s * 0.28, y + s * 0.2); g.lineTo(x + s * 0.08, y - s * 0.1); g.stroke(); for (let i = 0; i < 14; i++) disc(x + s * (0.12 + 0.28 * r()), y - s * (0.24 - 0.34 * r()), s * 0.014); break;
    case 'blocks': bar(-0.27, 0, 0.18, 0.18); bar(-0.07, 0, 0.18, 0.18); bar(0.13, 0, 0.18, 0.18); bar(-0.17, -0.2, 0.18, 0.18); bar(0.03, -0.2, 0.18, 0.18); break;
    case 'truck': bar(-0.3, -0.12, 0.32, 0.18); bar(0.05, -0.05, 0.18, 0.11); g.fillStyle = b.ink; for (const c of [-0.18, 0.12]) disc(x + c * s, y + 0.1 * s, s * 0.07); break;
    case 'train': bar(-0.3, -0.06, 0.4, 0.14); bar(-0.3, -0.2, 0.15, 0.16); bar(0.02, -0.17, 0.05, 0.12); g.fillStyle = b.ink; for (const c of [-0.23, -0.07, 0.07]) disc(x + c * s, y + 0.12 * s, s * 0.055); break;
    case 'top': shape(-0.24, -0.06, 0.24, -0.06, 0.03, 0.22, -0.03, 0.22); bar(-0.02, -0.2, 0.04, 0.15); g.fillStyle = b.ink; bar(-0.2, -0.03, 0.4, 0.035); break;
    case 'barn': shape(-0.24, 0.2, -0.24, -0.06, -0.12, -0.2, 0.12, -0.2, 0.24, -0.06, 0.24, 0.2); bar(-0.07, 0.02, 0.14, 0.18, b.ground); break;
    case 'house': shape(-0.28, 0.2, -0.28, -0.05, 0, -0.24, 0.28, -0.05, 0.28, 0.2); g.fillStyle = b.ground; for (const c of [-0.2, -0.05, 0.1]) { bar(c, -0.02, 0.09, 0.08); bar(c, 0.1, 0.09, 0.08); } break;
    case 'toaster': bar(-0.22, -0.1, 0.44, 0.26); bar(-0.15, -0.2, 0.12, 0.1, b.ink); bar(0.03, -0.2, 0.12, 0.1); break;
    case 'mixer': bar(-0.24, -0.16, 0.42, 0.15); bar(-0.17, -0.01, 0.03, 0.22); bar(-0.05, -0.01, 0.03, 0.22); bar(0.1, -0.24, 0.05, 0.1); break;
    case 'pot': shape(-0.13, -0.18, 0.13, -0.18, 0.18, 0.2, -0.18, 0.2); bar(0.16, -0.08, 0.12, 0.04); bar(0.24, -0.08, 0.04, 0.18); bar(-0.03, -0.24, 0.06, 0.06); break;
    case 'lamp': shape(-0.1, -0.22, 0.1, -0.22, 0.2, 0.02, -0.2, 0.02); bar(-0.03, 0.02, 0.06, 0.13); bar(-0.1, 0.15, 0.2, 0.05); break;
    case 'radio': bar(-0.32, -0.12, 0.64, 0.3); bar(-0.28, -0.07, 0.3, 0.2, b.ground); g.fillStyle = b.ink; disc(x + 0.18 * s, y + 0.03 * s, s * 0.08); break;
    case 'disc': g.fillStyle = '#1c1712'; disc(x, y - s * 0.01, s * 0.23); g.fillStyle = b.band; disc(x, y - s * 0.01, s * 0.08); break;
    case 'tape': bar(-0.28, -0.16, 0.56, 0.34); g.fillStyle = b.ground; for (const c of [-0.12, 0.12]) disc(x + c * s, y, s * 0.065); break;
    case 'camera': bar(-0.27, -0.12, 0.54, 0.3); bar(-0.08, -0.19, 0.16, 0.08); g.fillStyle = b.ink; disc(x, y + 0.03 * s, s * 0.11); g.fillStyle = b.ground; disc(x, y + 0.03 * s, s * 0.05); break;
    case 'cabeza': g.fillStyle = '#6b4329'; g.fillRect(w * 0.2, h * 0.56, w * 0.6, h * 0.36); g.fillStyle = '#d8bc8a'; for (let i = 0; i < 32; i++) if ((i + Math.floor(i / 8)) % 2) g.fillRect(w * (0.2 + 0.075 * (i % 8)), h * (0.56 + 0.09 * Math.floor(i / 8)), w * 0.075, h * 0.09); break;
  }
  letter(g, b.name, w / 2, h * 0.19, { size: h * 0.17, color: b.ink, weight: 900, max: w * 0.88, ...(b.art === 'cabeza' ? { font: SERIF, weight: 700 } : {}) });
  letter(g, b.note, w / 2, h * 0.34, { size: h * 0.075, color: b.ink, weight: 600, max: w * 0.86 });
  const worn = g.createLinearGradient(0, 0, w, h);
  worn.addColorStop(0, 'rgba(255,248,230,.14)'); worn.addColorStop(1, 'rgba(255,248,230,0)');
  g.fillStyle = worn; g.fillRect(0, 0, w, h);
}
