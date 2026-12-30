/** How to play, shown by the game itself: every diagram is a real position with real moves. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { E, N, NE, NW, PIVOT_CCW, PIVOT_CW, SLIDE, W } from '../core/directions';
import type { Laws } from '../core/types';
import { OPTION_TEXT, type OptionId } from '../game/options';
import { count, t } from '../i18n';
import { app, rulesAt, sheet } from './app-context';
import { at, Diagram, type Demo } from './iso';
import { Button, Segmented, Sheet } from './kit';
import { startLesson } from './lesson';
import { boardSize, gameDifferences } from './words';

interface Tile { id: string; title: string; cost?: string; /** Said in full, where the picture shows just that one move or more than one. */ price?: string; text: string; demo: Demo; law?: boolean }
const one = (p: ReturnType<typeof at>, keys: number[], over: Partial<Demo> = {}): Demo => ({ cols: 5, rows: 3, pieces: [p], steps: keys.map((key) => ({ id: p.id, key })), ...over });
const far = (cols: number) => Array.from({ length: cols }, (_, col) => ({ row: 0, col }));
const lying = { w: 2, h: 1, z: 1 }, standing = { w: 1, h: 1, z: 2 };
const crusher = at('turrito', 'light', 1, 1), foe = at('cabeza', 'dark', 1, 3), walker = at('cabeza', 'light', 2, 2);

export const BASICS: readonly Tile[] = [
  { id: 'goal', title: 'Reach the far row', text: 'Bring your Cabeza, the disc, to the row farthest from you and you win.', demo: one(walker, [N, N], { lit: far(5) }) },
  { id: 'crush', title: 'Or crush their Cabeza', text: 'Roll a block down onto the other Cabeza and you win. A Cabeza never crushes.', demo: one(crusher, [E, E], { pieces: [crusher, foe] }) },
  { id: 'roll', title: 'Blocks roll', price: '1 roll = 1 action', text: 'A block tips over any of its edges, and can change direction with every roll.', demo: one(at('flaco', 'light', 2, 0, standing), [E, N]) },
  { id: 'cabeza', title: 'The Cabeza', price: '1 square = 1 action', text: 'It can go in any of the 8 directions.', demo: one(at('cabeza', 'light', 1, 2), [NE], { lit: [0, 1, 2].flatMap((row) => [1, 2, 3].map((col) => ({ row, col }))).filter((s) => s.row !== 1 || s.col !== 2) }) },
  { id: 'opa', title: 'The Opa is slow', cost: '2', text: 'The big cube rolls two squares at once, for 2 actions, and only once a turn.', demo: one(at('opa', 'light', 0, 0), [E], { rows: 2 }) },
  { id: 'free', title: 'The way back is free', text: 'Changed your mind? Go back to where you stood this turn and the actions come back.', demo: one(at('turrito', 'light', 1, 1), [E, W]) },
];

const codo = at('codo', 'light', 1, 1, { w: 2, h: 1, z: 2, vox: '0,0,0;0,0,1;1,0,1' }), big = at('opa', 'light', 0, 0), small = at('turrito', 'dark', 1, 2);
const t1 = at('turrito', 'light', 2, 0), f1 = at('flaco', 'light', 0, 1, lying), hole = at('turrito', 'light', 1, 0);
export const MOVES: readonly Tile[] = [
  { id: 'shelter', title: 'Shelter', text: 'A Cabeza can stand under an overhang or in an arch. That does not stop a piece from rolling over it.', demo: one(at('cabeza', 'light', 1, 3), [W], { pieces: [{ ...codo, owner: 'light' }, at('cabeza', 'light', 1, 3)] }) },
  { id: 'slide', law: true, title: OPTION_TEXT.slide.label, cost: '2', text: OPTION_TEXT.slide.text, demo: one(at('flaco', 'light', 1, 0, lying), [SLIDE + E], { laws: { slide: true } }) },
  { id: 'diagonalSlide', law: true, title: OPTION_TEXT.diagonalSlide.label, cost: '2', text: OPTION_TEXT.diagonalSlide.text, demo: one(at('flaco', 'light', 2, 0, lying), [SLIDE + NE], { laws: { diagonalSlide: true } }) },
  { id: 'shoving', law: true, title: OPTION_TEXT.shoving.label, cost: '+1', text: 'Sliding, or rolling if the game allows it, into pieces with fewer cubes pushes them along. Never on a diagonal, and never past the edge.', demo: one(big, [SLIDE + E], { pieces: [big, small], laws: { slide: true, shoving: true, shoveOnRolls: false } }) },
  { id: 'cantileverPivot', law: true, title: OPTION_TEXT.cantileverPivot.label, cost: '1', text: 'A piece balanced on one cube swings a quarter turn round it, arm in the air, right over a Cabeza. Drag its arm.', demo: one(codo, [PIVOT_CCW, PIVOT_CW], { laws: { cantileverPivot: true } }) },
  { id: 'threeActions', law: true, title: OPTION_TEXT.threeActions.label, text: 'Three actions a turn, so a slide and a roll fit in one.', demo: one(at('turrito', 'light', 1, 0), [E, E, E]) },
  { id: 'splitMovement', law: true, title: OPTION_TEXT.splitMovement.label, text: "A turn's actions can be shared between two pieces; with the 3-piece rule, between three.", demo: { cols: 5, rows: 3, pieces: [t1, f1], steps: [{ id: t1.id, key: E }, { id: f1.id, key: E }], laws: { splitMovement: true } } },
  { id: 'punto', law: true, title: OPTION_TEXT.punto.label, text: OPTION_TEXT.punto.text, demo: one(at('turrito', 'light', 1, 1), [E]) },
  { id: 'closedCorners', law: true, title: OPTION_TEXT.closedCorners.label, text: "With this on, a Cabeza can't pass diagonally between two pieces that touch at their corners: the way is shut. If either square beside its path is open, it can go by. With this off, it slips through.", demo: one(at('cabeza', 'light', 2, 1), [], { steps: [{ id: 'light-cabeza-2-1', key: NE, refused: true }, { id: 'light-cabeza-2-1', key: NW }], pieces: [at('cabeza', 'light', 2, 1), at('turrito', 'dark', 2, 2), at('turrito', 'dark', 1, 1)], laws: { closedCorners: true } }) },
  { id: 'blackHoleSquares', law: true, title: OPTION_TEXT.blackHoleSquares.label, text: 'A piece standing on one square that goes into a singularity comes out of its partner on the same side it went in, and the turn ends. With two sets you choose the way out.', demo: one(hole, [E], { pieces: [hole], cols: 6, holes: [{ row: 1, col: 1 }, { row: 1, col: 4 }], laws: { blackHoleSquares: true } }) },
  { id: 'missingSquares', law: true, title: OPTION_TEXT.missingSquares.label, text: 'A missing square is a hole in the board. No piece can step onto it: it has to go round. An arm in the air may reach over it.', demo: one(at('turrito', 'light', 1, 3), [], { steps: [{ id: 'light-turrito-1-3', key: W, refused: true }, ...[N, W, W].map((key) => ({ id: 'light-turrito-1-3', key }))], missing: [{ row: 1, col: 2 }] }) },
];

function Tiles({ list, focus }: { list: readonly Tile[]; focus?: string | null }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: 'center' }); }, [focus]);
  return (
    <div class="tiles">{list.map((x) => (
      <article key={x.id} ref={x.id === focus ? ref : null} class={x.id === focus ? 'on' : ''}>
        <Diagram demo={x.demo} /><h4>{t(x.title)}{x.price && <span class="cost">{t(x.price)}</span>}{x.cost && <span class="cost">{x.cost === '+1' ? t('1 action more') : count(Number(x.cost), '{n} action', '{n} actions')}</span>}</h4><p>{t(x.text)}</p>
      </article>
    ))}</div>
  );
}

const LAWS = ['slide', 'diagonalSlide', 'shoving', 'cantileverPivot', 'threeActions', 'splitMovement', 'splitThree', 'punto', 'closedCorners'] as const satisfies readonly (OptionId & keyof Laws)[];

export function Rules() {
  const focus = rulesAt.value, [tab, setTab] = useState(focus === 'game' ? 'game' : focus && MOVES.some((m) => m.id === focus) ? 'moves' : 'basics'), s = app(), r = s.rules.value, budget = r.laws.threeActions ? 3 : 2;
  const on = [...LAWS.filter((l) => r.laws[l] && !(l === 'splitMovement' && r.laws.splitThree)).map((l): string => (l === 'splitThree' ? 'splitMovement' : l)), ...(r.blackHoles.length ? ['blackHoleSquares'] : []), ...(r.missing.length ? ['missingSquares'] : [])], diff = gameDifferences(r, s.match.opening);
  return (
    <Sheet title={t('How to play')} onClose={() => { sheet.value = null; }} wide>
      <Segmented label={t('How to play')} value={tab} options={[{ value: 'basics', label: t('Basics') }, { value: 'moves', label: t('Every rule') }, { value: 'game', label: t('This game') }]} onChange={setTab} />
      {tab === 'basics' && <>
        <p class="lead">{t('Each turn you have 2 actions to spend on one piece. You must move something; you may stop early.')}</p>
        {['setup', 'over'].includes(s.phase.value) && <div class="actions"><Button icon="player" onClick={startLesson}>{t('Learn it on the board')}</Button></div>}
        <Tiles list={BASICS} />
        <section class="how"><h3>{t('On the board')}</h3><ul>
          <li>{t('Tap a piece to choose it, then tap an outline to send it there. A place more than one step away works too, as long as the piece can reach it this turn. Or drag it the way it should go, which is also how to slide or turn a piece where the rules allow it.')}</li>
          <li>{t('To end a turn early, hold the piece you moved until the ring closes, or press End turn.')}</li>
          <li>{matchMedia('(pointer: coarse)').matches ? t('Drag the board to turn it, two fingers to move it, pinch to come closer.') : t('Drag the board to turn it, right-drag to move it, scroll to come closer.')}</li>
          <li>{t('On a keyboard: up and down choose a piece, left and right choose its move, Enter plays it.')}</li>
        </ul></section>
      </>}
      {tab === 'moves' && <Tiles list={MOVES} focus={focus} />}
      {tab === 'game' && <>
        <p class="lead">{diff.length ? diff.join(' · ') : t('This game plays the classic rules: {n} actions a turn, five pieces a side.', { n: budget })}</p>
        <p class="note">{t('{size} board. Win by reaching the far row or crushing the other Cabeza. A side with no legal move on its turn loses.', { size: boardSize(r) })}</p>
        <Tiles list={MOVES.filter((m) => on.includes(m.id))} />
      </>}
    </Sheet>
  );
}
