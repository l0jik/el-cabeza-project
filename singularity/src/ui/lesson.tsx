/** A first game with somebody at your elbow: a real one, against the easy computer, with a line at each step until the first round is over. */
import { effect, signal } from '@preact/signals';
import { t } from '../i18n';
import { set, settings, store } from '../app/settings';
import { CLASSIC_OPTIONS } from '../game/options';
import { app, sheet } from './app-context';
import { Button } from './kit';

type Step = 'choose' | 'move' | 'again' | 'wait' | 'look';
export const lesson = signal<Step | null>(null);

/** Where the first round stands, read off the game, so that undoing or doing things in another order can't confuse it. */
function now(): Step {
  const s = app(), { steps, turn, player } = s.turn.value;
  if (turn >= 2) return 'look';
  if (turn === 1 || player === settings.value.computer) return 'wait';
  return steps ? 'again' : s.selected.value ? 'move' : 'choose';
}

let stop = () => {};
const BEFORE = 'singularity:before-lesson';
/** Afterwards everything is as it was chosen before, even if the page was opened anew in between. */
function follow(): void {
  const s = app();
  stop();
  stop = effect(() => {
    if (s.phase.value === 'play') { if (lesson.peek()) lesson.value = now(); return; }
    lesson.value = null;
    if (s.phase.value !== 'setup') return;
    stop();
    const was = JSON.parse(store.get(BEFORE) ?? 'null') as Partial<typeof settings.value> | null;
    store.set(BEFORE, null);
    if (was) { set(was); s.deal(); }
  });
}
export function resumeLesson(): void { if (store.get(BEFORE)) follow(); }

export function startLesson(): void {
  const { options, computer, level, first } = settings.value, s = app();
  stop();
  sheet.value = null;
  if (s.phase.peek() !== 'setup') s.newGame();
  store.set(BEFORE, JSON.stringify({ options, computer, level, first }));
  set({ taught: true, endAsked: true, options: CLASSIC_OPTIONS, computer: 'dark', level: 'easy', first: 'light' });
  s.deal();
  s.begin();
  lesson.value = 'choose';
  follow();
}

export function Lesson() {
  const step = lesson.value, touch = matchMedia('(pointer: coarse)').matches;
  if (!step || app().phase.value !== 'play') return null;
  const text: Record<Step, string> = {
    choose: t('Bring your Cabeza, the disc, to the far row, or crush the other one with a block. Start by tapping one of your blocks.'),
    move: t('The lit squares are where it would land. Tap one, and it rolls over its edge; a fainter one takes both your actions.'),
    again: t('You have one more action. Roll the same piece again, or hold it until the ring closes to end your turn.'),
    wait: t('Now the computer moves one of its pieces.'),
    look: touch ? t('Your turn again. Drag beside the board to look round it, and pinch to come closer. That is all there is to it.') : t('Your turn again. Drag beside the board to look round it, and scroll to come closer. That is all there is to it.'),
  };
  return (
    <aside class="panel lesson" aria-label={t('First lesson')}>
      <p aria-live="polite" key={step}>{text[step]}</p>
      <Button size="small" kind={step === 'look' ? 'solid' : 'bare'} onClick={() => { lesson.value = null; }}>{step === 'look' ? t('Play on') : t('Skip')}</Button>
    </aside>
  );
}
