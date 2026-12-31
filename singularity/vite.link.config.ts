/** A build in few files, for hosts that take a limited number of them: fonts go inside their style sheets, alphabets the game has no words in are left out, and there is no service worker. */
import { defineConfig, type Plugin } from 'vite';

const ABOUT = 'El Cabeza, a playable abstract strategy board game in three dimensions. Two players, or one against the computer, roll blocks on a board and win by bringing their Cabeza to the far row or crushing the other one. Twenty visual worlds, custom rules and boards, undo, replays, sound; in English, Spanish and Vietnamese.';
const fonts: Plugin = {
  name: 'only-our-alphabets', enforce: 'pre',
  transform(code, id) {
    if (!/@fontsource.*\.css/.test(id)) return null;
    return code.replace(/@font-face\s*\{[^}]*\}/g, (f) => (/-(cyrillic|greek|hebrew|devanagari|math|symbols|japanese)(-ext)?-|-\d+-\d+-/.test(f) ? '' : f.replace(/,\s*url\([^)]*\.woff\)\s*format\([^)]*\)/, '')));
  },
};
const plain: Plugin = { name: 'plain-page', transformIndexHtml: (html) => html.replace(/\s*<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '').replace('</title>', `</title>\n    <meta name="claude:search" content="${ABOUT}" />`) };

/** Files of different worlds that share a name. Left to itself the build gives either one the plain name, and a browser would keep the wrong one. */
const SECOND: Record<string, string> = {
  'cromo/assets/hits.mp3': 'hits2.mp3',
  'noir/assets/rain.mp3': 'rain2.mp3',
};

export default defineConfig({
  base: './', plugins: [fonts, plain], publicDir: false,
  define: { 'import.meta.env.PROD': 'false' },
  build: { target: 'es2022', outDir: 'dist-link', modulePreload: false, chunkSizeWarningLimit: 4000, assetsInlineLimit: (file: string) => /\.woff2$/.test(file), rollupOptions: { output: { entryFileNames: 'a/[name].js', chunkFileNames: 'a/[name].js', assetFileNames: (f) => { const pin = Object.keys(SECOND).find((k) => f.originalFileNames.some((n) => n.endsWith(k))); return pin ? `a/${SECOND[pin]}` : 'a/[name][extname]'; } } } },
  // Two workers share a name, and one would overwrite the other without the hash.
  worker: { format: 'es', rollupOptions: { output: { entryFileNames: 'a/[name]-[hash].js' } } },
});
