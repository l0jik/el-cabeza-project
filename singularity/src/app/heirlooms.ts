/** What a player of the original game left in this browser, carried over once: language, switches, sound, rules kept by name. */
import type { Player } from '../core/types';

type Bag = Record<string, unknown>;
const bag = (x: unknown): Bag => (x && typeof x === 'object' ? (x as Bag) : {});

/** The original's set of choices as ours, unchecked: settings are always read through `normalise`. */
export function oldOptions(x: unknown): Bag {
  const s = bag(x), shove = bag(s.shove), laws = bag(s.laws);
  return {
    ...bag(s.counts), ...laws,
    shoveOnRolls: shove.onRolls === true, shoveOwn: shove.own === true, shoveChain: shove.chain === true,
    pivotEdge: s.pivotStopPastEdge ? 'stop' : s.pivotPastEdge ? 'swing' : 'over',
    rows: s.rows, cols: s.cols, missingSquares: s.missing === true, missingPairs: s.missingCount, missingSpots: s.missingSpots,
    holeSets: s.holeSets, holeSpots: s.holeSpots, holeAnyExit: s.holeAnyExit === true,
    opening: s.random ? 'shuffled' : 'standard', openingDepth: s.halfStart ? 'half' : 'home',
    // Said outright, since a reset has it on.
    punto: laws.punto === true,
  };
}

/** Settings as text, as if this game had written them, or null if the original was never played here. */
export function oldSettings(get: (key: string) => string | null): string | null {
  const json = (key: string): unknown => { try { return JSON.parse(get(`el-cabeza:${key}`) ?? 'null'); } catch { return null; } };
  const on = (key: string): boolean | undefined => { const v = get(`el-cabeza:${key}`); return v === null ? undefined : !['0', 'off', 'false', 'no'].includes(v); };
  const list = (key: string): Bag[] => { const v = json(key); return Array.isArray(v) ? v.map(bag) : []; };
  const foe = bag(json('opponent')), language = get('el-cabeza:language'), kept = list('configurations'), recent = list('recent-setups');
  const master = Number(get('el-cabeza:sound-master') ?? NaN);
  if (!language && !kept.length && !recent.length && !('aiPlayer' in foe) && on('check-alert') === undefined && on('hold-to-end-learned') === undefined) return null;
  const first = foe.humanStartSide as Player | undefined;
  return JSON.stringify({
    language, checkAlert: on('check-alert'), pieceGuide: on('piece-guide'), whyNot: on('why-not'), holdLearned: on('hold-to-end-learned'),
    endAsked: on('end-turn-coached'), taught: true,
    ...('aiPlayer' in foe && { computer: foe.aiPlayer, level: foe.aiDifficulty, first }),
    presets: kept.filter((p) => p.sel).map((p, i) => ({ id: p.id ?? `old-${i}`, name: p.name, options: oldOptions(p.sel) })),
    recent: recent.filter((p) => p.sel).map((p) => oldOptions(p.sel)),
    ...(master >= 0 && master <= 1 && { levels: { all: master } }),
  });
}

/** The replay code of the last game finished in the original. */
export function oldLastGame(get: (key: string) => string | null): string | null {
  try { const { code } = JSON.parse(get('el-cabeza:last-game') ?? 'null'); return typeof code === 'string' ? code : null; } catch { return null; }
}
