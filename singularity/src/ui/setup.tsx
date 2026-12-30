/** The first screen: who plays, by what rules, where. Everything has an answer already, so Play is one press away. */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { LEVELS, type Level } from '../ai/levels';
import type { Player } from '../core/types';
import { openingTrouble, setSpare } from './rules-state';
import { count, t } from '../i18n';
import { settings } from '../app/settings';
import { app, openRules, sheet } from './app-context';
import { Icon } from './icons';
import { startLesson } from './lesson';
import { Button, Segmented } from './kit';
import { boardSize, differences, gameTitle, sideName } from './words';

export const LEVEL_TEXT: Record<Level, { name: string; text: string }> = {
  easy: { name: 'Easy', text: 'Sees one turn ahead and sometimes looks away.' },
  medium: { name: 'Medium', text: 'Sees your answer coming.' },
  hard: { name: 'Hard', text: 'Thinks several turns ahead and rarely forgives.' },
};
void LEVELS;

export function Wordmark({ big }: { big?: boolean }) {
  const title = gameTitle(settings.value.options);
  const [a, b] = title.split(' ');
  const ref = useRef<HTMLSpanElement>(null), world = app().world.value;
  // Some worlds write very wide. The longest word sets the size where it would not fit.
  useLayoutEffect(() => {
    const el = ref.current!, room = el.parentElement!;
    if (!big) return;
    const fit = () => {
      el.style.fontSize = '';
      const range = document.createRange(), need = Math.max(...[...el.children].map((w) => { range.selectNodeContents(w); return range.getBoundingClientRect().width; }));
      if (need > room.clientWidth) el.style.fontSize = `${Math.floor((parseFloat(getComputedStyle(el).fontSize) * room.clientWidth * 10) / need) / 10}px`;
    };
    const sizes = new ResizeObserver(fit);
    sizes.observe(room);
    document.fonts.addEventListener('loadingdone', fit);
    // Its size goes by the window's, also where the panel's does not.
    addEventListener('resize', fit);
    fit();
    return () => { sizes.disconnect(); removeEventListener('resize', fit); document.fonts.removeEventListener('loadingdone', fit); };
  }, [big, title, world]);
  return <span ref={ref} class={`wordmark ${big ? 'big' : ''}`} aria-label={title}><span aria-hidden="true">{a}</span> <span aria-hidden="true">{b}</span></span>;
}

export function Setup() {
  const s = app(), { computer, first, level, options } = settings.value, w = s.world.value, trouble = openingTrouble.value;
  const sides = (['light', 'dark'] as const).map((p) => ({ value: p, label: sideName(w, p), swatch: `var(--${p})` }));
  const you: Player = computer ? (computer === 'dark' ? 'light' : 'dark') : 'light', diff = differences(options), laws = diff.length;
  const begin = () => { if (trouble) { sheet.value = 'custom'; setSpare(true); } else s.begin(); };
  return (
    <section class="panel setup" data-panel aria-label={t('New game')}>
      <h1><Wordmark big /></h1>
      <div class="setup-body">
        <div class="field"><span class="label">{t('Opponent')}</span>
          <Segmented label={t('Opponent')} value={computer ? 'computer' : 'person'} options={[{ value: 'computer', label: t('Computer') }, { value: 'person', label: t('A friend, here') }]} onChange={(v) => s.setComputer(v === 'computer' ? 'dark' : null)} />
        </div>
        {computer && <>
          <div class="field"><span class="label">{t('Level')}</span>
            <Segmented label={t('Level')} value={level} options={(['easy', 'medium', 'hard'] as const).map((l) => ({ value: l, label: t(LEVEL_TEXT[l].name) }))} onChange={(v) => s.setLevel(v)} />
          </div>
          <div class="field"><span class="label">{t('You play')}</span><Segmented label={t('You play')} value={you} options={sides} onChange={(v) => s.setComputer(v === 'light' ? 'dark' : 'light')} /></div>
        </>}
        <div class="field"><span class="label">{t('First move')}</span><Segmented label={t('First move')} value={first} options={sides} onChange={(v) => s.setFirst(v)} /></div>
        <div class="links">
        <button type="button" class="link-row" onClick={() => { sheet.value = 'custom'; }}>
          <Icon name="custom" /><span class="row-text"><b>{t('Rules and pieces')}</b><small>{laws ? `${diff.slice(0, 3).join(' · ')}${laws > 3 ? ` · ${count(laws - 3, '{n} more', '{n} more')}` : ''}` : t('The classic game, {size}', { size: boardSize(options) })}</small></span><Icon name="next" />
        </button>
        <button type="button" class="link-row" onClick={() => { sheet.value = 'worlds'; }}>
          <Icon name="world" /><span class="row-text"><b>{t('World')}</b><small>{w ? t(w.name) : '…'}</small></span><Icon name="next" />
        </button>
        {w?.wooden && <button type="button" class="link-row" data-row="woods" onClick={() => { sheet.value = 'woods'; }}>
          <Icon name="wood" /><span class="row-text"><b>{t('Wood of the pieces')}</b><small>{sideName(w, 'light')} · {sideName(w, 'dark')}</small></span><Icon name="next" />
        </button>}
        {!settings.value.taught && <button type="button" class="link-row" onClick={startLesson}>
          <Icon name="player" /><span class="row-text"><b>{t('First time here?')}</b><small>{t('Learn it on the board, in one short round.')}</small></span><Icon name="next" />
        </button>}
        </div>
      </div>
      <div class="setup-foot">
        <Button kind="solid" size="large" class="grow" onClick={begin}>{trouble ? t('Too many pieces for this board') : options.opening === 'byHand' ? t('Set out your pieces') : t('Play')}</Button>
        <Button kind="bare" icon="rules" label={t('How to play')} onClick={() => openRules()} />
        <Button kind="bare" icon="settings" label={t('Settings')} onClick={() => { sheet.value = 'settings'; }} />
        <Button kind="bare" icon="play" label={t('Watch a replay')} onClick={() => { sheet.value = 'watch'; }} />
      </div>
    </section>
  );
}

/** Placing the pieces by hand: what to do, and what is still wrong. */
export function SetOutBar() {
  const s = app(), so = s.setOut.value, pick = s.setOutPick.value, bad = s.setOutTrouble.value;
  if (!so) return null;
  const left = so.bench.length;
  const line = bad ? (bad.reason === 'bench' ? count(left, 'One piece is still waiting beside the board.', '{n} pieces are still waiting beside the board.')
    : bad.reason === 'danger' ? t('A Cabeza could be crushed on the very first turn. Move the marked pieces.') : t('A Cabeza could walk home on the very first turn. Move the marked pieces.'))
    : pick ? t('Tap a lit square to put it there, or tap the piece again to turn it.') : left ? count(left, 'Drag the last piece onto the board.', 'Drag your {n} pieces onto the lit squares.') : t('Drag any piece to move it. The other side mirrors yours.');
  return (
    <section class={`panel bar setout ${bad ? 'warn' : ''}`} data-panel aria-label={t('Set out your pieces')}>
      <p aria-live="polite"><b>{t('Set out your pieces')}</b><span>{line}</span></p>
      <div class="buttons">
        <Button icon="back" label={t('Back')} onClick={() => s.leaveSetOut()} />
        <Button icon="undo" label={t('Undo')} disabled={!s.canUndoSetOut} onClick={() => s.editSetOut('undo')} />
        <Button onClick={() => s.editSetOut('standard')}>{t('Standard')}</Button>
        {s.canRestoreSetOut && <Button onClick={() => s.editSetOut('last')}>{t('As last time')}</Button>}
        <Button on={so.half} onClick={() => s.editSetOut(so.half ? 'home' : 'half')}>{t('My whole half')}</Button>
        <Button kind="solid" onClick={() => { s.finishSetOut(); }}>{t('Play')}</Button>
      </div>
    </section>
  );
}
