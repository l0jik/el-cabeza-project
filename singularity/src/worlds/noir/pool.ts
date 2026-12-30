/** Light on the ground round the piece in hand. It lies flat and keeps to the piece's footprint however the piece itself is turned. */
import { AdditiveBlending, Color, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type ColorRepresentation } from 'three';
import type { Piece } from '../../core/types';
import { CUBE, DISC } from '../../scene/layout';

const SPILL = 0.62;

export function pool(p: Piece, color: ColorRepresentation, y: number): Mesh<PlaneGeometry, ShaderMaterial> & { shine(level: number): void } {
  const half = p.type === 'cabeza' ? new Vector3(DISC.radius, DISC.height / 2, DISC.radius) : new Vector3((p.w * CUBE) / 2, (p.z * CUBE) / 2, (p.h * CUBE) / 2);
  const m = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -5,
    uniforms: { half3: { value: half }, tint: { value: new Color(color) }, level: { value: 0 } },
    vertexShader: `
      uniform vec3 half3; varying vec2 vP, vH;
      void main() {
        mat3 m = mat3(modelMatrix); vec3 e = abs(m[0]) * half3.x + abs(m[1]) * half3.y + abs(m[2]) * half3.z;
        vH = e.xz; vP = position.xy * 2. * (vH + ${SPILL.toFixed(2)});
        gl_Position = projectionMatrix * viewMatrix * vec4(modelMatrix[3].x + vP.x, ${y.toFixed(4)}, modelMatrix[3].z + vP.y, 1.);
      }`,
    fragmentShader: `
      uniform vec3 tint; uniform float level; varying vec2 vP, vH;
      void main() {
        vec2 q = abs(vP) - vH + .08; float d = max(0., length(max(q, 0.)) - .08), k = max(0., 1. - d / ${SPILL.toFixed(2)});
        gl_FragColor = vec4(tint, level * (k * k * .55 + pow(k, 7.) * .45));
        #include <colorspace_fragment>
      }`,
  });
  // Laid in the shader, so its two sides change places as the piece turns over.
  m.side = 2;
  const mesh = new Mesh(new PlaneGeometry(1, 1), m);
  mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 4;
  return Object.assign(mesh, { shine(level: number) { mesh.visible = level > 0; m.uniforms['level']!.value = level; } });
}
