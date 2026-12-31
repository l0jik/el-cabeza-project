/**
 * Ultimate Fusion: Swiss measure, De Stijl structure, Brutalist mass. The board is a machine
 * bed of worn composite in raised channels, bolted into a charcoal frame on dark concrete.
 */
import '@fontsource/schibsted-grotesk/400.css';
import '@fontsource/schibsted-grotesk/500.css';
import '@fontsource/schibsted-grotesk/900.css';
import '@fontsource/martian-mono/400.css';
import '@fontsource/martian-mono/700.css';
import { Color, CylinderGeometry, Fog, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, type BufferGeometry } from 'three';
import { PIECE_NAMES } from '../../core/pieces';
import type { Ruleset } from '../../core/types';
import { asideOf } from '../../scene/crush';
import { Bin, lamps, painted, seeded, studio } from '../../scene/kit';
import { MARGIN, Q, SLAB, type Layout } from '../../scene/layout';
import { solidLook } from '../../scene/looks';
import type { World, WorldScene } from '../../scene/world';
import { press } from './crush';
import { bars, boxes, breathe, byPlace, castSkins, clearOut, Flash, flashes, fonts, letter, letterOf, markAtlas, Marks, mist, openSquare, sheetSize, sign, squareName, Stand, tiles, type Skin2, type Slab } from './parts';

const RED = '#c8160b', YELLOW = '#e3aa06', BONE = '#e8e4da';
const HEAD = "900 $px 'Schibsted Grotesk'", MONO = "700 $px 'Martian Mono'";

export const fusion: World = {
  id: 'fusion', name: 'Ultimate Fusion',
  about: 'Swiss, De Stijl and Brutalism in one machine',
  sides: { dark: 'Charcoal', light: 'Bone' },
  skin: {
    plate: true,
    page: '#3a3836', ink: '#f0ece2', soft: '#b9b3a7', panel: '#1f1e1c', line: '#e8e4da', accent: '#ff5a4a', onAccent: '#140403', dark: '#8d8980', light: '#efeadf',
    display: "'Schibsted Grotesk', 'Helvetica Neue', sans-serif", text: "'Schibsted Grotesk', 'Helvetica Neue', sans-serif",
    title: { weight: 900, tracking: '-0.03em', upper: true }, radius: 0, scheme: 'dark',
  },
  swatch: ['#3a3836', BONE, RED, YELLOW],
  light: 'place', exposure: 1.04, camera: { pitch: 0.82, maxPitch: 1.34 },
  voice: { substance: 'metal', pitch: 0.72, room: { seconds: 0.9, level: 0.2, tone: 0.45 }, ambience: 'none' },

  async create(ctx): Promise<WorldScene> {
    await fonts("900 40px 'Schibsted Grotesk'", "700 40px 'Martian Mono'", "400 40px 'Martian Mono'");
    const bin = new Bin(), root = new Group(), board = new Group(), size = ctx.tier === 'low' ? 256 : 512;
    let layout = ctx.layout;
    const air = new Color('#33312f');
    ctx.scene.background = air;
    const fog = ctx.scene.fog = new Fog(air, 20, 58);
    ctx.scene.environment = studio(ctx.renderer, 0x77777a, 0x33302c, [{ color: 0xfff3e0, level: 6, bearing: 55, height: 50, w: 7, h: 3 }, { color: 0xffffff, level: 4, bearing: -75, height: 22, w: 1.2, h: 9 }, { color: 0xdfe6f0, level: 3, bearing: 175, height: 32, w: 9, h: 1.6 }]);
    ctx.scene.environmentIntensity = 0.5;
    const light = lamps({ ambient: [0xfff4e6, 0.05], hemisphere: [0xfaf2e6, 0x3a3836, 0.14], key: [0xfff3e0, 1.2], fill: [0xdfe6f0, 0.1], back: [0xffe0b0, 0.14], from: [-7, 11, 4] }, layout, ctx.shadowSize);
    root.add(light, board);

    const [worn, poured, steel] = await castSkins(bin, size, [
      { seed: 41, low: [170, 162, 148], high: [236, 232, 223], pores: 160, relief: 1.5, scratches: 90 },
      { seed: 52, low: [44, 42, 40], high: [76, 73, 69], pores: 420, relief: 3 },
      { seed: 63, low: [34, 33, 31], high: [58, 56, 53], pores: 40, relief: 0.9, scratches: 140 },
    ]) as [Skin2, Skin2, Skin2];
    const std = (skin: Skin2, o: ConstructorParameters<typeof MeshStandardMaterial>[0] = {}) => bin.add(new MeshStandardMaterial({ ...skin, roughness: 0.85, ...o }));
    const bed = byPlace(std(worn, { roughness: 0.72 }), 1 / 3.1), ground = byPlace(std(poured, { roughness: 0.96 }), 1 / 5.3), frame = byPlace(std(steel, { roughness: 0.5, metalness: 0.5 }), 1 / 2.7);
    const channel = bin.add(new MeshStandardMaterial({ color: '#1d1c1b', roughness: 0.45, metalness: 0.5 })), hairline = bin.add(new MeshStandardMaterial({ color: YELLOW, roughness: 0.6 })), red = bin.add(new MeshStandardMaterial({ color: RED, roughness: 0.5 })), yellow = bin.add(new MeshStandardMaterial({ color: YELLOW, roughness: 0.5 })), bolt = bin.add(new MeshStandardMaterial({ color: '#8a867e', roughness: 0.35, metalness: 0.85 }));
    const blocks = { dark: std(steel, { roughness: 0.42, metalness: 0.55, envMapIntensity: 1.4 }), light: std(worn, { color: '#fffdf6', roughness: 0.8 }) };
    const plate = (ink: string, rule: string, head: string) => bin.add(new MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, roughness: 0.65, map: markAtlas(bin, (g, t) => {
      const k = letterOf(t), boss = t === 'cabeza';
      g.fillStyle = boss ? head : ink;
      letter(g, k, HEAD, boss ? 0.62 : 0.6, 0, boss ? 0 : -0.1, 0.72);
      if (boss) return;
      // Set like a printed index: letter, rule, name.
      g.fillStyle = rule; g.fillRect(-0.36, 0.17, 0.72, 0.035);
      g.fillStyle = ink; letter(g, PIECE_NAMES[t].name.toUpperCase(), MONO, 0.1, 0, 0.3, 0.72);
    }) }));
    await breathe();
    const marks = bin.add(new Marks({ dark: plate(YELLOW, RED, '#f0301e'), light: plate('#1b1a18', RED, RED) }));
    const print = bin.add(new MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, roughness: 0.9 })), stencil = bin.add(print.clone());

    const setBoard = (l: Layout, r: Ruleset) => {
      layout = l;
      clearOut(board);
      print.map?.dispose(); stencil.map?.dispose();
      const X = l.slabX / 2, Z = l.slabZ / 2, F = 0.42, low = -SLAB - 0.12, random = seeded(19), inX = l.width / 2;
      const add = (g: BufferGeometry, m: MeshStandardMaterial, cast = false) => { const o = new Mesh(g, m); o.receiveShadow = true; o.castShadow = cast; board.add(o); return o; };
      board.add(tiles(l, r, 0.02, 0.008, bed, (row, _c, rnd) => new Color().setScalar((row === 0 || row === l.rows - 1 ? 0.36 : 0.54) + rnd() * 0.05)));
      // The frame comes first: the shadow pass keeps the last picture it met, and must meet a live one before anything plain.
      const fy = low / 2 + 0.03, fh = -low + 0.06;
      add(boxes([{ x: -X - F / 2, y: fy, w: F, h: fh, d: 2 * (Z + F) }, { x: X + F / 2, y: fy, w: F, h: fh, d: 2 * (Z + F) }, { z: -Z - F / 2, y: fy, w: 2 * X, h: fh, d: F }, { z: Z + F / 2, y: fy, w: 2 * X, h: fh, d: F }]), frame, true);
      add(bars(l, 0.075, 0.055, 0.1), channel, true);
      add(bars(l, 0.012, 0.058, 0.012), hairline);
      // The margin, and what is under the squares.
      const mx = MARGIN, h = SLAB, y = -h / 2;
      add(boxes([{ x: -X + mx / 2, y, w: mx, h, d: 2 * Z }, { x: X - mx / 2, y, w: mx, h, d: 2 * Z }, { z: -Z + mx / 2, y, w: 2 * inX, h, d: mx }, { z: Z - mx / 2, y, w: 2 * inX, h, d: mx }]), bed);
      const under: Slab[] = r.missing.length ? [] : [{ y: -0.16, w: l.width, h: 0.1, d: l.depth }];
      if (r.missing.length) for (let row = 0; row < l.rows; row++) for (let c = 0; c < l.cols; c++) if (!r.missing.some((s) => s.row === row && s.col === c)) under.push({ x: l.x(c + 0.5), z: l.z(row + 0.5), y: -0.16, w: Q, h: 0.1, d: Q });
      if (under.length) add(boxes(under), channel);
      // Each goal edge carries a painted rail: red where Bone is going, yellow where Charcoal is.
      add(boxes([{ z: -Z + 0.19, y: 0.012, w: 2 * inX, h: 0.03, d: 0.17 }]), red);
      add(boxes([{ z: Z - 0.19, y: 0.012, w: 2 * inX, h: 0.03, d: 0.17 }]), yellow);
      add(boxes([{ x: -X - F / 2, y: 0.08, z: -l.depth * 0.16, w: 0.15, h: 0.1, d: l.depth * 0.3 }]), red, true);
      const bolts = new InstancedMesh(new CylinderGeometry(0.075, 0.085, 0.06, 6), bolt, 8), m = new Matrix4();
      [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [1, 0], [-1, 0.55]].forEach(([a, b], i) => bolts.setMatrixAt(i, m.makeRotationY(i).setPosition(a! * (X + F / 2), 0.085, b! * (Z + F / 2))));
      bolts.castShadow = true;
      board.add(bolts);

      // The floor: poured in bays, with what the machine needs painted on it.
      add(new PlaneGeometry(130, 130).rotateX(-Math.PI / 2).translate(0, low, 0), ground);
      const joints: Slab[] = [];
      for (let k = -4; k <= 4; k++) { const at = (k + 0.5) * 8.4; joints.push({ x: at, y: low, w: 0.05, h: 0.006, d: 130 }, { z: at, y: low, w: 130, h: 0.0062, d: 0.05 }); }
      add(boxes(joints), channel);
      const GX = X + F + 4.6, GZ = Z + F + 1.9, px = sheetSize(ctx.tier), k = px / (2 * Math.max(GX, GZ));
      stencil.map = painted(Math.round(2 * GX * k), Math.round(2 * GZ * k), (g, w, hh) => {
        g.setTransform(k, 0, 0, k, w / 2, hh / 2);
        const hazard = (x: number, z: number, a: number, b: number) => {
          g.save(); g.beginPath(); g.rect(x, z, a, b); g.clip();
          g.fillStyle = '#c99e12'; g.fillRect(x, z, a, b); g.fillStyle = '#161513';
          for (let s = -b; s < a + b + a; s += 0.44) { g.beginPath(); if (a > b) { g.moveTo(x + s, z + b); g.lineTo(x + s + 0.22, z + b); g.lineTo(x + s + 0.22 + b, z); g.lineTo(x + s + b, z); } g.fill(); }
          for (let s = -a; s < b + a && a <= b; s += 0.44) { g.beginPath(); g.moveTo(x, z + s + a); g.lineTo(x, z + s + a + 0.22); g.lineTo(x + a, z + s + 0.22); g.lineTo(x + a, z + s); g.fill(); }
          g.restore();
        };
        const gx = X + F + 0.42, gz = Z + F + 0.42;
        hazard(-X - F, -gz - 0.24, 2 * (X + F), 0.24); hazard(-X - F, gz, 2 * (X + F), 0.24); hazard(gx, -Z * 0.55, 0.24, Z + F + Z * 0.55);
        g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = '#c9c4b8';
        // Swiss, De Stijl and Brutalism each sign the floor; the count is this board's own.
        const u = Math.min(1, 0.25 + X / 7.6), tx = 0; let ty = 0.26;
        g.save(); g.translate(gx + 0.62 * u, -Z * 0.55); g.scale(u, u);
        for (const line of ['SWISS', 'STIJL', 'BRUT']) { g.font = "700 0.3px 'Martian Mono'"; g.fillText(line, tx, ty); ty += 0.42; }
        g.fillStyle = RED; g.fillRect(tx, ty - 0.16, 2.9, 0.09); ty += 1.3;
        g.fillStyle = '#c9c4b8'; g.font = "900 1.62px 'Schibsted Grotesk'"; g.letterSpacing = '-0.06px'; g.fillText(String(l.cols), tx - 0.08, ty); g.letterSpacing = '0px';
        ty += 0.4; g.font = "400 0.2px 'Martian Mono'"; g.fillText(`${l.cols} × ${l.rows}`, tx, ty);
        g.restore();
        // Feet and wheels have been over all of it.
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(0,0,0,${random() * 0.55})`; g.fillRect((random() - 0.5) * 2 * GX, (random() - 0.5) * 2 * GZ, 0.012 + random() ** 4 * 0.24, 0.01 + random() ** 3 * 0.05); }
        g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(-GX, -GZ, 2 * GX, 2 * GZ);
      });
      stencil.needsUpdate = true;
      add(new PlaneGeometry(2 * GX, 2 * GZ).rotateX(-Math.PI / 2).translate(0, low + 0.008, 0), stencil);
      const q = px / Math.max(l.width, l.depth);
      print.map = painted(Math.round(l.width * q), Math.round(l.depth * q), (g, w, hh) => {
        g.setTransform(q, 0, 0, q, w / 2, hh / 2);
        g.textAlign = 'right'; g.fillStyle = 'rgba(28,26,24,.56)'; g.font = "400 0.118px 'Martian Mono'";
        for (let row = 0; row < l.rows; row++) for (let c = 0; c < l.cols; c++) g.fillText(squareName(row, c, l.rows), l.x(c + 1) - 0.1, l.z(row + 1) - 0.1);
      });
      print.needsUpdate = true;
      add(new PlaneGeometry(l.width, l.depth).rotateX(-Math.PI / 2).translate(0, 0.002, 0), print);
    };
    await breathe();
    setBoard(layout, ctx.rules);

    const stand = bin.add(new Stand(root, 0.06, `
      // A black plate with hazard dashes along two sides and a red index at the left.
      float d = sdBox(p, h + .2), dash = step(.5, fract((p.x + p.y) * 3.6)) * fill(abs(abs(p.y) - h.y - .11) - .055);
      vec3 c = mix(vec3(.006), vec3(.86, .53, .012), dash);
      c = mix(c, vec3(.73, .022, .012), fill(abs(p.x + h.x + .11) - .055));
      return vec4(c, fill(d));`));
    const flash = bin.add(new Flash(root, `
      // Four jaws close on a landing; what a crush does is in crush.ts.
      if (kind > .5 && kind < 1.5) return vec4(0.);
      vec2 q = abs(p); float snap = t < .35 ? 1. - pow(1. - t / .35, 3.) : 1., fade = 1. - smoothstep(.6, 1., t);
      if (kind < .5) {
        vec2 c = h + .34 - .30 * snap; float arm = min(.34, min(h.x, h.y) * .7), d = sdBox(q - (c - vec2(arm, 0.) * .5), vec2(arm * .5, .035)), e = sdBox(q - (c - vec2(0., arm) * .5), vec2(.035, arm * .5));
        return vec4(.88, .54, .01, max(fill(d), fill(e)) * fade);
      }
      float s = 1. - pow(1. - t, 3.), d = sdBox(p, h * (.9 + .75 * s));
      return vec4(kind > 1.5 ? vec3(.88, .54, .01) : vec3(.75, .022, .012), line(d, .13 * (1. - t)));`));

    return {
      root, pieces: 'solid', setBoard, crush: press(ctx.reducedMotion, ctx.tier, { value: asideOf(light.key.position) }),
      piece(p) {
        const look = solidLook(p, { body: blocks[p.owner], edge: 0.024, detail: 1, select: YELLOW }), free = marks.attach(p, look.mesh), drop = look.dispose;
        return { ...look, highlight(level) { look.highlight!(level); stand.under(look.mesh, p, level); }, dispose() { stand.under(look.mesh, p, 0); free(); drop(); } };
      },
      marker: {
        // A painted plate runs out over the square, a coloured index along its edge.
        glsl: `
          float go = 1. - pow(1. - clamp(age / .26, 0., 1.), 3.);
          vec2 b = h - .055; float d = sdBox(p, b), a = fwidth(d) + 1e-5, body = smoothstep(a, -a, d) * step(p.x, -b.x + 2. * b.x * go);
          vec3 y = vec3(.86, .53, .012), r = vec3(.73, .022, .012), c = mix(y, r, crush), i = mix(r, y, crush);
          c = mix(c, i, 1. - smoothstep(.15 - a, .15 + a, p.x + b.x));
          float gap1 = smoothstep(.15, .15 + a, p.x + b.x) * (1. - smoothstep(.185, .185 + a, p.x + b.x));
          float edge = hot * smoothstep(-.055 - a, -.055 + a, d);
          float dash = step(.5, fract((p.x + p.y) * 3.2)) * smoothstep(b.y - .15, b.y - .15 + a, abs(p.y)) * step(.2, p.x + b.x);
          c = mix(c, vec3(.012), max(max(gap1, edge), dash * .9));
          // A crush is struck out from corner to corner.
          vec2 k = p - vec2(.093, 0.); float x = abs(abs(k.x) - abs(k.y)) * .7071;
          c = mix(c, vec3(.012), crush * step(.2, p.x + b.x) * (1. - smoothstep(.05 - a, .05 + a, x)) * step(abs(k.x), min(b.x, b.y)));
          return vec4(c, body * mix(.80, .97, max(hot, crush)));`,
        tint: { dark: 0xf2c21a, light: 0xf2c21a }, light: { dark: 0xe28600, light: 0xe28600 },
      },
      gap: () => openSquare('#5a5751', 0.47, 0),
      hole: (_at, i) => sign(i, '#080807', [RED, '#efe9dc'], '#1d1c1b'),
      update(dt) { mist(fog, ctx.camera.pose.radius, 6, 44); marks.update(); stand.update(); return flash.update(dt); },
      ...flashes(flash, () => layout, ctx.wake, [0.55, 0.9, 1.4]),
      dispose() { clearOut(board); print.map?.dispose(); stencil.map?.dispose(); bin.dispose(); },
    };
  },
};
