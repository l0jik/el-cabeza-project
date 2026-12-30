/** Everything the player can tell the game to do, once: the menu, the shortcuts and the tooltips all read this list. */
import { t } from '../i18n';
import { plain, settings } from '../app/settings';
import { app, openRules, sheet } from './app-context';

export interface Command {
  id: string;
  group: 'game' | 'view' | 'more';
  label(): string;
  tip?(): string;
  icon: string;
  /** As a KeyboardEvent `code`, with Mod for Ctrl or Command. */
  keys?: string;
  shown?(): boolean;
  enabled?(): boolean;
  run(): void;
  /** Leaves the menu open. */
  stays?: boolean;
}

const playing = () => app().phase.value === 'play';
const over = () => app().phase.value === 'over';
const myTurn = () => playing() && app().turn.value.steps > 0 && !app().moving.value && !app().thinking.value;

export const canEnd = (): boolean => myTurn();

export const COMMANDS: readonly Command[] = [
  { id: 'end-turn', group: 'game', icon: 'turn', keys: 'Enter', label: () => t('End turn'), tip: () => t('Finish your turn now, actions left or not.'), shown: playing, enabled: canEnd, run: () => endTurn() },
  { id: 'undo', group: 'game', icon: 'undo', keys: 'Mod+KeyZ', label: () => t('Undo move'), tip: () => t('Take back your last move.'), shown: () => playing() || over(), enabled: () => app().canUndo.value, run: () => app().undo() },
  { id: 'undo-turn', group: 'game', icon: 'undo', keys: 'Mod+Alt+KeyZ', label: () => t('Undo turn'), tip: () => t('Take back your whole last turn.'), shown: () => playing() || over(), enabled: () => app().canUndo.value, run: () => app().undoTurn() },
  { id: 'redo', group: 'game', icon: 'redo', keys: 'Mod+Shift+KeyZ', label: () => t('Redo'), tip: () => t('Play again what you took back.'), shown: playing, enabled: () => app().canRedo.value && !app().moving.value, run: () => app().redo() },
  { id: 'moves', group: 'game', icon: 'moves', keys: 'KeyL', label: () => t('Moves'), tip: () => t('Every move of the game, in order.'), shown: () => !['setup', 'setout'].includes(app().phase.value), stays: true, run: () => { sheet.value = 'moves'; } },
  { id: 'watch', group: 'game', icon: 'play', label: () => t('Watch a replay'), tip: () => t('Watch this game, or one from a copied move log.'), stays: true, run: () => { sheet.value = 'watch'; } },
  { id: 'new', group: 'game', icon: 'plus', label: () => t('New game'), shown: over, run: () => app().newGame() },
  { id: 'stop', group: 'game', icon: 'flag', label: () => t('End game'), tip: () => t('Stop this game here.'), shown: playing, stays: true, run: () => { sheet.value = 'end'; } },

  { id: 'player', group: 'view', icon: 'player', keys: 'Digit1', label: () => t("Player's view"), run: () => app().look('player') },
  { id: 'top', group: 'view', icon: 'top', keys: 'Digit2', label: () => t('From above'), run: () => app().look('top') },
  { id: 'room', group: 'view', icon: 'room', keys: 'Digit3', label: () => t('The whole room'), shown: () => !!app().world.value && !!app().world.value!.camera?.room, run: () => app().look('room') },
  { id: 'focus', group: 'view', icon: 'focus', keys: 'KeyF', label: () => t('Lights low'), tip: () => t('The room dims and the board stays lit.'), shown: () => { void app().world.value; return !!app().stage.worldScene?.setFocus; }, run: () => app().setFocus(!app().focus.value) },
  { id: 'hide', group: 'view', icon: 'hide', keys: 'KeyH', label: () => t('Hide controls'), tip: () => t('The board alone. H, Esc or a four-finger tap brings them back.'), shown: () => app().phase.value !== 'setup', run: () => hideControls() },
  { id: 'full', group: 'view', icon: 'full', label: () => t('Full screen'), shown: () => document.fullscreenEnabled, run: () => app().toggleFullscreen() },

  { id: 'worlds', group: 'more', icon: 'world', keys: 'KeyW', label: () => t('World'), tip: () => t('Carry this game somewhere else.'), stays: true, run: () => { sheet.value = 'worlds'; } },
  { id: 'woods', group: 'more', icon: 'wood', label: () => t('Wood of the pieces'), tip: () => t('Fifteen exotic woods, for either side.'), shown: () => !!app().world.value?.wooden, stays: true, run: () => { sheet.value = 'woods'; } },
  { id: 'music', group: 'more', icon: 'sound', keys: 'KeyM', label: () => (app().sound.music.now.value?.playing ? t('Pause the music') : t('Play the music')), shown: () => !!app().sound.music.now.value, stays: true, run: () => app().sound.music.toggle() },
  { id: 'rules', group: 'more', icon: 'rules', keys: 'KeyR', label: () => t('How to play'), stays: true, run: () => openRules() },
  { id: 'settings', group: 'more', icon: 'settings', label: () => t('Settings'), stays: true, run: () => { sheet.value = 'settings'; } },
];

/** What the keyboard can do in the plain game: nothing that opens or says anything. */
const PLAINLY = new Set(['end-turn', 'undo', 'undo-turn', 'redo', 'player', 'top', 'hide', 'full']);

export const command = (id: string): Command => COMMANDS.find((c) => c.id === id)!;

/** The first time, asks whether actions left over are meant to be. */
export function endTurn(): void {
  const s = app();
  if (!canEnd() && !s.held.value) return;
  if (!s.held.value && !settings.value.endAsked && !settings.value.holdLearned && s.match.canContinue) { sheet.value = 'spare'; return; }
  s.endTurn();
}

export function hideControls(): void {
  const s = app();
  s.toggleControls();
  if (s.controlsHidden.value) s.say(matchMedia('(pointer: coarse)').matches ? t('Controls hidden. Tap with four fingers to bring them back.') : t('Controls hidden. Press H or Esc to bring them back.'), 3200);
}

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const keyLabel = (keys = ''): string => keys.split('+').map((k) => (
  k === 'Mod' ? (mac ? '⌘' : 'Ctrl') : k === 'Alt' ? (mac ? '⌥' : 'Alt') : k === 'Shift' ? (mac ? '⇧' : 'Shift') : k.replace(/^(Key|Digit)/, '')
)).join(mac ? '' : ' ');

/** Shortcuts for the whole page. Returns true if the key meant something. */
export function press(e: KeyboardEvent): boolean {
  const target = e.target as HTMLElement | null;
  if (target?.closest('input:not([type=checkbox]):not([type=range]), textarea') || sheet.value) return false;
  // The letter on the key, wherever the keyboard has it; the key's place for alphabets without one.
  const code = /^[a-z]$/i.test(e.key) ? `Key${e.key.toUpperCase()}` : e.code, arrow = e.code.startsWith('Arrow');
  // A key held down is one press, except for going round the moves.
  if (e.repeat && !arrow) return false;
  const combo = [(e.ctrlKey || e.metaKey) && 'Mod', e.altKey && 'Alt', e.shiftKey && 'Shift', code].filter(Boolean).join('+');
  const s = app();
  if (e.code === 'Escape') {
    if (s.controlsHidden.value) { s.controlsHidden.value = false; return true; }
    if (s.note.value) { s.dismiss(); return true; }
    if (s.selected.value && !s.turn.value.steps) { s.select(null); return true; }
    if (s.quietDanger()) return true;
    if (s.focus.value) { s.setFocus(false); return true; }
    return false;
  }
  const onButton = !!target?.closest('button, a, input'), onChoice = !!target?.closest('[role=radio], input');
  if (s.phase.value === 'setout' && combo === 'KeyR') { s.editSetOut('turn'); return true; }
  if (!onChoice && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.code];
    if (by && s.phase.value !== 'play') return false;
    // The board has the keyboard now: Enter is for the move, not for the button pressed last.
    if (by) { if (onButton) target!.blur(); if (by[0]) s.aimMove(by[0]); else s.aimPiece(by[1]); return true; }
    if (!onButton && (e.code === 'Enter' || e.code === 'Space') && s.playAimed()) return true;
  }
  if (onButton && (e.code === 'Enter' || e.code === 'Space')) return false;
  const c = COMMANDS.find((x) => x.keys === combo && (!plain.value || PLAINLY.has(x.id)) && (x.shown?.() ?? true) && (x.enabled?.() ?? true));
  if (!c) return false;
  c.run();
  return true;
}
