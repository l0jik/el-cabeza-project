import { effect } from '@preact/signals';
import { render } from 'preact';
import { engine } from './audio/engine';
import { Session } from './app/session';
import { settings } from './app/settings';
import { speak, t } from './i18n';
import { Gestures } from './interaction/gestures';
import { guessTier, Stage } from './scene/stage';
import { App } from './ui/App';
import { openRules, provide, sheet } from './ui/app-context';
import { followNote } from './ui/play';
import { wear } from './ui/skin';
import { loadWorld } from './worlds';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const wanted = settings.value.quality, stage = new Stage(canvas, wanted === 'auto' ? guessTier() : wanted);
const session = new Session(stage, engine());
const gestures = new Gestures(canvas, stage.rig, session, () => stage.wake());
provide(session);

const calm = matchMedia('(prefers-reduced-motion: reduce)');
effect(() => {
  const { motion, invertTilt, levels } = settings.value, still = motion === 'reduced' || (motion === 'auto' && calm.matches);
  stage.reducedMotion = stage.rig.reducedMotion = still;
  document.documentElement.classList.toggle('calm', still);
  gestures.invertTilt = invertTilt;
  session.sound.setLevels(levels);
});
effect(() => { const w = session.world.value; if (w) wear(w); });
session.opens = (what) => { if (what === 'rules') openRules(); else sheet.value = what === 'worlds' ? 'worlds' : 'settings'; };
effect(() => { const o = session.object.value; canvas.title = o ? t(o.label) : ''; });
stage.onFrame = (dt) => { session.sound.setNearness(stage.rig.nearness); if (session.frame(dt)) stage.wake(); followNote(); };
// Browsers keep sound shut until a touch, on whatever it falls.
for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, () => session.sound.unlock(), { capture: true });
stage.onLost = (lost) => { session.failure.value = lost ? 'lost' : null; };
document.addEventListener('visibilitychange', () => { stage.paused = document.hidden; session.sound.suspend(document.hidden); if (!document.hidden) stage.wake(); });

await speak(settings.value.language);
const asked = new URLSearchParams(location.search), id = asked.get('world') ?? settings.value.world;
const world = loadWorld(id).then((w) => { wear(w); return session.enter(w); }).catch((e) => { console.error(e); session.failure.value = 'world'; });
// `?still` is the board alone, for taking pictures of the worlds.
if (asked.has('still')) { const fit = () => stage.resize(innerWidth, innerHeight); addEventListener('resize', fit); fit(); } else {
  render(<App />, document.getElementById('ui')!);
  void world.then(() => { session.resume(); });
}

if (import.meta.env.DEV || asked.has('debug')) Object.assign(window, { singularity: { stage, session, settings } });
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
