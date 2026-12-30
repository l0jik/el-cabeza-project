/** The opening screen, with three ways to tell of Cabeza Nova, to be watched and chosen between. */
import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-500.css';
import '@fontsource/jost/latin-600.css';
import { NoToneMapping, PCFShadowMap, WebGLRenderer } from 'three';
import { arrival, type Nova, type Opening } from './arrival';
import { Clatter } from './clatter';

const WAYS: { id: Nova; name: string; about: string }[] = [
  { id: 'names', name: 'A. Two names', about: 'Nothing is added to the scene. You are asked which game you want.' },
  { id: 'pieces', name: 'B. New pieces', about: 'Two Nova pieces, an Arco Chico and a Cruce, climb on last, and the second name appears.' },
  { id: 'holes', name: 'C. Black holes', about: 'Once everyone is in place, two black holes open in the board, and the second name appears.' },
];
/** Seconds until the first name. */
const NAMED = 4.4, FLAT = '(max-height: 520px) and (min-width: 560px)';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const screen = $('screen'), canvas = $<HTMLCanvasElement>('scene'), where = $('where'), again = $('again'), still = matchMedia('(prefers-reduced-motion: reduce)');
const sound = new Clatter(), draws = (): WebGLRenderer => {
  try { return new WebGLRenderer({ canvas, antialias: true }); } catch (e) {
    // No picture here, but the names and the ways in are there all the same.
    screen.classList.add('named', 'nova', 'ready');
    throw e;
  }
}, renderer = draws();
renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.toneMapping = NoToneMapping;
let now: { way: (typeof WAYS)[number]; scene: Opening; began: number } | null = null, run = 0, timers: number[] = [];
const after = (s: number, f: () => void) => timers.push(window.setTimeout(f, s * 1000));

/** Set when the window has changed; the next frame sees to it, so that no empty picture is ever shown. */
let resized = false, drawnAt: number | null = null;
function size(): void {
  resized = false;
  if (!now) return;
  const w = screen.clientWidth, h = screen.clientHeight, { camera } = now.scene;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  // The board keeps clear of the names above it and the buttons below; its floor runs on behind them.
  // Lying down, a phone has no room for that: there they stand at the left and the board has the rest.
  const flat = matchMedia(FLAT).matches, left = flat ? $('start').offsetWidth + 24 : 0, top = flat ? 0 : document.querySelector('h1')!.offsetHeight + 26, low = flat ? 0 : $('start').offsetHeight + 8, free = Math.max(120, h - top - low);
  camera.aspect = (w - left) / free;
  camera.setViewOffset(w - left, free, -left, -top, w, h);
  now.scene.fit(camera.aspect);
}

/** Whoever asks for less motion sees it finished, unless they press play. */
async function show(way: (typeof WAYS)[number], asked = false): Promise<void> {
  const mine = ++run;
  timers.forEach(clearTimeout); timers = [];
  sound.stop();
  now?.scene.dispose(); now = null; drawnAt = null; where.textContent = '';
  screen.className = 'fresh'; void screen.offsetWidth; screen.className = '';
  screen.dataset['id'] = way.id;
  $('about').textContent = way.about;
  for (const b of $('tabs').children) b.setAttribute('aria-selected', String((b as HTMLElement).dataset['id'] === way.id));
  const scene = arrival(renderer, way.id);
  now = { way, scene, began: Infinity };
  size();
  scene.at(0);
  await Promise.all([sound.prepare(scene.cues), renderer.compileAsync(scene.scene, scene.camera).catch(() => {}), document.fonts.ready]);
  if (mine !== run) return;
  // The first picture is slow to draw. The clock starts once it is really there, or the beginning would be missed.
  size();
  renderer.render(scene.scene, scene.camera);
  { const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
  await new Promise((next) => requestAnimationFrame(next));
  if (mine !== run) return;
  const quiet = still.matches && !asked, began = (now.began = performance.now()), ready = way.id === 'names' ? 6.2 : scene.nova + 0.7;
  if (!quiet) sound.play(0);
  for (const [s, name] of [[NAMED, 'named'], [scene.nova - 0.2, 'nova'], [ready, 'ready']] as const) after(quiet ? 0 : s, () => screen.classList.add(name));
  const frame = (t: number) => {
    if (mine !== run) return;
    if (resized) size();
    scene.at(quiet ? 60 : Math.max(0, t - began) / 1000);
    renderer.render(scene.scene, scene.camera);
    screen.classList.add('drawn');
    drawnAt = quiet ? 60 : null;
    if (!quiet) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

for (const way of WAYS) {
  const b = document.createElement('button');
  b.type = 'button'; b.role = 'tab'; b.dataset['id'] = way.id; b.textContent = way.name;
  b.onclick = () => { history.replaceState(null, '', `#${way.id}`); void sound.unlock().then(heard); void show(way); };
  $('tabs').append(b);
}
const heard = (): void => { if (sound.open) again.textContent = 'Play again'; };
again.onclick = () => { void sound.unlock().then(() => { heard(); if (now) void show(now.way, true); }); };
const say = (text: string) => { where.textContent = text; after(3.5, () => { if (where.textContent === text) where.textContent = ''; }); };
$('go-classic').onclick = () => say('In the game, this sets up the classic game.');
$('go-nova').onclick = () => say('In the game, this opens the choice of pieces, boards and rules.');
$('go-world').onclick = () => say('In the game, this opens the worlds.');
$('go-learn').onclick = () => say('In the game, this starts the lesson.');
new ResizeObserver(() => { resized = true; if (now && drawnAt !== null) { size(); now.scene.at(drawnAt); renderer.render(now.scene.scene, now.scene.camera); } }).observe(screen);
// Left while it plays, it starts over on coming back; the picture stands still meanwhile and the sound would not.
document.addEventListener('visibilitychange', () => {
  if (!now || drawnAt !== null) return;
  if (document.hidden) sound.stop(); else if (performance.now() - now.began < (now.scene.nova + 2) * 1000 || now.began === Infinity) void show(now.way);
});
canvas.addEventListener('webglcontextrestored', () => { if (now) void show(now.way); });
if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { openings: { now: () => now, renderer, sound } });
void sound.unlock().then(heard);
void show(WAYS.find((w) => `#${w.id}` === location.hash) ?? WAYS[1]!);
