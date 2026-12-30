/** Swiss Design. White paper, one grid, one red. Everything on the page hangs from the board's own lines. */
import '@fontsource/inter-tight/500.css';
import '@fontsource/inter-tight/600.css';
import '@fontsource/inter-tight/800.css';
import { MeshBasicMaterial } from 'three';
import { MARGIN, Q } from '../../scene/layout';
import type { World } from '../../scene/world';
import { build, type Direction } from './build';
import { glsl, matte, paper, pen } from './ink';
import { two } from './sheet';

const RED = '#e63946', INK = '#0a0a0a', BODY = "500 'Inter Tight'", BOLD = "600 'Inter Tight'";
const UNIT = Q.toFixed(4);

const direction: Direction = {
  fonts: [BODY, BOLD],
  // The four parts add up to exactly one on a level face, so white stays the white it was given.
  lighting: { ambient: [0xffffff, 0.536], key: [0xffffff, 0.485], fill: [0xffffff, 0.225], softness: 2.2 },
  stock: (size) => ({
    page: paper('#f8f9fa', '#d9dadb', {
      size, fade: true,
      // The sheet's own field grid, two squares wide, in register with the board's.
      ink: `vec2 g = abs(fract(c * .5 + .5) - .5) * 2. * ${UNIT};
        diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(INK)}, .075 * both(rule(g.x, .012, px.x), rule(g.y, .012, px.y)));`,
    }),
    top: paper('#ffffff', '#d6d6d5', {
      size,
      ink: `vec2 b = size * ${UNIT} * .5; float on = block(p, -b, b, px);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl('#f7f7f5')}, on);
        float g = both(rule(n.x, .012, px.x), rule(n.y, .012, px.y)) * on;
        diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(INK)}, g * .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(INK)}, frame(p, b, .03, px));
        float goal = rule(abs(p.y) - (b.y - ${UNIT}), .042, px.y) * span(p.x, -b.x, b.x, px.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(RED)}, goal);`,
    }),
    side: new MeshBasicMaterial({ color: '#101010' }),
  }),
  compose(ground, board, r) {
    const X = r.w / 2, Z = r.d / 2, edge = Z - MARGIN, left = -X + MARGIN;
    r.across.forEach((t, i) => board.text(BOLD, two(t), 0.2, { x: left + (i + 0.5) * Q, z: Z - 0.14, color: INK, align: 'centre' }));
    r.down.forEach((t, i) => board.text(BOLD, two(t), 0.2, { x: -X + 0.21, z: -edge + (i + 0.5) * Q + 0.07, color: INK, align: 'centre' }));
    // One registration square, where the numbers and the letters meet.
    board.bar(-X + 0.14, Z - 0.28, 0.14, 0.14, RED);
    const words = r.name.split(' '), facts = [`${r.cols} × ${r.rows} Felder, cases, squares`, '2 Spieler, joueurs, players'];
    if (r.tall) {
      const x = left, z = -Z - 6.4 * Q;
      ground.bar(x, z, 2 * Q, 2 * Q, RED);
      words.forEach((w, i) => ground.type('inter', w, 0.8 * Q, { x: x + 3 * Q, z: z + (i + 1) * Q - 0.2 * Q * (1 - i), color: INK, tracking: -0.035 }));
      ground.bar(x, z + 2.75 * Q, r.w - 2 * MARGIN, 0.02, INK);
      ['Spielbrett', 'Plateau', 'Board'].forEach((t, i) => ground.text(BODY, t, 0.34, { x, z: z + (3.2 + 0.4 * i) * Q - 0.02, color: INK }));
      facts.forEach((t, i) => ground.text(BODY, t, 0.34, { x: x + 3 * Q, z: z + (3.2 + 0.4 * i) * Q - 0.02, color: INK }));
      ground.bar(x + 0.3, Z + 0.5 * Q, 2 * Q, 0.08, RED);
      ground.text(BODY, 'Internationaler Typografischer Stil', 0.34, { x: x + 0.3, z: Z + Q, color: INK });
      return;
    }
    // A red square, the name and the facts, one square off the board and on its lines; smaller where there is less room.
    const x = X - MARGIN + Q, z = -edge, free = r.room(z + 3 * Q), m = ([2, 1.5, 1, 0.75].find((s) => free > (1.2 + 5 * s) * Q) ?? 0.5) * Q;
    ground.bar(x, z, 2 * m, 2 * m, RED);
    words.forEach((w, i) => ground.type('inter', w, 0.78 * m, { x: x - 0.05 * m, z: z + (3.4 + 1.1 * i) * m, color: INK, tracking: -0.035 }));
    ground.bar(x, z + 5 * m, 4 * m, 0.024, INK);
    ['Spielbrett, plateau, board', ...facts].forEach((t, i) => ground.text(BODY, t, 0.3 * m, { x, z: z + (5.42 + 0.4 * i) * m, color: INK }));
    ground.bar(x, z + 7 * m, 2 * m, 0.08 * m, RED);
    ['Internationaler', 'Typografischer Stil'].forEach((t, i) => ground.text(BODY, t, 0.3 * m, { x, z: z + (7.42 + 0.4 * i) * m, color: INK }));
  },
  standing: 'solid',
  pieces: (bin) => ({
    edge: 0.014,
    sides: {
      dark: { material: bin.add(matte('#1b1b1b')), line: { color: '#f2f2ef', px: 1.1 }, hover: { color: RED, px: 2.2 }, chosen: { color: RED, px: 2.6 } },
      light: { material: bin.add(matte('#ffffff')), line: { color: INK, px: 1.3 }, hover: { color: RED, px: 2.2 }, chosen: { color: RED, px: 2.6 } },
    },
    halo: [[0.05, RED]],
  }),
  marker: {
    // Crop marks, as a printer shows where the sheet ends. A crush is crossed out.
    glsl: `
      vec2 q = abs(p); float m = min(h.x, h.y), w = mix(.045, .07, crush) + .015 * hot, d = sdBox(p, h - w * .5);
      float corner = step(h.x - .42 * m, q.x) * step(h.y - .42 * m, q.y), ink = line(d, w) * corner;
      ink = max(ink, crush * max(line(p.x, .07) * step(q.y, .3 * m), line(p.y, .07) * step(q.x, .3 * m)));
      float field = smoothstep(.01, -.01, sdBox(p, h)) * mix(.05, .2, max(hot, crush * .55));
      return vec4(${glsl(RED)}, max(ink, field));`,
    arrow: { dark: 0xe63946, light: 0xe63946 },
  },
  hole: `
    float disc = span(r, -1., .4, px), ring = rule(r - .47, .03, px), inner = second * rule(r - .22, .045, px);
    return vec4(mix(mix(${glsl(RED)}, ${glsl(INK)}, max(second, step(r, .435))), vec3(1.), inner), max(disc, ring));`,
  gap: () => pen(INK, 1.2),
  effects: `
    float out1 = 1. - t; out1 *= out1;
    if (kind < .5) return vec4(${glsl(RED)}, line(sdBox(p, h), .07) * out1);
    if (kind < 1.5) { float r = mix(.45, 1.7, 1. - out1); return vec4(${glsl(RED)}, line(length(p) - r, .09 * (1. - t)) * (1. - t)); }
    float s = smoothstep(0., .45, t) * 2. * h.x; return vec4(${glsl(RED)}, smoothstep(.01, -.01, sdBox(p, h)) * step(p.x + h.x, s) * smoothstep(1., .6, t));`,
};

export const swiss: World = {
  id: 'swiss', name: 'Swiss Design',
  about: 'A rational grid, one red, nothing extra',
  sides: { dark: 'Black', light: 'White' },
  skin: {
    page: '#f8f9fa', ink: '#0a0a0a', soft: '#5c5f63', panel: '#ffffff', line: '#c9cbce', accent: '#d62839', onAccent: '#ffffff', dark: '#111111', light: '#85888c',
    display: "'Inter Tight', 'Helvetica Neue', sans-serif", text: "'Inter Tight', 'Helvetica Neue', sans-serif",
    title: { weight: 800, tracking: '-0.035em' }, radius: 0, scheme: 'light',
  },
  swatch: ['#ffffff', '#0a0a0a', '#e63946'],
  light: 'viewer', tone: 'none', exposure: 1,
  voice: { substance: 'plastic', pitch: 1.3, room: { seconds: 0.25, level: 0.08, tone: 0.8 }, ambience: 'none' },
  create: (ctx) => build(ctx, direction),
};
