/** Ideas for the opening screen, to be watched and chosen between. The blocks and the way they roll are the game's own. */
import '@fontsource/jost/500.css';
import '@fontsource/jost/600.css';
import '@fontsource/jost/400.css';
import { NoToneMapping, PCFSoftShadowMap, WebGLRenderer } from 'three';
import land from '../../assets/title/title-land-720.mp4';
import tall from '../../assets/title/title-720.mp4';
import { board, roll, word, type Opening } from './scenes';

interface Idea { id: string; name: string; about: string; kind: 'scene' | 'film' | 'views'; ground: string; ink: string; on: string; /** Seconds until the name, and until the buttons. */ named: number; ready: number; make?: () => Opening }
const IDEAS: Idea[] = [
  { id: 'board', name: '1. Setting up', about: 'The pieces roll in and take their places on a plain board that belongs to no world.', kind: 'scene', ground: '#3c5a55', ink: '#fbf8f1', on: '#24403b', named: 3.2, ready: 5.6, make: board },
  { id: 'roll', name: '2. One block', about: 'A single tall block rolls on and on across an empty floor. The quietest one.', kind: 'scene', ground: '#e4dfd4', ink: '#1d1b19', on: '#f3efe6', named: .5, ready: 2, make: roll },
  { id: 'word', name: '3. The name', about: 'Rows of cubes roll in from both sides and stop as the name of the game.', kind: 'scene', ground: '#a63a2b', ink: '#fdf3e4', on: '#8a2c20', named: 4.2, ready: 4.8, make: word },
  { id: 'views', name: '4. The worlds', about: 'The same opening position, seen in one world after another.', kind: 'views', ground: '#111', ink: '#ffffff', on: '#161616', named: .4, ready: 1.6 },
  { id: 'film', name: '5. The original', about: "The first game's own title film: the board turns into the emblem, then the name.", kind: 'film', ground: '#2b2018', ink: '#ebcb93', on: '#241a10', named: 0, ready: 6.9 },
];
const WORLDS = [['den', 'The Den'], ['swiss', 'Swiss Design'], ['luna', 'Luna'], ['cromo', 'Cromo'], ['destijl', 'De Stijl'], ['monolith', 'Monolith'], ['futuris', 'Futuris'], ['ciudad', 'Ciudad']] as const;
const pictures = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const screen = $('screen'), canvas = $<HTMLCanvasElement>('scene'), film = $<HTMLVideoElement>('film'), views = $('views'), where = $('where'), still = matchMedia('(prefers-reduced-motion: reduce)');
let renderer: WebGLRenderer | null = null, now: { idea: Idea; scene: Opening | null } | null = null, began = 0, run = 0, timers: number[] = [];
const after = (s: number, f: () => void) => timers.push(window.setTimeout(f, s * 1000));

function size(): void {
  if (!renderer || !now?.scene) return;
  const w = screen.clientWidth, h = screen.clientHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  // The picture keeps clear of the name above it and the buttons below; its floor runs on behind them.
  const top = now.idea.id === 'board' ? $('title').querySelector('h1')!.offsetHeight + 40 : 0, low = $('title').querySelector('nav')!.offsetHeight + 36, { camera } = now.scene;
  camera.aspect = w / (h - top - low);
  camera.setViewOffset(w, h - top - low, 0, -top, w, h);
  now.scene.fit(camera.aspect);
}

function show(idea: Idea): void {
  const mine = ++run;
  timers.forEach(clearTimeout); timers = [];
  now?.scene?.dispose(); film.pause(); views.replaceChildren(); where.textContent = '';
  screen.className = 'fresh'; void screen.offsetWidth; screen.className = '';
  screen.dataset['kind'] = idea.kind; screen.dataset['id'] = idea.id;
  for (const [k, v] of [['ground', idea.ground], ['ink', idea.ink], ['on', idea.on]] as const) screen.style.setProperty(`--${k}`, v);
  $('about').textContent = idea.about;
  for (const b of $('tabs').children) b.setAttribute('aria-selected', String((b as HTMLElement).dataset['id'] === idea.id));
  now = { idea, scene: null };
  const soon = still.matches ? 0 : 1;
  after(idea.named * soon, () => screen.classList.add('named'));
  after(idea.ready * soon, () => screen.classList.add('ready'));
  if (idea.make) {
    if (!renderer) { renderer = new WebGLRenderer({ canvas, antialias: true }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFSoftShadowMap; renderer.toneMapping = NoToneMapping; }
    now.scene = idea.make(); began = performance.now(); size();
    const frame = (t: number) => {
      if (mine !== run || !now?.scene) return;
      now.scene.at(still.matches ? 60 : Math.max(0, t - began) / 1000);
      renderer!.render(now.scene.scene, now.scene.camera);
      if (!still.matches) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  } else if (idea.kind === 'film') {
    const shape = screen.clientWidth / screen.clientHeight;
    screen.dataset['shape'] = shape < 0.8 ? 'tall' : shape < 1.5 ? 'mid' : 'wide';
    film.src = shape >= 0.8 ? land : tall;
    film.ontimeupdate = () => { if (film.currentTime >= 11.8) film.currentTime = 8.5; };
    film.onloadedmetadata = () => { if (still.matches) film.currentTime = 9; };
    if (!still.matches) void film.play().catch(() => {});
  } else {
    const side = screen.clientWidth > screen.clientHeight ? 'l' : 'p';
    let i = 0;
    const next = () => {
      const [id, name] = WORLDS[i++ % WORLDS.length]!, box = document.createElement('div'), img = new Image();
      img.alt = ''; img.src = pictures[`./pictures/${side}-${id}.webp`]!; box.append(img); views.append(box);
      void img.decode().catch(() => {}).then(() => {
        if (mine !== run) return;
        void box.offsetWidth; box.classList.add('on'); where.textContent = name;
        after(2, () => { while (views.children.length > 1) views.firstChild!.remove(); });
        if (!still.matches) after(4.6, next);
      });
    };
    next();
  }
}

for (const idea of IDEAS) {
  const b = document.createElement('button');
  b.type = 'button'; b.role = 'tab'; b.dataset['id'] = idea.id; b.setAttribute('aria-label', idea.name); { const [n, ...rest] = idea.name.split('. '), span = document.createElement('span'); span.textContent = rest.join('. '); b.append(n!, span); } b.onclick = () => { history.replaceState(null, '', `#${idea.id}`); show(idea); };
  $('tabs').append(b);
}
const say = (text: string) => { where.textContent = text; after(3.5, () => { if (where.textContent === text) where.textContent = ''; }); };
$('go-play').onclick = () => say('In the game, this opens the new game page.');
$('go-world').onclick = () => say('In the game, this opens the worlds.');
$('go-learn').onclick = () => say('In the game, this starts the lesson.');
$('again').onclick = () => { if (now) show(now.idea); };
new ResizeObserver(size).observe(screen);
show(IDEAS.find((i) => `#${i.id}` === location.hash) ?? IDEAS[0]!);
