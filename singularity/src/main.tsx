import { effect } from '@preact/signals';
import { render } from 'preact';
import { SILENT } from './audio/sounds';
import { Session } from './app/session';
import { settings } from './app/settings';
import { speak } from './i18n';
import { Gestures } from './interaction/gestures';
import { guessTier, Stage } from './scene/stage';
import { App } from './ui/App';
import { provide } from './ui/app-context';
import { followNote } from './ui/play';
import { wear } from './ui/skin';
import { loadWorld } from './worlds';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const wanted = settings.value.quality, stage = new Stage(canvas, wanted === 'auto' ? guessTier() : wanted);
const session = new Session(stage, SILENT);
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
stage.onFrame = (dt) => { if (session.frame(dt)) stage.wake(); followNote(); };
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
