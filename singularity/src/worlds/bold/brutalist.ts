/**
 * Brutalism. Raw concrete: poured, cast, stencilled. The board is a slab of cast tiles on a
 * plinth in a sunken court; the pieces are blocks of iron and of concrete with their marks
 * stencilled on. Mass over ornament.
 */
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/800.css';
import { Color, Fog, Group, Mesh, MeshStandardMaterial, PlaneGeometry, type BufferGeometry } from 'three';
import type { Ruleset } from '../../core/types';
import { Bin, lamps, painted, seeded, studio } from '../../scene/kit';
import { Q, SLAB, type Layout } from '../../scene/layout';
import { solidLook } from '../../scene/looks';
import type { World, WorldScene } from '../../scene/world';
import { Dust } from '../monolith/dust';
import { boxes, breathe, byPlace, castSkins, clearOut, Flash, flashes, fonts, letter, letterOf, markAtlas, Marks, mist, openSquare, sheetSize, sign, squareName, Stand, tiles, type Skin2, type Slab } from './parts';

const FONT = "800 $px 'JetBrains Mono'", ORANGE = '#ff3b00';

export const brutalist: World = {
  id: 'brutalist', name: 'Brutalist',
  about: 'Raw concrete: poured, cast, stencilled',
  sides: { dark: 'Iron', light: 'Concrete' },
  skin: {
    plate: true,
    page: '#b8b4ac', ink: '#111111', soft: '#3b3936', panel: '#d3cfc7', line: '#111111', accent: '#c22c00', onAccent: '#ffffff', dark: '#2b2a28', light: '#6f6b62',
    display: "'JetBrains Mono', 'Courier New', monospace", text: "'JetBrains Mono', 'Courier New', monospace",
    title: { weight: 800, tracking: '-0.02em', upper: true }, radius: 0, scheme: 'light',
  },
  swatch: ['#b8b4ac', '#8b877f', '#2b2a28', ORANGE],
  light: 'place', exposure: 1.02, camera: { pitch: 0.86, maxPitch: 1.34, clearance: 0.9 },
  voice: { substance: 'concrete', pitch: 0.8, room: { seconds: 1.4, level: 0.26, tone: 0.35 }, ambience: 'none' },

  async create(ctx): Promise<WorldScene> {
    await fonts("800 40px 'JetBrains Mono'");
    const bin = new Bin(), root = new Group(), board = new Group(), size = ctx.tier === 'low' ? 256 : 512;
    let layout = ctx.layout;
    const air = new Color('#c3c3c1');
    ctx.scene.background = air;
    const fog = ctx.scene.fog = new Fog(air, 24, 95);
    ctx.scene.environment = studio(ctx.renderer, 0x8d949b, 0x4a4844, [{ color: 0xffffff, level: 3.4, bearing: 60, height: 45, w: 8, h: 5 }, { color: 0xffffff, level: 1.8, bearing: -80, height: 18, w: 2, h: 8 }, { color: 0xf4f6ff, level: 1.6, bearing: 170, height: 35, w: 9, h: 2 }]);
    ctx.scene.environmentIntensity = 0.55;
    const light = lamps({ ambient: [0xf0f0f0, 0.03], hemisphere: [0xe8ecf0, 0x55524d, 0.1], key: [0xfffaf2, 1.12], back: [0xffffff, 0.1], from: [10, 12, 4.5] }, layout, ctx.shadowSize);
    root.add(light, board);

    const [formed, poured, iron] = await castSkins(bin, size, [
      { seed: 11, low: [120, 116, 108], high: [206, 202, 194], planks: 6, pores: 150, relief: 3.2 },
      { seed: 23, low: [146, 142, 134], high: [214, 211, 203], pores: 260, relief: 2.6 },
      { seed: 37, low: [30, 29, 28], high: [74, 71, 67], pores: 340, relief: 3.4, scratches: 30 },
    ]) as [Skin2, Skin2, Skin2];
    const std = (skin: Skin2, o: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) => bin.add(new MeshStandardMaterial({ ...skin, roughness: 0.94, ...o }));
    const tile = byPlace(std(poured), 1 / 3.4), wall = byPlace(std(formed), 1 / 4.2), paving = byPlace(std(formed, { color: '#aaa69e' }), 1 / 6.2), deep = bin.add(new MeshStandardMaterial({ color: '#2a2826', roughness: 1 }));
    const blocks = { dark: std(iron, { roughness: 0.5, metalness: 0.62, envMapIntensity: 1.5 }), light: std(poured, { color: '#fffaf0', roughness: 0.92 }) };
    const stencil = (ink: string) => bin.add(new MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, roughness: 0.9, map: markAtlas(bin, (g, t) => {
      g.fillStyle = ink;
      letter(g, letterOf(t), FONT, letterOf(t).length > 1 ? 0.5 : 0.62, 0, -0.02, 0.74);
      // The bridges that hold a stencil together.
      g.globalCompositeOperation = 'destination-out';
      g.fillRect(-0.5, -0.045, 1, 0.032);
      g.globalCompositeOperation = 'source-over';
    }) }));
    await breathe();
    const marks = bin.add(new Marks({ dark: stencil('#d8d4cb'), light: stencil('#1c1a18') }));
    const print = bin.add(new MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, roughness: 1 }));

    const setBoard = (l: Layout, r: Ruleset) => {
      layout = l;
      clearOut(board);
      print.map?.dispose();
      const X = l.slabX / 2, Z = l.slabZ / 2, low = -SLAB - 0.5, W = X + 0.6, D = Z + 0.6;
      const add = (g: BufferGeometry, m: MeshStandardMaterial, cast = true) => { const o = new Mesh(g, m); o.receiveShadow = true; o.castShadow = cast; board.add(o); return o; };
      board.add(tiles(l, r, 0.05, 0.016, tile, (row, _c, random) => new Color().setScalar((row === 0 || row === l.rows - 1 ? 0.4 : 0.66) + random() * 0.09)));
      // The slab: a border round a sunken bed the tiles stand in.
      const e = 0.4, inX = l.width / 2 + 0.02, inZ = l.depth / 2 + 0.02, h = SLAB, y = -h / 2;
      add(boxes([{ x: -X + e / 2, y, w: X - inX, h, d: 2 * Z }, { x: X - e / 2, y, w: X - inX, h, d: 2 * Z }, { z: -Z + e / 2, y, w: 2 * inX, h, d: Z - inZ }, { z: Z - e / 2, y, w: 2 * inX, h, d: Z - inZ }]), wall);
      const gone = new Set(r.missing.map((q) => `${q.row},${q.col}`)), under: Slab[] = gone.size ? [] : [{ y: -0.07, w: l.width, h: 0.1, d: l.depth }];
      if (gone.size) for (let row = 0; row < l.rows; row++) for (let c = 0; c < l.cols; c++) if (!gone.has(`${row},${c}`)) under.push({ x: l.x(c + 0.5), z: l.z(row + 0.5), y: -0.07, w: Q, h: 0.1, d: Q });
      if (under.length) add(boxes(under), deep, false);
      // Plinth, court, and the steps up out of it.
      const steps: Slab[] = [{ y: -SLAB - 0.25, w: 2 * W, h: 0.5, d: 2 * D }], R = Math.max(X, Z) + 5.4;
      for (let k = 0; k < 4; k++) { const a = R + k * 1.5, up = low + (k + 1) * 0.42, t = k === 3 ? 60 : 1.5; for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) steps.push({ x: sx * (a + t / 2), z: sz * (a + t / 2), y: up - 0.6, w: sx ? t : 2 * a + (sz ? 2 * t : 0), h: 1.2, d: sz ? t : 2 * a }); }
      add(boxes(steps), wall);
      add(new PlaneGeometry(2 * R + 1, 2 * R + 1).rotateX(-Math.PI / 2).translate(0, low, 0), paving, false);
      const joints: Slab[] = [], J = 3.1;
      for (let k = -Math.floor(R / J); k <= R / J; k++) joints.push({ x: k * J, y: low, w: 0.035, h: 0.006, d: 2 * R }, { z: k * J, y: low, w: 2 * R, h: 0.0062, d: 0.035 });
      add(boxes(joints), deep, false);
      const px = sheetSize(ctx.tier), k = px / Math.max(l.slabX, l.slabZ);
      print.map = painted(Math.round(l.slabX * k), Math.round(l.slabZ * k), (g, w, hh) => {
        g.setTransform(k, 0, 0, k, w / 2, hh / 2);
        g.textBaseline = 'top'; g.textAlign = 'left'; g.fillStyle = 'rgba(28,26,24,.62)';
        g.font = "800 0.17px 'JetBrains Mono'";
        for (let row = 0; row < l.rows; row++) for (let c = 0; c < l.cols; c++) g.fillText(squareName(row, c, l.rows), l.x(c) + 0.09, l.z(row) + 0.1);
        // Each goal edge is lettered, large, for the side that must reach it.
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(24,22,20,.8)'; g.font = "800 0.27px 'JetBrains Mono'"; g.letterSpacing = '0.06px';
        for (const [text, turn] of [['GOAL / CONCRETE', 0], ['GOAL / IRON', Math.PI]] as const) { g.save(); g.rotate(turn); g.fillText(text, 0, -Z + 0.225); g.restore(); }
        const random = seeded(8);
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(0,0,0,${random() * 0.7})`; g.fillRect((random() - 0.5) * l.slabX, (random() - 0.5) * l.slabZ, 0.008 + random() * 0.03, 0.008 + random() * 0.02); }
      });
      print.needsUpdate = true;
      const names = new Mesh(new PlaneGeometry(l.slabX, l.slabZ).rotateX(-Math.PI / 2).translate(0, 0.002, 0), print);
      names.receiveShadow = true;
      board.add(names);
    };
    await breathe();
    setBoard(layout, ctx.rules);

    const dust = new Dust(root, { dark: 0x3a3835, light: 0xc9c5bb, ground: 0xa09c93, cloud: new Color(0.5, 0.49, 0.46) });
    const stand = bin.add(new Stand(root, 0.014, `
      // A heavy orange frame with a hard black shadow.
      float f = abs(sdBox(p, h + .12)) - .05, s = abs(sdBox(p - .07, h + .12)) - .05;
      return vec4(mix(vec3(.006), vec3(1., .044, 0.), fill(f)), max(fill(f), fill(s)));`));
    const flash = bin.add(new Flash(root, `
      if (kind < .5) return vec4(0.);
      float s = 1. - pow(1. - t, 4.), d = sdBox(p, h * (.9 + .8 * s)), w = .16 * (1. - t);
      return vec4(vec3(1., .044, 0.), line(d, w) * (1. - t * t));`));
    const events = flashes(flash, () => layout, ctx.wake);

    return {
      root, pieces: 'solid', setBoard,
      piece(p) {
        const look = solidLook(p, { body: blocks[p.owner], edge: 0.014, detail: 1, select: ORANGE }), free = marks.attach(p, look.mesh), drop = look.dispose;
        return { ...look, highlight(level) { look.highlight!(level); stand.under(look.mesh, p, level); }, dispose() { stand.under(look.mesh, p, 0); free(); drop(); } };
      },
      marker: {
        // A form struck on the slab: whitewash inside a heavy black frame. To crush, a solid orange block with a cross knocked through it.
        glsl: `
          float d = sdBox(p, h - .02), a = fwidth(d) + 1e-5, grit = fract(sin(dot(floor(p * 60.), vec2(12.9, 78.2))) * 43758.5);
          float outer = smoothstep(a, -a, d), frame = outer - smoothstep(a, -a, d + mix(.13, .18, hot));
          vec3 c = mix(mix(vec3(.80, .78, .74), vec3(1., .044, 0.), hot * .85), vec3(.006), frame);
          c = mix(c, vec3(1., .044, 0.), crush);
          float x = min(abs(p.x - p.y), abs(p.x + p.y)) * .7071, cut = crush * smoothstep(-.09, -.15, d) * (1. - smoothstep(.05 - a, .05 + a, x));
          c = mix(c, vec3(.006), cut);
          float body = outer * mix(mix(.62, .96, max(frame, hot * .6)), .96, crush);
          return vec4(c, body * (1. - .16 * step(.86, grit)));`,
        arrow: { dark: 0xff3b00, light: 0xff3b00 },
      },
      gap: () => openSquare('#8f8b84', 0.36, 0),
      hole: (_at, i) => sign(i, '#050505', [ORANGE, '#f0ece2'], '#111111'),
      update(dt) { mist(fog, ctx.camera.pose.radius, 9, 80); marks.update(); stand.update(); const a = flash.update(dt), b = dust.update(dt); return a || b; },
      ...events,
      onLand(step) { events.onLand(step); const p = step.to; if (p.type !== 'cabeza' && !ctx.reducedMotion) dust.puff(layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2), (p.w * Q) / 2, (p.h * Q) / 2, 0.45 + 0.09 * p.w * p.h * p.z, 'dust'); },
      onCrush(step) { events.onCrush(step); const v = step.before.find((q) => q.id === step.crushes); if (v && !ctx.reducedMotion) dust.puff(...layout.centre(v), 0.45, 0.45, 1.1, 'crush', v.owner); },
      dispose() { clearOut(board); print.map?.dispose(); dust.dispose(); bin.dispose(); },
    };
  },
};
