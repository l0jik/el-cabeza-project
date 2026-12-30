/**
 * Pieces drawn as flat drawings, from the same cubes the rules use: the pictures beside a
 * piece's name and the moving diagrams in the rules. No second WebGL context, and a
 * diagram cannot disagree with the game, because the game plays it.
 */
import type { CSSProperties } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { parseVox, type Cube } from '../core/poses';
import { ORIENTATIONS, PIECE_NAMES } from '../core/pieces';
import { NO_LAWS, type Laws, type Piece, type PieceType } from '../core/types';
import { Match } from '../game/match';

export interface Eye { az: number; el: number }
const EYE: Eye = { az: -0.62, el: 0.62 };

/** Orthographic: x east, y south, z up → the page. */
const camera = ({ az, el }: Eye) => {
  const c = Math.cos(az), s = Math.sin(az), se = Math.sin(el), ce = Math.cos(el);
  return {
    to: (x: number, y: number, z: number): [number, number] => [x * c - y * s, (x * s + y * c) * se - z * ce],
    near: (x: number, y: number, z: number) => (x * s + y * c) * ce + z * se,
  };
};

const FACES: readonly { n: [number, number, number]; at: [number, number, number][]; shade: number }[] = [
  { n: [0, 0, 1], at: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], shade: 0 },
  { n: [0, 0, -1], at: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], shade: 0.5 },
  { n: [0, 1, 0], at: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], shade: 0.16 },
  { n: [0, -1, 0], at: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], shade: 0.22 },
  { n: [1, 0, 0], at: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], shade: 0.36 },
  { n: [-1, 0, 0], at: [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], shade: 0.3 },
];

const cubesOf = (p: Pick<Piece, 'w' | 'h' | 'z' | 'vox'>): readonly Cube[] => (p.vox ? parseVox(p.vox)
  : Array.from({ length: p.w * p.h * p.z }, (_, i): Cube => [i % p.w, Math.floor(i / p.w) % p.h, Math.floor(i / (p.w * p.h))]));

interface Quad { d: string; shade: number; near: number }
interface Drawn { quads: Quad[]; near: number; lo: [number, number]; hi: [number, number] }

function draw(p: Pick<Piece, 'w' | 'h' | 'z' | 'vox'> & { type: PieceType }, ox: number, oy: number, eye: Eye): Drawn {
  const cam = camera(eye), quads: Quad[] = [], lo: [number, number] = [1e9, 1e9], hi: [number, number] = [-1e9, -1e9];
  const see = (q: [number, number]) => { lo[0] = Math.min(lo[0], q[0]); lo[1] = Math.min(lo[1], q[1]); hi[0] = Math.max(hi[0], q[0]); hi[1] = Math.max(hi[1], q[1]); return q; };
  const path = (l: [number, number][]) => `M${l.map((q) => see(q).map((n) => n.toFixed(3)).join(' ')).join('L')}Z`;
  if (p.type === 'cabeza') {
    const ring = (z: number, from = 0, to = 2 * Math.PI, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return cam.to(ox + 0.5 + 0.36 * Math.cos(a), oy + 0.5 + 0.36 * Math.sin(a), z); });
    // The near half of the rim, joined to the top: the disc's visible side.
    const front = Math.PI / 2 - eye.az, lower = ring(0, front - Math.PI / 2, front + Math.PI / 2), upper = ring(0.26, front - Math.PI / 2, front + Math.PI / 2).reverse();
    quads.push({ d: path([...lower, ...upper]), shade: 0.3, near: 0 }, { d: path(ring(0.26)), shade: 0, near: 1 });
  } else {
    const cubes = cubesOf(p), has = new Set(cubes.map((c) => c.join()));
    for (const [x, y, z] of cubes) for (const f of FACES) {
      if (has.has([x + f.n[0], y + f.n[1], z + f.n[2]].join()) || cam.near(...f.n) <= 0.001) continue;
      quads.push({ d: path(f.at.map(([a, b, c]) => cam.to(ox + x + a, oy + y + b, z + c))), shade: f.shade, near: cam.near(ox + x + 0.5 + f.n[0] / 2, oy + y + 0.5 + f.n[1] / 2, z + 0.5 + f.n[2] / 2) });
    }
    quads.sort((a, b) => a.near - b.near);
  }
  return { quads, near: cam.near(ox + p.w / 2, oy + p.h / 2, p.z / 2), lo, hi };
}

const Faces = ({ d, cls = '', style }: { d: Drawn; cls?: string; style?: CSSProperties }) => (
  <g class={`solid ${cls}`} style={style}>
    {d.quads.map((q, i) => <g key={i}><path d={q.d} class="face" /><path d={q.d} class="shade" style={{ opacity: q.shade }} /></g>)}
  </g>
);

const poseOf = (type: PieceType) => ({ type, ...ORIENTATIONS[type][0]! });

/** One piece, still. */
export function PieceMark({ type, size = 44, eye = EYE }: { type: PieceType; size?: number; eye?: Eye }) {
  const d = useMemo(() => draw(poseOf(type), 0, 0, eye), [type, eye.az, eye.el]);
  const span = Math.max(d.hi[0] - d.lo[0], d.hi[1] - d.lo[1], 2.3) * 1.08, cx = (d.lo[0] + d.hi[0]) / 2, cy = (d.lo[1] + d.hi[1]) / 2;
  return <svg class="piece-mark" width={size} height={size} viewBox={`${cx - span / 2} ${cy - span / 2} ${span} ${span}`} aria-hidden="true"><Faces d={d} /></svg>;
}

/** One piece in the hand: drag to turn it. */
export function PieceTurner({ type, size = 260 }: { type: PieceType; size?: number }) {
  const [eye, setEye] = useState<Eye>(EYE), from = useRef<{ x: number; y: number; eye: Eye } | null>(null);
  const { w, h, z } = poseOf(type), d = useMemo(() => draw(poseOf(type), -w / 2, -h / 2, eye), [type, eye]), span = Math.hypot(w, h, z) * 1.12;
  const mid = camera(eye).to(0, 0, z / 2);
  return (
    <svg
      class="piece-turner" width={size} height={size} viewBox={`${mid[0] - span / 2} ${mid[1] - span / 2} ${span} ${span}`} role="img" aria-label={PIECE_NAMES[type].name}
      onPointerDown={(e) => { from.current = { x: e.clientX, y: e.clientY, eye }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { const f = from.current; if (f) setEye({ az: f.eye.az - (e.clientX - f.x) * 0.011, el: Math.max(-1.3, Math.min(1.5, f.eye.el + (e.clientY - f.y) * 0.009)) }); }}
      onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}
    ><Faces d={d} /></svg>
  );
}

export interface Demo {
  cols: number;
  rows: number;
  pieces: Piece[];
  /** Moves to play, by piece and key; an empty list just shows the board. */
  steps: { id: string; key: number }[];
  laws?: Partial<Laws>;
  holes?: { row: number; col: number }[];
  missing?: { row: number; col: number }[];
  /** Lit in the accent: the far row, say. */
  lit?: { row: number; col: number }[];
}
export const at = (type: PieceType, owner: 'dark' | 'light', row: number, col: number, over: Partial<Piece> = {}): Piece => ({ id: `${owner}-${type}-${row}-${col}`, ...poseOf(type), owner, row, col, ...over });

/** Plays a few real moves on a scrap of board, over and over, while it can be seen. */
export function Diagram({ demo, height = 118 }: { demo: Demo; height?: number }) {
  const frames = useMemo(() => {
    const m = new Match({ rules: { rows: demo.rows, cols: demo.cols, laws: { ...NO_LAWS, threeActions: true, ...demo.laws }, blackHoles: demo.holes ?? [], missing: demo.missing ?? [] }, pieces: demo.pieces, first: 'light' });
    const out = [{ pieces: demo.pieces as readonly Piece[], moved: '' }];
    for (const s of demo.steps) { const p = m.play(s.id, s.key); if (!p) break; out.push({ pieces: p.step.after, moved: s.id }); }
    return out;
  }, [demo]);
  const [n, setN] = useState(0), ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (frames.length < 2) return;
    let id = 0;
    const see = new IntersectionObserver(([e]) => { clearInterval(id); if (e!.isIntersecting) id = window.setInterval(() => setN((k) => (k + 1) % (frames.length + 1)), 1100); });
    see.observe(ref.current!);
    return () => { clearInterval(id); see.disconnect(); };
  }, [frames]);
  const now = frames[Math.min(n, frames.length - 1)]!, before = n > 0 && n < frames.length ? frames[n - 1]!.pieces.find((p) => p.id === now.moved) : undefined;
  const cam = camera(EYE), corners = [[0, 0], [demo.cols, 0], [demo.cols, demo.rows], [0, demo.rows]].map(([x, y]) => cam.to(x!, y!, 0));
  const x0 = Math.min(...corners.map((c) => c[0])), x1 = Math.max(...corners.map((c) => c[0])), y0 = Math.min(...corners.map((c) => c[1])) - 1.5, y1 = Math.max(...corners.map((c) => c[1]));
  const square = (r: number, c: number, pad = 0) => `M${[[c + pad, r + pad], [c + 1 - pad, r + pad], [c + 1 - pad, r + 1 - pad], [c + pad, r + 1 - pad]].map(([x, y]) => cam.to(x!, y!, 0).map((v) => v.toFixed(3)).join(' ')).join('L')}Z`;
  const is = (l: { row: number; col: number }[] | undefined, r: number, c: number) => !!l?.some((s) => s.row === r && s.col === c);
  const solids = now.pieces.map((p) => ({ p, d: draw(p, p.col, p.row, EYE) })).sort((a, b) => a.d.near - b.d.near);
  return (
    <svg ref={ref} class="diagram" height={height} viewBox={`${x0 - 0.15} ${y0 - 0.1} ${x1 - x0 + 0.3} ${y1 - y0 + 0.25}`} aria-hidden="true">
      {Array.from({ length: demo.rows * demo.cols }, (_, i) => { const r = Math.floor(i / demo.cols), c = i % demo.cols; return is(demo.missing, r, c) ? null : <path key={i} d={square(r, c)} class={`sq ${is(demo.holes, r, c) ? 'hole' : is(demo.lit, r, c) ? 'lit' : ''}`} />; })}
      {before && <Faces d={draw(before, before.col, before.row, EYE)} cls={`${before.owner} ghost`} />}
      {solids.map(({ p, d }) => <Faces key={p.id} d={d} cls={`${p.owner} ${p.id === now.moved ? 'moved' : ''}`} />)}
    </svg>
  );
}
