/**
 * Neo-Brutalism. Flat paint, thick outlines, hard offset shadows, and a lot of nerve.
 * Shadows are drawn, not cast: every piece pressed flat in black and pushed aside, the
 * same way on the screen wherever you stand.
 */
import '@fontsource/dela-gothic-one/latin-400.css';
import '@fontsource/lexend/400.css';
import '@fontsource/lexend/500.css';
import '@fontsource/lexend/700.css';
import { BoxGeometry, CircleGeometry, Color, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhysicalMaterial, Shape, ShapeGeometry, Vector2, type BufferGeometry } from 'three';
import type { Ruleset } from '../../core/types';
import { Bin, lamps, studio } from '../../scene/kit';
import { Q, SLAB, type Layout } from '../../scene/layout';
import { bodyGeometry, release, solidLook } from '../../scene/looks';
import type { World, WorldScene } from '../../scene/world';
import { stickers } from './crush';
import { clearOut, Flash, flashes, fonts, letter, letterOf, markAtlas, Marks, paintedBoxes, pressedShadow, sign, Stand, type Slab } from './parts';

const PINK = '#ff4f9a', YELLOW = '#ffe14d', VIOLET = '#7b5cff', MINT = '#c9f2dd', GOAL = '#a5edc9', LILAC = '#d8ccff', LILAC2 = '#c8b8ff', INK = '#000000';
const FONT = "400 $px 'Dela Gothic One'";

export const neobrutalist: World = {
  id: 'neobrutalist', name: 'Neo-Brutalist',
  about: 'Flat paint, thick outlines, hard shadows',
  sides: { dark: 'Pink', light: 'Yellow' },
  skin: {
    page: MINT, ink: '#000000', soft: '#2b2b2b', panel: '#ffffff', line: '#000000', accent: '#6a48f5', onAccent: '#ffffff', dark: '#e0307c', light: '#9a7800',
    display: "'Dela Gothic One', 'Arial Black', sans-serif", text: 'Lexend, system-ui, sans-serif',
    title: { weight: 400 }, radius: 10, scheme: 'light',
  },
  swatch: [MINT, LILAC, PINK, YELLOW],
  light: 'viewer', tone: 'none', exposure: 1, camera: { pitch: 0.74, maxPitch: 1.3 },
  voice: { substance: 'plastic', pitch: 1.15, room: { seconds: 0.5, level: 0.14, tone: 0.7 }, ambience: 'none' },

  async create(ctx): Promise<WorldScene> {
    await fonts("40px 'Dela Gothic One'");
    const bin = new Bin(), root = new Group(), board = new Group(), page = new Group();
    let layout = ctx.layout;
    ctx.scene.background = new Color(MINT);
    const envMap = bin.add(studio(ctx.renderer, 0x3c3c3c, 0x444444, [{ color: 0xffffff, level: 9, bearing: 52, height: 48, w: 3.4, h: 3.4 }, { color: 0xffffff, level: 6, bearing: -60, height: 30, w: 1, h: 7 }], 0.004));
    const light = lamps({ ambient: [0xffffff, 0.5], hemisphere: [0xffffff, 0xd8ccff, 0.18], key: [0xffffff, 0.34], fill: [0xffffff, 0.12] }, layout, 256);
    ctx.rig.add(light, page);
    root.add(board);

    const flat = bin.add(new MeshLambertMaterial({ vertexColors: true })), black = bin.add(new MeshBasicMaterial({ color: INK }));
    const paints = [PINK, VIOLET, YELLOW, '#ffffff'].map((c) => bin.add(new MeshBasicMaterial({ color: c })));
    const plastic = Object.fromEntries((['dark', 'light'] as const).map((s) => [s, bin.add(new MeshPhysicalMaterial({ color: s === 'dark' ? '#ff4292' : YELLOW, roughness: 1, clearcoat: 0.7, clearcoatRoughness: 0.03, envMap, envMapIntensity: 0.3 }))]));
    const slab = { value: new Vector2() }, aside = { value: new Vector2(1, 1) }, lean = { value: new Vector2(0.3, 0.3) }, shadow = bin.add(pressedShadow(INK, aside, slab, 0.1, 0.16));
    const sticker = (tilt: number) => bin.add(new MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, map: markAtlas(bin, (g, t) => {
      const text = letterOf(t);
      g.rotate(tilt);
      g.fillStyle = INK; g.beginPath(); g.arc(0.03, 0.035, 0.36, 0, 7); g.fill();
      g.beginPath(); g.arc(0, 0, 0.36, 0, 7); g.fill();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(0, 0, 0.318, 0, 7); g.fill();
      g.fillStyle = INK; letter(g, text, FONT, text.length > 1 ? 0.3 : 0.4, 0, 0.02, 0.5);
    }) }));
    const marks = bin.add(new Marks({ dark: sticker(-0.14), light: sticker(0.11) }));

    // The page: three stickers slapped down round the board. They keep still while the board turns.
    const place = (geometry: BufferGeometry, paint: number, x: number, z: number, turn = 0) => {
      const y = -SLAB - 0.04;
      for (const [m, d, k, up] of [[black, 0.16, 1, 0], [black, 0, 1, 0.004], [paints[paint]!, 0, 0.93, 0.008]] as const) { const o = new Mesh(geometry, m); o.position.set(x + d, y + up, z + d); o.rotation.y = turn; o.scale.setScalar(k); page.add(o); }
    };
    const burst = new Shape(Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2, r = i % 2 ? 1.16 : 1.52; return new Vector2(Math.cos(a) * r, Math.sin(a) * r); }));
    const pill = new Shape().absarc(-0.62, 0, 0.62, Math.PI / 2, -Math.PI / 2, false).absarc(0.62, 0, 0.62, -Math.PI / 2, Math.PI / 2, false);

    const setBoard = (l: Layout, r: Ruleset) => {
      layout = l;
      clearOut(board); clearOut(page);
      const X = l.slabX / 2, Z = l.slabZ / 2, rim = 0.11, list: (Slab & { color: string })[] = [{ y: -SLAB / 2 - 0.02, w: 2 * X, h: SLAB, d: 2 * Z, color: INK }];
      slab.value.set(X, Z);
      const top = (x: number, z: number, w: number, d: number, color: string, y = 0) => list.push({ x, z, y: y - 0.01, w, h: 0.02, d, color });
      top(0, 0, 2 * (X - rim), 2 * (Z - rim), '#ffffff', -0.006);
      top(0, 0, l.width + 0.1, l.depth + 0.1, INK, -0.003);
      const gone = new Set(r.missing.map((s) => `${s.row},${s.col}`));
      for (let row = 0; row < l.rows; row++) for (let c = 0; c < l.cols; c++) if (!gone.has(`${row},${c}`)) top(l.x(c + 0.5), l.z(row + 0.5), Q - 0.06, Q - 0.06, row === 0 || row === l.rows - 1 ? ((row + c) % 2 ? '#93e6bd' : GOAL) : (row + c) % 2 ? LILAC2 : LILAC);
      const top1 = new Mesh(paintedBoxes(list), flat);
      board.add(top1);
      // The slab's own hard shadow on the page.
      const under = new Mesh(paintedBoxes([{ w: 2 * X, h: 0.01, d: 2 * Z, color: INK }]), black);
      under.name = 'under';
      under.position.y = -SLAB - 0.05;
      board.add(under);
      const R = Math.hypot(X, Z);
      place(new CircleGeometry(1.05, 48).rotateX(-Math.PI / 2), 0, -R - 0.2, -Z * 0.62);
      place(new ShapeGeometry(burst, 1).rotateX(-Math.PI / 2), 2, R * 0.98 + 1.1, -Z * 0.72, 0.1);
      place(new ShapeGeometry(pill, 24).rotateX(-Math.PI / 2), 1, R * 0.98 + 0.9, Z * 0.66, 0.42);
      throwShadows();
    };
    /** Which way "down and to the right" lies from here. */
    const throwShadows = () => {
      const a = ctx.camera.pose.theta, x = Math.cos(a) + Math.sin(a), z = Math.cos(a) - Math.sin(a), under = board.getObjectByName('under');
      aside.value.set(x, z); lean.value.set(0.3 * x, 0.3 * z);
      under?.position.set(x * 0.42, -SLAB - 0.05, z * 0.42);
    };
    setBoard(layout, ctx.rules);

    const stand = bin.add(new Stand(root, 0.014, `
      // A violet frame, inked, with its own hard shadow.
      float d = sdBox(p, h + .12) - .08, s = sdBox(p - .09, h + .12) - .08;
      return vec4(mix(vec3(0.), vec3(.198, .107, 1.), fill(d + .05)), max(fill(d), fill(s)));`));
    const flash = bin.add(new Flash(root, `
      float s = 1. - pow(1. - t, 3.) * cos(t * 9.); vec3 c = kind > 1.5 ? vec3(1., .75, .075) : vec3(1., .077, .32);
      if (kind < .5) { float d = sdBox(p, h * (.95 + .25 * s)); return vec4(vec3(0.), line(d, .07 * (1. - t))); }
      // What a crush does is in crush.ts. For a win, a comic-book burst.
      if (kind < 1.5) return vec4(0.);
      float a = atan(p.y, p.x), r = length(p), tooth = abs(fract(a / 6.2832 * 14.) - .5) * 2., R = (.62 + .8 * s) * (.82 + .24 * tooth);
      float gone = smoothstep(.35, 1., t), body = fill(r - R) * (1. - fill(r - R * gone * 1.02)), edge = fill(r - R) - fill(r - R + .07);
      return vec4(mix(c, vec3(0.), max(edge, fill(r - R * gone * 1.02 - .06))), body);`));

    return {
      root, pieces: 'solid', setBoard, crush: stickers(ctx.reducedMotion, ctx.tier, lean),
      piece(p) {
        const opts = { edge: 0.085, detail: 3 }, look = solidLook(p, { body: plastic[p.owner]!, ...opts, outline: { color: INK, width: 0.032 }, select: VIOLET, castShadow: false, receiveShadow: false });
        const geometry = bodyGeometry(p, { ...opts, grow: 0.032 }), pressed = new Mesh(geometry, shadow), free = marks.attach(p, look.mesh), drop = look.dispose, raise = look.highlight!;
        pressed.frustumCulled = false;
        look.mesh.add(pressed);
        return {
          ...look,
          highlight(level) { raise(level); stand.under(look.mesh, p, level); const halo = look.mesh.children.at(-1); if (halo && halo !== pressed && level) halo.scale.setScalar(1.09); },
          dispose() { stand.under(look.mesh, p, 0); free(); release(geometry); drop(); },
        };
      },
      marker: {
        // A mint tile with a black edge and a hard shadow; to crush, a pink burst.
        glsl: `
          float a, tooth, pop = 1. - pow(1. - clamp(age / .18, 0., 1.), 3.) * (1. - hot);
          vec2 q = p + .035, b = h * mix(.80, .86, hot) * (.8 + .2 * pop); float d = sdBox(q, b - .06) - .06, s = sdBox(p - .055, b - .06) - .06;
          vec3 c = mix(vec3(.35, .87, .58), vec3(.55, 1., .74), hot);
          if (crush > .5) {
            // Stretched to fill whatever the piece would cover.
            float m = min(b.x, b.y); q *= m / b; a = atan(q.y, q.x); tooth = abs(fract(a / 6.2832 * 12.) - .5) * 2.;
            float R = m * (.80 + .30 * tooth) * (1. + .06 * hot); d = (length(q) - R) * .75;
            vec2 q2 = (p - .055) * m / b; a = atan(q2.y, q2.x); tooth = abs(fract(a / 6.2832 * 12.) - .5) * 2.; s = (length(q2) - m * (.80 + .30 * tooth)) * .75;
            c = mix(vec3(1., .077, .32), vec3(1., .3, .5), hot);
          }
          float w = fwidth(d) + 1e-5, body = smoothstep(w, -w, d), ink = body - smoothstep(w, -w, d + .06), drop = smoothstep(w, -w, s);
          return vec4(mix(vec3(0.), c, body - ink), max(body, drop));`,
        tint: { dark: 0x7b5cff, light: 0x7b5cff },
      },
      gap: () => { const g = new Group(); for (const a of [1, -1]) { const m = new Mesh(new BoxGeometry(1.02, 0.012, 0.11), new MeshBasicMaterial({ color: '#ffffff' })); m.rotation.y = (a * Math.PI) / 4; g.add(m); } return g; },
      hole: (_at, i) => sign(i, INK, [YELLOW, '#ffffff'], INK),
      update(dt) { throwShadows(); marks.update(); stand.update(); return flash.update(dt); },
      ...flashes(flash, () => layout, ctx.wake, [0.3, 0.5, 0.9]),
      dispose() { clearOut(board); clearOut(page); bin.dispose(); },
    };
  },
};
