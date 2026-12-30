/** The woods to choose from, and what each side is called and coloured by them. */
import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { readSettings, set, settings } from '../src/app/settings';
import { alike, chooseWood, coloursOf, sidesOf } from '../src/app/woods';
import { OWN_WOODS, woodById, WOODS } from '../src/scene/woods';
import type { World } from '../src/scene/world';

const world = (wooden?: true) => ({ sides: { dark: 'Walnut', light: 'Ash' }, skin: { dark: '#4a2c1c', light: '#96651c' }, wooden }) as unknown as World;
beforeEach(() => set({ woods: OWN_WOODS }));

describe('the woods', () => {
  it('are sixteen, each with its own name, tree and picture', () => {
    expect(WOODS).toHaveLength(16);
    for (const k of ['id', 'name', 'latin'] as const) expect(new Set(WOODS.map((w) => w[k])).size).toBe(16);
    for (const w of [...WOODS.map((x) => x.id), 'own-dark', 'own-light']) expect(existsSync(new URL(`../src/ui/woods/${w}.webp`, import.meta.url)), w).toBe(true);
  });
  it('name and colour the sides, only where the pieces are wooden', () => {
    chooseWood('dark', 'wenge');
    expect(sidesOf(world(true))).toEqual({ dark: 'Wenge', light: 'Ash' });
    expect(coloursOf(world(true)).dark).toBe(woodById('wenge')!.look);
    expect(sidesOf(world())).toEqual({ dark: 'Walnut', light: 'Ash' });
  });
  it('are never the same on both sides', () => {
    chooseWood('dark', 'wenge'); chooseWood('light', 'koa'); chooseWood('light', 'wenge');
    expect(settings.value.woods).toEqual({ dark: 'koa', light: 'wenge' });
    chooseWood('light', null); chooseWood('light', 'koa');
    expect(settings.value.woods).toEqual({ dark: null, light: 'koa' });
  });
  it('survive being saved, and nonsense does not', () => {
    const back = (woods: unknown) => readSettings(JSON.stringify({ woods })).woods;
    expect(back({ dark: 'koa', light: 'padauk' })).toEqual({ dark: 'koa', light: 'padauk' });
    expect(back({ dark: 'koa', light: 'koa' })).toEqual({ dark: 'koa', light: null });
    expect(back({ dark: 'plastic', light: 7 })).toEqual(OWN_WOODS);
    expect(back('koa')).toEqual(OWN_WOODS);
  });
  it('that look much alike are known to', () => { const l = (id: string) => woodById(id)!.look; expect(alike(l('gaboon'), l('wenge'))).toBe(true); expect(alike(l('gaboon'), l('yellowheart'))).toBe(false); expect(alike(l('purpleheart'), l('koa'))).toBe(false); });
});
