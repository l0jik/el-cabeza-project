/** The table of the opening: black lacquer under a warm lamp, stepped gold lines let in round the board, and in the polish the pieces a second time. */
import { AdditiveBlending, Color, Group, Mesh, MeshStandardMaterial, PlaneGeometry, type Object3D, type ShaderMaterial } from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import type { Tier } from '../scene/world';

/** What everything fades into away from the lamp. */
export const BLACK = 0x060505;
const rgb = (hex: number): string => { const c = new Color(hex); return `vec3(${[c.r, c.g, c.b].map((v) => v.toFixed(5)).join()})`; };

// The lines are drawn round the bigger board, so that it finds its place in them when it comes.
const LOOK = `
  varying vec2 vG; uniform vec3 uBack; float gGold;
  float gLine(float d, float w, float px) { return smoothstep(w + px, w - px * .2, abs(d)) * min(1., w * 2. / px + .25); }
  vec3 lacquer(vec2 p) {
    float px = max(length(dFdx(p)), length(dFdy(p))) + 1e-5; vec2 a = abs(p);
    float o = min(max(a.x - 9.6, a.y - 8.6), max(a.x - 8.6, a.y - 9.6));
    gGold = max(gLine(o, .045, px), max(gLine(o - .34, .02, px), gLine(o + .24, .012, px) * .7));
    return mix(${rgb(0x100e0d)}, ${rgb(0xe0b468)}, gGold);
  }`;

export function lacquer(tier: Tier): { root: Object3D; dispose(): void } {
  const root = new Group(), body = new MeshStandardMaterial({ roughness: 0.4, envMapIntensity: 0.04 }), top = new Mesh(new PlaneGeometry(400, 400).rotateX(-Math.PI / 2), body);
  body.onBeforeCompile = (s) => {
    s.uniforms['uBack'] = { value: new Color(BLACK) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${LOOK}`)
      .replace('#include <map_fragment>', 'diffuseColor.rgb = lacquer(vG);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= .1 + gGold;')
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uBack, smoothstep(9., 34., length(vG)));\n#include <opaque_fragment>');
  };
  top.receiveShadow = true; root.add(top);
  let polish: Reflector | null = null;
  if (tier !== 'low') {
    const high = tier === 'high', reach = high ? 2 : 1, taps = (2 * reach + 1) ** 2, size = high ? 1024 : 768;
    polish = new Reflector(new PlaneGeometry(60, 60), { textureWidth: size, textureHeight: size, multisample: high ? 4 : 0, clipBias: 0.003, shader: {
      name: 'polish', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, back: { value: new Color(BLACK) } },
      vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vEye; varying vec2 vP; void main() { vUv = textureMatrix * vec4(position, 1.); vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vEye = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      // Only what stands on the table is added to it, a little smeared, and more of it the flatter one looks.
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 back; varying vec4 vUv; varying vec3 vEye; varying vec2 vP;
        void main() {
          vec2 u = vUv.xy / vUv.w; vec3 s = vec3(0.);
          for (int i = -${reach}; i <= ${reach}; i++) for (int j = -${reach}; j <= ${reach}; j++) s += texture2D(tDiffuse, u + vec2(i, j) * ${high ? '.0011' : '.0018'}).rgb;
          float flat_ = pow(1. - clamp(normalize(vEye).y, 0., 1.), 2.4);
          gl_FragColor = vec4(max(s / ${taps}. - back * 1.02, 0.) * .8 * (.2 + .8 * flat_) * smoothstep(26., 14., length(vP)), 1.);
          #include <colorspace_fragment>
        }` } });
    const m = polish.material as ShaderMaterial;
    m.transparent = true; m.blending = AdditiveBlending; m.depthWrite = false;
    polish.rotateX(-Math.PI / 2); polish.position.y = 0.004; root.add(polish);
  }
  return { root, dispose: () => { top.geometry.dispose(); body.dispose(); polish?.geometry.dispose(); polish?.dispose(); } };
}
