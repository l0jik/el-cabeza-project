/** Records the music of the opening: node openings/write-swell.mjs   (needs ffmpeg). The seconds are each scene's `top` in arrival.ts. */
import { execFileSync, execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)(`${execSync('npm root -g').toString().trim()}/playwright`);
const root = import.meta.dirname, server = await createServer({ root, configFile: false, logLevel: 'error', server: { port: 5207 } });
await server.listen();
const browser = await chromium.launch({ args: ['--disable-gpu'] }), page = await browser.newPage();
await page.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
await page.goto('http://localhost:5207/blank');
for (const [name, top] of [['names', 6.4], ['pieces', 7.68], ['holes', 6.55]]) {
  const text = await page.evaluate(async (top) => {
    const b = await (await import('/swell.ts')).swell(top), l = b.getChannelData(0), r = b.getChannelData(1), both = new Float32Array(l.length * 2);
    for (let i = 0; i < l.length; i++) { both[2 * i] = l[i]; both[2 * i + 1] = r[i]; }
    const u = new Uint8Array(both.buffer);
    let s = '';
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(s);
  }, top);
  const raw = `${tmpdir()}/swell-${name}.f32`;
  writeFileSync(raw, Buffer.from(text, 'base64'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', '44100', '-ac', '2', '-i', raw, '-b:a', '112k', '-map_metadata', '-1', `${root}/music/${name}.mp3`]);
}
await browser.close();
await server.close();
