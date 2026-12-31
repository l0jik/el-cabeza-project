/** The void the board hangs in: a faint light behind it and below, enough to see what comes down through it dark. */
import { Mesh, PlaneGeometry, ShaderMaterial } from 'three';

/** GLSL to add to a finished colour: half a step of brightness either way, so that something faint fades out without showing the steps it goes by. */
export const GRAIN = '(fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.';

/** Stays with the screen, whichever way the board is turned. `mono` is 1 for the black and white board. */
export function haze(mono: { value: number }): Mesh {
  const m = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { mono },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 1., 1.); }',
    // Written in the screen's own colours: nothing to convert.
    fragmentShader: `uniform float mono; varying vec2 vAt;
      void main() {
        float r = length((vAt + vec2(0., .32)) * vec2(.62, .72));
        vec3 c = mix(vec3(52., 72., 90.), vec3(35., 50., 64.), smoothstep(0., .45, r));
        c = mix(mix(c, vec3(21., 32., 42.), smoothstep(.3, .8, r)), vec3(11., 17., 24.), smoothstep(.65, 1.1, r)) / 255.;
        gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(.3, .45, .25))) * vec3(1., 1., 1.04), mono) + ${GRAIN}, 1.);
      }`,
  }));
  m.frustumCulled = false;
  m.renderOrder = -1000;
  return m;
}
