/** What the room is painted with: one sheet of pictures, one material for everything, and three small living shaders. */
import { breathe } from '../../scene/pace';
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DataArrayTexture, Float32BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry,
  LinearFilter, LinearMipmapLinearFilter, Mesh, PlaneGeometry, RepeatWrapping, ShaderMaterial, SRGBColorSpace, Vector3, Vector4,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LAMPS, type Lamp } from './light';
import sheet1 from './assets/room-1.webp';
import sheet2 from './assets/room-2.webp';

const ACROSS = 4, DOWN = 3, CELL = 512;

export async function picture(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** The two sheets as layers of one texture, so that a whole wall of different things is a single draw. */
export async function pictures(size: number, anisotropy: number): Promise<DataArrayTexture> {
  const sheets = await Promise.all([sheet1, sheet2].map(picture)), layer = size * size * 4, data = new Uint8Array(layer * sheets.length * ACROSS * DOWN);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  // Rows of a texture run upwards.
  g.setTransform(1, 0, 0, -1, 0, size);
  let i = 0;
  for (const img of sheets) for (let y = 0; y < DOWN; y++) {
    for (let x = 0; x < ACROSS; x++, i++) {
      g.drawImage(img, x * CELL, y * CELL, CELL, CELL, 0, 0, size, size);
      data.set(g.getImageData(0, 0, size, size).data, i * layer);
    }
    await breathe();
  }
  const t = new DataArrayTexture(data, size, size, i);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

/** Shared by everything that dims when the lights go low and flickers with the fire. */
export interface Mood { dim: { value: number }; fire: { value: number } }

const lampUniforms = (lamps: readonly Lamp[]) => ({
  lampAt: { value: lamps.map((l) => new Vector4(l.at.x, l.at.y, l.at.z, l.reach)) },
  lampColor: { value: lamps.map((l) => new Vector3(...l.color).multiplyScalar(l.level)) },
});

/** Light is already in the vertices; what is worked out here is what depends on where you stand: gloss on lacquer and glaze, the bloom of pile. */
export function roomMaterial(map: DataArrayTexture, mood: Mood): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { map: { value: map }, ...mood, ...lampUniforms(LAMPS) },
    vertexShader: `
      attribute vec3 tint; attribute vec3 lit; attribute vec4 look; attribute float fire;
      varying vec3 vTint; varying vec3 vLit; varying vec3 vP; varying vec3 vN; varying vec4 vLook; varying float vFire; varying vec2 vUv;
      void main() {
        vTint = tint; vLit = lit; vLook = look; vFire = fire; vUv = uv; vN = normal;
        vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform mediump sampler2DArray map; uniform float dim, fire;
      uniform vec4 lampAt[${LAMPS.length}]; uniform vec3 lampColor[${LAMPS.length}];
      varying vec3 vTint; varying vec3 vLit; varying vec3 vP; varying vec3 vN; varying vec4 vLook; varying float vFire; varying vec2 vUv;
      void main() {
        vec3 base = texture(map, vec3(vUv, floor(vLook.x + .5))).rgb * vTint, light = vLit + vec3(1., .46, .17) * vFire * fire;
        vec3 n = normalize(vN), v = normalize(cameraPosition - vP), c = base * light;
        float gloss = vLook.y, nv = clamp(dot(n, v), 0., 1.);
        c += base * light * vLook.z * pow(1. - nv, 3.) * 1.6;
        if (gloss > .02 && vLook.w < .5) {
          float grain = dot(base, vec3(.4)), power = exp2(3.5 + gloss * 6.), metal = smoothstep(.8, .95, gloss);
          vec3 r = reflect(-v, n), shine = vec3(0.);
          for (int i = 0; i < ${LAMPS.length}; i++) {
            vec3 l = lampAt[i].xyz - vP; float d = length(l), h = clamp(dot(n, normalize(l / d + v)), 0., 1.);
            shine += lampColor[i] * pow(h, power) * (power + 8.) * .03 / (1. + d * d / (lampAt[i].w * lampAt[i].w)) * (i == ${LAMPS.length - 1} ? fire : 1.);
          }
          float f = .045 + .6 * pow(1. - nv, 5.);
          vec3 around = mix(vec3(.05, .022, .01), vec3(.34, .2, .1), smoothstep(-.5, .7, r.y + .25 * r.x)) * (.4 + 1.4 * dot(light, vec3(.33)));
          c = mix(c, vec3(0.), metal * .75) + (shine * gloss + around * smoothstep(.1, .9, gloss)) * mix(vec3(f * (.5 + min(1., 2. * grain))), base, metal);
        }
        // Lit glass and cloth glow deepest where you look straight in.
        c *= mix(vec3(1.), mix(vec3(.66, .3, .1), vec3(1.), nv * nv * nv), vLook.w);
        gl_FragColor = vec4(c * mix(dim, max(dim, .16), vLook.w), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

const NOISE = `
  float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

/** Tongues of flame on a few crossed sheets. */
export function flames(x: number, y: number, z: number, sheets: number, time: { value: number }, mood: Mood): Mesh {
  const parts = Array.from({ length: sheets }, (_, i) => {
    const w = 7 + (i % 2) * 2.4, h = 9.5 - (i % 3) * 1.6, g = new PlaneGeometry(w, h).translate(0, h / 2, 0).rotateY((i - (sheets - 1) / 2) * 0.28);
    g.setAttribute('seed', new BufferAttribute(new Float32Array(4).fill(i * 7.3), 1));
    return g.translate(x + (i - (sheets - 1) / 2) * 3.1, y, z + (i % 2) * 0.9);
  });
  const g = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  const mesh = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time, ...mood },
    vertexShader: 'attribute float seed; varying vec2 vUv; varying float vSeed; void main() { vUv = uv; vSeed = seed; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float time, dim, fire; varying vec2 vUv; varying float vSeed; ${NOISE}
      void main() {
        float x = vUv.x - .5, y = vUv.y, t = time * 1.15 + vSeed;
        // The air drags the whole tongue about, more the higher it gets, and tears its edges.
        x += (noise(vec2(vSeed, y * 1.8 - t * 1.4)) - .5) * .5 * y;
        float tear = noise(vec2(x * 7. + vSeed, y * 3.4 - t * 2.6)) * .62 + noise(vec2(x * 17. - vSeed, y * 7. - t * 4.4)) * .38;
        float edge = (.36 * pow(1. - y, .7) * smoothstep(-.12, .16, y)) - abs(x) - (tear - .38) * .34 * (.25 + y);
        float body = smoothstep(0., .13, edge), core = smoothstep(.08, .27, edge) * (1. - y * .8);
        vec3 c = mix(vec3(1.4, .2, .015), vec3(2.6, 1.05, .2), body * (1. - y * .55)) + vec3(1.2, 1., .5) * core;
        gl_FragColor = vec4(c * body * (1. - y * y) * (.55 + .45 * fire) * max(dim, .25), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = 3;
  return mesh;
}

export interface Glow { at: Vector3; size: number; color: number; level: number; fire?: boolean }
/** Soft halos round the lamps, drawn together, each turned to the eye. */
export function glows(list: readonly Glow[], mood: Mood): Mesh {
  const quad = new PlaneGeometry(1, 1), g = new InstancedBufferGeometry(), col = new Color();
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  g.setAttribute('place', new InstancedBufferAttribute(new Float32Array(list.flatMap((l) => [l.at.x, l.at.y, l.at.z, l.size])), 4));
  g.setAttribute('shade', new InstancedBufferAttribute(new Float32Array(list.flatMap((l) => { col.set(l.color).multiplyScalar(l.level); return [col.r, col.g, col.b, l.fire ? 1 : 0]; })), 4));
  g.instanceCount = list.length;
  const mesh = new Mesh(g, new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { ...mood },
    vertexShader: `attribute vec4 place; attribute vec4 shade; varying vec2 vP; varying vec4 vC;
      void main() { vP = position.xy * 2.; vC = shade; vec4 e = viewMatrix * vec4(place.xyz, 1.);
        e.xyz *= 1. - min(.5, place.w * .3 / max(1., -e.z)); e.xy += position.xy * place.w; gl_Position = projectionMatrix * e; }`,
    fragmentShader: `uniform float dim, fire; varying vec2 vP; varying vec4 vC;
      void main() { float d = length(vP), a = max(0., 1. - d); gl_FragColor = vec4(vC.rgb * (a * a * .35 + a * a * a * a * a * .8) * mix(1., fire, vC.a) * mix(.3, 1., dim), 1.);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** The yard at night through a wet pane: every drop holds a small upside-down picture of it. */
export function wetGlass(w: number, h: number, time: { value: number }, mood: Mood): Mesh {
  return new Mesh(new PlaneGeometry(w, h).rotateY(-Math.PI / 2), new ShaderMaterial({
    uniforms: { time, ...mood },
    vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vec4 q = modelMatrix * vec4(position, 1.); vP = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
    fragmentShader: `uniform float time, dim; varying vec2 vUv; varying vec3 vP; ${NOISE}
      vec3 yard(vec2 p, float blur) {
        vec3 c = mix(vec3(.012, .022, .032), vec3(.03, .055, .1), smoothstep(.25, 1., p.y)) + vec3(.02, .03, .05) * noise(p * vec2(3., 5.));
        float hedge = .3 + .05 * noise(vec2(p.x * 14., 1.)) + .03 * noise(vec2(p.x * 50., 4.));
        float tree = noise(p * 7. + 3.) * .24 + noise(p * 22.) * .09 + .2 - length((p - vec2(.27, .66)) * vec2(1.25, 1.));
        c = mix(c, vec3(.004, .008, .007), max(smoothstep(-blur, blur, hedge - p.y), max(smoothstep(-blur, blur, tree), smoothstep(blur, -blur, abs(p.x - .27 - .02 * sin(p.y * 9.)) - .013) * step(p.y, .6))));
        vec2 q = abs(p - vec2(.735, .4)); float d = max(q.x - .036, q.y - .03);
        c += vec3(1.5, .8, .3) * (smoothstep(blur, -blur, d) * (.55 + .45 * smoothstep(0., .004, min(q.x, q.y))) + .14 * exp(-max(d, 0.) * 13.));
        c += vec3(.9, .55, .25) * .5 * exp(-abs(p.x - .735) * 40.) * smoothstep(.36, .1, p.y) * step(p.y, .36) * (.5 + noise(p * vec2(60., 30.)));
        return c;
      }
      void main() {
        vec2 p = vUv; p.x += (cameraPosition.z - vP.z) * .0012; p.y -= (cameraPosition.y - vP.y) * .0008;
        vec3 c = yard(p, .006); float t = time;
        for (int k = 0; k < 2; k++) {
          // Runs: one drop to a column, sliding and stopping, its track drying behind it.
          float n = k == 0 ? 26. : 41.; vec2 g = vec2(vUv.x * n * 1.2, vUv.y); float id = floor(g.x) + float(k) * 91., r = hash(vec2(id, 7.));
          float slide = t * (.03 + .05 * r) + r * 9.; slide += .35 * sin(slide * 5. + r * 6.) / 5.;
          float head = 1. - fract(slide), x = fract(g.x) - .5 - (r - .5) * .5 - .1 * sin(vUv.y * 30. + r * 9.), y = vUv.y - head;
          float drop = smoothstep(1., .4, length(vec2(x * 7., y * (y > 0. ? 40. : 78.)))), track = smoothstep(.16, .0, abs(x)) * smoothstep(.34, 0., y) * step(0., y);
          c = mix(c, yard(p + vec2(x * .5, -y * 9.), .012) * 1.7 + .012, max(drop, track * .3));
        }
        vec2 g = vUv * vec2(58., 50.), i = floor(g); vec2 o = vec2(hash(i), hash(i + 9.)) - .5; vec2 q = fract(g) - .5 - o * .6; float s = .1 + .22 * hash(i + 4.) * hash(i + 2.);
        float bead = smoothstep(s, s * .7, length(q)) * step(.42, hash(i + 31.));
        c = mix(c, yard(p + q * vec2(-.5, -.7) + vec2(0., .1), .02) * 1.8 + vec3(.05, .035, .02) * smoothstep(.1, -.3, q.y + q.x), bead * .85);
        // The room, faintly, on the inside of the glass.
        c += vec3(.09, .045, .015) * (exp(-22. * length(vUv - vec2(.3, .62) - vec2((cameraPosition.z) * .003, 0.))) + .16 * smoothstep(.0, .5, 1. - vUv.y));
        gl_FragColor = vec4(c * mix(.3, 1., dim), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
}

/** Two hands, longer one first, pivoting at the origin. */
export function hands(material: ShaderMaterial): [Mesh, Mesh] {
  const hand = (length: number, width: number) => {
    const s = [-width / 2, -0.4, 0, width / 2, -0.4, 0, width * 0.2, length, 0, -width * 0.2, length, 0], g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(s, 3)).setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('normal', new Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new Float32BufferAttribute(new Float32Array(8), 2));
    g.setAttribute('tint', new Float32BufferAttribute(new Float32Array(12).fill(0.02), 3));
    g.setAttribute('lit', new Float32BufferAttribute(new Float32Array(12).fill(1), 3));
    g.setAttribute('look', new Float32BufferAttribute(new Float32Array(16), 4));
    g.setAttribute('fire', new Float32BufferAttribute(new Float32Array(4), 1));
    return new Mesh(g, material);
  };
  return [hand(2.6, 0.24), hand(1.8, 0.34)];
}
