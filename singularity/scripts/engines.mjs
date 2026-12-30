/**
 * Lets Node run these sources as they are: `node --import ./scripts/engines.mjs scripts/ai-match.ts`.
 * It compiles TypeScript the way Vite does, finds modules imported without their extension, and counts the positions the original
 * game's AI scores (globalThis.scoredByOriginal), which that keeps no tally of itself.
 */
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'rolldown/utils';

const SCORE = /export function evaluatePosition\([^{]*\{/;
globalThis.scoredByOriginal = 0;

registerHooks({
  resolve(name, context, next) {
    if (/^\.\.?\//.test(name) && !/\.\w+$/.test(name)) {
      const url = new URL(`${name}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(url))) return next(url.href, context);
    }
    return next(name, context);
  },
  load(url, context, next) {
    if (url.startsWith('file:') && url.endsWith('.ts')) {
      const file = fileURLToPath(url), { code, errors } = transformSync(file, readFileSync(file, 'utf8'), { target: 'es2022' });
      if (errors.length) throw errors[0];
      return { format: 'module', source: code, shortCircuit: true };
    }
    const loaded = next(url, context);
    if (!url.endsWith('/engine/ai.js')) return loaded;
    const source = String(loaded.source);
    if (!SCORE.test(source)) throw new Error('the original evaluatePosition has moved');
    return { ...loaded, source: source.replace(SCORE, '$& globalThis.scoredByOriginal++;') };
  },
});
