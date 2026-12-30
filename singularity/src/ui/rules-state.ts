/** Whether the chosen pieces fit the chosen board. Packing a near-full army takes a while, so it waits until the player pauses. */
import { effect, signal } from '@preact/signals';
import { fit, type Fit, type GameOptions } from '../game/options';
import { settings } from '../app/settings';

export const openingTrouble = signal<Fit | null>(null);
/** Show the way out of it. */
export const spare = signal(false);
export const setSpare = (on: boolean): void => { spare.value = on; };

let timer = 0, seen: GameOptions | null = null;
effect(() => {
  const o = settings.value.options;
  if (o === seen) return;
  seen = o;
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    const f = fit(o), had = openingTrouble.peek();
    openingTrouble.value = f.fits ? null : f;
    if (f.fits) spare.value = false; else if (!had) spare.value = true;
  }, 160);
});
