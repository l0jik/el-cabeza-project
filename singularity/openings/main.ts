/** Ten first screens, each live: the emblem on a surface, and the game's own opening on the same surface once it is pressed. */
import '@fontsource/jost/latin-400.css';
import '@fontsource/jost/latin-500.css';
import '@fontsource/jost/latin-600.css';
import '@fontsource/cinzel/latin-600.css';
import { NoToneMapping, OrthographicCamera, PCFShadowMap, WebGLRenderer } from 'three';
import { novaMix } from '../src/opening/mix';
import { opening, RESTS, type Opening } from '../src/opening/scene';
import { IDEAS, type Idea } from './surfaces';

const emblems = import.meta.glob<string>('./emblems/*.webp', { eager: true, query: '?url', import: 'default' });
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const screen = $('screen'), canvas = $<HTMLCanvasElement>('scene'), still = $<HTMLCanvasElement>('still'), nova = $<HTMLButtonElement>('nova'), back = $<HTMLButtonElement>('back'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap; renderer.toneMapping = NoToneMapping;
const above = new OrthographicCamera(-1, 1, 1, -1, 1, 100);
above.position.set(0, 40, 0); above.up.set(0, 0, -1); above.lookAt(0, 0, 0);

let idea: Idea = IDEAS[0]!, scene: Opening | null = null, began: number | null = null, burst: number | null = null, asked = 0;
const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;

/** The first screen shows the bare surface, seen from above in the same light. */
function landing(): void {
  if (!scene) return;
  const w = screen.clientWidth, h = screen.clientHeight, k = idea.tall / 2, { uPool, uTrim } = idea.uniforms, pool = uPool.value.clone();
  above.left = (-k * w) / Math.min(w, h) * 0.75; above.right = -above.left; above.top = (k * h) / Math.min(w, h) * 0.75; above.bottom = -above.top;
  // The middle of the pattern lies behind the middle of the emblem.
  { const e = $('emblem').getBoundingClientRect(), o = screen.getBoundingClientRect(), one = (above.right * 2) / w, x = (e.left + e.width / 2 - o.left - w / 2) * one, y = (e.top + e.height * 0.54 - o.top - h / 2) * one; above.left -= x; above.right -= x; above.top += y; above.bottom += y; }
  above.updateProjectionMatrix();
  uPool.value.set(k * 0.35, Math.hypot(Math.max(-above.left, above.right), Math.max(above.top, -above.bottom)) * 1.15 * (idea.reach ?? 1)); uTrim.value = 0;
  const { children } = scene.scene, hidden = children.filter((o, i) => i > 2 && o.visible), { fog } = scene.scene;
  for (const o of hidden) o.visible = false; scene.scene.fog = null;
  renderer.shadowMap.needsUpdate = true; renderer.render(scene.scene, above);
  for (const o of hidden) o.visible = true; scene.scene.fog = fog; uPool.value.copy(pool); uTrim.value = 1;
}
function draw(now: number): void {
  asked = 0;
  if (!scene || began === null) return;
  const t = calm ? 60 : (now - began) / 1000, n = burst === null ? null : calm ? 60 : (now - burst) / 1000;
  scene.at(t, n); renderer.render(scene.scene, scene.camera);
  if (t > 4.2) screen.classList.add('named');
  if (t > 6.6) nova.disabled = burst !== null && n! < scene.novaEnds;
  if (t < RESTS || (n !== null && n < scene.novaEnds + 0.3)) ask();
}
const ask = (): void => { asked ||= requestAnimationFrame(draw); };
function size(): void {
  if (!scene) return;
  const w = screen.clientWidth, h = screen.clientHeight, top = $('top').offsetHeight + $('top').offsetTop * 0.6;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
  const { camera } = scene; camera.aspect = w / (h - top); camera.setViewOffset(w, h - top, 0, -top, w, h); scene.fit(camera.aspect);
  if (began === null) landing(); else ask();
}
function rest(): void { began = burst = null; cancelAnimationFrame(asked); asked = 0; still.className = ''; screen.classList.remove('playing', 'named'); nova.disabled = back.disabled = true; }
function show(next: Idea): void {
  rest(); idea = next; scene?.dispose(); renderer.renderLists.dispose();
  const s = screen.style;
  for (const [k, v] of [['back', hex(idea.surface.back)], ['ink', idea.ink], ['soft', idea.soft], ['line', idea.line], ['dim', String(idea.dim)]] as const) s.setProperty(`--${k}`, v);
  $<HTMLImageElement>('emblem').src = emblems[`./emblems/${idea.emblem}.webp`]!;
  const i = IDEAS.indexOf(idea), b = document.createElement('b'); b.textContent = `${i + 1}. ${idea.name}. `;
  $('about').replaceChildren(b, idea.about);
  [...$('picks').children].forEach((o, n) => { o.setAttribute('aria-checked', String(n === i)); (o as HTMLElement).tabIndex = n === i ? 0 : -1; });
  scene = opening(renderer, matchMedia('(pointer: coarse)').matches ? 'mid' : 'high', novaMix(Math.random), idea.surface);
  size();
  void renderer.compileAsync(scene.scene, scene.camera).catch(() => {});
}
function start(): void {
  if (!scene || began !== null) return;
  // The bare surface fades while the first pieces are already on their way.
  still.width = canvas.width; still.height = canvas.height; still.getContext('2d')!.drawImage(canvas, 0, 0); still.className = 'held';
  scene.at(0); renderer.render(scene.scene, scene.camera); void still.offsetWidth;
  still.className = 'held go'; screen.classList.add('playing'); back.disabled = false;
  began = performance.now(); ask();
}
IDEAS.forEach((x, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.role = 'radio'; b.textContent = String(i + 1); b.setAttribute('aria-label', `${i + 1}. ${x.name}`);
  const swatch = { leather: '#5a3a20', lacquer: '#0c0a0a', burl: '#4b2916', portoro: '#1a1512', ivory: '#ddd0b6', midnight: '#1f2d58', oxblood: '#651d1b', sunburst: '#6b3f20', fans: '#2a2015', dark: '#050403' }[x.id]!;
  b.style.setProperty('--c', swatch); b.style.setProperty('--t', x.id === 'ivory' ? '#241b14' : '#f3e6cd'); b.onclick = () => show(x); $('picks').append(b);
});
$('picks').onkeydown = (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const n = (IDEAS.indexOf(idea) + d + IDEAS.length) % IDEAS.length; show(IDEAS[n]!); ($('picks').children[n] as HTMLElement).focus(); };
$('start').onclick = start; back.onclick = () => { rest(); size(); };
nova.onclick = () => { burst = performance.now(); nova.disabled = true; ask(); };
void document.fonts.load('600 40px Cinzel').finally(() => { show(IDEAS[Number(location.hash.slice(1)) - 1] ?? IDEAS[0]!); new ResizeObserver(size).observe(screen); });
Object.assign(window, { ideas: { at: (t: number, n: number | null = null) => { start(); cancelAnimationFrame(asked); asked = 1; still.className = ''; scene!.at(t, n); renderer.render(scene!.scene, scene!.camera); if (t > 4.2) screen.classList.add('named'); } } });
