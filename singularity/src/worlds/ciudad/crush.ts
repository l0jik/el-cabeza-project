/** A building comes down in the middle of the city: rubble and broken panes, a cloud of dust that rolls off down the streets, and every pigeon in the square takes to the air. */
import { BufferAttribute, BufferGeometry, BoxGeometry, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshStandardMaterial, ShaderMaterial, Vector2, Vector3, type IUniform } from 'three';
import type { Player } from '../../core/types';
import { Bits, Crush, lump, Smoke, type Blow, type Part } from '../../scene/crush';
import type { Tier } from '../../scene/world';

const FLOCK = 46, GONE = 3.8;

/** A flock: they sit about on the pavement, start up at the noise, and wheel round over the place, higher each time round, until they are off over the roofs. */
class Pigeons implements Part {
  readonly root: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly #at = new InstancedBufferAttribute(new Float32Array(FLOCK * 4), 4);
  readonly #go = new InstancedBufferAttribute(new Float32Array(FLOCK * 4), 4);
  constructor(readonly night: () => number) {
    // One bird, beak towards -z: x is how far out along a wing, y is 1 on the wings and 0 on the body.
    const body = [[-0.1, 0, -0.18], [0.1, 0, -0.18], [0, 0, -0.5], [-0.1, 0, -0.18], [0.1, 0, -0.18], [0.07, 0, 0.22], [-0.1, 0, -0.18], [0.07, 0, 0.22], [-0.07, 0, 0.22], [-0.07, 0, 0.22], [0.07, 0, 0.22], [0.14, 0, 0.5], [-0.07, 0, 0.22], [0.14, 0, 0.5], [-0.14, 0, 0.5]];
    const wing = [[0.05, 1, -0.22], [0.05, 1, 0.16], [0.42, 1, 0.08], [0.05, 1, -0.22], [0.42, 1, 0.08], [0.42, 1, -0.3], [0.42, 1, -0.3], [0.42, 1, 0.08], [0.9, 1, 0.04]];
    const v = [...body, ...wing, ...wing.map(([x, y, z]) => [-x!, y!, z!])].flat(), g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
    g.setAttribute('at', this.#at); g.setAttribute('go', this.#go); g.instanceCount = FLOCK;
    this.root = new Mesh(g, new ShaderMaterial({
      side: DoubleSide, uniforms: { from: { value: new Vector3() }, age: { value: 0 }, dark: { value: 0 }, flock: { value: new Vector2() } },
      vertexShader: `attribute vec4 at; attribute vec4 go; uniform vec3 from; uniform float age; uniform vec2 flock; varying float vShade; varying float vPale;
        // Always round the place, never through what stands on it.
        vec3 way(float t) {
          float gather = smoothstep(.3, 2., t), apart = mod(flock.x - at.x + 3.1416, 6.2832) - 3.1416, a = at.x + apart * .62 * gather + flock.y * 1.5 * t * smoothstep(0., 1.1, t), r = at.y + .42 * t + .16 * sin(t * 2.3 + go.z * 40.);
          return vec3(cos(a) * r, .025 + go.x * t * smoothstep(0., .35, t) + .07 * sin(t * 3.1 + go.z * 60.) * smoothstep(0., 1., t), sin(a) * r);
        }
        void main() {
          float t = max(0., age - at.w), up = smoothstep(0., .22, t), size = at.z * smoothstep(${GONE.toFixed(1)}, ${(GONE - 0.8).toFixed(1)}, age);
          vec3 here = way(t), on = way(t + .03) - here; vec2 head = normalize(on.xz + vec2(1e-5, 0.));
          // They beat hard to get up, then slower, with a glide now and then.
          float beat = t * mix(44., 30., smoothstep(.5, 1.6, t)) + go.z * 50., flap = up * mix(1., .35 + .65 * smoothstep(-.5, .2, sin(t * 2.6 + go.z * 25.)), smoothstep(1., 1.8, t));
          float side = sign(position.x), x = abs(position.x), arm = min(x, .42), hand = max(0., x - .42), a = .16 + .8 * sin(beat) * flap, b = .5 * a + 1.05 * sin(beat - 1.1) * flap;
          vec3 p = vec3(side * mix(x, (arm * cos(a) + hand * cos(b)) * mix(.3, 1., up), position.y), position.y * (arm * sin(a) + hand * sin(b)), position.z);
          p.y -= p.x * flock.y * .5 * smoothstep(.4, 1.2, t);
          vShade = .84 + .3 * position.y * side * sin(a) - .3 * hand; vPale = go.w;
          gl_Position = projectionMatrix * viewMatrix * vec4(from + here + size * vec3(-p.x * head.y - p.z * head.x, p.y, p.x * head.x - p.z * head.y), 1.);
        }`,
      fragmentShader: `uniform float dark; varying float vShade; varying float vPale;
        void main() { gl_FragColor = vec4(mix(mix(vec3(.15, .17, .20), vec3(.36, .39, .43), vPale / .82), vec3(.88, .88, .86), step(.82, vPale)) * vShade * mix(1., .3, dark), 1.);
          #include <colorspace_fragment>
        }`,
    }));
    this.root.frustumCulled = this.root.visible = false;
  }
  start(b: Blow): void {
    const u = this.root.material.uniforms;
    for (let i = 0; i < FLOCK; i++) {
      const far = 0.95 + 1.5 * Math.random();
      this.#at.setXYZW(i, Math.random() * 2 * Math.PI, far, 0.105 + 0.03 * Math.random(), 0.05 * far + 0.25 * Math.random());
      this.#go.setXYZW(i, 0.55 + 0.45 * Math.random(), 0, Math.random(), Math.random());
    }
    this.#at.needsUpdate = this.#go.needsUpdate = true;
    (u['from']!.value as Vector3).set(b.x, b.y, b.z); u['age']!.value = 0; (u['flock']!.value as Vector2).set(Math.random() * 2 * Math.PI, Math.random() < 0.5 ? -1 : 1); u['dark']!.value = this.night();
    this.root.visible = true;
  }
  update(dt: number): boolean { return this.root.visible && (this.root.visible = (this.root.material.uniforms['age']!.value += dt) < GONE); }
  clear(): void { this.root.visible = false; }
  dispose(): void { this.root.geometry.dispose(); this.root.material.dispose(); }
}

const WALL: Record<Player, number> = { dark: 0x5a6675, light: 0xd9d2c4 };

export function crush(still: boolean, tier: Tier, night: () => number, aside: IUniform<Vector2>): Crush {
  const many = (n: number) => Math.round(n * (tier === 'low' ? 0.55 : 1)), stone = () => new MeshStandardMaterial({ roughness: 0.92 }), shadow = { aside, dark: 0.3 };
  const day = new Color(0xd8cec2), dusk = new Color(0x676b76), glass = (): BufferGeometry => new BoxGeometry(1, 0.05, 0.7);
  return new Crush(still, [
    new Bits({
      most: many(64), shape: lump(7), tint: WALL, look: stone(), shadow, dye: 'diffuseColor.rgb = mix(tint, vec3(.36, .33, .30), step(.62, vPick)) * (.65 + .55 * fract(vPick * 13.));',
      flight: { fall: 11, drag: 2.2, bounce: 0.28, lies: 0.4, stands: 0.45 },
      each: (_i, r) => { const force = 0.3 + 0.7 * r(); return { out: 1 + 4.2 * force, up: 0.8 + 3.6 * r() * force, lasts: 1.5 + 1.2 * r(), size: 0.05 + 0.15 * r() ** 1.7, spin: 3 + 8 * r(), from: 0.94, after: 0.05 * r() }; },
    }),
    new Bits({
      most: many(22), shape: new BoxGeometry(1, 0.2, 0.62), tint: WALL, look: stone(), shadow, dye: 'diffuseColor.rgb = tint * (.75 + .4 * fract(vPick * 7.));',
      flight: { fall: 11, drag: 2.4, bounce: 0.24, lies: 0.1, stands: 0.42 },
      each: (_i, r) => ({ out: 1 + 3 * r(), up: 1 + 2.4 * r(), lasts: 1.7 + 1 * r(), size: 0.14 + 0.18 * r(), spin: 3 + 5 * r(), from: 0.9 }),
    }),
    new Bits({
      most: many(34), shape: glass(), shadow: { aside, dark: 0.12 }, look: new MeshStandardMaterial({ roughness: 0.08, metalness: 0.7, color: 0x9fb8c6 }), dye: '',
      flight: { fall: 10, drag: 1.9, bounce: 0.3, lies: 0.03, stands: 0.36 },
      each: (_i, r) => ({ out: 1.4 + 4.4 * r(), up: 1.4 + 3.4 * r(), lasts: 1.2 + 1 * r(), size: 0.03 + 0.05 * r(), spin: 8 + 14 * r(), from: 0.92 }),
    }),
    new Smoke({ most: many(64), seconds: 2.3, reach: 1.55, rise: 0.5, size: [0.2, 0.56], tint: () => day.clone().lerp(dusk, night()), full: 0.9 }),
    new Pigeons(night),
  ]);
}
