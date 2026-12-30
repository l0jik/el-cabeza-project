import { effect } from '@preact/signals';
import { SILENT } from './audio/sounds';
import { Session } from './app/session';
import { settings } from './app/settings';
import { Gestures } from './interaction/gestures';
import { guessTier, Stage } from './scene/stage';
import { loadWorld } from './worlds';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const wanted = settings.value.quality, stage = new Stage(canvas, wanted === 'auto' ? guessTier() : wanted);
const session = new Session(stage, SILENT);
const gestures = new Gestures(canvas, stage.rig, session, () => stage.wake());

const calm = matchMedia('(prefers-reduced-motion: reduce)');
effect(() => {
  const { motion, invertTilt } = settings.value;
  stage.reducedMotion = stage.rig.reducedMotion = motion === 'reduced' || (motion === 'auto' && calm.matches);
  gestures.invertTilt = invertTilt;
});
const fit = () => stage.resize(innerWidth, innerHeight);
addEventListener('resize', fit);
fit();
stage.onFrame = (dt) => { if (session.frame(dt)) stage.wake(); };
document.addEventListener('visibilitychange', () => { stage.paused = document.hidden; if (!document.hidden) stage.wake(); });

const asked = new URLSearchParams(location.search).get('world');
void loadWorld(asked ?? settings.value.world).then((w) => session.enter(w));

if (import.meta.env.DEV || location.search.includes('debug')) Object.assign(window, { singularity: { stage, session, settings } });
