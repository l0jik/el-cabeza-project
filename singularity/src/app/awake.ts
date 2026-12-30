/** Keeps the screen on while somebody plays, and lets it sleep ten minutes after the last touch. */
import { androidShell } from './shell';

const IDLE = 10 * 60_000;

/** Android's web view has no wake lock of its own: the app holds the screen for it. */
const ask = async (): Promise<Pick<WakeLockSentinel, 'release' | 'addEventListener'>> => {
  const shell = androidShell;
  if (!shell) return navigator.wakeLock.request('screen');
  shell.keepScreenOn(true);
  return { release: async () => shell.keepScreenOn(false), addEventListener: () => {} };
};

export function keepAwake(wanted: () => boolean): void {
  if (!androidShell && !('wakeLock' in navigator)) return;
  let lock: Awaited<ReturnType<typeof ask>> | null = null, asking = false, timer = 0;
  const release = () => { void lock?.release().catch(() => {}); lock = null; };
  const stir = () => {
    clearTimeout(timer);
    timer = window.setTimeout(release, IDLE);
    if (!wanted()) { release(); return; }
    if (lock || asking || document.hidden) return;
    asking = true;
    // The browser takes it back by itself when the page is hidden, and may refuse on a low battery.
    ask().then((l) => { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); }, () => {}).finally(() => { asking = false; });
  };
  for (const e of ['pointerdown', 'keydown', 'wheel'] as const) addEventListener(e, stir, { passive: true, capture: true });
}
