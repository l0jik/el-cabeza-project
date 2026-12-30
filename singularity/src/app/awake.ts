/** Keeps the screen on while somebody plays, and lets it sleep ten minutes after the last touch. */
const IDLE = 10 * 60_000;

export function keepAwake(wanted: () => boolean): void {
  if (!('wakeLock' in navigator)) return;
  let lock: WakeLockSentinel | null = null, asking = false, timer = 0;
  const release = () => { void lock?.release().catch(() => {}); lock = null; };
  const stir = () => {
    clearTimeout(timer);
    timer = window.setTimeout(release, IDLE);
    if (!wanted()) { release(); return; }
    if (lock || asking || document.hidden) return;
    asking = true;
    // The browser takes it back by itself when the page is hidden, and may refuse on a low battery.
    navigator.wakeLock.request('screen').then((l) => { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); }, () => {}).finally(() => { asking = false; });
  };
  for (const e of ['pointerdown', 'keydown', 'wheel'] as const) addEventListener(e, stir, { passive: true, capture: true });
}
