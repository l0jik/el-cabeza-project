/** Makes the world chooser's pictures: node scripts/thumbs.mjs [ids,...]   (dev server on 5199; needs Python with Pillow) */
import { execSync, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(`${execSync('npm root -g').toString().trim()}/playwright`);
const out = new URL('../src/ui/thumbs/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
await page.goto('http://localhost:5199/?debug&still&world=futuris');
await page.waitForFunction(() => window.singularity?.session.world.value && !window.singularity.session.loading.value, null, { timeout: 60_000 });
const all = await page.evaluate(async () => (await import('/src/worlds/index.ts')).AVAILABLE.map((w) => w.id));
for (const id of process.argv[2]?.split(',') ?? all) {
  await page.evaluate(async (id) => {
    const { session, stage } = window.singularity, { loadWorld } = await import('/src/worlds/index.ts');
    await session.enter(await loadWorld(id));
    const g = stage.rig.viewPose('player', 'light');
    Object.assign(stage.rig.goal, g, { y: 0, theta: g.theta + 0.42, phi: Math.min(1.02, g.phi + 0.14), radius: g.radius * 0.72 }); stage.rig.settle(); stage.shade(); stage.wake(1);
  }, id);
  await page.waitForTimeout(3000);
  const png = `${tmpdir()}/thumb-${id}.png`;
  await page.screenshot({ path: png });
  execFileSync('python3', ['-c', `from PIL import Image; Image.open("${png}").convert("RGB").resize((400,250), Image.LANCZOS).save("${out}${id}.webp", quality=78, method=6)`]);
}
await browser.close();
