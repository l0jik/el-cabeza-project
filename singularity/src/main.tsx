import { effect } from '@preact/signals';
import { render } from 'preact';
import { engine } from './audio/engine';
import { Session } from './app/session';
import { keepAwake } from './app/awake';
import { androidShell } from './app/shell';
import { hushed, settings } from './app/settings';
import { LANGUAGES, speak, t } from './i18n';
import { Gestures } from './interaction/gestures';
import { guessTier, Stage } from './scene/stage';
import type { World } from './scene/world';
import type { Way } from './opening/Opening';
import { App } from './ui/App';
import { openRules, provide, sheet } from './ui/app-context';
import { watchKeyboard } from './ui/keyboard';
import { resumeLesson } from './ui/lesson';
import { leadOut } from './ui/plain';
import { followNote, fps } from './ui/play';
import { wear } from './ui/skin';
import { coloursOf } from './app/woods';
import { loadWorld, worldById } from './worlds';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const asked = new URLSearchParams(location.search), given = asked.get('quality'), tier = (['low', 'mid', 'high'] as const).find((q) => q === given);
const wanted = tier ?? settings.value.quality;
const speaks = LANGUAGES.find((l) => l.id === asked.get('lang'))?.id ?? settings.value.language;
let stage: Stage;
try { stage = new Stage(canvas, wanted === 'auto' ? guessTier() : wanted); } catch (e) {
  // Nothing can be drawn at all: say so in plain words, where there would have been a blank page.
  await speak(speaks);
  render(<main class="no-picture"><h1>El Cabeza</h1><p role="alert">{t("This browser can't draw in three dimensions. Turn on hardware acceleration in its settings, or try another browser.")}</p></main>, document.getElementById('ui')!);
  throw e;
}
const session = new Session(stage, engine());
// Fingers, not a mouse: a phone, an open fold or a tablet. The app's web view may not say so by itself.
stage.rig.handheld = matchMedia('(pointer: coarse)').matches || !!androidShell;
const gestures = new Gestures(canvas, stage.rig, session, () => stage.wake());
provide(session);

const calm = matchMedia('(prefers-reduced-motion: reduce)');
effect(() => {
  const { motion, invertTilt, levels, quality } = settings.value, still = motion === 'reduced' || (motion === 'auto' && calm.matches);
  stage.reducedMotion = stage.rig.reducedMotion = still;
  document.documentElement.classList.toggle('calm', still);
  gestures.invertTilt = invertTilt;
  stage.tier = tier ?? (quality === 'auto' ? guessTier() : quality);
  session.sound.setLevels(hushed.value ? { ...levels, all: 0 } : levels);
});
effect(() => { const w = session.world.value; if (w) { wear(w); const c = coloursOf(w), { style } = document.documentElement; style.setProperty('--dark', c.dark); style.setProperty('--light', c.light); } });
effect(() => {
  const { woods } = settings.value, was = stage.woods;
  stage.woods = woods;
  if (!stage.world?.wooden) return;
  for (const side of ['dark', 'light'] as const) if (woods[side] !== was[side]) { stage.table?.remake(side); stage.wake(0.3); }
});
effect(() => {
  const of = `${session.world.value?.id}.`, mine = Object.entries(settings.value.worldOptions).filter(([k]) => k.startsWith(of)).map(([k, v]) => [k.slice(of.length), v]);
  session.sound.setOptions(Object.fromEntries(mine));
});
let last = session.phase.peek();
// An ending taken back brings the place back sooner than a new game does.
effect(() => { const p = session.phase.value; session.sound.setAlive(p === 'play' || p === 'replay', last === 'over'); last = p; });
effect(() => { session.sound.setTension(session.held.value ? 1 : session.danger.value ? 0.6 : 0); });
watchKeyboard();
keepAwake(() => session.phase.peek() === 'play' || session.phase.peek() === 'replay');
session.opens = (what) => { if (what === 'rules') openRules(); else sheet.value = what === 'worlds' ? 'worlds' : 'settings'; };
fps.value = asked.has('fps');
effect(() => { const o = session.object.value; canvas.title = o ? t(o.label) : ''; });
stage.onFrame = (dt) => { session.sound.setNearness(stage.rig.nearness); if (session.frame(dt)) stage.wake(); followNote(); };
// Browsers keep sound shut until a touch, on whatever it falls.
let opening = false;
for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, () => { if (!opening) session.sound.unlock(); }, { capture: true });
// What was painted on the graphics card itself, reflections above all, is gone for good: the world is built again.
stage.onLost = (lost) => { const w = session.world.value; session.failure.value = lost ? 'lost' : null; if (!lost && w) void session.enter(w); };
document.addEventListener('visibilitychange', () => { stage.paused = document.hidden; session.sound.suspend(document.hidden); if (!document.hidden) stage.wake(); });

// What a link may ask for, some of it in the original game's words. It holds for this visit.
await speak(speaks);
const OLD: Record<string, string> = { neon: 'futuris', bauhaus: 'monolith' }, link = (asked.get('world') ?? asked.get('theme'))?.replace(/^lab-/, ''), id = link ? OLD[link] ?? link : settings.value.world;
const chosen = loadWorld(id);
chosen.then(wear, () => {});
let settled = (): void => {}, making: { id: string; done: Promise<void> } | null = null;
const whole = new Promise<void>((r) => { settled = r; });
/** Builds a world, unless it stands already or is on its way. The last one asked for is the one that comes. */
function build(which: string, load: () => Promise<World>): Promise<void> {
  if (making?.id === which) return making.done;
  if (!making && session.world.peek()?.id === which) return Promise.resolve();
  const mine: { id: string; done: Promise<void> } = { id: which, done: Promise.resolve() };
  making = mine;
  return (mine.done = load().then((w) => (making === mine ? session.enter(w) : undefined))
    .catch((e) => { console.error(e); if (making === mine) session.failure.value = 'world'; })
    .finally(() => { if (making === mine) making = null; settled(); }));
}
/** The hour a link asks for, once: another may be chosen afterwards. */
let time = asked.get('time');
const hour = (): void => {
  const o = time ? stage.worldScene?.options?.find((x) => x.id === 'time') : undefined;
  if (time && o) { o.set(time); time = null; stage.wake(1); }
};
/** The player's own world. */
const home = (): Promise<void> => { const mine = worldById(settings.value.world).id; return build(mine, () => loadWorld(mine)).then(hour); };
/** The table of the plain game. */
const table = (): Promise<void> => build('lacquer', async () => (await import('./worlds/lacquer')).worlds.lacquer);
const ui = document.getElementById('ui')!, showApp = (): void => render(<App />, ui);
/** The first screen; `again` when it is come back to from a game. */
async function open(again: boolean): Promise<void> {
  opening = true;
  const at = document.body.appendChild(document.createElement('div'));
  at.className = again ? 'before again' : 'before';
  try {
    const [{ Opening }, { novaMix }] = await Promise.all([import('./opening/Opening'), import('./opening/mix'), again && new Promise((r) => setTimeout(r, 360))]), mix = novaMix(Math.random);
    // Out of sight now: the game that was played is cleared away.
    if (again) { render(null, ui); session.leavePlain(); document.title = 'El Cabeza'; }
    const enter = async (way: Way, elsewhere: boolean): Promise<void> => {
      const plainly = way === 'classic' ? !elsewhere : way === 'continue' && session.unfinishedPlain;
      session.failure.value = null;
      await (plainly ? table() : home());
      const failed = session.failure.peek();
      if (plainly) session.playPlain(way === 'continue');
      else {
        // Whoever wants to read the rules takes the game along.
        if (way !== 'classic' && way !== 'nova') session.resume();
        resumeLesson();
        if (way === 'classic') session.playClassic(); else if (way === 'nova') session.playNova(mix.options);
      }
      if (failed) session.failure.value = failed;
      if (way === 'learn') openRules(); else if (elsewhere) sheet.value = 'worlds';
      showApp();
      if (plainly) stage.rig.settle();
      // A few pictures drawn out of sight: the first ones are the slow ones.
      for (let i = 0; i < 3; i++) await new Promise((next) => requestAnimationFrame(next));
      opening = false;
      at.className = '';
      session.sound.unlock();
    };
    render(<Opening tier={stage.tier} mix={mix} still={stage.reducedMotion} again={again} unfinished={session.unfinished} world={worldById(settings.value.world).name} idle={(picked) => void (picked === 'classic' ? table() : home())} enter={enter} left={() => { render(null, at); at.remove(); }} />, at);
  } catch (e) {
    console.error(e); opening = false; at.remove();
    if (again) { session.leavePlain(); showApp(); void home(); } else goStraight();
  }
}
leadOut(() => { if (!opening) void open(true); });
/** The world a link asks for, or else the player's own. */
const there = (): Promise<void> => build(worldById(id).id, () => chosen).then(hour);
// `?still` is the board alone, for taking pictures of the worlds.
if (asked.has('still')) { const fit = () => stage.resize(innerWidth, innerHeight); addEventListener('resize', fit); fit(); void there(); }
// A link to somewhere in particular goes straight there.
else if (['world', 'theme', 'nova'].some((k) => asked.has(k))) goStraight(); else void open(false);
function goStraight(): void {
  showApp();
  void there().then(() => { const resumed = session.resume(); resumeLesson(); if (!resumed && asked.has('nova')) sheet.value = 'custom'; });
}

if (import.meta.env.DEV || asked.has('debug')) Object.assign(window, { singularity: { stage, session, settings } });
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
  // What came before the worker was there to keep it is named to it afterwards, so that one visit is enough. Not the music.
  void Promise.all([navigator.serviceWorker.ready, whole.then(() => import('./worlds/lacquer')).catch(() => {})]).then(([r]) => r.active?.postMessage([location.href.split(/[?#]/)[0], ...performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(location.origin) && !u.endsWith('.mp3'))]));
}
