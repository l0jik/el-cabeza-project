/**
 * Futuris. A slab of machined glass in an empty blue-black void, and light drawn as
 * line. Pieces are smoked glass with luminous edges: you see the lattice through them.
 */
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Group, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, BoxGeometry, ShaderMaterial, Vector4,
} from 'three';
import type { Player, Ruleset } from '../../core/types';
import type { Step } from '../../game/match';
import { Bin, lamps, painted, studio } from '../../scene/kit';
import { Q, SLAB, type Layout } from '../../scene/layout';
import { bodyGeometry, release, shared } from '../../scene/looks';
import { solidEdges } from '../../scene/solids';
import type { PieceLook, World, WorldScene } from '../../scene/world';

const CYAN = 0x4de8ff, ORANGE = 0xff8a34;
const GLASS: Record<Player, { color: number; roughness: number; metalness: number; emissive: number; level: number; line: number; bright: number }> = {
  dark: { color: 0x0d1116, roughness: 0.32, metalness: 0.35, emissive: CYAN, level: 0.022, line: CYAN, bright: 0.95 },
  light: { color: 0xe0ccb2, roughness: 0.42, metalness: 0.12, emissive: 0xffb454, level: 0.02, line: 0xd9661a, bright: 0.75 },
};
/** Landings still rippling through the lattice. */
const RIPPLES = 4;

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
    ctx.scene.background = painted(8, 512, (g, w, h) => {
      const f = g.createLinearGradient(0, 0, 0, h);
      f.addColorStop(0, '#151b23'); f.addColorStop(0.55, '#0f151c'); f.addColorStop(1, '#07080c');
      g.fillStyle = f; g.fillRect(0, 0, w, h);
    });
    ctx.scene.environment = studio(ctx.renderer, 0x05090d, 0x020304, [
      { color: 0xcfe9ff, level: 2.6, bearing: 35, height: 50, w: 7, h: 2 },
      { color: 0x6ad8ff, level: 1.4, bearing: -120, height: 25, w: 9, h: 1 },
      { color: 0xffe2c4, level: 0.6, bearing: 170, height: 40, w: 5, h: 3 },
    ]);
    ctx.scene.environmentIntensity = 0.9;
    ctx.rig.add(lamps({
      ambient: [0xffffff, 0.16], hemisphere: [0x8fd8ff, 0x05070a, 0.24], key: [0xcfe9ff, 1.02], fill: [0xf2e0cc, 0.36], back: [0xdfe8ff, 0.18],
    }, ctx.layout, ctx.shadowSize));
    root.add(slab);

    const lattice = bin.add(latticeMaterial());
    let time = 0, next = 0;
    const setBoard = (layout: Layout, _rules: Ruleset) => {
      slab.traverse((o) => { const m = o as Mesh; m.geometry?.dispose(); });
      slab.clear();
      lattice.uniforms['size']!.value.set(layout.cols, layout.rows);
      const body = new Mesh(new BoxGeometry(layout.slabX, SLAB, layout.slabZ), sides);
      body.position.y = -SLAB / 2;
      const top = new Mesh(new PlaneGeometry(layout.slabX, layout.slabZ).rotateX(-Math.PI / 2), face);
      top.position.y = 0.0005;
      body.receiveShadow = top.receiveShadow = true;
      const net = new Mesh(new PlaneGeometry(layout.slabX, layout.slabZ, layout.cols * 6, layout.rows * 6).rotateX(-Math.PI / 2), lattice);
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
    const face = bin.add(new MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.34, metalness: 0.12, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 3 }));
    const rimLine = bin.add(new LineBasicMaterial({ color: 0x3f6472, transparent: true, opacity: 0.6 }));
    setBoard(ctx.layout, ctx.rules);

    const glass = Object.fromEntries((['dark', 'light'] as const).map((side) => {
      const g = GLASS[side];
      return [side, {
        depth: bin.add(new MeshBasicMaterial({ colorWrite: false })),
        body: bin.add(new MeshPhysicalMaterial({
          color: g.color, roughness: g.roughness, metalness: g.metalness, emissive: g.emissive, emissiveIntensity: g.level,
          transparent: true, opacity: side === 'dark' ? 0.72 : 0.82, clearcoat: 0.5, clearcoatRoughness: 0.2, depthWrite: false,
        })),
      }];
    }));

    const ripple = (step: Step) => {
      const p = step.to, mass = p.vox ? p.vox.split(';').length : p.w * p.h * p.z, m = Math.log2(mass);
      const v = (lattice.uniforms['hits']!.value as Vector4[])[next]!, c = (lattice.uniforms['tints']!.value as Vector4[])[next]!;
      next = (next + 1) % RIPPLES;
      v.set(ctx.layout.x(p.col + p.w / 2), ctx.layout.z(p.row + p.h / 2), time, p.type === 'cabeza' ? 0.25 : 0.55 + 0.22 * m);
      const tint = new Color(p.owner === 'dark' ? CYAN : ORANGE);
      c.set(tint.r, tint.g, tint.b, (Math.max(p.w, p.h) * Q) / 2);
      ctx.wake(1.8);
    };

    return {
      root, pieces: 'solid', setBoard,
      piece(p): PieceLook {
        const g = GLASS[p.owner], mats = glass[p.owner]!, edge = 0.03, geometry = bodyGeometry(p, { edge, detail: 3 }), mesh = new Group();
        // The front of the glass is laid down first, so a piece behind never shows on top of one in front.
        const front = new Mesh(geometry, mats.depth), body = new Mesh(geometry, mats.body);
        front.renderOrder = 0.5;
        body.renderOrder = 1;
        body.castShadow = true;
        const wire = shared(`fw|${p.type === 'cabeza' ? 'disc' : `${p.w}x${p.h}x${p.z}|${p.vox ?? ''}`}`, () => (p.type === 'cabeza' ? rings() : new BufferGeometry().setAttribute('position', new BufferAttribute(solidEdges(p, 0.002), 3))));
        const line = new LineBasicMaterial({ color: g.line, transparent: true, opacity: g.bright }), lines = new LineSegments(wire, line);
        lines.renderOrder = 1.2;
        // Its own far edges, seen dimly through the glass.
        const inner = new LineBasicMaterial({ color: g.line, transparent: true, opacity: 0.2, depthTest: false }), back = new LineSegments(wire, inner);
        back.renderOrder = 1.1;
        mesh.add(front, body, back, lines);
        const base = new Color(g.line);
        return {
          mesh, materials: [line, inner],
          highlight(l) { line.color.copy(base).lerp(new Color(0xffffff), l * 0.4); line.opacity = l ? 1 : g.bright; inner.opacity = 0.2 + 0.25 * l; },
          dispose() { release(geometry); release(wire); line.dispose(); inner.dispose(); },
        };
      },
      marker: {
        glow: true,
        // A targeting reticle: four brackets that slide in, blink once and lock.
        glsl: `
          float t = clamp(age / .16, 0., 1.); t = t < .5 ? 16. * pow(t, 5.) : 1. - pow(-2. * t + 2., 5.) / 2.;
          vec2 q = abs(p), c = h * mix(1.1, 1., t); vec2 arm = h * .44;
          float w = mix(.024, .034, crush), d = min(max(abs(q.x - c.x), max(q.y - c.y, c.y - arm.y - q.y)), max(abs(q.y - c.y), max(q.x - c.x, c.x - arm.x - q.x)));
          float core = line(d, w), halo = exp(-max(d, 0.) * 26.) * .5;
          float b = age > .16 && age < .30 ? 1. - .85 * sin(3.1416 * (age - .16) / .14) : 1.;
          vec3 cyan = mix(vec3(.07, .8, 1.), vec3(1., .16, .1), crush);
          float body = smoothstep(.02, -.02, sdBox(p, h)) * mix(.05, .16, max(hot, crush * .6));
          return vec4(mix(cyan, vec3(1.), core * (.25 + .5 * hot)), (core * mix(.8, 1., hot) + halo * mix(.7, 1., hot) + body) * b);`,
        arrow: { dark: CYAN, light: 0xffb454 },
      },
      update(dt) {
        time += dt;
        lattice.uniforms['time']!.value = time;
        return false;
      },
      onLand: ripple,
      dispose() { bin.dispose(); slab.traverse((o) => (o as Mesh).geometry?.dispose()); },
    };
  },
};

export const worlds: Record<string, World> = { futuris };

/** The lattice is drawn and moved entirely on the graphics chip: a landing sends a wave through the real lines. */
function latticeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: {
      size: { value: { x: 10, y: 10, set(x: number, y: number) { this.x = x; this.y = y; } } }, time: { value: 0 },
      hits: { value: Array.from({ length: RIPPLES }, () => new Vector4(0, 0, -99, 0)) }, tints: { value: Array.from({ length: RIPPLES }, () => new Vector4()) },
    },
    vertexShader: `
      uniform float time; uniform vec4 hits[${RIPPLES}]; uniform vec4 tints[${RIPPLES}];
      varying vec2 vP; varying vec4 vWave;
      void main() {
        vec3 p = position; vWave = vec4(0.);
        for (int i = 0; i < ${RIPPLES}; i++) {
          float t = time - hits[i].z;
          if (t > 1.9) continue;
          // Distance runs along the lattice, so the front is square like the lines that carry it.
          vec2 q = abs(p.xz - hits[i].xy); float d = max(0., max(q.x, q.y) - tints[i].w);
          float e = exp(-pow(d - 1.5 * t, 2.) / .13) * exp(-d / 1.1) * exp(-t / .6) * hits[i].w;
          // Only ever up: a trough would sink through the glass.
          p.y += .05 * e * (1. + sin(6.2832 * (d - 1.5 * t) / .34));
          vWave += vec4(tints[i].rgb, 1.) * (e + .35 * hits[i].w * step(d, .001) * exp(-t / .22));
        }
        vP = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      uniform vec2 size; varying vec2 vP; varying vec4 vWave;
      void main() {
        vec2 g = vP / ${Q.toFixed(4)} + size * .5, r = abs(fract(g + .5) - .5) * ${Q.toFixed(4)};
        vec2 out2 = abs(vP) - size * ${(Q / 2).toFixed(4)}; float over = max(out2.x, out2.y);
        float d = over > 0. ? length(max(out2, 0.)) : min(r.x, r.y), a = max(fwidth(vP.x), fwidth(vP.y)) * 1.1;
        float core = 1. - smoothstep(.008, .008 + a, d), halo = exp(-d * 20.) * .15 + exp(-d * 6.) * .018;
        float rim = 1. - smoothstep(.016, .016 + a, abs(over));
        if (over > 0.) { core = 0.; halo *= .8; }
        float goal = step(size.y * .5 - 1., abs(vP.y / ${Q.toFixed(4)})) * step(over, 0.);
        vec3 c = vec3(.10, .54, .68) * (core * .46 + halo) + vec3(.35, .75, .9) * rim * .45 + vec3(.0, .012, .018) * goal;
        gl_FragColor = vec4(c + vWave.rgb * (core * .9 + halo * .8 + .05), 1.);
        #include <colorspace_fragment>
      }`,
  });
}

function rings(): BufferGeometry {
  const out: number[] = [], r = 0.4335, y = 0.1035, n = 72;
  for (const h of [-y, y]) for (let i = 0; i < n; i++) for (const k of [i, i + 1]) { const a = (k / n) * 2 * Math.PI; out.push(Math.cos(a) * r, h, Math.sin(a) * r); }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(out), 3));
}
