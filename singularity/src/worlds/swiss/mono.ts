/** Minimal Mono. White, black, and only the marks the game cannot do without. */
import '@fontsource/dm-sans/300.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import { MeshBasicMaterial } from 'three';
import { MARGIN, Q } from '../../scene/layout';
import type { World } from '../../scene/world';
import { build, type Direction } from './build';
import { dots } from './crush';
import { glsl, matte, paper, pen } from './ink';

const INK = '#0a0a0a', UNIT = Q.toFixed(4);

const direction: Direction = {
  fonts: ["400 'DM Sans'"],
  lighting: { ambient: [0xffffff, 0.73], key: [0xffffff, 0.285], fill: [0xffffff, 0.12], softness: 3.4 },
  stock: (size) => ({
    page: paper('#ffffff', '#ededed', { size, fade: true }),
    top: paper('#ffffff', '#e2e2e2', {
      size,
      // A small cross where four squares meet, and a tick outside the board at each end of the goal lines.
      ink: `vec2 b = size * ${UNIT} * .5; float on = block(p, -b - .08, b + .08, px);
        float cross1 = max(rule(n.x, .011, px.x) * span(n.y, -.082, .082, px.y), rule(n.y, .011, px.y) * span(n.x, -.082, .082, px.x)) * on;
        float tick = rule(abs(p.y) - (b.y - ${UNIT}), .02, px.y) * span(abs(p.x), b.x + .14, b.x + .33, px.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(INK)}, max(cross1, tick));`,
    }),
    side: new MeshBasicMaterial({ color: '#d4d4d4' }),
    edge: pen('#9a9a9a', 1),
  }),
  compose(ground, _board, r) {
    // The name once, as small as it can be and still be read.
    const cap = (r.tall ? 0.3 : 0.23) * Math.min(2, r.d / 11.4);
    ground.type('dm', r.name.toLowerCase(), cap, { x: -r.w / 2 + MARGIN + (r.tall ? 0.3 : 0), z: r.d / 2 + 2.4 * cap, color: INK, tracking: 0.01 });
  },
  standing: 'solid',
  pieces: (bin) => ({
    edge: 0.012,
    sides: {
      dark: { material: bin.add(matte('#0c0c0c')), line: { color: '#ffffff', px: 1.1 }, hover: { color: '#ffffff', px: 2.4 }, chosen: { color: '#ffffff', px: 1.1 } },
      light: { material: bin.add(matte('#ffffff')), line: { color: INK, px: 1.1 }, hover: { color: INK, px: 2.4 }, chosen: { color: INK, px: 1.1 } },
    },
    // A white gap, then a black line: the same sign round either colour.
    halo: [[0.05, '#ffffff'], [0.1, INK]],
  }),
  marker: {
    glsl: `
      float m = min(h.x, h.y), a = mix(.24, .3, hot) * m, w = .03 + .02 * hot;
      float cross1 = max(line(p.x, w) * step(abs(p.y), a), line(p.y, w) * step(abs(p.x), a));
      float ring = crush * line(length(p) - .62 * m, .03 + .02 * hot);
      float field = smoothstep(.01, -.01, sdBox(p, h - .02)) * mix(.055, .14, hot);
      return vec4(vec3(0.), max(max(cross1, ring), field));`,
    tint: { dark: 0x0a0a0a, light: 0x0a0a0a },
  },
  hole: 'return vec4(vec3(second * rule(r - .22, .045, px)), span(r, -1., .43, px));',
  gap: () => pen(INK, 1),
  crush: (still, tier) => dots(still, tier, INK),
  // Landings pass without comment. A win gets one line round the row it was won on.
  effects: `
    if (kind < .5) return vec4(0.);
    float e = 1. - (1. - t) * (1. - t);
    return vec4(vec3(0.), line(sdBox(p, vec2(e * (h.x + .4), h.y)), .024) * (1. - t));`,
};

export const mono: World = {
  id: 'mono', name: 'Minimal Mono',
  about: 'Black, white, and almost nothing else',
  sides: { dark: 'Black', light: 'White' },
  skin: {
    page: '#ffffff', ink: '#0a0a0a', soft: '#6b6b6b', panel: '#ffffff', line: '#dcdcdc', accent: '#0a0a0a', onAccent: '#ffffff', dark: '#0a0a0a', light: '#8a8a8a',
    display: "'DM Sans', sans-serif", text: "'DM Sans', sans-serif",
    title: { weight: 300, tracking: '0.01em' }, radius: 0, scheme: 'light',
  },
  swatch: ['#ffffff', '#0a0a0a', '#e2e2e2'],
  light: 'viewer', tone: 'none', exposure: 1,
  voice: { substance: 'wood', pitch: 0.72, room: { seconds: 1.1, level: 0.12, tone: 0.3 }, ambience: 'none' },
  create: (ctx) => build(ctx, direction),
};
