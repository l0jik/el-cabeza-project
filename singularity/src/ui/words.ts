/** What the game says: names, results, reasons. Whole sentences only, so that they can be translated. */
import { keyName, plainKey, isPivot, isSlide } from '../core/directions';
import { PIECE_NAMES } from '../core/pieces';
import { opponentOf, type Piece, type PieceType, type Player, type Ruleset } from '../core/types';
import type { Move, Status } from '../game/match';
import { OPTION_TEXT, effective, isClassic, summary, type GameOptions, type OptionId } from '../game/options';
import type { Brief, Reason, Trouble } from '../game/whynot';
import { count, list, t } from '../i18n';
import type { World } from '../scene/world';
import { sidesOf } from '../app/woods';

export const pieceName = (type: PieceType): string => t(PIECE_NAMES[type].name);
export const sideName = (w: World | null, p: Player): string => t((w && sidesOf(w)[p]) ?? (p === 'dark' ? 'Dark' : 'Light'));
export const gameTitle = (o: GameOptions): string => (isClassic(o) ? 'El Cabeza' : 'Cabeza Nova');
/** The same for a game already on the board. */
export const titleOf = (r: Ruleset, opening: readonly Piece[]): string => (gameDifferences(r, opening).length ? 'Cabeza Nova' : 'El Cabeza');
export const boardSize = (r: Pick<Ruleset, 'rows' | 'cols'>): string => `${r.cols} × ${r.rows}`;

export function resultLine(s: Status, w: World | null, you: Player | null): { title: string; why: string } {
  if (s.kind === 'won') {
    const won = s.winner === you, winner = { side: sideName(w, s.winner) }, loser = { side: sideName(w, opponentOf(s.winner)) };
    const why = s.reason === 'crush' ? (!you ? t("{side}'s Cabeza was crushed.", loser) : won ? t("Your opponent's Cabeza was crushed.") : t('Your Cabeza was crushed.'))
      : s.reason === 'goal' ? (!you ? t("{side}'s Cabeza reached the far row.", winner) : won ? t('Your Cabeza reached the far row.') : t("Your opponent's Cabeza reached the far row."))
      : t('{side} had no legal move left.', loser);
    return { title: you ? (won ? t('You win') : t('You lose')) : t('{side} wins', winner), why };
  }
  return { title: t('Game ended'), why: t('Stopped before anyone won.') };
}

/** What sets this game apart, in a few words each. */
export function differences(o: GameOptions): string[] {
  const e = effective(o), out: string[] = [];
  for (const { id, value } of summary(o)) {
    if (id in PIECE_NAMES) { out.push(value === 0 ? t('no {piece}', { piece: pieceName(id as PieceType) }) : `${value} × ${pieceName(id as PieceType)}`); continue; }
    if (['cols', 'missingPairs', 'holeSets', 'shoveOnRolls', 'shoveOwn', 'shoveChain', 'pivotEdge', 'holeAnyExit', 'openingDepth'].includes(id)) { if (id === 'cols' && e.rows === 10) out.push(boardSize(e)); continue; }
    if (id === 'rows') { out.push(boardSize(e)); continue; }
    const text = OPTION_TEXT[id as OptionId], v = text.values?.[String(value)];
    out.push(t(typeof value === 'string' && v ? v.label : text.label));
  }
  return out;
}

export const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** For screen readers and the keyboard. */
export function moveLine(m: Move): string {
  const way = t(COMPASS[plainKey(m.key) & 7]!), base = isPivot(m.key)
    ? t('turn {way}', { way: keyName(m.key).includes('ccw') ? t('anticlockwise') : t('clockwise') })
    : isSlide(m.key) ? t('slide {way}', { way }) : m.from.type === 'cabeza' ? t('step {way}', { way }) : t('roll {way}', { way });
  const cost = count(m.cost, '{n} action', '{n} actions');
  return m.crushes ? t('{move}, crushing the Cabeza ({cost})', { move: base, cost }) : `${base} (${cost})`;
}

// ------------------------------------------------------------------ why not

/** `crush`: the piece could crush a Cabeza right now, by another move. */
export function whyNot(reason: Reason, piece: Piece, w: World | null, crush = false): { title: string; text: string } {
  const me = pieceName(piece.type), who = (b: Brief) => (b.owner === piece.owner ? t('your {piece}', { piece: pieceName(b.type) }) : t('the {side} {piece}', { side: sideName(w, b.owner), piece: pieceName(b.type) }));
  const names = (l: readonly Brief[]) => list(l.map(who)), up = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
  const inTheWay = (l: readonly Brief[]) => up(l.length === 1 ? t('{who} is in the way', { who: names(l) }) : t('{who} are in the way', { who: names(l) }));
  const say = (title: string, text: string) => ({ title, text });

  /** Only the rule that is off keeps a straight slide from pushing. On a diagonal nothing is ever pushed. */
  const noPushing = (l: readonly Brief[], dir: number, hint = '') => {
    const never = t("Pieces can't be pushed in this game.");
    return dir & 1 ? say(inTheWay(l), [never, hint].filter(Boolean).join(' ')) : say(t('Shoving is turned off'), [`${inTheWay(l)}.`, never, hint].filter(Boolean).join(' '));
  };

  if (reason.code === 'boxed') {
    const causes = [...new Set(reason.reasons.map(cause))];
    return say(t('No move for your {piece}', { piece: me }), t('Every way it could go is blocked: {causes}.', { causes: list(causes) }));
  }
  if (reason.code === 'cost') {
    const { cost, base, push, left, pushed } = reason;
    const why = reason.opa && !push ? t('An Opa move costs {cost} actions.', { cost })
      : push ? (reason.kind === 'slide' ? t('Sliding here pushes {pushed}: {cost} actions (slide {base}, push {push}).', { pushed: names(pushed), cost, base, push }) : t('Rolling here pushes {pushed}: {cost} actions (roll {base}, push {push}).', { pushed: names(pushed), cost, base, push }))
        : reason.whole ? t('Its cheapest move costs {cost} actions.', { cost }) : reason.kind === 'slide' ? t('A slide costs {cost} actions.', { cost }) : t('This move costs {cost} actions.', { cost });
    const have = left <= 0 ? t('You have none left.') : t('You have {n} left.', { n: left });
    return say(t('Not enough actions'), [why, have, reason.firstTurnShort ? t("The game's first turn has one action fewer.") : ''].filter(Boolean).join(' '));
  }
  switch (reason.code) {
    case 'heavy': return say(t("Can't push {pushed}", { pushed: names(reason.pushed) }), [
      reason.line ? t("With the pieces behind it, that's {mass} cubes, and your {piece} has {cubes}.", { mass: reason.mass, piece: me, cubes: reason.cubes })
        : reason.pushed.length > 1 ? t('Together they have {mass} cubes, and your {piece} has {cubes}.', { mass: reason.mass, piece: me, cubes: reason.cubes })
          : reason.mass === reason.cubes ? count(reason.mass, 'It has one cube, as many as your {piece}.', 'It has {n} cubes, as many as your {piece}.', { piece: me }) : t("It has {mass} cubes, more than your {piece}'s {cubes}.", { mass: reason.mass, piece: me, cubes: reason.cubes }),
      t('A piece can only push pieces with fewer cubes, all together.')].join(' '));
    case 'own': return say(inTheWay(reason.blockers), t("In this game a push moves only the other side's pieces."));
    case 'inTheWay': return reason.why === 'noPushing' ? noPushing(reason.blockers, reason.dir) : say(inTheWay(reason.blockers), reason.why === 'cabeza' ? t('A Cabeza only steps onto open squares.') : t('In this game only a slide pushes, never a roll.'));
    case 'noCrushBySlide': return noPushing(reason.blockers, reason.dir, crush ? t('To crush {who}, roll a cube down onto it.', { who: names(reason.blockers) }) : '');
    case 'diagonalPush': return say(t('No pushing on a diagonal'), t('Pieces are only pushed straight along a row or a column.'));
    case 'closedCorner': return say(t('Closed corner'), reason.blockers.length > 1
      ? up(t("{who} touch at their corners, and in this game a Cabeza can't step between them.", { who: names(reason.blockers) }))
      : up(t("{who} closes the corner, and in this game a Cabeza can't step through it.", { who: names(reason.blockers) })));
    case 'noRoom': return say(t("Can't push {pushed}", { pushed: names(reason.pushed) }),
      reason.behind === 'edge' ? t("It's at the edge of the board, with nowhere to go.")
        : reason.behind === 'missing' ? t('The square behind it is missing.')
          : reason.behind === 'hole' ? t('Only a piece standing on a single square can be pushed into a singularity.')
            : reason.behind === 'holeExit' ? t('Its way out of the singularity is blocked.')
              : reason.behind === 'piece' && reason.blocker ? up(t("{who} is behind it, and lines of pieces aren't pushed in this game.", { who: who(reason.blocker) })) : t('It has no room to get out of the way.'));
    case 'edge': return say(t('The edge of the board'), [reason.kind === 'slide' ? t("Your {piece} can't slide off the board.", { piece: me }) : reason.kind === 'step' ? t("Your {piece} can't step off the board.", { piece: me }) : t("Your {piece} can't roll off the board.", { piece: me }), reason.hangs ? t('Only a part held up in the air may go past the edge.') : ''].filter(Boolean).join(' '));
    case 'missing': return say(t('No square there'), t('That square is missing from this board.'));
    case 'holeTooBig': return say(t('Too big for the singularity'), t('Only a piece standing on a single square can drop into a singularity.'));
    case 'holeExit': return say(t('The way out is blocked'), t("Your {piece} would come out of the singularity onto a square it can't take.", { piece: me }));
    case 'sweep': return say(t("It can't swing through"), t('A piece is in the way of your {piece} as it rolls over.', { piece: me }));
    default: return say(t('That way is blocked'), t("Your {piece} can't go that way.", { piece: me }));
  }
}

function cause(r: Trouble): string {
  switch (r.code) {
    case 'edge': return t('the edge of the board');
    case 'missing': return t('a missing square');
    case 'holeTooBig': case 'holeExit': return t('a singularity');
    case 'sweep': return t('a piece in its way as it rolls over');
    case 'closedCorner': return t('a closed corner');
    default: return t('other pieces');
  }
}

// -------------------------------------------------------------- piece guide

export function guide(p: Piece, o: Ruleset['laws']): string {
  const lines: string[] = [], crush = t('Land on the enemy Cabeza to crush it.'), cube = t('It crushes only with a cube that comes down on the Cabeza.');
  switch (p.type) {
    case 'cabeza': return [t('Steps one square in any of 8 directions, 1 action a step. It never crushes. Reach the far row to win.'), o.closedCorners ? t("In this game it can't slip diagonally between two pieces that touch at their corners.") : ''].filter(Boolean).join(' ');
    case 'turrito': lines.push(t('Rolls one square north, south, east or west, 1 action a roll.'), crush); break;
    case 'opa': lines.push(t('The big cube rolls two squares at once. Its move costs 2 actions, once per turn.'), crush); break;
    case 'chato': lines.push(t('Rolls over one edge into the next squares, 1 action a roll.'), crush); break;
    case 'flaco': lines.push(p.z > 1 ? t('Standing, it tips over and lands lying across the next two squares, 1 action.') : t('Lying down, it rolls one square, 1 action; rolled along its length it stands back up.'), crush); break;
    case 'block1x3': case 'block1x4': lines.push(t('Rolls over one edge, 1 action a roll. Standing on one square, it can enter a singularity.'), crush); break;
    case 'block2x3': lines.push(t('Rolls over one edge, 1 action a roll.'), crush); break;
    default: lines.push(t(OPTION_TEXT[p.type].text), t('Rolls for 1 action.'), cube);
  }
  if (o.slide || o.diagonalSlide) lines.push(o.slide && o.diagonalSlide ? t('Or drag it to slide one square any way without tipping, 2 actions.') : o.slide ? t('Or drag it to slide one square without tipping, 2 actions.') : t('Or drag it to slide one square corner to corner without tipping, 2 actions.'));
  if (o.cantileverPivot && ['codo', 'hombro', 'cruce', 'bota', 'rayo', 'zeta', 'zurdo', 'diestro'].includes(p.type)) lines.push(t('Balanced on one cube, it can also turn a quarter turn, 1 action.'));
  if (o.shoving && (o.shoveOnRolls || o.slide)) lines.push(t('It pushes lighter pieces along, 1 action more.'));
  return lines.join(' ');
}

/** The same for a game already on the board, whose rules may not be the chosen ones: a replay's, say. */
export function gameDifferences(r: Ruleset, opening: readonly Piece[]): string[] {
  const l = r.laws, out: string[] = [], army = new Map<PieceType, number>();
  const rule = (id: OptionId) => out.push(t(OPTION_TEXT[id].label));
  for (const id of ['slide', 'diagonalSlide', 'shoving', 'cantileverPivot', 'threeActions', 'punto', 'closedCorners'] as const) if (l[id]) rule(id);
  if (l.splitThree) rule('splitThree'); else if (l.splitMovement) rule('splitMovement');
  for (const p of opening) if (p.owner === 'light') army.set(p.type, (army.get(p.type) ?? 0) + 1);
  for (const type of Object.keys(PIECE_NAMES) as PieceType[]) {
    const n = army.get(type) ?? 0, usual = ['cabeza', 'turrito', 'flaco', 'chato', 'opa'].includes(type) ? 1 : 0;
    if (n !== usual) out.push(n ? `${n} × ${pieceName(type)}` : t('no {piece}', { piece: pieceName(type) }));
  }
  if (r.rows !== 10 || r.cols !== 10) out.push(boardSize(r));
  if (r.missing.length) rule('missingSquares');
  if (r.blackHoles.length) rule('blackHoleSquares');
  return out;
}
