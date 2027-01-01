/**
 * Noir. An American city about 1947, past midnight, in the rain, on black-and-white film. The board is a
 * few wet blocks of it and the pieces are its buildings. One thing has a colour: the hotel's sign.
 */
import { breathe } from '../../scene/pace';
import '@fontsource/bebas-neue/400.css';
import '@fontsource/courier-prime/400.css';
import '@fontsource/courier-prime/700.css';
import {
  BackSide, BoxGeometry, CylinderGeometry, DataTexture, Group, HemisphereLight, Mesh, MeshBasicMaterial, PlaneGeometry, RGBAFormat, RepeatWrapping,
  ShaderMaterial, Vector2, FogExp2, LinearFilter, LinearMipmapLinearFilter, type BufferGeometry, type Material,
} from 'three';
import type { Piece, Ruleset } from '../../core/types';
import type { Step } from '../../game/match';
import { asideOf } from '../../scene/crush';
import { Bin, disposeTree, lamps as lampset, LEGACY, noiseField, seeded, studio } from '../../scene/kit';
import { Q, type Layout } from '../../scene/layout';
import { bodyGeometry, release } from '../../scene/looks';
import type { PieceLook, World, WorldScene } from '../../scene/world';
import { building, newsstand } from './buildings';
import { AVENUE, buildCity, type City } from './city';
import { parked, Traffic } from './cars';
import { crush } from './crush';
import { M, Mason } from './mason';
import { blocks, blocksMirror, ground, HITS, makeShared, masonry, masonryMirror, NOIR_FOG } from './material';
import { pool } from './pool';
import { printSheet } from './print';
import { beams, film, halos, rain, sky, steam } from './weather';
import { voice } from './voice';

const PIT = 0.9, AIR = 0.021;

const noir: World = {
  id: 'noir', name: 'Noir',
  about: 'Rain on a 1940s city at night, in black and white',
  sides: { dark: 'Shadow', light: 'Silver' },
  skin: {
    plate: true,
    page: '#0b0b0c', ink: '#ececec', soft: '#a2a2a2', panel: '#121213', line: '#3b3b3c', accent: '#f2f2f2', onAccent: '#0b0b0c',
    dark: '#8a8a8a', light: '#ffffff',
    display: "'Bebas Neue', 'Oswald', Impact, sans-serif", text: "'Courier Prime', 'Courier New', monospace",
    title: { weight: 400, tracking: '0.08em', upper: true }, radius: 0, scheme: 'dark',
  },
  swatch: ['#0b0b0c', '#2b2b2b', '#c4c4c4', '#ff2a2a'],
  light: 'place',
  exposure: 1.05,
  camera: { maxPitch: 1.42, zoomMin: 5, free: { reach: 26, low: -0.4, high: 6, zoomMax: 48 }, clearance: 0.45 },
  voice,

  async create(ctx): Promise<WorldScene> {
    const bin = new Bin(), root = new Group(), shared = makeShared(), low = ctx.tier === 'low', random = seeded(41);
    const print = bin.add(await printSheet());
    shared.print.value = print;
    shared.grain.value = bin.add(grainMap());

    ctx.scene.background = NOIR_FOG.clone();
    ctx.scene.fog = new FogExp2(NOIR_FOG, AIR);
    ctx.scene.environment = studio(ctx.renderer, 0x08080a, 0x010101, [
      { color: 0xf4f6ff, level: 1.6, bearing: -40, height: 48, w: 5, h: 5 },
      { color: 0xffffff, level: 0.35, bearing: 120, height: 12, w: 18, h: 3 },
      { color: 0xffffff, level: 0.35, bearing: -120, height: 10, w: 18, h: 3 },
    ]);
    const light = lampset({ hemisphere: [0x6a6a70, 0x0c0c0c, 0.26], key: [0xf6f7ff, 1.6], fill: [0xcfd4dc, 0.1], back: [0xffffff, 0.4], from: [-7, 11, 5], softness: 1.6 }, ctx.layout, ctx.shadowSize);
    const hemisphere = light.children.find((o): o is HemisphereLight => o instanceof HemisphereLight)!;
    root.add(light);

    await breathe();
    const wall = bin.add(masonry(shared)), scenery = bin.add(masonry(shared, true)), towers = bin.add(blocks(shared));
    const wallMirror = low ? null : bin.add(masonryMirror(shared)), towersMirror = low ? null : bin.add(blocksMirror(shared));
    const floor = new Mesh(new PlaneGeometry(1, 1), bin.add(ground(shared, !low)));
    floor.receiveShadow = true;
    floor.renderOrder = 2;
    floor.frustumCulled = false;
    const world = new Group();
    root.add(world, floor);

    const traffic = new Traffic(scenery, shared, ctx.layout, random);
    root.add(traffic.object);
    const above = sky(shared.time, shared.flash, { low: 0x232325, high: 0x060607, moon: 0xffffff, at: [-0.45, 0.42, -0.78], cloud: 0x2a2a2c });
    // A tall narrow window stands further off: the air thins with the distance, or the board would drown in it.
    const fog = ctx.scene.fog as FogExp2;
    above.onBeforeRender = (_r, _s, camera) => { fog.density = AIR * Math.min(1, 17 / camera.position.length()); };
    root.add(above);
    root.add(beams([[-34, -40], [30, -46], [-6, 54]], shared.time, 0xffffff, 0.16));
    root.add(film(shared.time, ctx.renderer, { corners: 0.72, from: 0.5, grain: 0.1, still: ctx.reducedMotion }));

    const area = new Vector2();
    root.add(rain({ time: shared.time, count: low ? 500 : 1300, half: area, top: 9, floor: 0, tint: 0xb8b8b8, alpha: 0.3, speed: 8.5 }));
    let city: City | null = null, air: Group | null = null, layout = ctx.layout, rules = ctx.rules, pieces: readonly Piece[] = [];

    const setBoard = (l: Layout, r: Ruleset) => {
      const resized = !city || l.slabX !== layout.slabX || l.slabZ !== layout.slabZ;
      layout = l; rules = r;
      shared.slab.value.set(l.slabX / 2, l.slabZ / 2);
      shared.size.value.set(l.cols, l.rows);
      shared.special.value?.dispose();
      const data = new Uint8Array(l.cols * l.rows * 4);
      for (const s of r.missing) data[(s.row * l.cols + s.col) * 4] = 255;
      for (const s of r.blackHoles) data[(s.row * l.cols + s.col) * 4 + 1] = 255;
      shared.special.value = new DataTexture(data, l.cols, l.rows, RGBAFormat);
      shared.special.value.needsUpdate = true;
      traffic.survey(l, r, pieces);
      if (!resized) return;
      city?.dispose();
      if (air) { air.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); (m.material as Material | undefined)?.dispose(); }); air.removeFromParent(); }
      city = buildCity(l, shared, { blocks: towers, blocksMirror: towersMirror, masonry: scenery, masonryMirror: wallMirror }, ctx.tier);
      world.add(city.root);
      city.root.add(parked(l, scenery, seeded(9), low ? 6 : 14));
      floor.geometry.dispose();
      floor.geometry = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).scale(260, 1, 260);
      area.set(l.slabX / 2 + 5, l.slabZ / 2 + 5);
      air = new Group();
      const x = l.slabX / 2 + AVENUE * 0.5, z = l.slabZ / 2 + AVENUE * 0.5;
      air.add(halos(city.lamps.map(([a, b, k]) => [a, 0.43 * k, b, 0.42 * k] as const), 0xffffff, 0.75));
      air.add(steam([[x, 0, z * 0.42], [-x * 0.98, 0, -z * 0.55], [x * 0.3, 0, -z]], shared.time, 0xb0b0b0, 0.42));
      root.add(air);
    };
    setBoard(ctx.layout, ctx.rules);

    const stands = new Map<string, BufferGeometry>();
    const stand = (owner: Piece['owner']) => { let g = stands.get(owner); if (!g) stands.set(owner, (g = bin.add(newsstand(owner)))); return g; };
    // The red never leaves the city: it moves to another of the light side's buildings if the first is not in play.
    let hotel: string | null = null;
    const signed = (p: Piece): boolean => {
      if (p.owner !== 'light' || p.type === 'cabeza') return false;
      const mine = pieces.filter((q) => q.owner === 'light' && q.type !== 'cabeza');
      if (!hotel || (mine.length && !mine.some((q) => q.id === hotel))) hotel = (mine.find((q) => q.type === 'flaco') ?? mine.find((q) => q.type === 'chato') ?? mine[0])?.id ?? (p.type === 'flaco' ? p.id : null);
      return hotel === p.id;
    };

    let next = 0, thunder = ctx.reducedMotion ? Infinity : 14 + random() * 20, struck = -9, again = Infinity;
    const strike = (after = 0) => { if (!ctx.reducedMotion) struck = shared.time.value + after; };
    const splash = (step: Step) => {
      const p = step.to;
      shared.hits.value[next]!.set(layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2), shared.time.value, (Math.min(p.w, p.h) * Q) / 2 - 0.1);
      next = (next + 1) % HITS;
      ctx.wake(1.7);
    };

    return {
      root, pieces: 'upright', setBoard,
      piece(p): PieceLook {
        // On a large board every building is far off, and where the device is slow as plain as its image in the street always is.
        const mesh = new Group(), cabeza = p.type === 'cabeza', sign = signed(p), plain = ctx.tier === 'low' && layout.span > 15, geometry = cabeza ? stand(p.owner) : building(p, sign, plain);
        const body = new Mesh(geometry, wall), painted = cabeza || plain || !wallMirror ? geometry : building(p, sign, true);
        body.castShadow = body.receiveShadow = true;
        mesh.add(body);
        if (wallMirror) {
          const image = new Mesh(painted, wallMirror);
          image.frustumCulled = false;
          image.renderOrder = 1;
          mesh.add(image);
        }
        // Chosen: a double rule round it, like a title card's, that reads against pale stone and black brick, and a lamp's light at its foot.
        const rule = (grow: number, color: number) => { const o = new Mesh(bodyGeometry(p, { edge: 0.02, detail: 1, grow }), new MeshBasicMaterial({ color, side: BackSide, toneMapped: false })); o.visible = false; mesh.add(o); return o; };
        const gap = rule(0.026, 0x000000), shell = rule(0.066, 0xffffff), glow = pool(p, 0xffffff, 0.014);
        mesh.add(glow);
        return {
          mesh, materials: [shell.material],
          highlight(l) { gap.visible = shell.visible = l > 0; shell.material.color.setScalar(l === 2 ? 1 : 0.42); glow.shine(l === 2 ? 0.5 : l * 0.16); },
          dispose() { if (!cabeza) geometry.dispose(); if (painted !== geometry) painted.dispose(); for (const o of [gap, shell]) { release(o.geometry); o.material.dispose(); } glow.geometry.dispose(); glow.material.dispose(); },
        };
      },
      marker: {
        glow: true, animated: false,
        // A lamp's pool on the asphalt and its bright kerb; a crush is chalked off with a cross, in the sign's red.
        glsl: `
          float d = sdBox(p, h - .05), r = length(p / h);
          vec3 c = mix(vec3(.95), vec3(1., .035, .025), crush);
          float pool = exp(-r * r * 1.5) * mix(.34, .62, hot) * smoothstep(.02, -.05, d);
          vec2 q = h - .05 - abs(p); float corner = step(min(h.x, h.y) * .42, max(h.x - abs(p.x), h.y - abs(p.y)));
          float edge = line(d, mix(.03, .045, max(hot, crush))) * mix(1. - .72 * step(.5, corner) * step(.36, max(q.x, q.y)), 1., max(crush, hot));
          float s = min(h.x, h.y) * .46, x = max(line(p.x - p.y, .085), line(p.x + p.y, .085)) * step(max(abs(p.x), abs(p.y)), s) * crush;
          float in1 = smoothstep(0., .22, age);
          return vec4(c, max(max(pool * in1, edge), x) * mix(.92, 1., hot));`,
        tint: { dark: 0xc8c8c8, light: 0xffffff },
      },
      hole: (_at, i) => vortex(shared.time, i > 1),
      gap: () => cellar(masonry(shared)),
      update(dt) {
        const t = (shared.time.value += dt);
        if (ctx.reducedMotion) return false;
        traffic.update(dt);
        if (city) city.train.position.z = -34 + ((t + 20) % 46) * 5.2 - 60;
        thunder -= dt;
        if (t > again) { again = Infinity; strike(); }
        if (thunder < 0) { strike(); thunder = 24 + random() * 40; }
        const u = (t - struck) / 0.55, level = u < 0 || u > 1 ? 0 : u < 0.12 ? 1 : u < 0.22 ? 0.25 : u < 0.32 ? 0.75 : 0.5 * (1 - u);
        shared.flash.value = level;
        hemisphere.intensity = LEGACY * (0.26 + 1.5 * level);
        return true;
      },
      onLift() { traffic.busy = true; },
      onLand(step) { traffic.busy = false; splash(step); },
      crush: crush(ctx.reducedMotion, ctx.tier, shared, { value: asideOf(light.key.position) }),
      onCrush() { strike(0.02); },
      // After a blow the sky answers twice.
      onWin() { const t = shared.time.value; if (struck <= t - 0.1) strike(0.4); else again = t + 1.15; },
      onPieces(list) { pieces = list; traffic.survey(layout, rules, list); traffic.busy = false; },
      setFocus(on) { shared.dim.value = on ? 0.3 : 1; },
      dispose() { city?.dispose(); traffic.dispose(); shared.special.value?.dispose(); shared.pools.value?.dispose(); bin.dispose(); light.key.dispose(); disposeTree(root); },
    };
  },
};

export const worlds: Record<string, World> = { noir };


/** Soft damp patches in red, grit in green; tiles. */
function grainMap(): DataTexture {
  const n = 256, random = seeded(1717), wet = noiseField(n, 5, 5, random), grit = noiseField(n, 64, 2, random), data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) data.set([Math.min(255, Math.max(0, (wet[i]! - 0.5) * 1.5 + 0.5) * 255), grit[i]! * 255, 0, 255], i * 4);
  const t = new DataTexture(data, n, n, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** A black hole: the street drains away in a slow black and white spiral; at the second pair, in rings lit from below, so its mouth is dark. */
function vortex(time: { value: number }, second: boolean): Group {
  const g = new Group(), r = 0.4 * Q;
  const cone = new Mesh(new CylinderGeometry(r, 0.05, PIT, 48, 12, true).translate(0, -PIT / 2, 0), new ShaderMaterial({
    side: BackSide, uniforms: { time }, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time; varying vec3 vP;
      void main() {
        float d = -vP.y / ${PIT.toFixed(2)}, a = atan(vP.z, vP.x) / 6.2832, s = fract(${second ? '' : 'a * 2. + '}pow(d, .6) * 3.4 - time * .16), w = min(.3, fwidth(pow(d, .6)) * 3.4 + .01);
        float band = smoothstep(.25 - w, .25 + w, abs(s - .5));
        gl_FragColor = vec4(vec3(${second ? 'mix(.004, .6, band) * d' : 'mix(.012, .82, band) * pow(1. - d, 1.7)'}), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  const m = new Mason();
  m.turned(0, 0, [[r + 0.05, 0.001], [r + 0.045, 0.022], [r + 0.005, 0.022], [r, -0.02]], 48, 0.55, M.metal);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI; m.box(Math.cos(a) * (r + 0.025), 0.02, Math.sin(a) * (r + 0.025), 0.016, 0.006, 0.016, 0.1); }
  const ring = new Mesh(m.build(), new MeshBasicMaterial({ color: 0xb4b4b4 }));
  g.add(cone, ring);
  return g;
}

/** A missing square: the building is gone, only its cellar is left, open to the rain behind a striped barrier. */
function cellar(wall: Material): Group {
  const g = new Group(), w = 0.85 * Q, m = new Mason();
  const pit = new Mesh(new BoxGeometry(w, PIT, w).translate(0, -PIT / 2, 0), new ShaderMaterial({
    side: BackSide, vertexShader: 'varying vec3 vP; varying vec3 vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vP; varying vec3 vN;
      void main() {
        if (vN.y > .5) discard;
        float d = -vP.y / ${PIT.toFixed(2)}, u = abs(vN.x) > .5 ? vP.z : vP.x; vec2 b = vec2(u, vP.y) / vec2(.1, .04); b.x += .5 * mod(floor(b.y), 2.); vec2 f = abs(fract(b) - .5), k = fwidth(b);
        float brick = 1. - .5 * max(smoothstep(.44 - k.x, .5, f.x), smoothstep(.4 - k.y, .5, f.y));
        gl_FragColor = vec4(vec3(.11 * brick * (vN.x > .5 || vN.z > .5 ? 1.2 : .5) * pow(max(0., 1. - d * 1.15), 1.6)), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  const h = w / 2 + 0.018;
  for (const [x, z, along] of [[0, h, true], [0, -h, true], [h, 0, false], [-h, 0, false]] as const) {
    for (let i = 0; i < 10; i++) { const o = ((i + 0.5) / 10 - 0.5) * 2 * h; m.box(along ? o : x, 0.095, along ? z : o, along ? h / 5 : 0.014, 0.05, along ? 0.014 : h / 5, i % 2 ? 0.02 : 0.85, M.plain, true); }
  }
  for (const x of [-h, h]) for (const z of [-h, h]) { m.box(x, 0, z, 0.03, 0.16, 0.03, 0.3); m.turned(x, z, [[0.022, 0.16], [0.028, 0.19], [0.016, 0.215], [0, 0.22]], 8, 1.4, M.glow); }
  const fence = new Mesh(m.build(), wall);
  fence.castShadow = true;
  g.add(pit, fence);
  return g;
}
