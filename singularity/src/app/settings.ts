/** Everything the player chose and would like to find again. One versioned value; storage may be blocked. */
import { OWN_WOODS, woodById, type Woods } from '../scene/woods';
import { computed, effect, signal } from '@preact/signals';
import type { Level } from '../ai/levels';
import type { Player } from '../core/types';
import { CLASSIC_OPTIONS, normalise, type GameOptions } from '../game/options';
import type { SavedSetOut } from '../game/setout';
import { oldSettings } from './heirlooms';
import { DEFAULT_LEVELS, type Levels } from '../audio/sounds';

export type Language = 'en' | 'es' | 'vi';
export interface Preset { id: string; name: string; options: GameOptions }

export interface Settings {
  world: string;
  worldOptions: Record<string, string>;
  /** What each side's pieces are cut from in the wooden worlds; null for each world's own. */
  woods: Woods;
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
  /** Which landing places are drawn once a piece is chosen. */
  marks: 'all' | 'next' | 'none';
  checkAlert: boolean;
  /** The player has ended a turn by holding a piece, so the ring can close sooner. */
  holdLearned: boolean;
  /** Has answered once whether actions left over are meant to be. */
  endAsked: boolean;
  /** Has played a game to its end, or been through the first lesson. */
  taught: boolean;
  levels: Levels;
  motion: 'auto' | 'reduced' | 'full';
  quality: 'auto' | 'low' | 'mid' | 'high';
  invertTilt: boolean;
  stats: boolean;
}

const KEY = 'singularity:settings';
const languages: readonly Language[] = ['en', 'es', 'vi'];

const defaults = (): Settings => ({
  world: 'den', worldOptions: {}, woods: OWN_WOODS,
  // The browser's own order counts: most people have English somewhere further down their list.
  language: (typeof navigator !== 'undefined' ? navigator.languages ?? [] : []).map((n) => languages.find((l) => n.toLowerCase().split('-')[0] === l)).find(Boolean) ?? 'en',
  computer: 'dark', level: 'medium', first: 'light', options: CLASSIC_OPTIONS, presets: [], recent: [], lastSetOut: null,
  pieceGuide: true, whyNot: true, marks: 'next', checkAlert: true, holdLearned: false, endAsked: false, taught: false,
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
  for (const k of ['pieceGuide', 'whyNot', 'checkAlert', 'holdLearned', 'endAsked', 'taught', 'invertTilt', 'stats'] as const) if (typeof raw[k] === 'boolean') out[k] = raw[k]!;
  if (typeof raw.world === 'string') out.world = raw.world;
  if (raw.worldOptions && typeof raw.worldOptions === 'object') out.worldOptions = Object.fromEntries(Object.entries(raw.worldOptions).filter(([, v]) => typeof v === 'string'));
  if (raw.woods && typeof raw.woods === 'object') { const dark = woodById(raw.woods.dark)?.id ?? null, light = woodById(raw.woods.light)?.id ?? null; out.woods = { dark, light: light === dark ? null : light }; }
  out.language = one(raw.language, languages, base.language);
  out.computer = one<Player | null>(raw.computer, ['dark', 'light', null], base.computer);
  out.level = one(raw.level, ['easy', 'medium', 'hard'] as const, base.level);
  out.first = one(raw.first, ['dark', 'light'] as const, base.first);
  out.marks = one(raw.marks, ['all', 'next', 'none'] as const, 'next');
  out.motion = one(raw.motion, ['auto', 'reduced', 'full'] as const, 'auto');
  out.quality = one(raw.quality, ['auto', 'low', 'mid', 'high'] as const, 'auto');
  if (raw.options) out.options = normalise(raw.options).options;
  if (Array.isArray(raw.presets)) out.presets = raw.presets.filter((p) => p && typeof p.name === 'string').slice(0, 200).map((p) => ({ id: String(p.id), name: p.name.slice(0, 60), options: normalise(p.options).options }));
  if (Array.isArray(raw.recent)) out.recent = raw.recent.slice(0, 6).map((o) => normalise(o).options);
  if (raw.lastSetOut && typeof raw.lastSetOut === 'object') out.lastSetOut = raw.lastSetOut;
  if (raw.levels) for (const k of Object.keys(out.levels) as (keyof Levels)[]) {
    const v = raw.levels[k];
    if (typeof v === 'number' && v >= 0 && v <= 1) out.levels = { ...out.levels, [k]: v };
  }
  return out;
}

/** Silenced for this visit, whatever the levels are. */
export const hushed = signal(false);
/** The plain game is being played: the board, the pieces and nothing else. */
export const plain = signal(false);
/** What the plain game goes by, whatever the player's own settings are. They are kept, and hold again afterwards. */
const PLAIN: Partial<Settings> = {
  computer: 'dark', first: 'light', options: CLASSIC_OPTIONS, marks: 'none', pieceGuide: false, whyNot: false, checkAlert: false, endAsked: true, stats: false,
};
const own = signal<Settings>(readSettings(store.get(KEY) ?? oldSettings(store.get))), inForce = computed<Settings>(() => (plain.value ? { ...own.value, ...PLAIN } : own.value));
/** Read, it is what holds now; written, it is the player's own. */
export const settings = { get value(): Settings { return inForce.value; }, set value(s: Settings) { own.value = s; } };
export const set = (patch: Partial<Settings>): void => { own.value = { ...own.value, ...patch }; };
effect(() => store.set(KEY, JSON.stringify(own.value)));
