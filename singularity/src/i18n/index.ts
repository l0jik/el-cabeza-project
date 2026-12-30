/**
 * Three languages. The English sentence is the key, always whole, with named holes, so
 * a missing translation shows English and never a code. Tables are loaded when asked for.
 */
import { signal } from '@preact/signals';
import type { Language } from '../app/settings';

export type Table = Readonly<Record<string, string>>;
const tables = import.meta.glob<{ default: Table }>(['./es.ts', './vi.ts']);
const table = signal<Table>({});
export const language = signal<Language>('en');

export async function speak(l: Language): Promise<void> {
  const next = l === 'en' ? {} : ((await tables[`./${l}.ts`]?.())?.default ?? {});
  table.value = next;
  language.value = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

export function t(english: string, holes?: Readonly<Record<string, string | number>>): string {
  const s = table.value[english] ?? english;
  return holes ? s.replace(/\{(\w+)\}/g, (all, k: string) => (k in holes ? String(holes[k]) : all)) : s;
}

/** One of two whole sentences, by number; `{n}` is filled in. */
export const count = (n: number, one: string, many: string, holes?: Readonly<Record<string, string | number>>): string =>
  t(new Intl.PluralRules(language.value).select(n) === 'one' ? one : many, { n, ...holes });

export const list = (items: readonly string[], type: 'conjunction' | 'disjunction' = 'conjunction'): string =>
  new Intl.ListFormat(language.value, { type }).format(items);

export const LANGUAGES: readonly { id: Language; name: string }[] = [
  { id: 'en', name: 'English' }, { id: 'es', name: 'Español · Argentina' }, { id: 'vi', name: 'Tiếng Việt' },
];
