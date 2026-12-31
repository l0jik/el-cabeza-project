/** Rules, pieces and board. The board behind the sheet follows every change. */
import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import type { PieceType } from '../core/types';
import {
  allRulesOn, BOARD_PRESETS, change, CLASSIC_OPTIONS, DEFAULT_OPTIONS, isClassic, isDealt, OPTION_TEXT, OPTIONS, PIVOT_CAPABLE, rerollSpots, rulesKey, setAllRules,
  spotProblem, squaresOf, totalPieces, warnings, type GameOptions, type NumberInfo, type OptionId, type SpotKind, type SpotProblem, type Warning,
} from '../game/options';
import { count, t } from '../i18n';
import { set, settings, type Preset } from '../app/settings';
import { app, openRules, sheet } from './app-context';
import { Icon } from './icons';
import { PieceMark, PieceTurner } from './iso';
import { Button, Card, Field, Question, Segmented, Sheet, Stepper, Switch } from './kit';
import { openingTrouble, setSpare, spare } from './rules-state';
import { boardSize, differences, gameTitle, pieceName, sideName } from './words';

const info = Object.fromEntries(OPTIONS.map((o) => [o.id, o])) as Record<OptionId, (typeof OPTIONS)[number]>;
const PIECES = OPTIONS.filter((o): o is NumberInfo => o.group === 'pieces').map((o) => o.id as PieceType);
const CLASSIC_FIVE = PIECES.slice(0, 5), shown = signal<PieceType | null>(null);

export const WARN: Record<Warning['code'], string> = {
  pivotNeedsPiece: 'None of the pieces in this game can pivot. Add a Codo, or any other piece that balances on one cube.',
  opaShoveNeedsThree: 'An Opa needs 3 actions a turn to push by rolling.',
  bigArmy: 'With this many pieces the computer takes longer over its moves.',
};
export const PROBLEM: Record<SpotProblem, string> = {
  off: 'off the board', centre: 'its partner would be itself', taken: 'something else is there', repeat: 'already marked', backRow: 'too near a home row', near: 'too near another', wall: 'it would wall the board off',
};

const apply = (o: GameOptions) => app().configure(o);
const put = <K extends OptionId>(id: K, value: GameOptions[K]) => apply(change(settings.value.options, id, value, Math.random, app().start));
const label = (id: OptionId) => t(OPTION_TEXT[id].label), text = (id: OptionId) => t(OPTION_TEXT[id].text);

function Rule({ id, children }: { id: OptionId & keyof GameOptions; children?: preact.ComponentChildren }) {
  const o = settings.value.options, w = warnings(o).find((x) => x.id === id);
  return (
    <Switch label={label(id)} text={text(id)} on={o[id] === true} onChange={(on) => put(id, on as never)}>
      {w || children ? <>{children}{w && <p class="warning"><Icon name="danger" size={16} />{t(WARN[w.code])}</p>}</> : null}
    </Switch>
  );
}

function Either({ id }: { id: 'shoveOnRolls' | 'shoveOwn' | 'shoveChain' }) {
  const o = settings.value.options, v = OPTION_TEXT[id].values!;
  return <Field label={label(id)} text={text(id)}><Segmented label={label(id)} value={String(o[id])} options={['false', 'true'].map((x) => ({ value: x, label: t(v[x]!.label) }))} onChange={(x) => put(id, x === 'true')} /></Field>;
}

function Choice({ id }: { id: 'pivotEdge' | 'opening' | 'openingDepth' }) {
  const o = settings.value.options, i = info[id], v = OPTION_TEXT[id].values!, now = v[String(o[id])]!;
  if (i.kind !== 'choice') return null;
  return <Field label={label(id)} text={t(now.text ?? OPTION_TEXT[id].text)}><Segmented label={label(id)} value={String(o[id])} options={i.choices.map((x) => ({ value: x, label: t(v[x]!.label) }))} onChange={(x) => put(id, x as never)} /></Field>;
}

function Spots({ kind }: { kind: SpotKind }) {
  const o = settings.value.options, field = kind === 'hole' ? 'holeSpots' as const : 'missingSpots' as const, most = kind === 'hole' ? o.holeSets : o.missingPairs;
  const list = squaresOf(o, kind), others = squaresOf(o, kind === 'hole' ? 'missing' : 'hole'), [why, setWhy] = useState('');
  const key = (r: number, c: number) => r * 100 + c, mine = new Map(list.map((s, i) => [key(s.row, s.col), i])), taken = new Set(others.map((s) => key(s.row, s.col)));
  const tap = (row: number, col: number) => {
    const spots = o[field], i = spots.findIndex((s) => (s.row === row && s.col === col) || (o.rows - 1 - s.row === row && o.cols - 1 - s.col === col));
    setWhy('');
    if (i >= 0 && !spots[i]!.random) { put(field, spots.filter((_, k) => k !== i)); return; }
    const hand = spots.filter((s, k) => !s.random && k !== i), kept = hand.slice(-Math.max(0, most - 1)), problem = spotProblem(o, kind, { row, col }, kept);
    if (problem) { setWhy(t("Not there: {why}.", { why: t(PROBLEM[problem]) })); return; }
    put(field, [...(most > 1 ? kept : []), { row, col, random: false }]);
  };
  return (
    <div class="spots">
      <small class="spot-side">{sideName(app().world.value, 'dark')}</small>
      <div class="spot-grid" style={{ '--cols': o.cols }} role="group" aria-label={label(field)}>
        {Array.from({ length: o.rows * o.cols }, (_, i) => {
          const row = Math.floor(i / o.cols), col = i % o.cols, k = key(row, col), n = mine.get(k);
          return <button type="button" key={k} tabIndex={-1} aria-label={`${String.fromCharCode(65 + col)}${o.rows - row}`} title={`${String.fromCharCode(65 + col)}${o.rows - row}`} aria-pressed={n !== undefined} class={`${kind} ${taken.has(k) ? 'other' : ''} ${n !== undefined ? 'on' : ''}`} onClick={() => tap(row, col)}>{kind === 'hole' && n !== undefined && o.holeSets > 1 ? Math.floor(n / 2) + 1 : ''}</button>;
        })}
      </div>
      <small class="spot-side">{sideName(app().world.value, 'light')}</small>
      <div class="actions"><Button size="small" icon="dice" onClick={() => { setWhy(''); apply(rerollSpots({ ...o, [field]: [] }, kind, Math.random, app().start)); }}>{t('Random')}</Button><small aria-live="polite">{why || text(field)}</small></div>
    </div>
  );
}

function Pieces() {
  const o = settings.value.options, [more, setMore] = useState(() => PIECES.slice(5).some((p) => o[p] > 0)), n = totalPieces(o), big = warnings(o).find((w) => w.code === 'bigArmy');
  const row = (p: PieceType) => {
    const i = info[p] as NumberInfo;
    return (
      <div class={`row piece-row ${o[p] ? '' : 'none'}`} key={p}>
        <button type="button" class="piece-button" aria-label={t('Look at the {piece}', { piece: pieceName(p) })} onClick={() => { shown.value = p; }}><PieceMark type={p} /></button>
        <span class="row-text"><b>{pieceName(p)}</b><small>{text(p)}</small></span>
        <Stepper label={pieceName(p)} value={o[p]} min={i.min} max={i.max} onChange={(v) => put(p, v)} />
      </div>
    );
  };
  return (
    <section id="custom-pieces"><h3>{t('Pieces')}<small>{count(n, '{n} a side', '{n} a side')}</small></h3>
      {CLASSIC_FIVE.map(row)}
      {more ? PIECES.slice(5).map(row) : <button type="button" class="link-row" onClick={() => setMore(true)}><span class="mark-row">{(['codo', 'arcoChico', 'cruce', 'rayo', 'diestro'] as const).map((p) => <PieceMark key={p} type={p} size={30} />)}</span><span class="row-text"><b>{t('Fourteen more shapes')}</b><small>{t('Longer blocks, arches, and pieces that balance on one cube.')}</small></span><Icon name="plus" /></button>}
      {big && <p class="warning"><Icon name="danger" size={16} />{t(WARN.bigArmy)}</p>}
    </section>
  );
}

export function suggestName(o: GameOptions): string {
  if (allRulesOn(o)) return t('All rules');
  const parts = differences(o);
  let name = parts.join(' · ') || t('The classic game');
  while (name.length > 40 && parts.length > 1) { parts.pop(); name = parts.join(' · '); }
  return name.length > 40 ? `${name.slice(0, 39)}…` : name;
}
export const presetFor = (o: GameOptions): Preset | undefined => settings.value.presets.find((p) => rulesKey(p.options) === rulesKey(o));

/** Keeps the rules under a name. One name, one set of rules. */
export function KeepRules({ options }: { options: GameOptions }) {
  const kept = presetFor(options), [name, setName] = useState<string | null>(null);
  if (isClassic(options)) return null;
  if (kept) return <p class="kept"><Icon name="star" />{t('Kept as “{name}”', { name: kept.name })}</p>;
  if (name === null) return <Button icon="star" onClick={() => setName(suggestName(options))}>{t('Keep these rules')}</Button>;
  const save = () => {
    const n = (name.trim() || suggestName(options)).slice(0, 60);
    set({ presets: [{ id: Date.now().toString(36), name: n, options }, ...settings.value.presets.filter((p) => p.name.toLowerCase() !== n.toLowerCase())] });
    setName(null);
  };
  return (
    <form class="keep" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <input aria-label={t('Name')} value={name} maxLength={60} autoFocus onFocus={(e) => e.currentTarget.select()} onInput={(e) => setName(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setName(null); } }} />
      <Button kind="solid" onClick={save}>{t('Keep')}</Button>
    </form>
  );
}

function Remembered() {
  const { presets, recent, options } = settings.value, now = rulesKey(options), [gone, setGone] = useState<Preset | null>(null);
  const fresh = recent.filter((r) => !presets.some((p) => rulesKey(p.options) === rulesKey(r))).slice(0, 5);
  const chip = (key: string, name: string, o: GameOptions, remove?: () => void) => (
    <span class={`chip ${rulesKey(o) === now ? 'on' : ''}`} key={key}><button type="button" aria-pressed={rulesKey(o) === now} onClick={() => { app().sound.tick(); app().configure(change(o, 'cols', o.cols, Math.random)); }}>{name}</button>
      {remove && <button type="button" class="x" aria-label={t('Let go of “{name}”', { name })} onClick={remove}><Icon name="close" size={14} /></button>}</span>
  );
  return (
    <section class="chips">
      {chip('classic', t('The classic game'), CLASSIC_OPTIONS)}
      {presets.map((p) => chip(p.id, p.name, p.options, () => setGone(p)))}
      {fresh.map((r, i) => chip(`r${i}`, suggestName(r), r))}
      {gone && <Question title={t('Let go of “{name}”?', { name: gone.name })} text={t("It will no longer be a saved preset, in any world.")} yes={t('Let it go')} no={t('Keep it')} onNo={() => setGone(null)} onYes={() => { set({ presets: settings.value.presets.filter((p) => p !== gone) }); setGone(null); }} />}
    </section>
  );
}

function NoRoom() {
  const f = openingTrouble.value, o = settings.value.options;
  if (!f || !spare.value) return null;
  const n = totalPieces(o), close = () => setSpare(false);
  return (
    <Card class="question" role="alertdialog" label={t('Too many pieces for this board')} onClose={close}>
        <h2>{t('Too many pieces for this board')}</h2>
        <p>{f.tooMany ? t('That is more pieces than any board can hold.') : t("{n} pieces a side won't fit in {rows} rows, {cols} squares wide.", { n, rows: f.rows, cols: o.cols })} {t("The game can't start until they fit.")}</p>
        <div class="actions column">
          {f.narrowest !== null && f.narrowest > o.cols && <Button kind="solid" onClick={() => put('cols', f.narrowest!)}>{t('Make the board {n} wide', { n: f.narrowest })}</Button>}
          {f.fitsInHalf && <Button onClick={() => apply(change(change(o, 'opening', o.opening === 'standard' ? 'shuffled' : o.opening, Math.random), 'openingDepth', 'half', Math.random))}>{t('Start them anywhere in their half')}</Button>}
          <Button onClick={() => { close(); document.getElementById('custom-pieces')?.scrollIntoView({ behavior: 'smooth' }); }}>{t('Take some pieces out')}</Button>
        </div>
    </Card>
  );
}

export function Custom() {
  const o = settings.value.options, close = () => { sheet.value = null; }, trouble = openingTrouble.value, square = BOARD_PRESETS.find((b) => b.cols === o.cols && b.rows === o.rows);
  return (
    <>
      <Sheet
        title={t('Rules and pieces')} onClose={close} wide
        foot={<>
          {trouble ? <button type="button" class="warning" onClick={() => setSpare(true)}><Icon name="danger" size={16} />{t('Too many pieces for this board')}</button> : <span class="foot-note"><b>{gameTitle(o)}</b> {boardSize(o)}</span>}
          <Button onClick={() => apply(DEFAULT_OPTIONS)}>{t('Reset')}</Button>
          <Button kind="solid" disabled={!!trouble} onClick={() => { close(); }}>{t('Done')}</Button>
        </>}
      >
        <Remembered />
        <section><h3>{t('Rules')}<Button size="small" kind="bare" onClick={() => openRules()}>{t('See them move')}</Button></h3>
          <Switch label={t('All rules')} text={t('Every rule below at once.')} on={allRulesOn(o)} onChange={(on) => apply(setAllRules(o, on))} />
          <Rule id="slide" /><Rule id="diagonalSlide" />
          <Rule id="shoving"><Either id="shoveOnRolls" /><Either id="shoveOwn" /><Either id="shoveChain" /></Rule>
          <Rule id="cantileverPivot"><Choice id="pivotEdge" /></Rule>
          <Rule id="threeActions" /><Rule id="splitMovement" /><Rule id="splitThree" /><Rule id="punto" /><Rule id="closedCorners" />
        </section>
        <Pieces />
        <section><h3>{t('Board')}<small>{boardSize(o)}</small></h3>
          <Field label={t('Size')}><Segmented label={t('Size')} value={square ? String(square.cols) : ''} options={BOARD_PRESETS.map((b) => ({ value: String(b.cols), label: `${b.cols} × ${b.rows}` }))} onChange={(v) => { const { start } = app(); apply(change(change(o, 'cols', Number(v), Math.random, start), 'rows', Number(v), Math.random, start)); }} /></Field>
          {(['cols', 'rows'] as const).map((id) => { const i = info[id] as NumberInfo; return <div class="row" key={id}><span class="row-text"><b>{label(id)}</b><small>{text(id)}</small></span><Stepper label={label(id)} value={o[id]} min={i.min} max={i.max} onChange={(v) => put(id, v)} /></div>; })}
          <Rule id="missingSquares">
            <div class="row"><span class="row-text"><b>{label('missingPairs')}</b></span><Stepper label={label('missingPairs')} value={o.missingPairs} min={1} max={(info.missingPairs as NumberInfo).max} onChange={(v) => put('missingPairs', v)} /></div>
            <Spots kind="missing" />
          </Rule>
          <Rule id="blackHoleSquares">
            <Field label={label('holeSets')} text={t(OPTION_TEXT.holeSets.values![String(o.holeSets)]!.text ?? '')}><Segmented label={label('holeSets')} value={String(o.holeSets)} options={['1', '2'].map((v) => ({ value: v, label: v }))} onChange={(v) => put('holeSets', Number(v))} /></Field>
            {o.holeSets > 1 && <Rule id="holeAnyExit" />}
            <Spots kind="hole" />
          </Rule>
        </section>
        <section><h3>{t('Opening')}</h3><Choice id="opening" />{o.opening !== 'standard' && <Choice id="openingDepth" />}
          {o.opening !== 'byHand' && isDealt(o) && !trouble && <div class="actions"><Button size="small" icon="dice" onClick={() => app().deal()}>{t('Random')}</Button></div>}</section>
        <KeepRules options={o} />
      </Sheet>
      <NoRoom />
      {shown.value && <PieceCard type={shown.value} onClose={() => { shown.value = null; }} />}
    </>
  );
}

function PieceCard({ type, onClose }: { type: PieceType; onClose(): void }) {
  return (
    <Card class="piece-card" label={pieceName(type)} onClose={onClose}>
        <PieceTurner type={type} /><h2>{pieceName(type)}</h2><p>{text(type)}{PIVOT_CAPABLE.includes(type) ? ` ${t('It can pivot.')}` : ''}</p>
        <Button icon="close" label={t('Close')} kind="bare" class="corner" onClick={onClose} />
    </Card>
  );
}
