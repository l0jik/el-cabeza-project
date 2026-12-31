/**
 * Cromo. The lit top of one enormous block of shungite in a dark studio, and pieces of
 * machined steel: mirror chrome against warm gunmetal. Everything rich in it is reflection.
 */
import '@fontsource/michroma/400.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import { Group, type Mesh } from 'three';
import type { Step } from '../../game/match';
import { Bin, castShadows, lamps, seeded } from '../../scene/kit';
import { Q } from '../../scene/layout';
import { solidLook } from '../../scene/looks';
import type { Piece } from '../../core/types';
import type { PieceLook, World, WorldScene } from '../../scene/world';
import { bore, shaft } from './cuts';
import { Sparks } from './sparks';
import { Steel } from './steel';
import { PULSE, RINGS, shungite, Stone, stoneUniforms } from './stone';
import { backdrop, softboxes } from './studio';
import { voice } from './voice';

const cromo: World = {
  id: 'cromo', name: 'Cromo',
  about: 'Steel and stone, quiet and exact',
  sides: { dark: 'Steel', light: 'Aluminum' },
  skin: {
    page: '#0b0b0c', ink: '#e6e8ec', soft: '#9b9fa7', panel: '#17181b', line: '#3a3c41', accent: '#d4d8de', onAccent: '#0d0e10',
    dark: '#b7ad9c', light: '#d9dde2',
    display: "'Michroma', 'Eurostile', 'Barlow', sans-serif", text: "'Barlow', system-ui, sans-serif",
    title: { weight: 400, tracking: '0.06em', upper: true }, radius: 3, scheme: 'dark',
  },
  swatch: ['#121315', '#564f45', '#8e939c', '#f2f3f5'],
  light: 'viewer', exposure: 1.1, camera: { maxPitch: 1.36 },
  voice,

  async create(ctx): Promise<WorldScene> {
    const bin = new Bin(), root = new Group(), u = stoneUniforms(), stone = bin.add(new Stone(u, await shungite())), steel = bin.add(new Steel(root, u, ctx.tier === 'low')), random = seeded(7);
    const sparks = bin.add(new Sparks(ctx.tier === 'low' ? 90 : 170, random));
    root.add(stone.root, sparks.root);
    ctx.scene.background = backdrop(random);
    ctx.scene.environment = softboxes(ctx.renderer);
    const lights = lamps({
      ambient: [0xffffff, 0.06], hemisphere: [0xe9eef5, 0x1a1a1a, 0.32], key: [0xffffff, 1.5], fill: [0xeef2f8, 0.3], back: [0xffffff, 0.3], softness: 3,
    }, ctx.layout, ctx.shadowSize);
    ctx.rig.add(lights);
    stone.setBoard(ctx.layout);
    let layout = ctx.layout;

    let time = 0, next = 0, ringing = 0, raking = 0, pieces: readonly Piece[] = [], gone: string | null = null, sweep: { from: number; s: number; peak: number } | null = null;
    /** Light raking across the stone, from a new side each time. */
    const rake = (peak: number, seconds: number) => {
      if (ctx.reducedMotion) return;
      const a = random() * 2 * Math.PI;
      u.sweep.value.set(Math.cos(a), Math.sin(a), 0, 0);
      sweep = { from: time, s: seconds, peak };
      ctx.wake();
    };
    rake(0.1, 3.2);
    /** Light runs out through the cuts from here: hot from a blow, or cool. */
    const run = (x: number, z: number, hot: number) => { u.pulse.value.set(x, z, time, hot); ringing = Math.max(ringing, time + PULSE); ctx.wake(); };
    /** Nobody was crushed after all, or it has been taken back. */
    const calm = () => { u.pulse.value.z = -99; sparks.root.visible = false; raking = 0; gone = null; };
    const back = (now: readonly Piece[]) => { if (gone && now.some((q) => q.id === gone)) calm(); };

    return {
      root, pieces: 'solid',
      setBoard(l) { layout = l; for (const h of u.hits.value) h.z = -99; calm(); stone.setBoard(l); castShadows(lights.key, l, ctx.shadowSize, 3); },
      piece(p): PieceLook {
        const look = solidLook(p, {
          body: steel.metal[p.owner], edge: 0.07, detail: 5, outline: { color: 0x050506, width: 0.011 },
          select: p.owner === 'light' ? 0xffffff : 0xffe3b8,
        });
        steel.reflect(look.mesh, (look.mesh.children[0] as Mesh).geometry, p.owner);
        return { ...look, dispose() { steel.forget(look.mesh); look.dispose(); } };
      },
      hole: (_at, index) => bore(index),
      gap: () => shaft(),
      marker: {
        // Light laid on the stone as a thin machined frame; a crush is a double frame, in red, with a cross cut through it.
        glsl: `
          vec2 b = h - .045; float d = sdBox(p, b), a = fwidth(d) + 1e-5;
          vec3 c = mix(vec3(.95, .965, 1.), vec3(1., .27, .17), crush);
          float frame = line(d, mix(.045, .06, crush) + .02 * hot), glow = exp(-abs(d) * 16.) * .22;
          float fill = smoothstep(a, -a, d) * mix(.2, .4, max(hot, crush * .5));
          float inner = crush * line(sdBox(p, b * .7), .026);
          vec2 q = abs(p); float cross_ = crush * line((q.x - q.y) * .7071, .045) * step(max(q.x, q.y), min(b.x, b.y));
          return vec4(c, max(max(frame * mix(.88, 1., hot), max(inner, cross_)), glow + fill));`,
        tint: { dark: 0xe6d3b0, light: 0xffffff },
      },
      update(dt) {
        time += dt;
        u.time.value = time;
        sparks.update(dt);
        if (raking && time > raking) { raking = 0; rake(0.2, 4.2); }
        if (sweep) {
          const t = (time - sweep.from) / sweep.s;
          u.sweep.value.z = -1.7 + 3.4 * t;
          u.sweep.value.w = t < 1 ? sweep.peak * Math.sin(Math.PI * t) : 0;
          if (t >= 1) sweep = null;
        }
        steel.follow();
        return sweep !== null || raking > 0 || sparks.alive || time < ringing;
      },
      onLift(step: Step) { raking = 0; back(step.after); },
      onPieces(now) { pieces = now; back(now); },
      onLand(step: Step) {
        pieces = step.after;
        // Sparks and heat say it better than a ring.
        if (step.crushes) return;
        const p = step.to, size = (Math.max(p.w, p.h) * Q) / 2;
        u.hits.value[next]!.set(layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2), time, size);
        next = (next + 1) % RINGS;
        // Counted in the world's own time, so a slow machine never stops with a ring half out.
        ringing = Math.max(ringing, time + 1.2 + 0.25 * size);
        ctx.wake();
      },
      onTurn(player) { raking = 0; if (player) rake(0.03, 1.9); },
      onCrush(step: Step) {
        const v = step.before.find((q) => q.id === step.crushes), p = step.to;
        if (!v) return;
        const x = layout.x(v.col + v.w / 2), z = layout.z(v.row + v.h / 2);
        if (!ctx.reducedMotion) sparks.fly(x, z, [x - layout.x(p.col), layout.x(p.col + p.w) - x, z - layout.z(p.row), layout.z(p.row + p.h) - z], layout);
        gone = v.id;
        run(x, z, 1);
      },
      onWin(winner) {
        // After a blow the light is still on its way. Otherwise it starts from the Cabeza that has arrived.
        const c = pieces.find((q) => q.type === 'cabeza' && q.owner === winner);
        if (time - u.pulse.value.z > PULSE && c) run(layout.x(c.col + c.w / 2), layout.z(c.row + c.h / 2), 0);
        if (!ctx.reducedMotion) { raking = time + 1.3; ctx.wake(); }
      },
      dispose() { lights.key.dispose(); bin.dispose(); },
    };
  },
};

export const worlds: Record<string, World> = { cromo };
