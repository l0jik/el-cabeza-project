/** Every world there is, in the order the chooser shows them. Each is loaded only when it is visited. */
import type { World } from '../scene/world';

export type Shelf = 'places' | 'objects' | 'print';
export interface Entry { id: string; name: string; shelf: Shelf; from: string }

const entry = (id: string, name: string, shelf: Shelf, from = id): Entry => ({ id, name, shelf, from });

export const WORLDS: readonly Entry[] = [
  entry('den', 'The Den', 'places'),
  entry('ciudad', 'Ciudad', 'places'),
  entry('noir', 'Noir', 'places'),
  entry('lluvia', 'Lluvia', 'places'),
  entry('luna', 'Luna', 'places'),
  entry('tienda', 'Big Glutts', 'places'),
  entry('monolith', 'Monolith', 'places'),
  entry('futuris', 'Futuris', 'objects'),
  entry('cromo', 'Cromo', 'objects'),
  entry('orinoco', 'Orinoco', 'objects', 'parrish'),
  entry('watermark', 'Watermark', 'objects', 'parrish'),
  entry('plano', 'Plano', 'print', 'ciudad'),
  entry('swiss', 'Swiss Design', 'print', 'swiss'),
  entry('corporate', 'Corporate Swiss', 'print', 'swiss'),
  entry('mono', 'Minimal Mono', 'print', 'swiss'),
  entry('typography', 'New Typography', 'print', 'swiss'),
  entry('destijl', 'De Stijl', 'print', 'bold'),
  entry('brutalist', 'Brutalist', 'print', 'bold'),
  entry('neobrutalist', 'Neo-Brutalist', 'print', 'bold'),
  entry('fusion', 'Ultimate Fusion', 'print', 'bold'),
];

const modules = import.meta.glob<{ worlds: Record<string, World> }>('./*/index.ts');

export const AVAILABLE = WORLDS.filter((w) => `./${w.from}/index.ts` in modules);
export const worldById = (id: string): Entry => AVAILABLE.find((w) => w.id === id) ?? AVAILABLE[0]!;

export async function loadWorld(id: string): Promise<World> {
  const e = worldById(id), w = (await modules[`./${e.from}/index.ts`]!()).worlds[e.id];
  if (!w) throw new Error(`No world "${e.id}" in ${e.from}`);
  return w;
}
