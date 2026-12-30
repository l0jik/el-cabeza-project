/** What Cabeza Nova brings along in the opening: a bigger board, slides, two pairs of black holes and a few pieces, different every time. The game it leads to has the same ones. */
import { ORIENTATIONS } from '../core/pieces';
import type { Piece, PieceType, Square } from '../core/types';
import { change, CLASSIC_OPTIONS, fit, OPTIONS, PIVOT_CAPABLE, type GameOptions } from '../game/options';
import { BIG, SLIDE } from './growth';
import { classicOpening, holesTouch, mirrorPiece, mirrorSquare, shuffledIndices, type Random } from '../game/setup';

export interface Mix { options: GameOptions; /** In pairs: a hole and its way out. */ holes: Square[]; /** Both sides' in turn: one of the dark side, then its mirror image. */ guests: Piece[] }

const { rows, cols } = BIG, KINDS = 4, ROWS = 4;
const others = OPTIONS.filter((o) => o.group === 'pieces').map((o) => o.id as PieceType).slice(5);
const under = (p: Piece): string[] => Array.from({ length: p.w * p.h }, (_, i) => `${p.row + Math.floor(i / p.w)},${p.col + (i % p.w)}`);

export function novaMix(random: Random): Mix {
  for (;;) {
    const holes: Square[] = [];
    while (holes.length < 4) {
      // The middle four rows, where nobody starts.
      const a = { row: rows / 2 - 2 + Math.floor(random() * 2), col: Math.floor(random() * cols) }, b = mirrorSquare(a, rows, cols);
      if (!holesTouch(a, b) && !holes.some((h) => holesTouch(h, a) || holesTouch(h, b))) holes.push(a, b);
    }
    const opening = classicOpening(rows, cols).filter((p) => p.owner === 'dark'), opa = opening.find((p) => p.type === 'opa')!;
    // Nobody stands where the Opa will slide.
    const taken = new Set([...opening.flatMap(under), ...under({ ...opa, h: opa.h + SLIDE.squares }), ...holes.map((h) => `${h.row},${h.col}`)]), guests: Piece[] = [];
    for (const i of shuffledIndices(others.length, random)) {
      if (guests.length === 2 * KINDS) break;
      const type = others[i]!, poses = ORIENTATIONS[type], spots = poses.flatMap((o) => Array.from({ length: Math.max(0, ROWS - o.h + 1) * Math.max(0, cols - o.w + 1) }, (_, k): Piece => {
        const wide = cols - o.w + 1;
        return { id: `dark-${type}`, type, owner: 'dark', row: Math.floor(k / wide), col: k % wide, ...o };
      })).filter((p) => !under(p).some((s) => taken.has(s)));
      const p = spots[Math.floor(random() * spots.length)];
      if (!p) continue;
      for (const s of under(p)) taken.add(s);
      guests.push(p, mirrorPiece(p, rows, cols));
    }
    let options: GameOptions = { ...CLASSIC_OPTIONS };
    const put = <K extends keyof GameOptions>(id: K, v: GameOptions[K]): void => { options = change(options, id, v, random); };
    for (const p of guests) if (p.owner === 'dark') put(p.type, 1);
    put('cols', cols); put('rows', rows); put('slide', true);
    put('cantileverPivot', PIVOT_CAPABLE.some((p) => options[p] > 0));
    put('holeSets', 2); put('blackHoleSquares', true);
    put('holeSpots', [holes[0]!, holes[2]!].map((h) => ({ ...h, random: true })));
    if (guests.length === 2 * KINDS && fit(options).fits) return { options, holes, guests };
  }
}
