/**
 * Pieces drawn as flat drawings, from the same cubes the rules use: the pictures beside a
 * piece's name and the moving diagrams in the rules. No second WebGL context, and a
 * diagram cannot disagree with the game, because the game plays it.
 */
import type { CSSProperties } from 'preact';
import { useEffect, useId, useMemo, useRef, useState } from 'preact/hooks';
import { parseVox, type Cube } from '../core/poses';
import { ORIENTATIONS, PIECE_NAMES } from '../core/pieces';
import { NO_LAWS, type Laws, type Piece, type PieceType } from '../core/types';
import { Match, type Step } from '../game/match';
import { DCOL, DROW, plainKey } from '../core/directions';
import { quad, smooth } from '../scene/ease';
import { courseOf, type Place } from './tumble';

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

/**
 * `edge`: where the piece has an edge. A piece is one solid, so where two cubes meet in one face there is no line;
 * their two halves of it overlap a little, or a hairline would show, and `edge` has the next cubes' edges too, which
 * that overlap may have touched. `lines` counts its own.
 */
interface Quad { d: string; edge: string; lines: number; shade: number; near: number }
interface Drawn { quads: Quad[]; near: number; lo: [number, number]; hi: [number, number] }

const STILL: Place = (x, y, z) => [x, y, z];

/** `place` moves it from where it stands; `tall` is how much of a Cabeza's height is left. */
function draw(p: Pick<Piece, 'w' | 'h' | 'z' | 'vox'> & { type: PieceType }, ox: number, oy: number, eye: Eye, place: Place = STILL, tall = 1): Drawn {
  const cam = camera(eye), quads: Quad[] = [], lo: [number, number] = [1e9, 1e9], hi: [number, number] = [-1e9, -1e9];
  const see = (q: [number, number]) => { lo[0] = Math.min(lo[0], q[0]); lo[1] = Math.min(lo[1], q[1]); hi[0] = Math.max(hi[0], q[0]); hi[1] = Math.max(hi[1], q[1]); return q; };
  const path = (l: [number, number][]) => `M${l.map((q) => see(q).map((n) => n.toFixed(3)).join(' ')).join('L')}Z`;
  if (p.type === 'cabeza') {
    const ring = (z: number, from = 0, to = 2 * Math.PI, n = 28) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return cam.to(...place(ox + 0.5 + 0.36 * Math.cos(a), oy + 0.5 + 0.36 * Math.sin(a), z)); });
    // The near half of the rim, joined to the top: the disc's visible side.
    const front = Math.PI / 2 - eye.az, lower = ring(0, front - Math.PI / 2, front + Math.PI / 2), top = 0.26 * tall, upper = ring(top, front - Math.PI / 2, front + Math.PI / 2).reverse();
    const side = path([...lower, ...upper]), lid = path(ring(top));
    quads.push({ d: side, edge: side, lines: 1, shade: 0.3, near: 0 }, { d: lid, edge: lid, lines: 1, shade: 0, near: 1 });
  } else {
    const cubes = cubesOf(p), has = new Set(cubes.map((c) => c.join()));
    for (const [x, y, z] of cubes) for (const f of FACES) {
      if (has.has([x + f.n[0], y + f.n[1], z + f.n[2]].join())) continue;
      const mid = place(ox + x + 0.5, oy + y + 0.5, z + 0.5), face = place(ox + x + 0.5 + f.n[0] / 2, oy + y + 0.5 + f.n[1] / 2, z + 0.5 + f.n[2] / 2), n = [0, 1, 2].map((i) => 2 * (face[i]! - mid[i]!)) as [number, number, number];
      if (cam.near(...n) <= 0.001) continue;
      const on = (q: readonly number[]) => cam.to(...place(ox + q[0]!, oy + q[1]!, q[2]!)), ends = (i: number) => [f.at[i]!, f.at[(i + 1) % 4]!] as const;
      /** The cube that carries this face on past its side `i`, if one does. */
      const next = (q: readonly number[], i: number): [number, number, number] | null => {
        const [a, b] = ends(i), to = [0, 1, 2].map((k) => q[k]! + (a[k] === b[k] && !f.n[k] ? (a[k] ? 1 : -1) : 0)) as [number, number, number];
        return has.has(to.join()) && !has.has(to.map((v, k) => v + f.n[k]!).join()) ? to : null;
      };
      const edges = (q: readonly number[]) => [0, 1, 2, 3].filter((i) => !next(q, i)).map((i) => `M${ends(i).map((e) => on(e.map((v, k) => v + q[k]!)).map((v) => v.toFixed(3)).join(' ')).join('L')}`);
      const cube = [x, y, z], corners = f.at.map((a) => a.map((v, k) => v + cube[k]!)), own = edges(cube), beside: string[] = [];
      for (let i = 0; i < 4; i++) {
        const to = next(cube, i);
        if (!to) continue;
        beside.push(...edges(to));
        for (const j of [i, (i + 1) % 4]) {
          // Not out of an inner corner, where the cube across it is not there.
          const other = next(cube, j === i ? (i + 3) % 4 : (i + 1) % 4);
          if (!other || has.has(to.map((v, k) => v + other[k]! - cube[k]!).join())) corners[j] = corners[j]!.map((v, k) => v + (to[k]! - cube[k]!) * 0.05);
        }
      }
      quads.push({ d: path(corners.map(on)), edge: [...beside, ...own].join(''), lines: own.length, shade: place === STILL ? f.shade : shadeOf(n), near: cam.near(...face) });
    }
    quads.sort((a, b) => a.near - b.near);
  }
  return { quads, near: cam.near(...place(ox + p.w / 2, oy + p.h / 2, p.z / 2)), lo, hi };
}

/** A face's shade while it turns: between those of the ways it lies between. */
const shadeOf = (n: readonly [number, number, number]): number => FACES.reduce((sum, f) => sum + f.shade * Math.max(0, n[0] * f.n[0] + n[1] * f.n[1] + n[2] * f.n[2]) ** 2, 0) / Math.max(1e-6, n[0] ** 2 + n[1] ** 2 + n[2] ** 2);

/** How much line there is on a piece, in cube edges, each face's own counted. */
export const linesOf = (p: Pick<Piece, 'w' | 'h' | 'z' | 'vox'> & { type: PieceType }): number => draw(p, 0, 0, EYE).quads.reduce((n, q) => n + q.lines, 0);

const Faces = ({ d, cls = '', style }: { d: Drawn; cls?: string; style?: CSSProperties }) => (
  <g class={`solid ${cls}`} style={style}>
    {d.quads.map((q, i) => <g key={i} style={{ '--shade': `${Math.round(q.shade * 1000) / 10}%` }}><path d={q.d} class="face" />{q.edge && <path d={q.edge} class="edge" />}</g>)}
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
  steps: { id: string; key: number; /** The rules forbid it: the piece tries, is stopped, and a cross says so. */ refused?: true }[];
  laws?: Partial<Laws>;
  holes?: { row: number; col: number }[];
  missing?: { row: number; col: number }[];
  /** Lit in the accent: the far row, say. */
  lit?: { row: number; col: number }[];
  /** Before each step, lights every square the piece could step to; the squares it has stood on stay outlined. */
  reach?: true;
}
export const at = (type: PieceType, owner: 'dark' | 'light', row: number, col: number, over: Partial<Piece> = {}): Piece => ({ id: `${owner}-${type}-${row}-${col}`, ...poseOf(type), owner, row, col, ...over });

const MOVE_MS = 700, TRY_MS = 2300, REST_MS = 550, LOOK_MS = 1300, END_MS = 1500;

/** A move the rules forbid, about to be tried. */
export interface Refused { id: string; key: number; before: readonly Piece[]; after: readonly Piece[]; refused: true }
export type Act = Step | Refused;
const isRefused = (a: Act): a is Refused => 'refused' in a;
const lasts = (a: Act, rest: number): number => rest + (isRefused(a) ? TRY_MS : MOVE_MS);

/** The demo as the game itself plays it, up to the first thing the game sees otherwise. */
export function actsOf(demo: Demo): Act[] {
  const m = new Match({ rules: { rows: demo.rows, cols: demo.cols, laws: { ...NO_LAWS, threeActions: true, ...demo.laws }, blackHoles: demo.holes ?? [], missing: demo.missing ?? [] }, pieces: demo.pieces, first: 'light' });
  const out: Act[] = [];
  for (const s of demo.steps) {
    if (s.refused) { if (m.find(s.id, s.key)) break; out.push({ id: s.id, key: s.key, before: m.pieces, after: m.pieces, refused: true }); continue; }
    const p = m.play(s.id, s.key);
    if (!p) break;
    out.push(p.step);
  }
  return out;
}

/** A try: up against what is in the way, back a little, once more, and home. How far it is out, of a square, and how plain the cross. */
export function tryAt(t: number): { out: number; cross: number } {
  const hill = (a: number, top: number, b: number) => (t <= a || t >= b ? 0 : smooth(t < top ? (t - a) / (top - a) : (b - t) / (b - top)));
  return { out: 0.2 * Math.max(hill(0, 0.14, 0.3), hill(0.24, 0.38, 0.62)), cross: t < 0.12 ? 0 : t < 0.18 ? (t - 0.12) / 0.06 : t > 0.92 ? (1 - t) / 0.08 : 1 };
}

/** Everything on the board at `t` of a step, each piece the way it really moves. */
export function sceneAt(step: Act, t: number): { p: Piece; d: Drawn }[] {
  if (isRefused(step)) {
    const { out } = tryAt(t), k = plainKey(step.key) & 7, dx = DCOL[k]! * out, dy = DROW[k]! * out;
    return step.before.map((p) => ({ p, d: p.id === step.id ? draw(p, p.col, p.row, EYE, (x, y, z) => [x + dx, y + dy, z]) : draw(p, p.col, p.row, EYE) }));
  }
  const u = quad(t);
  return step.before.map((p) => {
    if (p.id === step.id) return { p, d: draw(p, p.col, p.row, EYE, courseOf(step, u)) };
    const push = step.pushes.find((x) => x.id === p.id);
    if (push) return { p, d: draw(p, p.col, p.row, EYE, (x, y, z) => [x + (push.col - p.col) * u, y + (push.row - p.row) * u, z]) };
    // Flat only once the block comes down on it.
    if (p.id === step.crushes) return { p, d: draw(p, p.col, p.row, EYE, STILL, 1 - 0.95 * Math.max(0, (u - 0.8) / 0.2)) };
    return { p, d: draw(p, p.col, p.row, EYE) };
  });
}

/** Plays a few real moves on a scrap of board, over and over, while it can be seen. */
export function Diagram({ demo, height = 118 }: { demo: Demo; height?: number }) {
  const steps = useMemo(() => actsOf(demo), [demo]), id = useId(), rest = demo.reach ? LOOK_MS : REST_MS;
  /** Which step, and how far into it. */
  const [now, setNow] = useState({ n: 0, t: 0 }), ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    setNow({ n: 0, t: 0 });
    if (!steps.length) return;
    let frame = 0, clock = 0, last = 0;
    const all = steps.reduce((ms, s) => ms + lasts(s, rest), END_MS);
    const tick = (at: number) => {
      clock = (clock + Math.min(60, at - (last || at))) % all;
      last = at;
      let n = 0, into = clock;
      while (n < steps.length - 1 && into >= lasts(steps[n]!, rest)) into -= lasts(steps[n++]!, rest);
      const t = Math.min(1, Math.max(0, (into - rest) / (lasts(steps[n]!, rest) - rest)));
      setNow((was) => (was.n === n && was.t === t ? was : { n, t }));
      frame = requestAnimationFrame(tick);
    };
    const see = new IntersectionObserver(([e]) => { cancelAnimationFrame(frame); last = 0; if (e!.isIntersecting) frame = requestAnimationFrame(tick); });
    see.observe(ref.current!);
    return () => { cancelAnimationFrame(frame); see.disconnect(); };
  }, [steps, rest]);
  const step = steps[now.n], done = !!step && now.t === 1;
  const solids = (step && !done ? sceneAt(step, now.t) : (step?.after ?? demo.pieces).map((p) => ({ p, d: draw(p, p.col, p.row, EYE) }))).sort((a, b) => a.d.near - b.d.near);
  const cam = camera(EYE), corners = [[0, 0], [demo.cols, 0], [demo.cols, demo.rows], [0, demo.rows]].map(([x, y]) => cam.to(x!, y!, 0));
  const x0 = Math.min(...corners.map((c) => c[0])), x1 = Math.max(...corners.map((c) => c[0])), y0 = Math.min(...corners.map((c) => c[1])) - 1.5, y1 = Math.max(...corners.map((c) => c[1]));
  const square = (r: number, c: number, pad = 0) => `M${[[c + pad, r + pad], [c + 1 - pad, r + pad], [c + 1 - pad, r + 1 - pad], [c + pad, r + 1 - pad]].map(([x, y]) => cam.to(x!, y!, 0).map((v) => v.toFixed(3)).join(' ')).join('L')}Z`;
  const is = (l: { row: number; col: number }[] | undefined, r: number, c: number) => !!l?.some((s) => s.row === r && s.col === c);
  const gone = (r: number, c: number) => is(demo.missing, r, c), pit: { d: string; side: string }[] = [];
  // A hole has walls: the two sides of each missing square that face the eye, where the board goes on.
  for (const { row: r, col: c } of demo.missing ?? []) for (const [side, x, y, u, v] of [['back', c, r, c + 1, r], ['far', c + 1, r, c + 1, r + 1]] as const) {
    if (side === 'back' ? gone(r - 1, c) : gone(r, c + 1)) continue;
    pit.push({ side, d: `M${[cam.to(x, y, 0), cam.to(u, v, 0), cam.to(u, v, -0.55), cam.to(x, y, -0.55)].map((q) => q.map((n) => n.toFixed(3)).join(' ')).join('L')}Z` });
  }
  // Where it could go from here, and where it has been this turn.
  const stood = demo.reach && step ? [...steps.slice(0, now.n + 1).map((s) => s.before.find((p) => p.id === s.id)!), ...(done ? [step.after.find((p) => p.id === step.id)!] : [])] : [], here = stood.at(-1);
  const lit = here ? (now.t === 0 || (done && now.n < steps.length - 1) ? Array.from({ length: 9 }, (_, i) => ({ row: here.row - 1 + Math.floor(i / 3), col: here.col - 1 + (i % 3) })).filter((_, i) => i !== 4) : []) : demo.lit;
  const mouth = (demo.missing ?? []).map((s) => square(s.row, s.col)).join('');
  let cross = null;
  if (step && isRefused(step) && now.t > 0 && now.t < 1) {
    // Over the place where it is stopped: the side or the corner that it would have crossed.
    const p = step.before.find((q) => q.id === step.id)!, k = plainKey(step.key) & 7, into = gone(p.row + DROW[k]!, p.col + DCOL[k]!) ? 1 : 0.5;
    const [x, y] = cam.to(p.col + p.w / 2 + DCOL[k]! * p.w * into, p.row + p.h / 2 + DROW[k]! * p.h * into, into === 1 ? 0.1 : 0.72), { cross: on } = tryAt(now.t), r = 0.42 * (1.5 - 0.5 * on);
    const d = `M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`;
    cross = <g class="refused" style={{ opacity: on }}><path d={d} class="under" /><path d={d} /></g>;
  }
  return (
    <svg ref={ref} class="diagram" height={height} viewBox={`${x0 - 0.15} ${y0 - 0.1} ${x1 - x0 + 0.3} ${y1 - y0 + 0.25}`} aria-hidden="true">
      {Array.from({ length: demo.rows * demo.cols }, (_, i) => { const r = Math.floor(i / demo.cols), c = i % demo.cols; return is(demo.missing, r, c) ? null : <path key={i} d={square(r, c)} class={`sq ${is(demo.holes, r, c) ? 'hole' : is(lit, r, c) ? 'lit' : ''}`} />; })}
      {stood.map((s, i) => <path key={i} d={square(s.row, s.col, 0.09)} class="stood" />)}
      {mouth && <><clipPath id={id}><path d={mouth} /></clipPath><path d={mouth} class="pit" /><g clip-path={`url(#${id})`}>{pit.map((w, i) => <path key={i} d={w.d} class={`wall ${w.side}`} />)}</g><path d={mouth} class="brink" /></>}
      {solids.map(({ p, d }) => <Faces key={p.id} d={d} cls={p.owner} />)}
      {cross}
    </svg>
  );
}
