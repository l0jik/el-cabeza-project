/**
 * De Stijl. The board is one rectangle in a larger composition: black structure raised,
 * white fields sunk between, primaries where they mean something. Each goal edge wears
 * the colour of the side that must reach it.
 */
import '@fontsource/rubik-mono-one/latin-400.css';
import '@fontsource/karla/400.css';
import '@fontsource/karla/500.css';
import '@fontsource/karla/700.css';
import { Color, Group, Mesh, MeshLambertMaterial, MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import type { Ruleset } from '../../core/types';
import { asideOf } from '../../scene/crush';
import { Bin, lamps, studio } from '../../scene/kit';
import { MARGIN, SLAB, type Layout } from '../../scene/layout';
import { solidLook } from '../../scene/looks';
import type { World, WorldScene } from '../../scene/world';
import { composition } from './crush';
import { bars, clearOut, Flash, flashes, markAtlas, Marks, paintedBoxes, sign, Stand, type Slab } from './parts';

const RED = '#d7261e', BLUE = '#1b3fa0', YELLOW = '#f2c914', BLACK = '#0e0e0e', WHITE = '#f6f5f0', PAGE = '#f1efe8', GREY = '#d9dcdd';

export const destijl: World = {
  id: 'destijl', name: 'De Stijl',
  about: "Mondrian's black lines and primary fields",
  sides: { dark: 'Red', light: 'Blue' },
  skin: {
    plate: true,
    page: PAGE, ink: '#0e0e0e', soft: '#4a4a4a', panel: '#ffffff', line: '#0e0e0e', accent: RED, onAccent: '#ffffff', dark: RED, light: BLUE,
    display: "'Rubik Mono One', 'Arial Black', sans-serif", text: "Karla, system-ui, sans-serif",
    title: { weight: 400, tracking: '0.02em', upper: true }, radius: 0, scheme: 'light',
  },
  swatch: [WHITE, RED, BLUE, YELLOW],
  light: 'place', tone: 'none', exposure: 1, camera: { pitch: 0.72, maxPitch: 1.3 },
  voice: { substance: 'glass', pitch: 0.9, room: { seconds: 0.3, level: 0.08, tone: 0.8 }, ambience: 'none' },

  create(ctx): WorldScene {
    const bin = new Bin(), root = new Group(), board = new Group();
    let layout = ctx.layout;
    ctx.scene.background = new Color(PAGE);
    // Only what is glazed sees the studio: on flat paint it would wash the colour out.
    const envMap = bin.add(studio(ctx.renderer, 0x3a3a3a, 0x444442, [
      { color: 0xffffff, level: 5, bearing: 40, height: 55, w: 7, h: 4 }, { color: 0xffffff, level: 3, bearing: -70, height: 25, w: 1.4, h: 9 }, { color: 0xffffff, level: 2.5, bearing: 175, height: 40, w: 8, h: 2 },
    ], 0.01));
    // Lamps add up to exactly one on what faces up, so every flat field shows the colour it was mixed as.
    const light = lamps({ ambient: [0xffffff, 0.3], hemisphere: [0xffffff, 0xc9c9c9, 0.27], key: [0xffffff, 0.5], fill: [0xffffff, 0.09] }, layout, ctx.shadowSize);
    root.add(light, board);

    const flat = bin.add(new MeshLambertMaterial({ vertexColors: true })), black = bin.add(new MeshStandardMaterial({ color: BLACK, roughness: 0.35, envMap, envMapIntensity: 0.12 }));
    const enamel = Object.fromEntries((['dark', 'light'] as const).map((s) => [s, bin.add(new MeshPhysicalMaterial({ color: s === 'dark' ? RED : BLUE, roughness: 1, clearcoat: 0.5, clearcoatRoughness: 0.04, envMap, envMapIntensity: 0.2 }))]));
    const dot = bin.add(markAtlas(bin, (g, t) => { if (t === 'cabeza') { g.fillStyle = BLACK; g.beginPath(); g.arc(0, 0, 0.36, 0, 7); g.fill(); g.fillStyle = YELLOW; g.beginPath(); g.arc(0, 0, 0.3, 0, 7); g.fill(); } }));
    const paint = bin.add(new MeshStandardMaterial({ map: dot, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, roughness: 0.5 }));
    const marks = bin.add(new Marks({ dark: paint, light: paint }));

    const setBoard = (l: Layout, r: Ruleset) => {
      layout = l;
      clearOut(board);
      const X = l.slabX / 2, Z = l.slabZ / 2, M = MARGIN, low = -SLAB - 0.05, far = 90, list: (Slab & { color: string })[] = [];
      const field = (x0: number, x1: number, z0: number, z1: number, color: string, y = low + 0.02) => list.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: y - 0.02, w: x1 - x0, h: 0.04, d: z1 - z0, color });
      // The page, and the lines that carry the board's own structure out across it.
      field(-far, far, -far, far, PAGE, low);
      const W = X + 1.1, E = X + 1.7, N = -Z - 1.4, S = Z + 0.95;
      field(-W - 6.4, -W, N - 4.6, N, RED); field(E, E + 4.2, S, S + 3.8, BLUE); field(E + 2.9, E + 9, N, -Z * 0.42, YELLOW); field(-W - 3.1, -W, Z * 0.35, S, GREY); field(X * 0.28, E, N - 3, N, GREY); field(-W - 9, -W - 3.1, S, S + 2.4, YELLOW); field(-X * 0.5, X * 0.1, S + 3.2, S + 6.4, GREY);
      const v = (x: number, z0: number, z1: number, w = 0.17) => list.push({ x, z: (z0 + z1) / 2, y: low + 0.06, w, h: 0.12, d: z1 - z0, color: BLACK }), h = (z: number, x0: number, x1: number, w = 0.17) => list.push({ x: (x0 + x1) / 2, z, y: low + 0.062, w: x1 - x0, h: 0.12, d: w, color: BLACK });
      v(-W, -far, far); v(E, -far, far); h(N, -far, far); h(S, -far, far);
      v(-W - 6.4, -far, N, 0.13); h(N - 4.6, -far, -W, 0.13); v(E + 4.2, S, far, 0.13); h(S + 3.8, E, far, 0.13); v(E + 2.9, N, S, 0.13); h(-Z * 0.42, E, far, 0.13); v(-W - 3.1, N, far, 0.13); h(Z * 0.35, -far, -W, 0.13); v(X * 0.28, -far, N, 0.13); h(N - 3, -W, E, 0.13); h(S + 2.4, -far, -W, 0.13); h(S + 3.2, -W, E, 0.13); h(S + 6.4, -W, E, 0.13); v(-X * 0.5, S + 3.2, S + 6.4, 0.13); v(X * 0.1, S + 3.2, S + 6.4, 0.13);
      // The board: black slab, white fields, the goal rows a cool grey, and the two coloured edges.
      // The slab ends where the fields on it begin: along the board's sides they lie in one plane.
      list.push({ y: -SLAB / 2 - 0.0325, w: 2 * X, h: SLAB - 0.035, d: 2 * Z, color: BLACK });
      const top = (x0: number, x1: number, z0: number, z1: number, color: string) => list.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: -0.025, w: x1 - x0, h: 0.05, d: z1 - z0, color });
      const cut = 0.05, inX = X - M, inZ = Z - M;
      // One field to a run of squares; where a square is missing the black beneath shows, a field like any other.
      for (let row = 0; row < l.rows; row++) {
        const gone = r.missing.filter((s) => s.row === row).map((s) => s.col).sort((a, b) => a - b), color = row === 0 ? '#dfe4ec' : row === l.rows - 1 ? '#ece2e0' : WHITE;
        let from = 0;
        for (const c of [...gone, l.cols]) { if (c > from) top(l.x(from), l.x(c), l.z(row), l.z(row + 1), color); from = c + 1; }
      }
      top(-X, -inX, -inZ, inZ, WHITE); top(inX, X, -inZ, inZ, WHITE);
      top(-X, X * 0.24 - cut, -Z, -inZ, BLUE); top(X * 0.24 + cut, X, -Z, -inZ, YELLOW);
      top(-X, -X * 0.4 - cut, inZ, Z, YELLOW); top(-X * 0.4 + cut, X, inZ, Z, RED);
      const all = new Mesh(paintedBoxes(list), flat), grid = new Mesh(bars(l, 0.085, 0.045, 0.11), black);
      all.receiveShadow = grid.receiveShadow = grid.castShadow = true;
      all.castShadow = false;
      board.add(all, grid);
    };
    setBoard(layout, ctx.rules);

    const stand = bin.add(new Stand(root, 0.052, `
      // A yellow field in black structure.
      float d = sdBox(p, h + .2);
      return vec4(mix(vec3(.0044), vec3(.88, .58, .007), fill(d + .055)), fill(d));`));
    const flash = bin.add(new Flash(root, `
      // The field answers in four steps, like everything here. What a crush does is in crush.ts.
      if (kind > .5 && kind < 1.5) return vec4(0.);
      float s = floor(t * 5.) / 4.; vec3 c = kind > .5 ? vec3(.68, .02, .013) : vec3(.88, .58, .007);
      float d = sdBox(p, h + .02 + s * (kind > .5 ? .42 : .16)), frame = fill(d) * (1. - fill(d + .11 * (1. - s * .8)));
      return vec4(c, frame * step(s, .99) * (1. - s * .35));`));

    return {
      root, pieces: 'solid', setBoard, crush: composition(ctx.reducedMotion, ctx.tier, { value: asideOf(light.key.position) }),
      piece(p) {
        const look = solidLook(p, { body: enamel[p.owner]!, edge: 0.018, detail: 2, outline: { color: BLACK, width: 0.016 }, select: YELLOW });
        const free = p.type === 'cabeza' ? marks.attach(p, look.mesh) : null, drop = look.dispose;
        return { ...look, highlight(level) { look.highlight!(level); stand.under(look.mesh, p, level); }, dispose() { stand.under(look.mesh, p, 0); free?.(); drop(); } };
      },
      marker: {
        // A field within a field. To crush, the yellow turns red and black structure divides it.
        glsl: `
          float d = sdBox(p, h - .02), a = fwidth(d) + 1e-5;
          #define IN(v) smoothstep(a, -a, d + (v))
          float outer = IN(0.), band = IN(.055);
          vec3 black = vec3(.0044), c = mix(black, mix(vec3(.88, .58, .007), vec3(.68, .02, .013), crush), band);
          vec3 field = mix(mix(vec3(.92, .91, .87), vec3(.88, .58, .007), hot), vec3(.68, .02, .013), crush);
          c = mix(c, black, IN(.15) - IN(.185)); c = mix(c, field, IN(.185));
          float bar = crush * band * (1. - smoothstep(.045 - a, .045 + a, min(abs(p.x), abs(p.y))));
          c = mix(c, black, bar);
          return vec4(c, outer);`,
        tint: { dark: 0xf2c914, light: 0xf2c914 }, light: { dark: 0xe59a00, light: 0xe59a00 },
      },
      gap: () => new Mesh(paintedBoxes([{ y: -0.04, w: 1, h: 0.05, d: 1, color: BLACK }]), flat),
      hole: (_at, i) => sign(i, BLACK, [YELLOW, WHITE], i > 1 ? BLACK : undefined),
      update: (dt) => { marks.update(); stand.update(); return flash.update(dt); },
      ...flashes(flash, () => layout, ctx.wake),
      dispose() { clearOut(board); bin.dispose(); },
    };
  },
};
