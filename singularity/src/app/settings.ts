/** Everything the player chose and would like to find again. One versioned value; storage may be blocked. */
import { effect, signal } from '@preact/signals';
import type { Level } from '../ai/levels';
import type { Player } from '../core/types';
import { CLASSIC_OPTIONS, normalise, type GameOptions } from '../game/options';
import type { SavedSetOut } from '../game/setout';
import { DEFAULT_LEVELS, type Levels } from '../audio/sounds';

export type Language = 'en' | 'es' | 'vi';
export interface Preset { id: string; name: string; options: GameOptions }

export interface Settings {
  world: string;
  worldOptions: Record<string, string>;
  language: Language;
  /** The computer's side, or null for two people at one board. */
  computer: Player | null;
  level: Level;
  first: Player;
  options: GameOptions;
  presets: Preset[];
  recent: GameOptions[];
  lastSetOut: SavedSetOut | null;
  pieceGuide: boolean;
  whyNot: boolean;
  checkAlert: boolean;
  /** The player has ended a turn by holding a piece, so the ring can close sooner. */
  holdLearned: boolean;
  levels: Levels;
  motion: 'auto' | 'reduced' | 'full';
  quality: 'auto' | 'low' | 'mid' | 'high';
  invertTilt: boolean;
  stats: boolean;
}

const KEY = 'singularity:settings';
const languages: readonly Language[] = ['en', 'es', 'vi'];

const defaults = (): Settings => ({
  world: 'den', worldOptions: {},
  language: languages.find((l) => typeof navigator !== 'undefined' && navigator.languages?.some((n) => n.startsWith(l))) ?? 'en',
  computer: 'dark', level: 'medium', first: 'light', options: CLASSIC_OPTIONS, presets: [], recent: [], lastSetOut: null,
  pieceGuide: true, whyNot: true, checkAlert: true, holdLearned: false,
  levels: DEFAULT_LEVELS, motion: 'auto', quality: 'auto', invertTilt: false, stats: false,
});

export const store = {
  get(key: string): string | null { try { return localStorage.getItem(key); } catch { return null; } },
  set(key: string, value: string | null): void { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch { /* full or blocked */ } },
};

export function readSettings(text: string | null): Settings {
  const base = defaults();
  let raw: Partial<Settings> = {};
  try { raw = JSON.parse(text ?? '{}') ?? {}; } catch { /* start again */ }
  const one = <T,>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or);
  const out = { ...base };
  for (const k of ['pieceGuide', 'whyNot', 'checkAlert', 'holdLearned', 'invertTilt', 'stats'] as const) if (typeof raw[k] === 'boolean') out[k] = raw[k]!;
  if (typeof raw.world === 'string') out.world = raw.world;
  if (raw.worldOptions && typeof raw.worldOptions === 'object') out.worldOptions = raw.worldOptions;
  out.language = one(raw.language, languages, base.language);
  out.computer = one<Player | null>(raw.computer, ['dark', 'light', null], base.computer);
  out.level = one(raw.level, ['easy', 'medium', 'hard'] as const, base.level);
  out.first = one(raw.first, ['dark', 'light'] as const, base.first);
  out.motion = one(raw.motion, ['auto', 'reduced', 'full'] as const, 'auto');
  out.quality = one(raw.quality, ['auto', 'low', 'mid', 'high'] as const, 'auto');
  if (raw.options) out.options = normalise(raw.options).options;
  if (Array.isArray(raw.presets)) out.presets = raw.presets.filter((p) => p && typeof p.name === 'string').map((p) => ({ id: String(p.id), name: p.name, options: normalise(p.options).options }));
  if (Array.isArray(raw.recent)) out.recent = raw.recent.slice(0, 6).map((o) => normalise(o).options);
  if (raw.lastSetOut && typeof raw.lastSetOut === 'object') out.lastSetOut = raw.lastSetOut;
  if (raw.levels) for (const k of Object.keys(out.levels) as (keyof Levels)[]) {
    const v = raw.levels[k];
    if (typeof v === 'number' && v >= 0 && v <= 1) out.levels = { ...out.levels, [k]: v };
  }
  return out;
}

export const settings = signal<Settings>(readSettings(store.get(KEY)));
export const set = (patch: Partial<Settings>): void => { settings.value = { ...settings.value, ...patch }; };
effect(() => store.set(KEY, JSON.stringify(settings.value)));
