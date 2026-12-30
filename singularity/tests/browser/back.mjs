/** From the first screen to the rules, the worlds, and a game that was left. */
import { doors } from './opening.mjs';

export default async (tools) => {
  const { p, shot, S, wait, ok } = tools, { up, go, now } = doors(tools);
  let n;
  await up(); await go('learn'); ok('how to play', await p.isVisible('.sheet')); await up(); await go('classic', 'world'); ok('the worlds', await p.isVisible('.sheet .worlds')); await p.keyboard.press('Escape');
  await S(() => { const { session: s, settings } = window.singularity; settings.value = { ...settings.value, computer: null }; s.deal(); s.begin(); }); await wait(500);
  await S(() => { const s = window.singularity.session, q = s.match.pieces.find((x) => x.owner === s.match.player && x.type === 'flaco' && s.match.canMove(x.id)); return s.act(q.id, s.match.moves(q.id)[0].key); }); await wait(900); n = await now();
  await up(); await go('learn'); ok('the rules take the game along', (await now()).phase === 'play' && await p.isVisible('.sheet'));
  await up(); ok('a game left can be gone on with', await p.isVisible('[data-way=continue]')); await shot('continue'); await go('continue'); const m = await now(); ok('as it was left', m.phase === 'play' && m.steps === n.steps && m.player === n.player, JSON.stringify([n, m]));
};
