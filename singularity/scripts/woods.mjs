/** Makes the pictures of the woods for the chooser: node scripts/woods.mjs [out dir] [--big] [ids]   (dev server on 5199; needs Python with Pillow) */
import { execSync, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(`${execSync('npm root -g').toString().trim()}/playwright`);
const args = process.argv.slice(2), big = args.includes('--big'), [dir, ids] = args.filter((a) => a !== '--big');
const out = dir ? `${dir}/` : new URL('../src/ui/woods/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const size = big ? { width: 900, height: 700 } : { width: 960, height: 640 };
const page = await browser.newPage({ viewport: size });
page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 1500)); });
page.on('pageerror', (e) => console.log(String(e)));
await page.goto('http://localhost:5199/scripts/woods.html');
await page.waitForFunction(() => window.wood, null, { timeout: 30_000 });
for (const id of ids?.split(',') ?? await page.evaluate(() => window.wood.ids)) {
  await page.evaluate(([id, w, h]) => window.wood.show(id, w, h), [id, size.width, size.height]);
  const png = `${tmpdir()}/wood-${id}.png`;
  await page.screenshot({ path: png });
  execFileSync('python3', ['-c', big ? `from PIL import Image; Image.open("${png}").convert("RGB").save("${out}${id}.png")` : `from PIL import Image; Image.open("${png}").convert("RGB").resize((400,267), Image.LANCZOS).save("${out}${id}.webp", quality=84, method=6)`]);
}
await browser.close();
