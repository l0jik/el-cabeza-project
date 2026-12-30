/** The classic game with all that belongs to it, from the first screen by way of the worlds, and what becomes of rules of one's own. */
import { doors } from './opening.mjs';

export default async (tools) => {
  const { S, wait, ok } = tools, { up, go, now, title } = doors(tools);
  await up(); await go('classic', 'world'); await tools.p.keyboard.press('Escape'); await wait(300); let n = await now(); ok('the plain game', n.phase === 'setup' && (await title()) === 'El Cabeza' && n.holes === 0 && n.kinds === 'cabeza,chato,flaco,opa,turrito', JSON.stringify(n));
  await S(() => { const s = window.singularity.session; s.configure({ ...window.singularity.settings.value.options, threeActions: true }); }); await wait(400);
  const kept = () => S(() => window.singularity.settings.value.recent.filter((o) => o.threeActions).length);
  await up(); await go('nova'); ok('Nova is what was shown, whatever the rules were before', await S(() => window.singularity.session.rules.value.blackHoles.length === 4 && !window.singularity.settings.value.options.threeActions && window.singularity.session.rules.value.cols === 13 && window.singularity.session.rules.value.rows === 14)); ok('and those are kept among the recent ones', await kept() === 1);
  await up(); await go('classic', 'world'); ok('a mix nobody played is not', await kept() === 1 && await S(() => window.singularity.settings.value.recent.length === 1));
};
