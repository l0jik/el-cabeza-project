/** Which wood each side's pieces are cut from, where they are wooden. */
import { Color } from 'three';
import type { Player } from '../core/types';
import { woodById, type WoodId } from '../scene/woods';
import type { World } from '../scene/world';
import { set, settings } from './settings';

type Sides = Record<Player, string>;

/** What the two sides are called: a wooden one by its wood. */
export function sidesOf(w: World): Sides {
  const { woods } = settings.value;
  return w.wooden ? { dark: woodById(woods.dark)?.name ?? w.sides.dark, light: woodById(woods.light)?.name ?? w.sides.light } : w.sides;
}

/** The colours they have in lists and buttons. */
export function coloursOf(w: World): Sides {
  const { woods } = settings.value, { dark, light } = w.skin;
  return w.wooden ? { dark: woodById(woods.dark)?.look ?? dark, light: woodById(woods.light)?.look ?? light } : { dark, light };
}

/** Both sides never have the same: taking the other one's wood changes places with it. */
export function chooseWood(side: Player, id: WoodId): void {
  const { woods } = settings.value, other: Player = side === 'dark' ? 'light' : 'dark';
  set({ woods: { ...woods, [side]: id, ...(id && woods[other] === id && { [other]: woods[side] }) } });
}

/** Too near each other to be told apart at a glance across the board. */
export function alike(a: string, b: string): boolean {
  const x = new Color(a).getHSL({ h: 0, s: 0, l: 0 }, 'srgb'), y = new Color(b).getHSL({ h: 0, s: 0, l: 0 }, 'srgb'), turn = Math.abs(x.h - y.h);
  return Math.hypot((x.l - y.l) * 2.2, Math.min(turn, 1 - turn) * 4 * Math.min(x.s, y.s), (x.s - y.s) * 0.35) < 0.28;
}
