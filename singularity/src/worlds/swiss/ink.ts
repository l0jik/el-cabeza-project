/** Paper, board and rules. Every line is worked out per pixel as the exact share of the pixel it covers: sharp close up, never a shimmer or moiré far off. */
import {
  BackSide, Color, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Path, PlaneGeometry, Shape, ShaderMaterial, Vector2,
  type ColorRepresentation, type IUniform, type Material, type MeshStandardMaterial, type Texture,
} from 'three';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import type { Ruleset } from '../../core/types';
import { Q, SLAB, type Layout } from '../../scene/layout';

/** A colour as a GLSL constant, in the linear light shaders work in. */
export const glsl = (c: ColorRepresentation): string => `vec3(${new Color(c).toArray().map((v) => v.toFixed(5)).join(', ')})`;

const RULES = /* glsl */ `
  // Share of a pixel (px wide, at x) that lies between a and b.
  float span(float x, float a, float b, float px) { return clamp((min(x + px * .5, b) - max(x - px * .5, a)) / px, 0., 1.); }
  // A line of width w at distance d, never thinner than one pixel.
  float rule(float d, float w, float px) { w = max(w, px) * .5; return span(d, -w, w, px); }
  float block(vec2 p, vec2 a, vec2 b, vec2 px) { return span(p.x, a.x, b.x, px.x) * span(p.y, a.y, b.y, px.y); }
  // Outline of a rectangle of half size b.
  float frame(vec2 p, vec2 b, float w, vec2 px) { vec2 o = max(vec2(w), px) * .5; return block(p, -b - o, b + o, px) - block(p, -b + o, b - o, px); }
  float both(float a, float b) { return a + b - a * b; }`;

/**
 * `ink` is GLSL that changes `diffuseColor`. It is given p (scene units from the middle), px (size
 * of a pixel there), size (columns, rows), c (position in squares) and n (scene units to the nearest grid lines).
 */
export interface Inked { ink?: string; size?: IUniform<Vector2>; fade?: boolean; /** Read in the ink as `tooth`. */ tooth?: Texture }

function print(m: MeshLambertMaterial | MeshStandardMaterial, o: Inked, shade: ColorRepresentation | null, after = ''): void {
  const uniforms: Record<string, IUniform> = { size: o.size ?? { value: new Vector2(10, 10) }, shade: { value: new Color(shade ?? 0) }, tooth: { value: o.tooth ?? null } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = `varying vec2 vAt;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.)).xz;')}`;
    let f = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float inked = 0.;
      { vec2 p = vAt, px = vec2(length(vec2(dFdx(p.x), dFdy(p.x))), length(vec2(dFdx(p.y), dFdy(p.y)))) + 1e-5, c = p / ${Q.toFixed(4)} + size * .5, n = (abs(fract(c + .5) - .5)) * ${Q.toFixed(4)};
        ${o.ink ?? ''}
        ${o.fade ? 'diffuseColor.a *= 1. - smoothstep(16., 54., length(p));' : ''} }`);
    // Unlit paper reproduces its colour exactly; only a shadow darkens it.
    if (shade !== null) f = f.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>')
      .replace(/#include <lights_fragment_(begin|maps|end)>/g, '').replace(/vec3 outgoingLight = [^;]+;/, 'vec3 outgoingLight = diffuseColor.rgb * mix(shade, vec3(1.), getShadowMask());');
    if (after) f = f.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${after}`);
    s.fragmentShader = `varying vec2 vAt; uniform vec2 size; uniform vec3 shade; uniform sampler2D tooth;\n${RULES}\n${f}`;
  };
  const key = `print|${o.ink}|${o.fade}|${shade !== null}|${after}`;
  m.customProgramCacheKey = () => key;
}

/** Flat paper: its own colour in the light, `shade` times that in shadow. */
export function paper(color: ColorRepresentation, shade: ColorRepresentation, o: Inked = {}): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ color, transparent: o.fade === true });
  print(m, o, shade);
  return m;
}
/** A plain block's skin, set back a hair so the lines along its edges stay whole. */
export const matte = (color: ColorRepresentation): MeshLambertMaterial => new MeshLambertMaterial({ color, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 6 });
/** A shell seen from inside, which draws a line round a piece. It is flattened onto the board where it would sink into it, so the line goes all the way round. */
export function shell(color: ColorRepresentation, grow: number): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ color, side: BackSide, toneMapped: false }), floor = (0.012 - grow * 0.05).toFixed(5);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `vec4 at = modelMatrix * vec4(transformed, 1.); at.y = max(at.y, ${floor});
      vec4 mvPosition = viewMatrix * at; gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => `shell|${floor}`;
  return m;
}
/** Printed or engraved on a lit material; where the ink lies the metal is dulled. */
export function engraved(m: MeshStandardMaterial, o: Inked): MeshStandardMaterial {
  m.transparent = o.fade === true;
  print(m, o, null, 'metalnessFactor *= 1. - inked; roughnessFactor = mix(roughnessFactor, .8, inked);');
  return m;
}

export const strokes = (points: ArrayLike<number>): LineSegmentsGeometry => new LineSegmentsGeometry().setPositions(Float32Array.from(points));
/** Lines of constant weight on the screen, finer on a finer one, and drawn two hundredths nearer than the edges they follow so that they stay whole. */
export function pen(color: ColorRepresentation, px: number, opacity = 1): LineMaterial {
  const m = new LineMaterial({ color, linewidth: px / Math.sqrt(Math.min(3, devicePixelRatio || 1)), opacity, transparent: opacity < 1, toneMapped: false });
  m.vertexShader = m.vertexShader.replace('gl_Position = clip;', 'gl_Position = clip; gl_Position.z -= .02 / clip.w;');
  return m;
}
export function drawn(g: LineSegmentsGeometry, m: LineMaterial): LineSegments2 {
  const l = new LineSegments2(g, m);
  l.raycast = () => {};
  return l;
}

export interface SlabParts { top: Material; side: Material; edge?: LineMaterial }

/** The board as one solid, with the missing squares really cut out of it. */
export function slab(layout: Layout, rules: Ruleset, m: SlabParts): Group {
  const g = new Group(), x = layout.slabX / 2, z = layout.slabZ / 2, h = Q / 2, wire: number[] = [];
  const outline = (cx: number, cz: number, a: number, b: number) => {
    const c = [[-a, -b], [a, -b], [a, b], [-a, b]] as const;
    c.forEach(([u, v], i) => {
      const [s, t] = c[(i + 1) % 4]!;
      wire.push(cx + u, 0.002, cz + v, cx + s, 0.002, cz + t, cx + u, 0, cz + v, cx + u, -SLAB, cz + v, cx + u, -SLAB, cz + v, cx + s, -SLAB, cz + t);
    });
    return c;
  };
  // The outline is drawn in x and -z, which stands the solid the right way up when it is laid down.
  const shape = new Shape(outline(0, 0, x, z).map(([u, v]) => new Vector2(u, -v)));
  for (const s of rules.missing) {
    const [cx, cz] = layout.centre(s);
    shape.holes.push(new Path(outline(cx, cz, h, h).map(([u, v]) => new Vector2(cx + u, -cz - v))));
  }
  const solid = new Mesh(new ExtrudeGeometry(shape, { depth: SLAB, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -SLAB, 0), [m.top, m.side]);
  solid.castShadow = solid.receiveShadow = true;
  g.add(solid);
  if (m.edge) g.add(drawn(strokes(wire), m.edge));
  return g;
}

/** A missing square is marked as a draughtsman marks an opening: a cross on the floor below. */
export function opening(m: LineMaterial): Group {
  const h = Q / 2 - 0.012, y = -SLAB + 0.012, g = new Group();
  g.add(drawn(strokes([-h, y, -h, h, y, h, -h, y, h, h, y, -h]), m));
  return g;
}

/** A black hole drawn by a few lines of GLSL: \`vec4 hole(float r, float px)\`, r in scene units; `second` is 1 for the other pair. */
export function hole(body: string, second: boolean): Mesh {
  const mesh = new Mesh(new PlaneGeometry(1.3 * Q, 1.3 * Q).rotateX(-Math.PI / 2), new ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
    vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec2 vP; ${RULES}
      vec4 hole(vec2 p, float r, float px) { const float second = ${second ? '1.' : '0.'}; ${body} }
      void main() { float r = length(vP); gl_FragColor = hole(vP, r, length(vec2(dFdx(r), dFdy(r))) + 1e-5);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.position.y = 0.006;
  mesh.renderOrder = 1;
  return mesh;
}

export const flatInk = (map: MeshBasicMaterial['alphaMap'] = null): MeshBasicMaterial => new MeshBasicMaterial({
  vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, alphaMap: map, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
});
