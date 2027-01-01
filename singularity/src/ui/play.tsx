/** What stands round the board during a game: whose turn, what is left of it, undo, and the way to end it. */
import { computed, signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { count, t } from '../i18n';
import { plain, set, settings } from '../app/settings';
import { SPEEDS } from '../app/session';
import type { Danger } from '../ai/worker';
import { app, sheet } from './app-context';
import { canEnd, command, endTurn } from './commands';
import { KeepRules } from './custom';
import { useFit, useFitAbove } from './fit';
import { Icon } from './icons';
import { Button, Card, Question } from './kit';
import { lesson } from './lesson';
import { Clock, hours } from './clock';
import { Speaker } from './speaker';
import { gameDifferences, guide, moveLine, pieceName, resultLine, sideName, whyNot } from './words';

const title = computed(() => { void app().pieces.value; const m = app().match; return gameDifferences(app().rules.value, m.opening); });

/** Top left: the game's name, and what makes this one different. */
export function Head() {
  const diff = title.value, world = app().world.value, name = diff.length ? 'Cabeza Nova' : 'El Cabeza', ref = useRef<HTMLSpanElement>(null);
  // Up to the buttons on the right, whose size does not depend on the text's, and inside its own plate where it has one.
  useFit(ref, true, (el) => { const s = getComputedStyle(el.parentElement!); return innerWidth - 178 - (!hours() ? 0 : innerWidth > 420 ? 46 : 30) - (['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'] as const).reduce((sum, k) => sum + parseFloat(s[k]), 0); }, [name, world]);
  return (
    <button type="button" class="head quiet" onClick={() => { sheet.value = 'game'; }} aria-label={`${name}. ${t('This game')}`}>
      <span ref={ref} class="wordmark">{name}</span>
      <small>{world && <b>{t(world.name)}</b>}{world && ' · '}{diff.length ? diff.slice(0, 2).join(' · ') + (diff.length > 2 ? ` +${diff.length - 2}` : '') : t('The classic game')}</small>
    </button>
  );
}

/** Top right: the time of day where there is one, the sound, the view, and everything else. */
export function Corner() {
  const s = app(), v = s.view.value, next = v === 'top' ? 'player' : 'top';
  return (
    <div class="corner-buttons quiet">
      <Clock /><Speaker />
      <Button kind="bare" icon={next === 'top' ? 'top' : 'player'} label={command(next).label()} shortcut={next === 'top' ? '2' : '1'} onClick={() => s.look(next)} />
      <Button kind="bare" icon="menu" label={t('Menu')} onClick={() => { sheet.value = 'menu'; }} />
    </div>
  );
}

function Dots() {
  const { left, budget } = app().turn.value;
  return <span class="dots" role="img" aria-label={count(left, '{n} action left', '{n} actions left')}>{Array.from({ length: budget }, (_, i) => <i key={i} class={i < left ? '' : 'spent'} />)}</span>;
}

/** What to do about it, from what the Cabeza can still reach. */
function advice(d: Danger): string {
  const ways = Object.values(d.escapes).flat();
  return ways.some((e) => e.safe) ? t('Step to a green square, or block its way.') : ways.length ? t('No square you can reach is safe: block its way.') : t('Block its way, or crush it.');
}

/** A quick tap anywhere but on the turn's panel puts the alert away, whatever else the tap does. Looking round the board does not. */
function useTapAway(ref: { current: HTMLElement | null }, on: boolean): void {
  useEffect(() => {
    if (!on) return;
    let down: { x: number; y: number; t: number; seen: Danger | null } | null = null;
    const off = new AbortController(), { signal } = off;
    addEventListener('pointerdown', (e: PointerEvent) => { down = e.isPrimary && !sheet.peek() && !ref.current?.contains(e.target as Node) ? { x: e.clientX, y: e.clientY, t: e.timeStamp, seen: app().danger.peek() } : null; }, { signal, capture: true });
    addEventListener('pointercancel', () => { down = null; }, { signal });
    // After the board has had the tap: it may have been meant to stop the demonstration.
    addEventListener('pointerup', (e: PointerEvent) => { const d = down; down = null; if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10 && e.timeStamp - d.t < 800) app().quietDanger(d.seen); }, { signal });
    return () => off.abort();
  }, [on]);
}

export function TurnBar() {
  const s = app(), { player, steps, left } = s.turn.value, w = s.world.value, computer = settings.value.computer, theirs = player === computer, sel = s.selected.value, held = s.held.value, quieted = s.quieted.value, danger = quieted ? null : s.danger.value, bar = useRef<HTMLElement>(null);
  useTapAway(bar, !!danger && !held && !theirs);
  const mine = computer ? t('Your turn') : t('{side} to move', { side: sideName(w, player) });
  const lead = held ? t('Your Cabeza could be crushed') : theirs ? (s.thinking.value ? t('Thinking') : t('The computer moves')) : mine;
  const cabeza = danger && danger.threats[0], attacker = cabeza && s.match.piece(cabeza.attacker);
  const line = held ? t('End the turn like this, or take the move back?')
    : theirs ? sideName(w, player)
      : attacker && danger ? `${new Set(danger.threats.map((x) => x.attacker)).size > 1 ? t('Several of their pieces could crush your Cabeza next turn.') : t('Their {piece} could crush your Cabeza next turn.', { piece: pieceName(attacker.type) })} ${advice(danger)}`
        : steps && left > 0 ? t('Move again, or hold the piece to end your turn.')
          : sel ? pieceName(sel.type) : t('Choose a piece');
  return (
    <section ref={bar} class={`panel bar turn ${held || (danger && !theirs) ? 'warn' : ''}`} data-panel aria-label={t('This turn')}>
      {quieted && s.danger.value && !theirs && <button type="button" class="recall" onClick={() => s.recallDanger()}><Icon name="danger" size={15} /><b>{t('Check')}</b>{t('Show again')}</button>}
      <span class={`side ${player} ${s.thinking.value ? 'thinking' : ''}`} aria-hidden="true" />
      <p aria-live="polite"><b>{lead}{!theirs && !held && <Dots />}</b><span>{line}{danger && !theirs && <> <button type="button" class="inline" disabled={s.moving.value} onClick={() => { void s.showDanger(); }}>{t('Show me')}</button></>}</span></p>
      <div class="buttons">
        <Button icon="undo" label={command('undo').label()} shortcut={navigator.platform.includes('Mac') ? '⌘Z' : 'Ctrl Z'} disabled={!s.canUndo.value} onClick={() => s.undo()} />
        <Button class="end-turn" kind={steps && !theirs ? 'solid' : 'line'} disabled={!canEnd()} onClick={endTurn}>{held ? t('End anyway') : t('End turn')}</Button>
      </div>
    </section>
  );
}

/** What the chosen piece can do. */
export function Guide() {
  const s = app(), p = s.selected.value, aimed = s.aimed.value, ref = useRef<HTMLElement>(null);
  const text = !p || !settings.value.pieceGuide || s.phase.value !== 'play' || s.turn.value.player === settings.value.computer || s.note.value?.kind === 'whynot' || lesson.value ? null : guide(p, s.rules.value.laws);
  // In the title's place (style.css says where that is) it has as much room as the board leaves there.
  useFitAbove(ref, (el) => { const { rig } = s.stage; return rig.handheld && getComputedStyle(el).getPropertyValue('--strip') ? rig.insets.top + 4 : null; }, 11, [p?.type, text, s.world.value]);
  if (!p || text === null) return null;
  return (
    <aside ref={ref} class="guide quiet" key={p.type}>
      <h2>{pieceName(p.type)}</h2><p>{text}</p>
      {aimed && <p class="aimed" aria-live="assertive">{moveLine(aimed.move)} · {aimed.index + 1}/{aimed.of}</p>}
    </aside>
  );
}

const spot = signal<{ x: number; y: number } | null>(null);
/** Keeps the why-not card beside the square it is about while the board turns. Called with every frame. */
export function followNote(): void {
  const n = app().note.peek();
  if (n?.kind !== 'whynot') { if (spot.peek()) spot.value = null; return; }
  const p = app().stage.rig.toScreen(n.at.x, n.at.y, n.at.z), was = spot.peek();
  if (p && (!was || Math.abs(was.x - p.x) > 0.5 || Math.abs(was.y - p.y) > 0.5)) spot.value = { x: p.x, y: p.y };
}

export function Notes() {
  const s = app(), n = s.note.value, w = s.world.value;
  if (!n) return null;
  if (n.kind === 'whynot') {
    const p = s.match.piece(n.id), at = spot.value;
    if (!p || !at) return null;
    const { title: head, text } = whyNot(n.reason, p, w, n.crush), wide = Math.min(300, innerWidth - 24), low = innerHeight < 480, x = Math.max(12, Math.min(innerWidth - wide - 12, low ? (at.x > innerWidth / 2 ? at.x - wide - 30 : at.x + 30) : at.x - wide / 2)), below = at.y < 230;
    return (
      <div class={`why ${low ? 'beside' : below ? 'below' : ''}`} role="status" style={{ width: `${wide}px`, transform: `translate(${x}px, ${low ? Math.max(56, Math.min(innerHeight - 170, at.y - 60)) : at.y}px)`, '--tip': `${at.x - x}px` }}>
        <div><h2>{head}</h2><p>{text}</p><Button kind="bare" size="small" icon="close" label={t('Close')} onClick={() => s.dismiss()} /></div>
      </div>
    );
  }
  const text = n.kind === 'text' ? n.text : n.kind === 'hold' ? t('Hold the piece to end your turn, or press End turn.')
    : count(n.left, 'Turn over: nothing left could use your last action.', 'Turn over: nothing left could use your last {n} actions.');
  return <div class="toast" role="status">{text}</div>;
}

/** Closes round the finger while a piece is held; when it is whole, the turn ends. */
export function HoldRing() {
  const r = app().ring.value;
  if (!r) return null;
  const size = r.touch ? 112 : 64, c = Math.PI * 2 * 21;
  return <svg class="hold-ring" width={size} height={size} viewBox="0 0 48 48" style={{ transform: `translate(${r.x - size / 2}px, ${r.y - size / 2}px)` }} aria-hidden="true"><circle cx="24" cy="24" r="21" /><circle cx="24" cy="24" r="21" class="fill" stroke-dasharray={`${c * r.t} ${c}`} transform="rotate(-90 24 24)" /></svg>;
}

export function Result() {
  const s = app(), st = s.status.value, { title: head, why } = resultLine(st, s.world.value, s.you.value), turns = s.match.turns.length;
  return (
    <section class="panel result" data-panel aria-label={t('The result')}>
      {st.kind === 'won' && <span class={`side ${st.winner}`} aria-hidden="true" />}
      <h2 aria-live="assertive">{head}</h2>
      <p>{why} {count(turns, '{n} turn.', '{n} turns.')}</p>
      <div class="buttons">
        <Button kind="solid" onClick={() => s.playAgain()}>{t('Play again')}</Button>
        <Button onClick={() => s.newGame()}>{t('New game')}</Button>
        {s.canUndo.value && <Button icon="undo" label={t('Undo move')} onClick={() => s.undo()} />}
        <Button icon="play" label={t('Watch it again')} disabled={!turns} onClick={() => { s.watch(); }} />
        <Button icon="moves" label={t('Moves')} onClick={() => { sheet.value = 'moves'; }} />
      </div>
      <KeepRules options={settings.value.options} />
    </section>
  );
}

export function ReplayBar() {
  const s = app(), p = s.playback.value;
  if (!p) return null;
  const at = SPEEDS.indexOf(p.speed as (typeof SPEEDS)[number]), decided = !s.match.playing;
  return (
    <section class="panel bar replay" data-panel aria-label={t('Replay')}>
      <div class="buttons">
        <Button kind="bare" icon="back" label={t('One move back')} disabled={!p.step} onClick={() => { void s.stepReplay(-1); }} />
        <Button kind="solid" icon={p.playing ? 'pause' : 'play'} label={p.playing ? t('Pause') : t('Resume')} onClick={() => s.playReplay(!p.playing)} />
        <Button kind="bare" icon="next" label={t('One move on')} disabled={p.step >= p.total} onClick={() => { void s.stepReplay(1); }} />
      </div>
      <label class="scrub"><input type="range" min={0} max={p.total} value={p.step} aria-label={t('Move')} style={{ '--v': p.total ? p.step / p.total : 0 }} onInput={(e) => s.seek(Number(e.currentTarget.value))} /><small>{p.step ? t('Turn {n} of {total}', { n: p.turn, total: p.turns }) : t('The opening')}</small></label>
      <div class="buttons">
        <Button kind="bare" onClick={() => s.setSpeed(SPEEDS[(at + 1) % SPEEDS.length]!)}>{p.speed}×</Button>
        <Button onClick={() => s.leaveReplay()}>{decided ? t('Close') : t('Play on')}</Button>
      </div>
    </section>
  );
}

export function EndGame() {
  const close = () => { sheet.value = null; };
  return <Question title={t('End this game?')} text={t('It stops where it stands, with no winner. The moves are kept until the next game.')} yes={t('End game')} no={t('Keep playing')} danger onNo={close} onYes={() => { close(); app().endGame(); }} />;
}

/** Asked once: actions left over are easily missed at first. */
export function Spare() {
  const close = () => { sheet.value = null; }, { left } = app().turn.value;
  return <Question title={count(left, 'You still have {n} action left', 'You still have {n} actions left')} text={t('You can move the same piece again, or end your turn here. This is only asked once.')} yes={t('End turn')} no={t('Keep playing')} onNo={() => { set({ endAsked: true }); close(); }} onYes={() => { set({ endAsked: true }); close(); app().endTurn(); }} />;
}

export const FAIL = {
  world: { title: "This world wouldn't open", text: 'The game is safe. Try again, or choose another world.' },
  computer: { title: 'The computer lost its thread', text: 'Nothing on the board has changed.' },
  lost: { title: 'The picture was lost', text: 'Your device took the graphics away for a moment. The game is safe.' },
} as const;
export function Failure() {
  const s = app(), f = s.failure.value;
  if (!f || !(f in FAIL)) return null;
  const k = f as keyof typeof FAIL, text = FAIL[k];
  return (
    <Card class="question" role="alertdialog" label={t(text.title)} onClose={() => { if (k === 'world') s.failure.value = null; }}>
      <h2>{t(text.title)}</h2><p>{k === 'world' && plain.value ? t('The game is safe. Reload to try again.') : t(text.text)}</p>
      <div class="actions">
        {k === 'world' && !plain.value && <Button onClick={() => { s.failure.value = null; sheet.value = 'worlds'; }}>{t('Choose a world')}</Button>}
        <Button kind="solid" onClick={() => { if (k === 'computer') s.retryComputer(); else location.reload(); }}>{k === 'computer' ? t('Try again') : t('Reload')}</Button>
      </div>
    </Card>
  );
}

/** Asked for by the link, for this visit. */
export const fps = signal(false);
/** Frames per second and cost, for the curious. */
export function Stats() {
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const id = setInterval(() => { const x = app().stage.stats; if (ref.current) ref.current.textContent = `${x.fps.toFixed(0)} fps  ${x.worst.toFixed(0)} ms worst\n${x.cpu.toFixed(1)} ms script\n${x.calls} draws  ${(x.triangles / 1000).toFixed(0)}k triangles\n×${x.ratio.toFixed(2)}  ${x.geometries} shapes  ${x.textures} textures`; }, 500);
    return () => clearInterval(id);
  }, []);
  return <pre class="stats" ref={ref} aria-hidden="true" />;
}
