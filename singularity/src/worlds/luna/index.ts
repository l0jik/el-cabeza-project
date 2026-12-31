/**
 * Luna. The game as a moon base: the board is levelled ground, every piece a building, each side's
 * joined by inflatable corridors that are laid again after every move. A low sun, long shadows, the Earth.
 */
import { breathe } from '../../scene/pace';
import '@fontsource/jost/400.css';
import '@fontsource/jost/600.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import { Color, DirectionalLight, Group, HemisphereLight, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, TextureLoader, Vector3, type PerspectiveCamera } from 'three';
import { parseVox } from '../../core/poses';
import type { Piece, Ruleset } from '../../core/types';
import type { Step } from '../../game/match';
import { asideOf } from '../../scene/crush';
import { Bin, castShadows, hash, LEGACY, studio } from '../../scene/kit';
import type { Layout } from '../../scene/layout';
import type { World, WorldScene } from '../../scene/world';
import groundUrl from './assets/regolith.jpg';
import { Base } from './base';
import { Buildings } from './buildings';
import { Corridors } from './corridors';
import { crush } from './crush';
import { Dust } from './dust';
import { collapse, well } from './pits';
import { createSky, EARTH } from './sky';
import { Terrain } from './terrain';

/** Twenty degrees up, a little to the viewer's side, so the faces turned to the light player are lit too. */
const SUN = new Vector3(-12, 4.9, 4.6).normalize();
/** After the last move or touch the base stays alive this many seconds, then rests. */
const LIVELY = 24;
/** Milliseconds between pictures while only the rover moves: about a pixel a step, a sixth of the work. */
const PACE = 90;

const luna: World = {
  id: 'luna', name: 'Luna',
  about: 'A moon base under the Earth, its corridors laid again every move',
  sides: { dark: 'Mare', light: 'Terra' },
  skin: {
    plate: true,
    page: '#05070b', ink: '#e8ecf2', soft: '#9aa6b6', panel: '#11151c', line: '#2f3745', accent: '#ff7a1a', onAccent: '#0b0d12',
    dark: '#e0b030', light: '#ff8d3a',
    display: "'Jost', 'Futura', 'Century Gothic', sans-serif", text: "'IBM Plex Sans', system-ui, sans-serif",
    title: { weight: 600, tracking: '0.22em', upper: true }, radius: 6, scheme: 'dark',
  },
  swatch: ['#05070b', '#6f6c66', '#eceef0', '#ff7a1a'],
  light: 'place', exposure: 1.05,
  camera: { maxPitch: 1.42, zoomMin: 5, clearance: 0.6, free: { reach: 40, low: -1, high: 8, zoomMax: 70 }, walls: { x: 60, z: 60, low: -10, high: 150 }, room: { radius: 27, pitch: 1.2 } },
  voice: { substance: 'dust', pitch: 0.85, room: { seconds: 0.7, level: 0.16, tone: 0.6 }, ambience: 'vacuum' },

  async create(ctx): Promise<WorldScene> {
    const bin = new Bin(), root = new Group();
    const ground = await new TextureLoader().loadAsync(groundUrl);
    ground.wrapS = ground.wrapT = RepeatWrapping;
    ground.minFilter = LinearMipmapLinearFilter; ground.magFilter = LinearFilter;
    ground.anisotropy = 8;
    const sky = bin.add(await createSky(ground, SUN, ctx.tier === 'low' ? 1500 : 2600, ctx.renderer.getPixelRatio()));
    bin.add(ground);
    ctx.scene.background = new Color(0x000000);
    // What the shadows see: sunlit dust below, a black sky with the Earth in it.
    ctx.scene.environment = studio(ctx.renderer, 0x010204, 0x5a5650, [{ color: 0x9cc4ff, level: 5, bearing: 195, height: 8, w: 1.6, h: 1.6 }, { color: 0xfff0dd, level: 2.2, bearing: -69, height: 21, w: 3, h: 3 }]);
    ctx.scene.environmentIntensity = 0.62;

    const sun = new DirectionalLight(0xfff1df, 1.75 * LEGACY), shine = new DirectionalLight(0x8fb4ff, 0.16 * LEGACY);
    sun.position.copy(SUN).multiplyScalar(25);
    shine.position.copy(EARTH).multiplyScalar(20).setY(12);
    root.add(sky.root, sun, shine, new HemisphereLight(0x2a3850, 0x3a3733, 0.62 * LEGACY));

    const buildings = bin.add(new Buildings()), corridors = bin.add(new Corridors(buildings.paint, ctx.reducedMotion)), dust = bin.add(new Dust());
    root.add(corridors.root, dust.points);

    let layout = ctx.layout, rules = ctx.rules, terrain!: Terrain, base!: Base, pieces: readonly Piece[] = [], time = 0, lively = 0, won: 'dark' | 'light' | null = null, fresh = true, theta = 0, timer = 0, flying = 0;
    const next = () => { timer = 0; ctx.wake(); }, stir = (seconds: number) => { lively = Math.max(lively, performance.now() + seconds * 1000); };
    let dim = 1;
    const shade = () => { terrain.dim.value = sky.dim.value = dim; base.dim(dim); };
    /** The ground and all that stands on it, for a board of this size. */
    const lay = function* (l: Layout): Generator<void> {
      const made = new Terrain(l, ctx.tier), camp = new Base(made);
      yield* made.build(SUN, ground);
      yield* camp.build(l, SUN, ctx.tier);
      base?.dispose(); terrain?.mesh.removeFromParent(); terrain?.dispose();
      terrain = made; base = camp;
      shade();
      root.add(terrain.mesh, base.root);
      castShadows(sun, l, ctx.shadowSize, 1.4, Math.max(11.5, l.span * 0.72 + 2.5));
      // On the Moon they would be black. Here the squares and the pieces in them must stay easy to read.
      sun.shadow.intensity = 0.66;
    };
    const setBoard = (l: Layout, r: Ruleset) => {
      const same = l.rows === layout.rows && l.cols === layout.cols;
      layout = l; rules = r; fresh = true;
      if (!same) { const all = lay(l); while (!all.next().done); }
    };
    // On the way in there is something else on the screen, which must keep moving.
    for (let all = lay(layout), from = performance.now(); !all.next().done;) if (performance.now() - from > 12) { await breathe(); from = performance.now(); }

    /** The ground, the corridors and the roofs, as the pieces now stand. */
    const settle = (now: readonly Piece[], at_once: boolean) => {
      pieces = now;
      terrain.settle(pieces);
      corridors.lay(pieces, rules, layout, terrain.heightAt, at_once);
      const under = covered(pieces);
      for (const b of buildings.live) { const alone = corridors.plan!.stranded.includes(b.piece.id); if (b.roof) b.roof.visible = !under.has(b.piece.id); b.adrift(alone); b.still(true); }
      stir(LIVELY);
      ctx.reshade();
    };

    return {
      root, pieces: 'upright', setBoard,
      heightAt: (x, z) => terrain.heightAt(x, z),
      crush: crush(ctx.reducedMotion, ctx.tier, { value: asideOf(SUN) }),
      piece: (p) => buildings.make(p),
      hole: (_at, index) => well(index, SUN),
      gap: (at) => collapse(SUN, (hash(`${at.row},${at.col}`) % 97) + 1),
      marker: {
        // A landing pad set out in light: a fine edge, heavy corners. A crush is struck through in warning orange.
        glsl: `
          vec2 b = h - .03; float d = sdBox(p, b), a = fwidth(d) + 1e-5, w = mix(.042, .055, crush);
          vec3 c = mix(mix(vec3(.50, .82, 1.), vec3(.88, .97, 1.), hot), vec3(1., .33, .13), crush);
          float edge = line(d, w), arm = min(b.x, b.y) * .44;
          vec2 q = b - abs(p); float corner = line(d, w * 2.3) * step(max(q.x, q.y), max(arm, 0.) + min(q.x, q.y));
          float fill = smoothstep(a, -a, d) * mix(.24, .42, max(hot, crush * .5));
          vec2 k = abs(p); float x = crush * line((k.x - k.y) * .7071, .055) * step(max(k.x, k.y), min(b.x, b.y));
          return vec4(c, max(max(edge * .92, corner), max(x, fill)));`,
        tint: { dark: 0xe8b22a, light: 0xff7a1a },
      },
      update(dt) {
        time += dt;
        const camera: PerspectiveCamera = ctx.camera.camera, floor = terrain.heightAt(camera.position.x, camera.position.z) + 0.9;
        if (camera.position.y < floor) { camera.position.y = floor; camera.updateMatrixWorld(); }
        if (ctx.camera.pose.theta !== theta) { theta = ctx.camera.pose.theta; stir(6); }
        sky.follow(camera, theta);
        dust.tick(time, camera, ctx.renderer.domElement.height);
        let busy = false;
        if (corridors.update(dt)) { busy = true; ctx.reshade(); }
        for (const side of ['light', 'dark'] as const) {
          const v = buildings.all[side], to = won === side ? 1 : 0;
          if (v.value !== to) { v.value = to > v.value ? Math.min(1, v.value + dt / 1.6) : 0; busy = true; }
        }
        if (!ctx.reducedMotion && ctx.tier !== 'low' && performance.now() < lively) { base.drive(dt); if (!timer) timer = window.setTimeout(next, PACE); }
        return busy || time < flying;
      },
      onLift(step: Step) {
        corridors.deflate(step.from.owner);
        for (const b of buildings.live) if (b.piece.id === step.id) b.still(false);
      },
      onLand(step: Step) {
        settle(step.after, false);
        const p = step.to, [x, z] = [layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2)];
        if (p.type !== 'cabeza' && !ctx.reducedMotion) { dust.kick(p, layout, terrain.heightAt(x, z), time, (ctx.tier === 'low' ? 14 : 30) + 4 * p.w * p.h); flying = time + 1.9; }
      },
      onCrush(step: Step) {
        const p = step.before.find((q) => q.id === step.crushes);
        if (p && !ctx.reducedMotion) dust.kick(p, layout, terrain.heightAt(layout.x(p.col + 0.5), layout.z(p.row + 0.5)), time, 70, 1.7);
        flying = time + 1.9;
      },
      onTurn(player) { if (player) won = null; },
      onWin(winner) { won = winner; ctx.wake(); },
      onPieces(now) { settle(now, fresh || ctx.reducedMotion); fresh = now.length === 0; },
      object: (ray) => base.object(ray, () => { stir(LIVELY); ctx.wake(); }),
      setFocus(on) { dim = on ? 0.32 : 1; shade(); ctx.wake(); },
      dispose() { clearTimeout(timer); base.dispose(); terrain.dispose(); sun.dispose(); bin.dispose(); },
    };
  },
};

export const worlds: Record<string, World> = { luna };

/** Pieces with another standing over some part of them: no room there for a dish. */
function covered(pieces: readonly Piece[]): Set<string> {
  const at = new Map<string, string>(), out = new Set<string>();
  const cubes = (p: Piece): (readonly [number, number, number])[] => p.vox ? parseVox(p.vox) : Array.from({ length: p.w * p.h * p.z }, (_, i) => [i % p.w, Math.floor(i / p.w) % p.h, Math.floor(i / (p.w * p.h))] as const);
  for (const p of pieces) for (const [x, y, l] of cubes(p)) at.set(`${p.row + y},${p.col + x},${l}`, p.id);
  for (const p of pieces) for (const [x, y, l] of cubes(p)) { const above = at.get(`${p.row + y},${p.col + x},${l + 1}`); if (above && above !== p.id) out.add(p.id); }
  return out;
}
