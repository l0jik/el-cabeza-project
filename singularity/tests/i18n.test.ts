/** Every sentence the game says has a Spanish and a Vietnamese one, and the tables hold nothing else. */
import { WOODS } from '../src/scene/woods';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CREDITS } from '../src/audio/credits';
import { PIECE_NAMES } from '../src/core/pieces';
import { OPTION_TEXT } from '../src/game/options';
import type { Table } from '../src/i18n';
import es from '../src/i18n/es';
import vi from '../src/i18n/vi';
import { AVAILABLE, loadWorld } from '../src/worlds';

const SRC = join(import.meta.dirname, '../src');
const files = (dir: string): string[] => readdirSync(join(SRC, dir), { withFileTypes: true, recursive: true })
  .filter((f) => f.isFile() && /\.tsx?$/.test(f.name)).map((f) => join(f.parentPath, f.name)).sort();

// The interface needs a browser to be imported, so its sentences are read from its source.
const STRING = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/.source;
const unquote = (s: string): string => s.slice(1, -1).replace(/\\u([\da-f]{4})/gi, (_, x: string) => String.fromCharCode(parseInt(x, 16))).replace(/\\(.)/g, '$1');
const strings = (code: string): string[] => (code.match(new RegExp(STRING, 'g')) ?? []).map(unquote);

/** The arguments of the call whose bracket opens at `open`, as source. */
function args(code: string, open: number): string[] {
  const out: string[] = [], token = new RegExp(`${STRING}|[\\s\\S]`, 'y');
  let depth = 0, now = '';
  for (token.lastIndex = open; ;) {
    const s = token.exec(code)?.[0];
    if (s === undefined) throw new Error(`Unclosed call: ${code.slice(open, open + 60)}`);
    if ('([{'.includes(s) && depth++ === 0) continue;
    if (')]}'.includes(s) && --depth === 0) return [...out, now];
    if (s === ',' && depth === 1) { out.push(now); now = ''; } else now += s;
  }
}

/** What t() and count() are called with. Whatever is not a plain sentence there comes from a table below. */
function spoken(code: string): string[] {
  const out: string[] = [];
  for (const m of code.matchAll(/(?<![\w.$])(t|count)\(/g)) {
    const a = args(code, m.index + m[0].length - 1);
    for (const x of m[1] === 't' ? a.slice(0, 1) : a.slice(1, 3)) {
      const s = x.trim();
      if (new RegExp(`^(?:${STRING})$`).test(s)) out.push(unquote(s));
    }
  }
  return out;
}

/** The sentences in an exported table: all of its strings, or those of the fields named. */
function tabled(file: string, name: string, fields?: readonly string[]): string[] {
  const code = readFileSync(join(SRC, 'ui', file), 'utf8'), start = code.search(new RegExp(`export const ${name}\\b`));
  const body = start < 0 ? '' : code.slice(code.indexOf('= ', start));
  const whole = body && args(body, body.search(/[[{]/)).join(',');
  const found = fields ? [...whole.matchAll(new RegExp(`\\b(?:${fields.join('|')}): (${STRING})`, 'g'))].map((m) => unquote(m[1]!))
    : strings(whole.replace(new RegExp(`(?:${STRING}): `, 'g'), ''));
  if (!found.length) throw new Error(`No sentences in ${name} (${file})`);
  return found;
}

async function worldStrings(): Promise<string[]> {
  const out: string[] = [];
  for (const { id, name } of AVAILABLE) {
    const w = await loadWorld(id).catch((e: Error) => { if (e.message.startsWith('No world')) return null; throw e; });
    if (w) out.push(name, w.name, w.about, w.sides.dark, w.sides.light);
  }
  // Their options, and the things in them that can be touched, are only there once a world is built.
  for (const f of [...new Set(AVAILABLE.map((w) => w.from))].flatMap((w) => files(`worlds/${w}`))) {
    const code = readFileSync(f, 'utf8');
    if (/\b(?:WorldOption|RoomObject|choices)\b/.test(code)) out.push(...[...code.matchAll(new RegExp(`\\blabel: (${STRING})`, 'g'))].map((m) => unquote(m[1]!)));
  }
  return out;
}

const keys = new Set([
  ...['ui', 'app', 'interaction', 'scene', 'opening'].flatMap(files).concat(join(SRC, 'main.tsx')).flatMap((f) => spoken(readFileSync(f, 'utf8'))),
  ...Object.values(PIECE_NAMES).map((p) => p.name),
  ...Object.values(OPTION_TEXT).flatMap((o) => [o, ...Object.values(o.values ?? {})]).flatMap((x) => [x.label, x.text ?? '']),
  ...tabled('words.ts', 'COMPASS'), ...tabled('custom.tsx', 'WARN'), ...tabled('custom.tsx', 'PROBLEM'),
  ...tabled('sheets.tsx', 'TROUBLE'), ...tabled('sheets.tsx', 'SHELVES'), ...tabled('sheets.tsx', 'FADERS', ['label']),
  ...tabled('play.tsx', 'FAIL'), ...tabled('setup.tsx', 'LEVEL_TEXT'),
  ...tabled('rules.tsx', 'BASICS', ['title', 'text', 'price']), ...tabled('rules.tsx', 'MOVES', ['title', 'text']),
  ...await worldStrings(),
  ...WOODS.flatMap((w) => [w.name, w.from]),
  'Dark', 'Light', // sideName(), before a world is there
  'Record player', '8-track', // where a track is played
  ...CREDITS.flatMap((c) => [c.what, ...[c.by, c.licence].filter((x) => !/\.com|\.org|^CC/.test(x) && !c.title), ...(c.title ? [c.licence, c.by].filter((x) => /recorded|confirm|domain|permission|^Made/.test(x)) : [])]),
].filter((k) => /\p{L}/u.test(k)));

const holes = (s: string): string => [...new Set(s.match(/\{\w+\}/g))].sort().join(' ');

describe.each<[string, Table]>([['es', es], ['vi', vi]])('%s', (_, table) => {
  it('has every sentence', () => expect([...keys].filter((k) => !table[k]?.trim())).toEqual([]));
  it('has no sentence the game no longer says', () => expect(Object.keys(table).filter((k) => !keys.has(k))).toEqual([]));
  it('keeps the holes', () => expect(Object.entries(table).filter(([k, v]) => holes(k) !== holes(v)).map(([k]) => k)).toEqual([]));
});
