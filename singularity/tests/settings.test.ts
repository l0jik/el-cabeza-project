/** What a browser may have kept: ours, the original game's, and rubbish. */
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error untyped original source
import * as original from '../../themes/rules-selections.js';
import { oldLastGame, oldSettings } from '../src/app/heirlooms';
import { plain as plainly, readSettings, set, settings } from '../src/app/settings';

const plain = readSettings(null);
const old = (bag: Record<string, unknown>) => oldSettings((k) => { const v = bag[k.replace('el-cabeza:', '')]; return v === undefined ? null : typeof v === 'string' ? v : JSON.stringify(v); });

describe('settings', () => {
  it('survive any rubbish', () => {
    for (const s of ['', '{', '[]', 'null', '7', '"x"', '{"level":9,"language":[],"levels":"loud","presets":{"a":1},"recent":[null,3],"options":"all","worldOptions":[1]}', `{"presets":[${'{"name":"x"},'.repeat(5000)}{}]}`]) {
      const got = readSettings(s);
      expect(Object.keys(got).sort()).toEqual(Object.keys(plain).sort());
      expect(['easy', 'medium', 'hard']).toContain(got.level);
      expect(got.presets.length).toBeLessThanOrEqual(200);
      expect(readSettings(JSON.stringify(got))).toEqual(got);
    }
  });

  it('step back for the plain game, and are all there afterwards', () => {
    const own = { computer: null, first: 'dark', marks: 'all', whyNot: true, options: { ...settings.value.options, threeActions: true } } as const;
    set(own);
    plainly.value = true;
    expect(settings.value).toMatchObject({ computer: 'dark', first: 'light', marks: 'none', whyNot: false, checkAlert: false, options: { threeActions: false } });
    set({ holdLearned: true });
    plainly.value = false;
    expect(settings.value).toMatchObject({ ...own, holdLearned: true, checkAlert: true });
  });

  it('speak the first language of the browser that the game knows', () => {
    const speaks = (...languages: string[]) => { vi.stubGlobal('navigator', { languages }); try { return readSettings(null).language; } finally { vi.unstubAllGlobals(); } };
    expect(speaks('es-AR', 'es', 'en-US', 'en')).toBe('es');
    expect(speaks('fr-FR', 'vi', 'en')).toBe('vi');
    expect(speaks('en-GB', 'es')).toBe('en');
    expect(speaks('de')).toBe('en');
  });

  it('are nothing special where the original was never played', () => { expect(old({})).toBeNull(); });

  it('find the last finished game, or nothing', () => {
    expect(oldLastGame(() => '{"v":1,"code":"ECR1.x"}')).toBe('ECR1.x');
    for (const bad of [null, '', '[]', '{"code":5}', '{']) expect(oldLastGame(() => bad)).toBeNull();
  });

  it('take over what the original kept', () => {
    const got = readSettings(old({
      language: 'vi', 'check-alert': '0', 'hold-to-end-learned': '1', 'sound-master': '0.4',
      opponent: { aiPlayer: 'light', aiDifficulty: 'hard', humanStartSide: 'dark' },
      configurations: [{ id: 'a', name: 'Friday', sel: { ...DEFAULT, laws: { ...DEFAULT.laws, closedCorners: true, punto: false }, rows: 12, cols: 9 } }],
    }));
    expect(got).toMatchObject({ language: 'vi', checkAlert: false, holdLearned: true, computer: 'light', level: 'hard', taught: true });
    expect(got.levels.all).toBeCloseTo(0.4);
    expect(got.presets).toHaveLength(1);
    expect(got.presets[0]).toMatchObject({ name: 'Friday', options: { closedCorners: true, punto: false, rows: 12, cols: 9 } });
  });
});

const DEFAULT = original.defaultSelection?.() ?? { laws: {}, counts: {}, shove: {}, rows: 10, cols: 10 };
