/** Corporate Swiss. An information system of the 1960s: anodised aluminium, engraved and filled with paint, and a departure board that says whose turn it is. */
import '@fontsource/barlow-semi-condensed/500.css';
import '@fontsource/barlow-semi-condensed/600.css';
import '@fontsource/barlow-semi-condensed/700.css';
import '@fontsource/share-tech-mono/400.css';
import { CanvasTexture, Mesh, MeshStandardMaterial, RepeatWrapping } from 'three';
import { PIECE_NAMES } from '../../core/pieces';
import type { Player } from '../../core/types';
import { painted, pixels, seeded, studio } from '../../scene/kit';
import { MARGIN, Q, SLAB } from '../../scene/layout';
import { shared } from '../../scene/looks';
import type { World } from '../../scene/world';
import { build, type Direction } from './build';
import { Flaps, FLAPS } from './flaps';
import { engraved, flatInk, glsl, pen } from './ink';
import { two } from './sheet';
import { Page, type Glyphs } from './type';

const YELLOW = '#ffc400', PALE = '#a9bee0', NAVY = '#0f1d33', MONO = "400 'Share Tech Mono'", LABEL = "600 'Barlow Semi Condensed'", UNIT = Q.toFixed(4);
const SIDES: Record<Player, string> = { dark: 'Navy', light: 'Platinum' };

const direction = (still: boolean): Direction => {
  let flaps: Flaps;
  return {
    fonts: [MONO, LABEL],
    lighting: { ambient: ['#e6eeff', 0.16], hemisphere: ['#dfe8ff', NAVY, 0.3], key: ['#e6edff', 0.8], fill: ['#cfe0ff', 0.3], back: ['#fff1c8', 0.35], softness: 1.8 },
    stock(size, bin) {
      const grain = bin.add(brushed()), metal = (color: string, roughness: number, metalness: number) => new MeshStandardMaterial({ color, roughness, metalness });
      return {
        page: engraved(metal('#273a58', 0.6, 0.6), {
          size, fade: true, tooth: grain,
          // A bezel of four engraved lines round the board.
          ink: `float grain = texture2D(tooth, p * vec2(.05, .28)).g - .5; diffuseColor.rgb *= 1. + .3 * grain;
            vec2 b = size * ${UNIT} * .5 + ${MARGIN.toFixed(2)}; float lines = 0.;
            for (int i = 1; i < 5; i++) lines = max(lines, frame(p, b + .14 * float(i), .014, px));
            diffuseColor.rgb = mix(diffuseColor.rgb, ${glsl(PALE)}, lines * .42); inked = lines * .5;`,
        }),
        top: engraved(metal('#2d4163', 0.56, 0.35), {
          size, tooth: grain,
          ink: `float grain = texture2D(tooth, p.yx * vec2(.07, .4)).g - .5; diffuseColor.rgb *= 1. + .2 * grain;
            vec2 b = size * ${UNIT} * .5; float on = block(p, -b, b, px), y = abs(p.y), across = span(p.x, -b.x, b.x, px.x);
            float g = both(rule(n.x, .012, px.x), rule(n.y, .012, px.y)) * on * .7;
            float gold = max(frame(p, b, .035, px), max(rule(y - (b.y - ${UNIT}), .034, px.y), rule(y - (b.y - ${UNIT} + .075), .014, px.y)) * across);
            inked = max(g, gold);
            diffuseColor.rgb = mix(mix(diffuseColor.rgb, ${glsl('#93aad2')}, g), ${glsl('#e8b200')}, gold);`,
        }),
        side: metal('#1a2c4c', 0.4, 0.6),
        edge: pen('#6f8fc4', 1, 0.7),
      };
    },
    compose(ground, board, r) {
      const X = r.w / 2, Z = r.d / 2, left = -X + MARGIN;
      r.across.forEach((t, i) => board.text(MONO, two(t), 0.21, { x: left + (i + 0.5) * Q, z: Z - 0.14, color: '#d5e1f6', align: 'centre' }));
      r.down.forEach((t, i) => board.text(MONO, two(t), 0.21, { x: -X + 0.21, z: -Z + MARGIN + (i + 0.5) * Q + 0.07, color: '#d5e1f6', align: 'centre' }));
      // Ruler ticks along the far edge, five to a square.
      for (let i = 0; i <= r.across.length * 5; i++) { const deep = i % 5 ? 0.1 : 0.2; board.bar(left + (i * Q) / 5 - 0.007, -Z + MARGIN - 0.07 - deep, 0.014, deep, '#8fa5cd'); }
      const unit = `${r.rows}-${String.fromCharCode(64 + r.cols)}`, name = r.name.toUpperCase();
      const plate = (x: number, z: number, k: number, facts: boolean) => {
        ground.bar(x, z, FLAPS.w * k, 0.1 * k, YELLOW);
        ground.text(LABEL, 'SIDE TO MOVE', 0.3 * k, { x, z: z + 0.48 * k, color: YELLOW, tracking: 0.12 });
        flaps.object.position.set(x + (FLAPS.w * k) / 2, -SLAB + 0.012, z + (0.68 + FLAPS.d / 2) * k);
        flaps.object.scale.setScalar(k);
        if (!facts) return;
        ground.type('barlow', name, 0.3 * k, { x, z: z + 2.6 * k, color: '#e6edf9', tracking: 0.04 });
        ['INFORMATION SYSTEMS', `FIELD UNIT ${unit}`, 'MODEL EC-1964'].forEach((t, i) => ground.text(MONO, t, 0.29 * k, { x, z: z + (3.08 + i * 0.4) * k, color: '#c3d3ef' }));
        ['PWR', 'LINK', 'GRID'].forEach((t, i) => {
          const at = z + (4.5 + i * 0.42) * k;
          ground.text(MONO, t, 0.29 * k, { x, z: at, color: '#c3d3ef' });
          ground.disc(x + 1.1 * k, at - 0.1 * k, 0.12 * k, '#0a1424');
          ground.disc(x + 1.1 * k, at - 0.1 * k, 0.085 * k, i ? '#46d38a' : YELLOW, 0.001);
        });
      };
      if (r.tall) {
        const k = r.w / 7.4;
        plate(-X, -Z - 3.1 * k - 1.3, k, false);
        ground.type('barlow', name.split(' ')[0]!, 0.5 * k, { x: -X + 3.7 * k, z: -Z - 2.6 * k - 1.3 + 0.12, color: '#e6edf9', tracking: 0.02 });
        ground.type('barlow', name.split(' ')[1]!, 0.5 * k, { x: -X + 3.7 * k, z: -Z - 1.85 * k - 1.3 + 0.12, color: '#e6edf9', tracking: 0.02 });
        ground.text(MONO, `UNIT ${unit}`, 0.36 * k, { x: -X + 3.7 * k, z: -Z - 1.2 * k - 1.3 + 0.02, color: '#c3d3ef' });
        ground.text(LABEL, `${name} INFORMATION SYSTEMS`, 0.38, { x: -X + 0.7, z: Z + 1.12, color: '#c3d3ef', tracking: 0.08 });
        ground.bar(X - 2.7, Z + 0.96, 2, 0.1, YELLOW);
      } else plate(X + 1.05, -Z + 0.02, Math.min(1.35, Math.max(0.6, (r.room(-Z * 0.4) - 1.4) / FLAPS.w)), true);
    },
    standing: 'upright',
    pieces: (bin, glyphs) => {
      const metal = (color: string, roughness: number, metalness: number) => bin.add(new MeshStandardMaterial({ color, roughness, metalness, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 6 }));
      return {
        edge: 0.032,
        sides: {
          dark: { material: metal('#20314f', 0.38, 0.4), line: { color: '#7f9bd0', px: 1, opacity: 0.75 }, hover: { color: YELLOW, px: 2 }, chosen: { color: YELLOW, px: 2.4 } },
          light: { material: metal('#dfe5ee', 0.3, 0.6), line: { color: '#ffffff', px: 1, opacity: 0.6 }, hover: { color: YELLOW, px: 2 }, chosen: { color: YELLOW, px: 2.4 } },
        },
        halo: [[0.045, YELLOW]],
        mark: (p, tile) => {
          const code = `${SIDES[p.owner][0]}-${PIECE_NAMES[p.type].abbr.toUpperCase()}`, dark = p.owner === 'dark';
          return new Mesh(shared(`serial|${code}|${tile.toFixed(2)}`, () => serial(glyphs, code, tile, dark)), flatInk(glyphs.texture));
        },
      };
    },
    marker: {
      // Square brackets round the field and a tick at its centre; a crush is orange, filled and struck through.
      glsl: `
        vec2 q = abs(p); float m = min(h.x, h.y), w = .04 + .015 * hot, d = sdBox(p, h - w * .5);
        float bracket = line(d, w) * step(h.x - .34 * m, q.x), tick = max(line(p.x, .03) * step(q.y, .14 * m), line(p.y, .03) * step(q.x, .14 * m));
        float strike = crush * line((q.x / h.x - q.y / h.y) * .5 * m, .05) * smoothstep(.0, -.02, sdBox(p, h * .62));
        float field = smoothstep(.01, -.01, sdBox(p, h)) * mix(.1, .3, max(hot, crush * .6));
        return vec4(mix(${glsl(YELLOW)}, ${glsl('#ff5a36')}, crush), max(max(bracket, max(tick * (1. - crush), strike)), field));`,
      arrow: { dark: 0xffc400, light: 0xffc400 },
    },
    // A bore in the plate: black, with a machined lip and a yellow line round it.
    hole: `
      float disc = span(r, -1., .43, px), lip = rule(r - .43, .035, px), ring = rule(r - .5, .02, px);
      float light = .5 + .5 * dot(normalize(p + 1e-4), vec2(.7, .7));
      vec3 bore = vec3(.0012, .002, .0045) + vec3(.02, .035, .07) * smoothstep(.3, .43, r) * light;
      vec3 c = mix(mix(bore, ${glsl('#9db3da')} * (.25 + .75 * light), lip), ${glsl(YELLOW)}, ring);
      // The other pair is lettered in white, with a second ring inside.
      c = mix(c, ${glsl('#eef3ff')}, second * max(ring, rule(r - .22, .04, px)));
      return vec4(c, max(max(disc, lip), ring));`,
    gap: () => pen('#7f9bd0', 1.2),
    effects: `
      float inside = smoothstep(.01, -.01, sdBox(p, h));
      if (kind > .5 && kind < 1.5) { float r = mix(.45, 1.7, 1. - (1. - t) * (1. - t)); return vec4(${glsl('#ff5a36')}, line(length(p) - r, .07) * (1. - t)); }
      // A read-out line sweeps across what has arrived.
      float x = mix(-h.x, h.x, smoothstep(0., 1., t)), behind = x - p.x;
      float trail = step(0., behind) * exp(-behind / (h.x * .5)) * .4, front = line(p.x - x, .035);
      return vec4(${glsl(YELLOW)}, inside * max(trail, front) * smoothstep(1., .75, t));`,
    fixture(bin) {
      flaps = new Flaps("600 112px 'Barlow Semi Condensed'", bin, still);
      flaps.show('', '');
      return {
        object: flaps.object,
        turn: (p, won) => { if (p) flaps.show(SIDES[p].toUpperCase(), won ? 'WINS' : 'TO MOVE'); else flaps.show('STAND BY', ''); },
        update: (dt) => flaps.update(dt),
      };
    },
  };
};

/** A dot in the corner and the serial, as engraved on a component. */
function serial(glyphs: Glyphs, code: string, tile: number, dark: boolean) {
  const page = new Page(glyphs), em = Math.min(tile * 0.3, 0.42), color = dark ? '#dbe6fa' : NAVY;
  page.text(MONO, code, em, { x: 0, z: em * 0.33, y: 0, color, align: 'centre' });
  const [none, g] = page.geometries();
  none.dispose();
  return g;
}

/** Brushed metal: long streaks one pixel high, averaging out to nothing far away. */
function brushed(): CanvasTexture {
  const n = 512, random = seeded(12), rows = Float32Array.from({ length: n }, () => random()), t = painted(n, n, (g) => {
    let run = 0, left = 0;
    pixels(g, n, n, (x, y) => {
      if (x === 0 || --left < 0) { run = random(); left = 40 + random() * 160; }
      const v = 128 + (rows[y]! - 0.5) * 150 + (run - 0.5) * 70;
      return [v, v, v];
    });
  }, { data: true });
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

export const corporate: World = {
  id: 'corporate', name: 'Corporate Swiss',
  about: 'A 1960s information system in anodised navy',
  sides: SIDES,
  skin: {
    page: '#243a62', ink: '#f2f4f7', soft: '#a9b6cc', panel: '#13233f', line: '#3c5075', accent: YELLOW, onAccent: NAVY, dark: '#7f9bd0', light: '#d8dee8',
    display: "'Barlow Semi Condensed', 'Arial Narrow', sans-serif", text: "'Barlow Semi Condensed', 'Arial Narrow', sans-serif",
    title: { weight: 700, tracking: '0.02em', upper: true }, radius: 2, scheme: 'dark',
  },
  swatch: ['#1b2f52', '#7f9bd0', '#ffc400', '#d8dee8'],
  light: 'viewer', exposure: 1.15,
  voice: { substance: 'metal', pitch: 1.25, room: { seconds: 0.6, level: 0.1, tone: 0.6 }, ambience: 'hum' },
  create(ctx) {
    ctx.scene.environment = studio(ctx.renderer, '#2b3442', '#0e131b', [
      { color: '#ffffff', level: 2.6, bearing: -35, height: 52, w: 7, h: 4 },
      { color: '#dfe9ff', level: 1.6, bearing: 60, height: 30, w: 3, h: 7 },
      { color: '#cfe0ff', level: 0.9, bearing: 180, height: 26, w: 14, h: 2 },
    ], 0.04);
    return build(ctx, direction(ctx.reducedMotion));
  },
};
