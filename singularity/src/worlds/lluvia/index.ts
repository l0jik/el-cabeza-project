/**
 * Lluvia. A slab of wet asphalt hung in the rain over a neon city, at a crossing of two avenues. The pieces
 * are blocks of glass in neon tube: deep teal for the dark side, lit pink for the light.
 */
import '@fontsource/saira-extra-condensed/800.css';
import '@fontsource/saira-condensed/400.css';
import '@fontsource/saira-condensed/600.css';
import {
  BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture, Group, HemisphereLight, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, RGBAFormat, ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector4, type IUniform,
} from 'three';
import type { Player, Ruleset } from '../../core/types';
import type { Step } from '../../game/match';
import { asideOf } from '../../scene/crush';
import { Bin, disposeTree, lamps, LEGACY, seeded, studio } from '../../scene/kit';
import { Q, SLAB, type Layout } from '../../scene/layout';
import { bodyGeometry, release, shared as sharedGeometry } from '../../scene/looks';
import type { PieceLook, World, WorldScene } from '../../scene/world';
import { DROPS, NOISE } from '../noir/material';
import { pool } from '../noir/pool';
import { beams, film, rain, sky, steam } from '../noir/weather';
import { glassBlock, glassDisc } from './blocks';
import { buildCity, DROP, HALF, type Shared } from './city';
import { crush } from './crush';
import { voice } from './voice';
import signSheet from './assets/signs.webp';

const PINK = 0xff3dbb, CYAN = 0x23e6ff, HITS = 4, LID = -0.004;
/** How far down the city is when the slab comes out of the clouds, and how long it takes to be among the towers. */
const ABOVE = 34, DESCENT = 3.4;
const GLASS: Record<Player, { deep: number; glow: number; tube: number; level: number; fill: number }> = {
  dark: { deep: 0x04303c, glow: 0x0f9ec0, tube: 0x7ff2ff, level: 0.62, fill: 0.075 },
  light: { deep: 0x8a1462, glow: 0xff3fae, tube: 0xffc4ea, level: 0.8, fill: 0.17 },
};

const lluvia: World = {
  id: 'lluvia', name: 'Lluvia',
  about: 'A neon city in the rain, far below',
  sides: { dark: 'Mưa', light: 'Nắng' },
  skin: {
    plate: true,
    page: '#05040a', ink: '#e9e4f2', soft: '#9d96b0', panel: '#0c0a10', line: '#33294a', accent: '#ff3dbb', onAccent: '#140a1c',
    dark: '#23e6ff', light: '#ff8fd8',
    display: "'Saira Extra Condensed', 'Saira Condensed', sans-serif", text: "'Saira Condensed', system-ui, sans-serif",
    title: { weight: 800, tracking: '0.04em', upper: true }, radius: 4, scheme: 'dark',
  },
  swatch: ['#0c0a10', '#ff3dbb', '#23e6ff', '#ffb347'],
  light: 'place',
  exposure: 1.1,
  camera: { maxPitch: 1.42, zoomMin: 5, clearance: 0.5 },
  voice,

  async create(ctx): Promise<WorldScene> {
    const bin = new Bin(), root = new Group(), low = ctx.tier === 'low', random = seeded(61);
    const signs = bin.add(await new TextureLoader().loadAsync(signSheet));
    signs.colorSpace = SRGBColorSpace; signs.anisotropy = 8; signs.minFilter = LinearMipmapLinearFilter;
    const time = { value: 0 }, flash = { value: 0 }, dim = { value: 1 }, slab = { value: new Vector2() }, size = { value: new Vector2() }, special: IUniform<DataTexture | null> = { value: null };
    const hits = { value: Array.from({ length: HITS }, () => new Vector4(0, 0, -99, 0)) }, tints = { value: Array.from({ length: HITS }, () => new Color()) };
    const shared: Shared = { time, dim, flash, slab, scale: { value: 1 }, signs: { value: signs }, pools: { value: null } };

    ctx.scene.background = new Color(0x0a0710);
    ctx.scene.environment = studio(ctx.renderer, 0x08060f, 0x030206, [
      { color: PINK, level: 2.2, bearing: -65, height: 22, w: 9, h: 9 }, { color: CYAN, level: 1.9, bearing: 62, height: 26, w: 8, h: 8 },
      { color: 0xffb347, level: 1.4, bearing: 172, height: 16, w: 12, h: 3 }, { color: 0xdfe6ff, level: 1.1, bearing: 10, height: 68, w: 8, h: 2.4 },
      { color: PINK, level: 0.8, bearing: 205, height: 52, w: 4, h: 5 }, { color: CYAN, level: 0.7, bearing: 150, height: 58, w: 5, h: 4 }, { color: PINK, level: 1.4, bearing: 122, height: 34, w: 3, h: 9 }, { color: CYAN, level: 1.2, bearing: -138, height: 28, w: 4, h: 7 },
    ]);
    const light = lamps({ ambient: [0x6b5fa8, 0.1], hemisphere: [0x7d74b8, 0x050409, 0.4], key: [0xc4ccff, 0.8], fill: [0xff5ac8, 0.3], back: [0x23e6ff, 0.36], from: [-6, 13, 7], softness: 2.4 }, ctx.layout, ctx.shadowSize);
    const hemisphere = light.children.find((o): o is HemisphereLight => o instanceof HemisphereLight)!;
    root.add(light);

    const city = buildCity(shared, ctx.tier);
    const distant = new Group();
    distant.add(city.root, steam([[-HALF + 3, -DROP, -16], [HALF - 2.4, -DROP, -27], [-15, -DROP, HALF - 3], [18, -DROP, -HALF + 3]], time, 0xb06a52, 0.34, 8));
    if (!low) distant.add(beams([[-60, -178], [-8, -178], [-60, 130]], time, 0xcfe0ff, 0.2, 2.2));
    root.add(distant);
    root.add(sky(time, flash, { low: 0x2b1a20, high: 0x07060d, moon: 0x8f95b8, at: [-0.5, 0.5, -0.75], cloud: 0x2a1c2c }));
    root.add(film(time, ctx.renderer, { corners: 0.66, from: 0.52, grain: 0.045, tint: 0x030207, still: ctx.reducedMotion }));
    const area = new Vector2();
    root.add(rain({ time, count: low ? 450 : 1100, half: area, top: 9, floor: -7, tint: 0xa9b6ee, alpha: 0.34, speed: 13, length: 0.62, wide: 0.0065 }));

    const uniforms = { time, slab, size, special, hits, tints };
    const face = bin.add(asphalt(uniforms)), side = bin.add(new MeshStandardMaterial({ color: 0x0a0a0e, roughness: 0.3 })), lid = bin.add(lidMaterial(uniforms));
    const edge = bin.add(new MeshBasicMaterial({ color: new Color(PINK).multiplyScalar(1.5) })), trim = bin.add(new MeshBasicMaterial({ color: 0x4a1238 }));
    const board = new Group();
    root.add(board);

    const setBoard = (l: Layout, r: Ruleset) => {
      board.traverse((o) => { (o as Mesh).geometry?.dispose(); });
      board.clear();
      slab.value.set(l.slabX / 2, l.slabZ / 2);
      size.value.set(l.cols, l.rows);
      area.set(l.slabX / 2 + 6, l.slabZ / 2 + 6);
      special.value?.dispose();
      const data = new Uint8Array(l.cols * l.rows * 4);
      for (const s of r.missing) data[(s.row * l.cols + s.col) * 4] = 255;
      for (const s of r.blackHoles) data[(s.row * l.cols + s.col) * 4 + 1] = 255;
      special.value = new DataTexture(data, l.cols, l.rows, RGBAFormat);
      special.value.needsUpdate = true;
      const k = l.span / 11.4;
      shared.scale.value = k;
      distant.scale.setScalar(k);
      const flat = () => new PlaneGeometry(l.slabX, l.slabZ).rotateX(-Math.PI / 2), top = new Mesh(flat(), face), under = new Mesh(flat(), lid);
      top.receiveShadow = true;
      top.renderOrder = 3;
      under.position.y = LID;
      under.renderOrder = 1;
      const walls = new BoxGeometry(l.slabX, SLAB, l.slabZ);
      walls.setIndex([...walls.index!.array].filter((_, i) => i < 12 || i >= 24)); // neither top nor underside
      const body = new Mesh(walls, side);
      body.position.y = -SLAB / 2;
      board.add(top, under, body);
      for (const [y, t, m] of [[0.004, 0.026, edge], [-SLAB, 0.014, trim]] as const) for (const s of [-1, 1]) {
        const a = new Mesh(new BoxGeometry(l.slabX + t, t, t), m), b = new Mesh(new BoxGeometry(t, t, l.slabZ + t), m);
        a.position.set(0, y, (s * l.slabZ) / 2); b.position.set((s * l.slabX) / 2, y, 0);
        board.add(a, b);
      }
    };
    setBoard(ctx.layout, ctx.rules);

    const glass = { dark: bin.add(glassMaterial(GLASS.dark, time)), light: bin.add(glassMaterial(GLASS.light, time)) };
    const image = low ? null : { dark: bin.add(reflection(GLASS.dark, uniforms)), light: bin.add(reflection(GLASS.light, uniforms)) };

    // The way down: the slab stands still for the eye, so the board can be played at once, and the city rises round it.
    // Nothing waits for it, and touching a piece brings the rest of it in under half a second.
    let fallen = ctx.reducedMotion ? 1 : 0, hurry = 1;
    const descend = (dt: number) => { fallen = Math.min(1, fallen + (dt * hurry) / DESCENT); const left = (1 - fallen) ** 3; distant.position.y = -ABOVE * left * shared.scale.value; };
    descend(0);
    let layout = ctx.layout, next = 0, struck = -9, again = Infinity, thunder = 18 + random() * 20;
    const strike = (after = 0) => { if (!ctx.reducedMotion) struck = time.value + after; };
    const splash = (step: Step) => {
      const p = step.to;
      hits.value[next]!.set(layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2), time.value, (Math.min(p.w, p.h) * Q) / 2 - 0.12);
      tints.value[next]!.set(p.owner === 'dark' ? 0x8ff4ff : 0xffb0e4);
      next = (next + 1) % HITS;
      ctx.wake(1.6);
    };

    return {
      root, pieces: 'solid',
      setBoard(l, r) { layout = l; setBoard(l, r); },
      piece(p): PieceLook {
        const geometry = sharedGeometry(`lluvia|${p.type === 'cabeza' ? 'disc' : `${p.w}x${p.h}x${p.z}|${p.vox ?? ''}`}`, () => (p.type === 'cabeza' ? glassDisc() : glassBlock(p))), mesh = new Group();
        const body = new Mesh(geometry, glass[p.owner]);
        body.castShadow = body.receiveShadow = true;
        mesh.add(body);
        if (image) {
          const m = new Mesh(geometry, image[p.owner]);
          m.frustumCulled = false;
          m.renderOrder = 2;
          mesh.add(m);
        }
        // Chosen: a white tube outside its own, with dark between them, and its light thrown on the wet.
        const rule = (grow: number, color: number) => { const o = new Mesh(bodyGeometry(p, { edge: 0.05, detail: 2, grow }), new MeshBasicMaterial({ color, side: BackSide, toneMapped: false })); o.visible = false; mesh.add(o); return o; };
        const gap = rule(0.032, 0x05040a), shell = rule(0.07, 0xffffff), glow = pool(p, p.owner === 'dark' ? 0x7ff2ff : 0xffa8e2, 0.01);
        mesh.add(glow);
        return {
          mesh, materials: [shell.material],
          highlight(l) { gap.visible = shell.visible = l > 0; shell.material.color.setScalar(l === 2 ? 1 : 0.4); glow.shine(l === 2 ? 0.55 : l * 0.18); },
          dispose() { release(geometry); for (const o of [gap, shell]) { release(o.geometry); o.material.dispose(); } glow.geometry.dispose(); glow.material.dispose(); },
        };
      },
      marker: {
        animated: !ctx.reducedMotion,
        // Sodium yellow tube laid on the wet: a frame with its light spilling in. A crush is amber, double, and crossed.
        glsl: `
          float breath = .9 + .1 * sin(time * 2.6), in1 = smoothstep(0., .16, age), d = sdBox(p, h * mix(1.08, 1., in1) - .11) - .06;
          vec3 c = mix(vec3(1., .76, .06), vec3(1., .2, .015), crush);
          float tube = line(d, mix(.085, .115, max(hot, crush))), halo = exp(-abs(d) * 13.) * .5, fill = step(d, 0.) * (exp(d * 4.) * mix(.22, .4, hot) + mix(.13, .26, hot));
          float e = sdBox(p, h * .62 - .05) - .04, s = min(h.x, h.y) * .3;
          float inner = crush * max(line(e, .055), max(line(p.x - p.y, .1), line(p.x + p.y, .1)) * step(max(abs(p.x), abs(p.y)), s));
          return vec4(mix(c, vec3(1.), max(tube, inner) * (.04 + .4 * hot)), max(max(tube, inner), halo + fill) * breath * mix(.92, 1., hot));`,
        tint: { dark: CYAN, light: 0xff7fd6 }, arrow: { dark: 0xe2fbff, light: 0xffeefa },
      },
      hole: (_at, i) => drain(time, i > 1),
      gap: () => shaft(side),
      update(dt) {
        const t = (time.value += dt);
        if (ctx.reducedMotion) return false;
        if (fallen < 1) descend(dt);
        city.update(dt);
        thunder -= dt;
        if (t > again) { again = Infinity; strike(); }
        if (thunder < 0) { strike(); thunder = 26 + random() * 45; }
        const flare = (u: number) => (u < 0 || u > 1 ? 0 : u < 0.15 ? u / 0.15 : (1 - u) / 0.85), level = flare((t - struck) / 0.22) + 0.7 * flare((t - struck - 0.24) / 0.22);
        flash.value = level;
        hemisphere.intensity = LEGACY * 0.4 * (1 + 2 * level);
        return true;
      },
      onLift() { hurry = 9; },
      onLand: splash,
      crush: crush(ctx.reducedMotion, ctx.tier, { value: asideOf(light.key.position) }),
      onCrush() { strike(0.02); },
      // After a blow the sky answers twice.
      onWin() { const t = time.value; if (struck <= t - 0.1) strike(0.35); else again = t + 1.15; },
      setFocus(on) { dim.value = on ? 0.3 : 1; },
      dispose() { light.key.dispose(); city.dispose(); special.value?.dispose(); bin.dispose(); disposeTree(root); },
    };
  },
};

export const worlds: Record<string, World> = { lluvia };

const rgb = (hex: number, k = 1): string => `vec3(${new Color(hex).multiplyScalar(k).toArray().map((v) => v.toFixed(4)).join(', ')})`;

/** Light falling off from the tubes into the glass, and rain running down it. */
const gleam = (g: (typeof GLASS)['dark']) => `
  vec3 gleam(vec4 cell, vec3 n, out float tube) {
    int kind = int(cell.z + .5), flags = int(cell.w + .5); tube = kind == 2 ? 1. : 0.;
    if (kind == 2) return ${rgb(g.tube, 1.5)};
    float d = 9.;
    if (kind == 0) {
      if ((flags & 1) != 0) d = min(d, cell.x); if ((flags & 2) != 0) d = min(d, 1. - cell.x);
      if ((flags & 4) != 0) d = min(d, cell.y); if ((flags & 8) != 0) d = min(d, 1. - cell.y);
    } else d = .16;
    return ${rgb(g.glow)} * (${g.fill.toFixed(3)} + ${g.level.toFixed(3)} * (exp(-d * 13.) + .32 * exp(-d * 3.6)));
  }`;

function glassMaterial(g: (typeof GLASS)['dark'], time: IUniform<number>): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: g.deep, roughness: 0.09, metalness: 0.12, envMapIntensity: 1.25 });
  m.onBeforeCompile = (s) => {
    s.uniforms['time'] = time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cell; varying vec4 vCell; varying vec3 vOwn, vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCell = cell; vOwn = (modelMatrix * vec4(position, 1.)).xyz; vUp = mat3(modelMatrix) * normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vCell; varying vec3 vOwn, vUp; uniform float time;\n${NOISE}\n${gleam(g)}`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness, tube; vec3 light = gleam(vCell, vUp, tube);
        // Beads that cling, and a few that run.
        vec2 face = abs(vUp.x) > .5 ? vOwn.zy : vOwn.xy; float wall = 1. - smoothstep(.3, .7, abs(vUp.y)), col = floor(face.x * 26.), run = fract(face.y * .9 + time * (.1 + .2 * h1(vec2(col, 1.))) + h1(vec2(col, 7.)));
        float bead = wall * step(.82, h1(vec2(col, 3.))) * smoothstep(.5, .1, abs(fract(face.x * 26.) - .5)) * smoothstep(.0, .02, run) * exp(-run * 9.) * seen(fwidth(face.x) * 26.);
        light += bead * .35 * ${rgb(g.tube)};`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += light; diffuseColor.rgb *= 1. - tube;');
  };
  m.customProgramCacheKey = () => `lluvia-glass-${g.deep}`;
  return m;
}

/**
 * A piece's reflection in the slab. It hangs below the board, where the city is, so its depth is drawn in to just
 * under the surface it is seen at: pieces and edges in front of that hide it, and nothing behind shows through.
 */
function reflection(g: (typeof GLASS)['dark'], uniforms: Record<string, IUniform>): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide, uniforms,
    vertexShader: 'attribute vec4 cell; varying vec4 vCell; varying vec3 vW, vUp; void main() { vCell = cell; vec4 w = modelMatrix * vec4(position, 1.); vUp = mat3(modelMatrix) * normal; w.y = -w.y; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform vec2 slab; uniform mat4 projectionMatrix; varying vec4 vCell; varying vec3 vW, vUp;
      ${gleam(g)}
      void main() {
        if (vW.y > -.003) discard;
        float t = cameraPosition.y / (cameraPosition.y - vW.y); vec3 at = mix(cameraPosition, vW, t); if (any(greaterThan(abs(at.xz), slab))) discard;
        vec4 q = projectionMatrix * viewMatrix * vec4(mix(at, vW, .1), 1.); gl_FragDepth = q.z / q.w * .5 + .5;
        float tube; vec3 c = gleam(vCell, vUp, tube) + ${rgb(g.deep, 0.35)} * (1. - tube); gl_FragColor = vec4(c * .6 * exp(vW.y * 1.5) + ${rgb(0x0b0a16, 0.6)}, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** What the slab shows where nothing is reflected: night. */
function lidMaterial(uniforms: Record<string, IUniform>): ShaderMaterial {
  return new ShaderMaterial({
    uniforms,
    vertexShader: 'varying vec2 vP; varying vec3 vW; void main() { vP = position.xz; vW = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D special; uniform vec2 size; uniform mat4 projectionMatrix; varying vec2 vP; varying vec3 vW;
      void main() { vec2 g = vP / ${Q.toFixed(4)} + size * .5; if (all(greaterThan(g, vec2(0.))) && all(lessThan(g, size))) { vec4 s = texelFetch(special, ivec2(g), 0); vec2 f = fract(g) - .5; if (s.r > .5 && max(abs(f.x), abs(f.y)) < .44 || s.g > .5 && length(f) < .4) discard; } 
        // As deep as the slab, to leave room for the reflections.
        vec4 q = projectionMatrix * viewMatrix * vec4(cameraPosition + (vW - cameraPosition) * (cameraPosition.y + .3) / (cameraPosition.y - vW.y), 1.); gl_FragDepth = q.z / q.w * .5 + .5;
        gl_FragColor = vec4(.018, .016, .032, 1.); }`,
  });
}

function asphalt(uniforms: Record<string, IUniform>): MeshStandardMaterial {
  const q = Q.toFixed(4), m = new MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, envMapIntensity: 0.9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vP; uniform float time; uniform vec2 slab, size; uniform sampler2D special; uniform vec4 hits[${HITS}]; uniform vec3 tints[${HITS}];
        ${NOISE} ${DROPS}
        float stroke(float d, float w) { float a = fwidth(d) + 1e-5; return 1. - smoothstep(w - a * .5, w + a * .5, abs(d)); }`)
      .replace('#include <color_fragment>', `
        vec2 g = vP / ${q} + size * .5, d = abs(g - floor(g + .5)) * ${q}, f = fract(g) - .5, over = abs(vP) - size * ${(Q / 2).toFixed(4)}; float o = max(over.x, over.y), w = max(fwidth(vP.x), fwidth(vP.y));
        if (o < 0.) { vec4 sp = texelFetch(special, ivec2(g), 0); if (sp.r > .5 && max(abs(f.x), abs(f.y)) < .44 || sp.g > .5 && length(f) < .4) discard; }
        float low = n1(vP * .42 + 4.) * .55 + n1(vP * 1.1 + 9.) * .3 + n1(vP * 3.) * .15, water = smoothstep(.42, .66, low + .05 * (n1(vP * 11.) - .5)), grit = n1(vP * 60.) * seen(w * 45.) + .5 * (1. - seen(w * 45.));
        float tone = mix(.02, .046, grit) * (1. - .5 * water), grid = o < .004 ? stroke(min(d.x, d.y), .0085) : 0., halo = o < 0. ? exp(-min(d.x, d.y) * 26.) : 0.;
        float ends = o < 0. ? step(size.y * .5 - 1., abs(vP.y / ${q})) : 0.;
        diffuseColor.rgb = vec3(.86, .86, 1.12) * tone + vec3(.05, .042, .008) * ends * (1. - .5 * water);
        vec3 lit = vec3(.46, .5, .78) * (grid * .62 + halo * .035) + vec3(1., .12, .5) * (stroke(o - .0, .011) * .9 + exp(-abs(o) * 13.) * .045);
        lit += vec3(.55, .62, 1.) * drops(vP, 2.6, w) * seen(w * 20.) * mix(.05, .2, water) + vec3(.55, .62, 1.) * drops(vP + 5.1, 4.3, w) * seen(w * 30.) * .1 * water;
        for (int i = 0; i < ${HITS}; i++) {
          float t = time - hits[i].z; if (t > 1.6) continue;
          float r = length(max(abs(vP - hits[i].xy) - hits[i].w, 0.));
          for (float j = 0.; j < 3.; j++) { float u = t - j * .16; if (u > 0.) lit += tints[i] * stroke(r - 1.5 * (1. - pow(1. - min(u / 1.1, 1.), 3.)), .014 + .03 * u) * .55 * exp(-u * 3.4); }
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.42, .1, water);')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += lit;
        float slope = 1. - max(0., dot(normalize(vViewPosition), normal)); diffuseColor.a = 1. - mix(.3, .8, water) * (.45 + .55 * slope);`);
  };
  m.customProgramCacheKey = () => 'lluvia-asphalt';
  return m;
}

/** A black hole: a storm drain, the rain going down it in a lit spiral. The second pair is amber, and goes down in rings. */
function drain(time: { value: number }, second: boolean): Group {
  const g = new Group(), r = 0.4 * Q, deep = 0.8;
  const cone = new Mesh(new CylinderGeometry(r, 0.04, deep, 48, 10, true).translate(0, -deep / 2, 0), new ShaderMaterial({
    side: BackSide, uniforms: { time }, vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time; varying vec3 vP;
      void main() {
        float d = -vP.y / ${deep.toFixed(2)}, a = atan(vP.z, vP.x) / 6.2832, s = fract(${second ? '' : 'a * 3. + '}pow(d, .55) * 2.6 - time * .3), w = min(.3, fwidth(pow(d, .55)) * 2.6 + .01), v = smoothstep(.34 - w, .34 + w, abs(s - .5));
        vec3 c = ${second ? 'mix(vec3(.5, .06, .02), vec3(.95, .5, .06), pow(1. - d, 2.))' : 'mix(vec3(.2, .03, .5), vec3(.02, .55, .8), pow(1. - d, 2.))'};
        gl_FragColor = vec4(c * (v * 1.1 + .05) * pow(1. - d, 1.2), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  const ring = new Mesh(tubeRing(r + 0.02, 0.018), new MeshBasicMaterial({ color: second ? 0xffb347 : 0x9a6bff }));
  ring.position.y = 0.012;
  g.add(cone, ring);
  return g;
}

function tubeRing(r: number, t: number): BufferGeometry {
  const n = 56, k = 8, pos: number[] = [], index: number[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) { const a = (i / n) * 2 * Math.PI, b = (j / k) * 2 * Math.PI, q = r + Math.cos(b) * t; pos.push(Math.cos(a) * q, Math.sin(b) * t, Math.sin(a) * q); }
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const a = i * (k + 1) + j, b = a + k + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)).setIndex(index);
}

/** A missing square: the slab is cut right through, and there is the street. */
function shaft(side: MeshStandardMaterial): Group {
  const g = new Group(), w = 0.88 * Q, inner = side.clone(), t = 0.022, neon = new MeshBasicMaterial({ color: 0xff7a1a });
  inner.side = BackSide; inner.color.set(0x3a2030); inner.emissive.set(0x2a0d06);
  const walls = new BoxGeometry(w, SLAB, w);
  walls.setIndex([...walls.index!.array].filter((_, i) => i < 12 || i >= 24));
  const box = new Mesh(walls, inner);
  box.position.y = -SLAB / 2;
  g.add(box);
  for (const s of [-1, 1]) {
    const a = new Mesh(new BoxGeometry(w + t, t, t), neon), b = new Mesh(new BoxGeometry(t, t, w + t), neon);
    a.position.set(0, 0.006, (s * w) / 2); b.position.set((s * w) / 2, 0.006, 0);
    g.add(a, b);
  }
  return g;
}
