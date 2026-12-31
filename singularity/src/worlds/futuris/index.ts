/**
 * Futuris. A slab of machined glass in an empty blue-black void, and light drawn as
 * line. Pieces are smoked glass with luminous edges: you see the lattice through them.
 * A landing goes through the lattice by weight and throws sparks to its neighbours.
 */
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import {
  BackSide, BufferAttribute, BufferGeometry, Color, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, BoxGeometry, Vector3, type DirectionalLight, type HemisphereLight, type Object3D,
} from 'three';
import type { Piece, Player, Ruleset } from '../../core/types';
import type { Step } from '../../game/match';
import { Bin, castShadows, lamps, studio } from '../../scene/kit';
import { CUBE, Q, SLAB, type Layout } from '../../scene/layout';
import { bodyGeometry, release, shared } from '../../scene/looks';
import type { PieceLook, World, WorldScene } from '../../scene/world';
import { Arcs, gapBetween, type Style } from './arcs';
import { burst } from './burst';
import { crackOf, cracked, cubes, WHOLE } from './crack';
import { shaft, singularity } from './cuts';
import { edgesOf, farLine } from './edges';
import { Faults, type Level } from './faults';
import { haze } from './haze';
import { Lattice } from './lattice';
import { Inside, type Body } from './inside';
import { boxesOf, Layers, PART, type Layer } from './layers';
import { Scan } from './scan';
import { Shards } from './shards';

const CYAN = 0x4de8ff, ORANGE = 0xff8a34;
const GLASS: Record<Player, { color: number; roughness: number; metalness: number; emissive: number; level: number; line: number; bright: number }> = {
  dark: { color: 0x0d1116, roughness: 0.32, metalness: 0.35, emissive: CYAN, level: 0.022, line: CYAN, bright: 0.95 },
  light: { color: 0xe0ccb2, roughness: 0.42, metalness: 0.12, emissive: 0xffb454, level: 0.02, line: 0xd9661a, bright: 0.75 },
};
const WHITE = new Color(0xffffff);
/** How far a landing throws a spark, in scene units. */
const REACH = 4.2;
/** What a piece leaves behind as it lets go. */
const away = new Color(0x5f93a6);

const futuris: World = {
  id: 'futuris', name: 'Futuris',
  about: 'Smoked glass over a lattice of light',
  sides: { dark: 'Photon', light: 'Plasma' },
  skin: {
    page: '#0b0f14', ink: '#dff6ff', soft: '#8aa7b4', panel: '#10171e', line: '#24414c', accent: '#4de8ff', onAccent: '#04222a',
    dark: '#4de8ff', light: '#ffb454',
    display: "'Chakra Petch', 'IBM Plex Sans', sans-serif", text: "'IBM Plex Sans', system-ui, sans-serif",
    title: { weight: 500, tracking: '0.06em', upper: true }, radius: 4, scheme: 'dark',
  },
  swatch: ['#0b0f14', '#15313e', '#4de8ff', '#98a0a6'],
  light: 'viewer', exposure: 1.15, camera: { maxPitch: 1.36 },
  voice: { substance: 'digital', room: { seconds: 2.6, level: 0.3, tone: 0.4 }, ambience: 'hum' },

  create(ctx): WorldScene {
    const bin = new Bin(), root = new Group(), slab = new Group();
    ctx.scene.environment = studio(ctx.renderer, 0x05090d, 0x020304, [
      { color: 0xcfe9ff, level: 2.6, bearing: 35, height: 50, w: 7, h: 2 },
      { color: 0x6ad8ff, level: 1.4, bearing: -120, height: 25, w: 9, h: 1 },
      { color: 0xffe2c4, level: 0.6, bearing: 170, height: 40, w: 5, h: 3 },
    ]);
    ctx.scene.environmentIntensity = 0.9;
    const lights = lamps({
      ambient: [0xffffff, 0.16], hemisphere: [0x8fd8ff, 0x05070a, 0.24], key: [0xcfe9ff, 1.02], fill: [0xf2e0cc, 0.36], back: [0xdfe8ff, 0.18],
    }, ctx.layout, ctx.shadowSize);
    ctx.rig.add(lights);
    const grey = { value: 0 };
    root.add(bin.tree(haze(grey)), slab);

    const lattice = bin.add(new Lattice()), layers = new Layers(), arcs = bin.add(new Arcs(lattice.time)), scan = bin.add(new Scan()), inside = bin.add(new Inside()), shards = bin.add(new Shards(lattice.time));
    root.add(arcs.mesh, shards.mesh);
    ctx.scene.onBeforeRender = (_renderer, _scene, camera) => layers.order(camera);
    let glows: Layer[] = [];
    const a = new Vector3(), b = new Vector3(), tints = { dark: new Color(CYAN), light: new Color(ORANGE) };
    let layout = ctx.layout, pieces: readonly Piece[] = [], until = 0, last: Piece | null = null;
    /** Frames for as long as something shows, however slowly they come. */
    const show = (seconds: number) => { until = Math.max(until, lattice.time.value + seconds); ctx.wake(); };

    const setBoard = (l: Layout, rules: Ruleset) => {
      layout = l;
      arcs.quench();
      glows.forEach((g) => layers.drop(g));
      glows = [];
      castShadows(lights.key, l, ctx.shadowSize);
      slab.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); });
      slab.clear();
      lattice.setBoard(l.cols, l.rows, rules.blackHoles.map((s) => l.centre(s)));
      const body = new Mesh(new BoxGeometry(layout.slabX, SLAB, layout.slabZ), sides);
      body.position.y = -SLAB / 2;
      const top = new Mesh(new PlaneGeometry(layout.slabX, layout.slabZ).rotateX(-Math.PI / 2), face);
      top.position.y = 0.0005;
      body.receiveShadow = top.receiveShadow = true;
      const net = new Mesh(new PlaneGeometry(layout.slabX, layout.slabZ, layout.cols * 6, layout.rows * 6).rotateX(-Math.PI / 2), lattice.material);
      net.position.y = 0.006;
      net.renderOrder = -10;
      const x = layout.slabX / 2, z = layout.slabZ / 2, y = -SLAB, p: number[] = [];
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) p.push(a * x, 0, b * z, a * x, y, b * z);
      const rim = [[-x, -z], [x, -z], [x, z], [-x, z]] as const;
      for (const h of [0.001, y]) rim.forEach((c, i) => { const d = rim[(i + 1) % 4]!; p.push(c[0], h, c[1], d[0], h, d[1]); });
      const edges = new LineSegments(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3)), rimLine);
      slab.add(body, top, net, edges);
    };
    const sides = bin.add(new MeshStandardMaterial({ color: 0x11151c, roughness: 0.55, metalness: 0.3 }));
    const face = bin.add(new MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.52, metalness: 0.12, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 3 }));
    const rimLine = bin.add(new LineBasicMaterial({ color: 0x3f6472, transparent: true, opacity: 0.6 }));
    setBoard(ctx.layout, ctx.rules);

    /** As far back as a pixel's worth of its slope, so that a line along an edge is never broken by the glass beside it. */
    const back = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
    const glass = Object.fromEntries((['dark', 'light'] as const).map((side) => {
      const g = GLASS[side];
      return [side, {
        // Among the see-through things, though it shows nothing: with the solid ones it would come before the lattice, and no lattice would be seen behind a piece.
        depth: bin.add(cracked(new MeshBasicMaterial({ colorWrite: false, transparent: true, ...back }), 'futuris-depth', WHOLE)),
        body: scan.through(new MeshPhysicalMaterial({
          color: g.color, roughness: g.roughness, metalness: g.metalness, emissive: g.emissive, emissiveIntensity: g.level,
          transparent: true, opacity: side === 'dark' ? 0.77 : 0.838, clearcoat: 0.5, clearcoatRoughness: 0.2, depthWrite: false, ...back,
        }), g.line),
      }];
    }));

    // Never seen: it has the shaders for the small cubes made ready with all the others, before one is needed.
    const first: Piece = { id: 'first', type: 'turrito', owner: 'dark', row: 0, col: 0, w: 1, h: 1, z: 1 }, ready = cubes(first, glass.dark!.body, CYAN, crackOf(first));
    ready.visible = false;
    root.add(ready);

    const weigh = (p: Piece) => Math.log2(p.vox ? p.vox.split(';').length : p.w * p.h * p.z);
    /** Through the lattice, the squares round it, and out to the nearest pieces: more of everything for more weight. */
    const land = (step: Step) => {
      const p = last = step.to, m = weigh(p), disc = p.type === 'cabeza';
      pieces = step.after;
      show(lattice.hit(layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2), (p.w * Q) / 2, (p.h * Q) / 2, m, disc ? 0.3 : 0.7 + 0.12 * m, tints[p.owner], !disc && !ctx.reducedMotion));
      if (disc || ctx.reducedMotion) return;
      const x = layout.x(p.col + p.w / 2), z = layout.z(p.row + p.h / 2), hx = (p.w * CUBE) / 2, hz = (p.h * CUBE) / 2;
      show(shards.burst(x, z, hx, hz, tints[p.owner]));
      if (Math.random() < 0.6) show(shards.debris(x, z, hx, hz, m, tints[p.owner]));
      const near = pieces.filter((q) => q.id !== p.id).map((q) => ({ q, d: gapBetween(p, q, layout, a, b) })).filter((n) => n.d < REACH && n.d > 0.3).sort((x, y) => x.d - y.d);
      const count = m >= 3 ? 3 : m >= 1.5 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const other = near[i];
        if (other) gapBetween(p, other.q, layout, a, b);
        else {
          // Nobody near: it runs to ground at a crossing of the lattice.
          const right = Math.random() < 0.5, down = Math.random() < 0.5, far = 1 + Math.floor(Math.random() * (1 + m / 2));
          a.set(layout.x(p.col + (right ? p.w : 0)) + (right ? -0.1 : 0.1), 0.1 + 0.3 * Math.random(), layout.z(p.row + (down ? p.h : 0)) + (down ? -0.1 : 0.1));
          b.set(layout.x(p.col + (right ? p.w + far : -far)), 0.02, layout.z(p.row + (down ? p.h + far : -far)));
          if (Math.abs(b.x) > layout.width / 2 + 0.1 || Math.abs(b.z) > layout.depth / 2 + 0.1) continue;
        }
        show(arcs.strike(a, b, 0, i * 0.07));
      }
    };
    /** What goes wrong by itself; when is faults.ts's business. */
    const happen: ConstructorParameters<typeof Faults>[1] = (kind) => {
      const { cols, rows } = layout, some = (n: number) => Math.floor(Math.random() * n);
      if (kind === 'crawl') show(lattice.stray());
      else if (kind === 'sweep') show(lattice.sweep(some(8) * (Math.PI / 4)));
      else if (kind === 'tube') { const along = some(2) as 0 | 1; show(some(3) ? lattice.fail(along, 1 + some((along ? cols : rows) - 1)) : lattice.fail(2, some(rows))); }
      else if (pieces.length < 2) return;
      else if (kind === 'arc') {
        const p = pieces[some(pieces.length)]!, near = pieces.filter((q) => q !== p).map((q) => ({ q, d: gapBetween(p, q, layout, a, b) })).filter((n) => n.d > 0.3 && n.d < 1.4 * REACH), to = near[some(near.length)];
        if (to) { gapBetween(p, to.q, layout, a, b); show(arcs.strike(a, b, some(3) as Style)); }
      } else {
        // One in five goes through everything at once, the rest from neighbour to neighbour.
        if (!some(5)) { show(scan.run(lattice.time.value, layout.slabZ, some(2) ? 1 : -1)); return; }
        const left = [...pieces], run = left.splice(some(left.length), 1), far = (p: Piece, q: Piece) => Math.hypot(p.col + p.w / 2 - q.col - q.w / 2, p.row + p.h / 2 - q.row - q.h / 2);
        for (let n = 2 + some(5); n > 0 && left.length; n--) { const last = run.at(-1)!; left.sort((p, q) => far(p, last) - far(q, last)); run.push(left.shift()!); }
        show(inside.run(lattice.time.value, run.map((p) => p.id), 0.26 + 0.2 * Math.random(), some(5) < 3 ? 'break' : 'scan'));
      }
    };
    const faults = bin.add(new Faults(!ctx.reducedMotion, happen));
    faults.level = 'subtle';

    /** The board alone, and the light on it; the pieces keep their colours. */
    const paint = (mono: boolean) => {
      lattice.mono = mono;
      grey.value = mono ? 1 : 0;
      sides.color.set(mono ? 0x101012 : 0x11151c); face.color.set(mono ? 0x0c0c0e : 0x0b0f14); rimLine.color.set(mono ? 0x6c6c72 : 0x3f6472);
      const [hemisphere, key, fill, back] = lights.children.filter((o) => 'color' in o && !('isAmbientLight' in o)) as (DirectionalLight & HemisphereLight)[];
      hemisphere!.color.set(mono ? 0xd8d8de : 0x8fd8ff); key!.color.set(mono ? 0xf2f2f6 : 0xcfe9ff); fill!.color.set(mono ? 0xe2e2e8 : 0xf2e0cc); back!.color.set(mono ? 0xeceef2 : 0xdfe8ff);
    };
    let board = 'blue';

    return {
      root, pieces: 'solid', setBoard, crush: burst(ctx.reducedMotion, ctx.tier, { dark: CYAN, light: ORANGE }),
      piece(p): PieceLook {
        const g = GLASS[p.owner], mats = glass[p.owner]!, edge = 0.03, geometry = bodyGeometry(p, { edge, detail: 3 }), mesh = new Group();
        const part = <T extends Object3D>(o: T, n: number): T => { o.userData['part'] = n; return o; };
        const front = part(new Mesh(geometry, mats.depth), PART.depth), body = part(new Mesh(geometry, mats.body), PART.glass);
        body.castShadow = true;
        const wire = shared(`fw|${p.type === 'cabeza' ? 'disc' : `${p.w}x${p.h}x${p.z}|${p.vox ?? ''}`}`, () => edgesOf(p));
        const crack = crackOf(p), line = cracked(new LineBasicMaterial({ color: g.line, transparent: true, opacity: g.bright }), 'futuris-line', crack, true), lines = part(new LineSegments(wire, line), PART.lines), dim = cracked(farLine(g.line), 'futuris-far', crack, true);
        mesh.add(part(new LineSegments(wire, dim), PART.far), front, body, lines);
        const base = new Color(g.line), own: Body = { piece: p, hull: body, depth: front, glass: mats.body, behind: mats.depth, line: g.line, crack }, layer: Layer = { root: mesh, boxes: boxesOf(p) };
        inside.enter(own);
        layers.add(layer);
        let halo: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
        return {
          mesh, materials: [line, dim],
          highlight(l) {
            line.color.copy(base).lerp(WHITE, l * 0.4); line.opacity = l ? 1 : g.bright; dim.color.copy(line.color);
            if (l && !halo) { halo = part(new Mesh(bodyGeometry(p, { edge, detail: 3, grow: 0.04 }), new MeshBasicMaterial({ side: BackSide, toneMapped: false, transparent: true })), PART.halo); mesh.add(halo); }
            if (!halo) return;
            halo.visible = l > 0;
            halo.material.color.copy(base).lerp(WHITE, 0.55).multiplyScalar(l === 2 ? 1 : 0.4);
          },
          dispose() { inside.leave(own); layers.drop(layer); release(geometry); release(wire); line.dispose(); dim.dispose(); if (halo) { release(halo.geometry); halo.material.dispose(); } },
        };
      },
      hole(_at, index) { const { root, glow } = singularity(index); layers.add(glow); glows.push(glow); return root; },
      gap: () => shaft(),
      marker: {
        // A targeting reticle: four brackets that slide in, blink once and lock. On a Cabeza it closes: a full frame, and a cross through it.
        glsl: `
          float t = clamp(age / .16, 0., 1.); t = t < .5 ? 16. * pow(t, 5.) : 1. - pow(-2. * t + 2., 5.) / 2.;
          vec2 q = abs(p), c = h * mix(1.1, 1., t); vec2 arm = h * .44;
          float w = mix(.034, .04, crush), d = min(max(abs(q.x - c.x), max(q.y - c.y, c.y - arm.y - q.y)), max(abs(q.y - c.y), max(q.x - c.x, c.x - arm.x - q.x)));
          float inside = sdBox(p, h), in2 = abs(sdBox(p, h * .74)), x = max(abs(q.x - q.y) * .7071, max(q.x, q.y) - min(h.x, h.y) * .97);
          d = mix(d, min(d, min(in2 + .006, max(x, 0.))), crush);
          float core = line(d, w), halo = exp(-max(d, 0.) * 26.) * .5;
          float b = age > .16 && age < .30 ? 1. - .85 * sin(3.1416 * (age - .16) / .14) : 1.;
          vec3 tint = mix(vec3(.16, .85, 1.), vec3(1., .17, .10), crush);
          float body = smoothstep(.02, -.02, inside) * mix(.15, .34, max(hot, crush * .8));
          return vec4(mix(tint, vec3(1.), core * (mix(.6, .1, crush) + .4 * hot)), max(core, halo * mix(.7, 1., hot) + body) * b);`,
        tint: { dark: CYAN, light: 0xffb454 },
      },
      update(dt) {
        const now = lattice.time.value += dt;
        lattice.tick();
        arcs.tick();
        scan.tick(now);
        inside.tick(now);
        shards.tick();
        return now < until;
      },
      onLift(step) {
        const p = step.from;
        if (p.type !== 'cabeza' && !ctx.reducedMotion) show(shards.burst(layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2), (p.w * CUBE) / 2, (p.h * CUBE) / 2, away));
      },
      onLand: land,
      onPieces(now) { pieces = now; },
      onWin(winner) {
        if (ctx.reducedMotion) return;
        if (last) show(lattice.hit(layout.x(last.col + last.w / 2), layout.z(last.row + last.h / 2), (last.w * Q) / 2, (last.h * Q) / 2, 7, 0.9, tints[winner], true));
        show(scan.run(lattice.time.value, layout.slabZ, winner === 'light' ? -1 : 1));
      },
      options: [
        { id: 'board', label: 'Board', choices: [{ value: 'blue', label: 'Blue light' }, { value: 'mono', label: 'Black and white' }], get value() { return board; }, set(v) { board = v === 'mono' ? 'mono' : 'blue'; paint(board === 'mono'); ctx.wake(); } },
        { id: 'faults', label: 'Glitches', choices: [{ value: 'off', label: 'Off' }, { value: 'subtle', label: 'Now and then' }, { value: 'full', label: 'Often' }], get value() { return faults.level; }, set(v) { faults.level = (v === 'off' || v === 'full' ? v : 'subtle') satisfies Level; } },
      ],
      dispose() { lights.key.dispose(); bin.dispose(); slab.traverse((o) => (o as Mesh).geometry?.dispose()); },
    };
  },
};

export const worlds: Record<string, World> = { futuris };
