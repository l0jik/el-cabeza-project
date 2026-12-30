/** Everything slow, off the page's own thread. */
import { cabezaEscapes, cabezaThreats, crushLine, type Escape, type Threat } from '../game/threats';
import type { Move } from '../game/match';
import type { Piece, Player, Ruleset } from '../core/types';
import { think, type Reply, type Request } from './search';

export interface DangerRequest { rules: Ruleset; pieces: readonly Piece[]; owner: Player; points: number; movable: readonly string[] }
export interface Danger { threats: Threat[]; lines: Move[][]; escapes: Record<string, Escape[]> }
export type Ask = { id: number; kind: 'think'; q: Request } | { id: number; kind: 'danger'; q: DangerRequest };
export type Answer = { id: number; ok: true; a: Reply | Danger } | { id: number; ok: false; error: string };

export function danger(q: DangerRequest): Danger {
  const threats = cabezaThreats(q.rules, q.pieces, q.owner), escapes: Record<string, Escape[]> = {};
  for (const id of new Set(threats.map((t) => t.cabeza))) escapes[id] = q.movable.includes(id) ? cabezaEscapes(q.rules, q.pieces, id, q.points) : [];
  return { threats, lines: threats.map((t) => crushLine(q.rules, q.pieces, t.attacker, t.cabeza) ?? []), escapes };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = (e: MessageEvent<Ask>) => {
    const { id, kind, q } = e.data;
    let out: Answer;
    try { out = { id, ok: true, a: kind === 'think' ? think(q) : danger(q) }; } catch (err) { out = { id, ok: false, error: String(err) }; }
    self.postMessage(out);
  };
}
