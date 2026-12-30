/** New Typography. A page after Tschichold: parchment, black, one red, and the board a figure set into it. */
import '@fontsource/archivo/500.css';
import '@fontsource/archivo/700.css';
import '@fontsource/archivo/900.css';
import { CanvasTexture, Mesh, MeshBasicMaterial, RepeatWrapping } from 'three';
import { PIECE_NAMES } from '../../core/pieces';
import { noiseField, painted, pixels, seeded } from '../../scene/kit';
import { MARGIN, Q } from '../../scene/layout';
import { shared } from '../../scene/looks';
import type { World } from '../../scene/world';
import { build, type Direction } from './build';
import { flatInk, glsl, matte, paper, pen } from './ink';
import { Page, width, type Glyphs } from './type';

const RED = '#d0021b', INK = '#141210', PAPER = '#f3ecdd', BODY = "700 'Archivo'", SMALL = "500 'Archivo'", UNIT = Q.toFixed(4);

const direction: Direction = {
  fonts: [BODY, SMALL],
  // Warm in the shade and cool in the light, adding up to plain white on a level face.
  lighting: { ambient: ['#fffae8', 0.53], key: ['#e5ebff', 0.582], fill: [0xffffff, 0.3], softness: 2.4 },
  stock(size, bin) {
    const fibre = bin.add(fibres());
    const tooth = (k: string) => `diffuseColor.rgb *= 1. + ${k} * (texture2D(tooth, p * .16).g - .5);`;
    return {
      page: paper('#f1eadb', '#d8cdb8', { size, fade: true, tooth: fibre, ink: tooth('.1') }),
      top: paper(PAPER, '#d5c9b2', {
        size, tooth: fibre,
        ink: `${tooth('.11')}
          vec2 b = size * ${UNIT} * .5; float on = block(p, -b, b, px);
          diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(INK)}, both(rule(n.x, .022, px.x), rule(n.y, .022, px.y)) * on * .82);
          diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(INK)}, frame(p, b, .05, px));
          diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(RED)}, rule(abs(p.y) - (b.y - ${UNIT}), .06, px.y) * span(p.x, -b.x, b.x, px.x));`,
      }),
      side: new MeshBasicMaterial({ color: INK }),
    };
  },
  compose(ground, board, r) {
    const X = r.w / 2, Z = r.d / 2, name = r.name.toUpperCase(), size = `${r.cols} × ${r.rows}`;
    r.across.forEach((t, i) => board.text(BODY, t, 0.24, { x: -X + MARGIN + (i + 0.5) * Q, z: Z - 0.13, color: INK, align: 'centre' }));
    r.down.forEach((t, i) => board.text(BODY, t, 0.24, { x: -X + 0.21, z: -Z + MARGIN + (i + 0.5) * Q + 0.085, color: INK, align: 'centre' }));
    if (r.tall) {
      // The name across the whole measure, over a bar as long.
      const cap = r.w / width('archivo', name, 1, -0.02), z = -Z - 2.3;
      ground.bar(-X, z, r.w, 0.4, RED);
      ground.type('archivo', name, cap, { x: -X, z: z - 0.35, color: INK, tracking: -0.02 });
      ground.text(BODY, 'A GAME OF UNPARALLELED INTENTION', 0.4, { x: -X, z: z - 0.95 - cap, color: INK });
      ground.text(SMALL, 'TWO PLAYERS, ONE BOARD, NO CHANCE', 0.4, { x: -X, z: z - 1.5 - cap, color: INK });
      ground.bar(-X + 0.7, Z + 0.5, 1.6 * Q, 0.1, RED);
      ground.text(BODY, 'DIE NEUE TYPOGRAPHIE', 0.36, { x: -X + 0.7, z: Z + 1.06, color: RED });
      ground.text(BODY, `PLATE ${size}`, 0.36, { x: X - 0.7, z: Z + 1.06, color: INK, align: 'right' });
      return;
    }
    // The name stands on its side between a red bar and a black rule, flush with the board's far edge and as large as the
    // screen has room for where it starts; three short lines lie across its head, where the page is widest.
    const long = (k: number) => width('archivo', name, 1.5 * k, -0.02);
    let k = 1.5;
    while (k > 0.3 && (long(k) > r.d - 0.4 || 0.95 + 2.44 * k > r.room(long(k) - Z))) k -= 0.02;
    const cap = 1.5 * k, x = X + 0.55, em = 0.42 * k;
    ground.bar(x, -Z, 0.36 * k, r.d, RED);
    ground.type('archivo', name, cap, { x: x + 0.6 * k + cap, z: -Z, color: INK, align: 'right', tracking: -0.02, up: true });
    ground.bar(x + 0.94 * k + cap, -Z, 0.06, long(k), INK);
    ['TWO PLAYERS', 'ONE BOARD', 'NO CHANCE'].forEach((t, i) => ground.text(BODY, t, em, { x, z: -Z - (1.1 + 1.15 * (2 - i)) * em, color: i ? INK : RED }));
    board.text(BODY, 'DIE NEUE TYPOGRAPHIE', 0.2, { x: -X + MARGIN, z: -Z + 0.28, color: RED });
    board.text(BODY, `PLATE ${size}`, 0.2, { x: X - MARGIN, z: -Z + 0.28, color: INK, align: 'right' });
  },
  standing: 'upright',
  pieces: (bin, glyphs) => ({
    edge: 0.018,
    sides: {
      dark: { material: bin.add(matte('#1a1815')), line: { color: '#b3aa98', px: 1, opacity: 0.6 }, hover: { color: RED, px: 2.4 }, chosen: { color: RED, px: 2.6 } },
      light: { material: bin.add(matte('#fbf5e8')), line: { color: '#4a443a', px: 1.1 }, hover: { color: RED, px: 2.4 }, chosen: { color: RED, px: 2.6 } },
    },
    halo: [[0.05, RED]],
    mark: (p, tile) => {
      const text = PIECE_NAMES[p.type].abbr, cap = tile * (text.length > 2 ? 0.26 : text.length > 1 ? 0.34 : 0.5), color = p.type === 'cabeza' ? RED : p.owner === 'dark' ? '#f1eadb' : INK;
      const geometry = shared(`type|${text}|${tile.toFixed(2)}|${color}`, () => letter(glyphs, text, cap, color));
      return new Mesh(geometry, flatInk());
    },
  }),
  marker: {
    // A bullet and a thin rule, as a line is marked in the margin. A crush gets the heavy bar.
    glsl: `
      float m = min(h.x, h.y), s = (.26 + .06 * hot) * m;
      float bullet = smoothstep(.008, -.008, sdBox(p, vec2(s))), thin = line(sdBox(p, h - .03), .026 + .02 * hot);
      float bar = crush * smoothstep(.008, -.008, sdBox(p - vec2(0., h.y - .13), vec2(h.x - .03, .1)));
      float field = smoothstep(.01, -.01, sdBox(p, h - .03)) * mix(.05, .16, max(hot, crush * .7)), red = max(bullet, bar);
      return vec4(mix(mix(${glsl(INK)}, ${glsl(RED)}, .7 * step(thin, .3)), ${glsl(RED)}, red), max(max(red, thin * .85), field));`,
    arrow: { dark: 0xd0021b, light: 0xd0021b },
  },
  // Two circles that don't share a centre, after the exhibition posters.
  hole: `
    float disc = span(r, -1., .44, px), in2 = length(p - vec2(.05, -.05)), ring = mix(rule(in2 - .27, .028, px), span(in2, -1., .19, px), second);
    return vec4(mix(${glsl(INK)}, ${glsl(RED)}, ring), disc);`,
  gap: () => pen(INK, 1.4),
  effects: `
    float left = 1. - smoothstep(.45, 1., t), s = smoothstep(0., .35, t);
    if (kind > .5 && kind < 1.5) { float r = mix(.45, 1.7, 1. - (1. - t) * (1. - t)); return vec4(${glsl(RED)}, line(length(p) - r, .12 * (1. - t)) * (1. - t)); }
    vec2 b = kind < .5 ? vec2(h.x, .07) : h, c = kind < .5 ? vec2(0., h.y + .08) : vec2(0.);
    return vec4(${glsl(RED)}, smoothstep(.008, -.008, sdBox(p - c, b)) * step(p.x + b.x, 2. * b.x * s) * left);`,
};

function letter(glyphs: Glyphs, text: string, cap: number, color: string) {
  const page = new Page(glyphs);
  page.type('archivo', text, cap, { x: 0, z: cap / 2, color, align: 'centre', tracking: -0.02 });
  const [g, none] = page.geometries();
  none.dispose();
  return g;
}

/** The tooth of laid paper: soft mottle and short fibres, balanced about the middle so the sheet keeps its colour. */
function fibres(): CanvasTexture {
  const n = 512, random = seeded(23), field = noiseField(n, 48, 3, random);
  const t = painted(n, n, (g) => {
    pixels(g, n, n, (_x, _y, i) => { const v = 128 + (field[i]! - 0.5) * 150; return [v, v, v]; });
    for (let i = 0; i < 420; i++) {
      const x = random() * n, y = random() * n, a = random() * 6.3, l = 6 + random() * 16, up = random() < 0.5;
      g.strokeStyle = up ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.2)';
      g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 2, y + Math.sin(a) * l * 0.5 - 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  }, { data: true });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export const typography: World = {
  id: 'typography', name: 'New Typography',
  about: 'The board set like a page of Tschichold',
  sides: { dark: 'Ink', light: 'Paper' },
  skin: {
    page: '#f1eadb', ink: '#141210', soft: '#5e5850', panel: '#f7f1e4', line: '#141210', accent: '#c00219', onAccent: '#fff6e6', dark: '#141210', light: '#8a7a5c',
    display: "'Archivo', 'Helvetica Neue', sans-serif", text: "'Archivo', 'Helvetica Neue', sans-serif",
    title: { weight: 900, tracking: '-0.03em', upper: true }, radius: 0, scheme: 'light',
  },
  swatch: ['#f1eadb', '#141210', '#d0021b'],
  light: 'viewer', tone: 'none', exposure: 1,
  voice: { substance: 'paper', manner: 'typewriter', pitch: 1, room: { seconds: 0.35, level: 0.1, tone: 0.4 }, ambience: 'none' },
  create: (ctx) => build(ctx, direction),
};
