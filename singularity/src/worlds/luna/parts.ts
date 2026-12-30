/** Builds one mesh out of many small painted parts, so a whole building or a lander is a single draw. */
import { BufferAttribute, BufferGeometry, Color, Euler, Matrix4, MeshStandardMaterial, Quaternion, Vector3, FrontSide, type ColorRepresentation, type Side } from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Vec = readonly [x: number, y: number, z: number];
const c = new Color(), m = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3();

export const matrix = (at: Vec = [0, 0, 0], turn: Vec = [0, 0, 0], scale: Vec | number = 1): Matrix4 =>
  new Matrix4().compose(p.set(...at), q.setFromEuler(e.set(...turn, 'YXZ')), typeof scale === 'number' ? s.setScalar(scale) : s.set(...scale));

export class Parts {
  readonly #list: BufferGeometry[] = [];
  /** Everything added from now on is placed inside this. */
  frame = new Matrix4();

  /** `glow` is light of its own, in the part's colour. The geometry is used up. */
  add(g: BufferGeometry, color: ColorRepresentation, at?: Vec, turn?: Vec, scale?: Vec | number, glow = 0): this {
    let part = g.index ? g : mergeVertices(g);
    if (part !== g) g.dispose();
    for (const name of Object.keys(part.attributes)) if (!['position', 'normal', 'bay'].includes(name)) part.deleteAttribute(name);
    part = part.applyMatrix4(m.multiplyMatrices(this.frame, matrix(at, turn, scale)));
    const n = part.attributes['position']!.count, paint = new Float32Array(n * 3), light = new Float32Array(n).fill(glow);
    c.set(color);
    for (let i = 0; i < n; i++) c.toArray(paint, i * 3);
    part.setAttribute('color', new BufferAttribute(paint, 3));
    part.setAttribute('glow', new BufferAttribute(light, 1));
    if (!part.attributes['bay']) part.setAttribute('bay', new BufferAttribute(new Float32Array(n * 4), 4));
    this.#list.push(part);
    return this;
  }

  done(): BufferGeometry {
    const out = mergeGeometries(this.#list)!;
    for (const g of this.#list.splice(0)) g.dispose();
    return out;
  }
}

/** The one paint for everything built this way: colour and glow by vertex. */
export function paintwork(roughness = 0.55, metalness = 0.08, side: Side = FrontSide): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness, metalness, side });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vGlow;');
  };
  return m;
}
