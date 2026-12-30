/** The game on the board, all of it in one place: the world it is in, who plays, the board, the pieces and every rule in force. */
import { PIECE_NAMES } from '../core/pieces';
import type { PieceType, Ruleset } from '../core/types';
import { piecesPerTurn, turnBudget } from '../core/types';
import { settings } from '../app/settings';
import { OPTION_TEXT, type OptionId } from '../game/options';
import { t } from '../i18n';
import { app, openRules, sheet } from './app-context';
import { PieceMark } from './iso';
import { Button, Sheet } from './kit';
import { LEVEL_TEXT } from './setup';
import { pictures } from './sheets';
import { boardSize, pieceName, sideName, titleOf } from './words';

interface Rule { id: OptionId; /** How its own choices stand. */ choices: string[]; /** How many squares. */ n?: number }
const choice = (id: OptionId, value: boolean | string): string => { const v = OPTION_TEXT[id].values?.[String(value)]; return `${t(OPTION_TEXT[id].label)}: ${v ? t(v.label) : ''}`; };

/** Every rule that is on, with the choices that belong to it. */
export function rulesOf({ laws: l, missing, blackHoles }: Ruleset): Rule[] {
  const out: Rule[] = [], rule = (id: OptionId, ...choices: string[]) => { out.push({ id, choices }); };
  if (l.slide) rule('slide');
  if (l.diagonalSlide) rule('diagonalSlide');
  if (l.shoving) rule('shoving', choice('shoveOnRolls', l.shoveOnRolls), choice('shoveOwn', l.shoveOwn), choice('shoveChain', l.shoveChain));
  if (l.cantileverPivot) rule('cantileverPivot', choice('pivotEdge', l.pivotStopPastEdge ? 'stop' : l.pivotPastEdge ? 'swing' : 'over'));
  if (l.threeActions) rule('threeActions');
  if (l.splitThree) rule('splitThree'); else if (l.splitMovement) rule('splitMovement');
  if (l.punto) rule('punto');
  if (l.closedCorners) rule('closedCorners');
  if (missing.length) out.push({ id: 'missingSquares', choices: [], n: missing.length });
  if (blackHoles.length) out.push({ id: 'blackHoleSquares', choices: blackHoles.length > 2 ? [choice('holeAnyExit', l.holeAnyExit)] : [], n: blackHoles.length });
  return out;
}

export function ThisGame() {
  const s = app(), w = s.world.value, r = s.rules.value, { opening } = s.match, { computer, level } = settings.value, replay = s.phase.value === 'replay';
  const army = new Map<PieceType, number>(), rules = rulesOf(r), picture = w && pictures[`./thumbs/${w.id}.webp`];
  for (const p of opening) if (p.owner === 'light') army.set(p.type, (army.get(p.type) ?? 0) + 1);
  const facts: [string, string][] = [
    [t('Game'), titleOf(r, opening)],
    [t('Board'), boardSize(r)],
    // A replay does not say who sat where.
    ...(replay ? [] : [[t('Opponent'), computer ? `${t('Computer')}, ${t(LEVEL_TEXT[level].name)}` : t('A friend, here')]] as [string, string][]),
    ...(!replay && s.you.value ? [[t('You play'), sideName(w, s.you.value)]] as [string, string][] : []),
    [t('Actions a turn'), String(turnBudget(r.laws))],
    [t('Pieces moved a turn'), String(piecesPerTurn(r.laws))],
  ];
  return (
    <Sheet title={t('This game')} onClose={() => { sheet.value = null; }} wide>
      {w && <section class="where">{picture && <img src={picture} alt="" width={320} height={200} />}
        <div><small>{t('World')}</small><h3>{t(w.name)}</h3><p>{t(w.about)}</p><Button size="small" onClick={() => { sheet.value = 'worlds'; }}>{t('Choose a world')}</Button></div></section>}
      <dl class="facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      <section><h3>{t('Pieces, each side')}</h3><ul class="army">
        {(Object.keys(PIECE_NAMES) as PieceType[]).filter((p) => army.has(p)).map((p) => <li key={p}><PieceMark type={p} size={38} /><span>{pieceName(p)}</span>{army.get(p)! > 1 && <b>× {army.get(p)}</b>}</li>)}
      </ul></section>
      <section><h3>{t('Rules in play')}{rules.length > 0 && <Button size="small" kind="bare" onClick={() => openRules('game')}>{t('See them move')}</Button>}</h3>
        {rules.length ? <ul class="in-force">{rules.map(({ id, choices, n }) => <li key={id}><b>{t(OPTION_TEXT[id].label)}{n ? ` × ${n}` : ''}</b><p>{t(OPTION_TEXT[id].text)}</p>{choices.map((c) => <small key={c}>{c}</small>)}</li>)}</ul> : <p class="note">{t('The classic rules, with nothing added.')}</p>}
        <p class="note">{t('{size} board. Win by reaching the far row or crushing the other Cabeza. A side with no legal move on its turn loses.', { size: boardSize(r) })}</p>
      </section>
    </Sheet>
  );
}
