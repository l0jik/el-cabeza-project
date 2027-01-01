import { doors } from './opening.mjs';

/**
 * What a crushed Cabeza sets off, in every world and on the plain game's table: it can be seen, though the game is won in the same moment; nothing has to be made ready for it in the
 * middle of play; it is gone at once when the crush is taken back; and it comes to an end. WORLDS=cromo,luna for some of them. Works on a built game too.
 */
export default async ({ p, shot, S, wait, ok }) => {
  const worlds = process.env.WORLDS?.split(',') ?? 'den ciudad noir lluvia luna tienda monolith futuris cromo orinoco watermark plano swiss corporate mono typography destijl brutalist neobrutalist fusion lacquer'.split(' '), url = p.url();
  /** What there is of it just now. Cromo's sparks are its own. */
  const flying = () => S(() => { const { stage } = window.singularity, own = stage.scene.getObjectByName('sparks'), all = own ? [own] : stage.worldScene.crush.root.children; return all.filter((o) => o.visible).length; });
  const crush = async () => {
    await S(() => { const s = window.singularity.session; void s.act('light-flaco', s.match.moves('light-flaco').find((m) => m.crushes).key); });
    await p.waitForFunction(() => window.singularity.session.phase.value === 'over', null, { timeout: 30000 });
  };
  for (const id of worlds) {
    const plain = id === 'lacquer';
    if (plain) { const { up, go } = doors({ p, S, wait }); await up(); await go('classic'); }
    else { await p.goto(url.replace(/world=\w+/, `world=${id}`)); await p.waitForFunction((w) => { const s = window.singularity?.session; return s?.world.value?.id === w && !s.loading.value; }, id, { timeout: 60000 }); }
    await S((plain) => {
      const { session: s, stage, settings } = window.singularity;
      settings.value = { ...settings.value, computer: null, first: 'light', checkAlert: false }; if (!plain) { s.playClassic(); s.begin(); }
      const { rules, constructor: Match } = s.match, pieces = [['cabeza', 'dark', 5, 5], ['flaco', 'light', 7, 5, 1, 1, 2], ['cabeza', 'light', 9, 1], ['opa', 'dark', 2, 2, 2, 2, 2], ['turrito', 'dark', 4, 7]];
      s.match = new Match({ rules, first: 'light', pieces: pieces.map(([type, owner, row, col, w = 1, h = 1, z = 1]) => ({ id: `${owner}-${type}`, type, owner, row, col, w, h, z })) });
      s.select(null); s.pieces.value = s.match.pieces; stage.table.setPieces(s.match.pieces); s.look('player');
    }, plain);
    await wait(900);
    const programs = () => S(() => window.singularity.stage.renderer.info.programs.length), before = await programs(), still = await flying();
    await crush(); await wait(180); const during = await programs();
    // The same picture with it and without it; where only a little flies, not in its first moment alone.
    const look = () => S(() => {
      const { stage } = window.singularity, { renderer: r, scene, rig, table } = stage, gl = r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, it = scene.getObjectByName('sparks') ?? stage.worldScene.crush.root;
      const look = () => { const px = new Uint8Array(w * h * 4); r.render(scene, rig.camera); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
      // In the painted worlds the camera sees only the painting, every one of them another: this is the set as it is filmed.
      const { mask } = rig.camera.layers; rig.camera.layers.set(0);
      stage.paused = true; const a = look(); it.visible = false; const b = look(); it.visible = true; rig.camera.layers.mask = mask;
      let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 16) n++;
      look(); stage.paused = false; stage.wake(); return { of: (n / (w * h)) * 100, board: !!table };
    });
    let seen = await look(); for (let i = 0; i < 4 && !(seen.of > 0.25); i++) { await wait(150); const next = await look(); if (next.of > seen.of) seen = next; }
    ok(`${id}: a crush is seen on the board`, still === 0 && seen.of > 0.25, `${still} before it, then ${seen.of.toFixed(2)} % of the picture`); await shot(id);
    ok(`${id}: nothing is made ready in the middle of play`, during === before, `${before} shaders, then ${during}`);
    await S(() => window.singularity.session.undo()); await wait(60);
    ok(`${id}: taken back, it is gone at once`, await flying() === 0, `${await flying()} left`);
    await p.waitForFunction(() => { const s = window.singularity.session; return s.phase.value === 'play' && !s.moving.value && s.stage.table.shows(s.match.pieces); }, null, { timeout: 30000 });
    // Again, and let run to its end by its own clock.
    await crush();
    const lasts = await S(() => { const c = window.singularity.stage.worldScene.crush; if (!c) return null; let t = 0; while (c.update(0.05) && t < 30) t += 0.05; return t; });
    if (lasts === null) await wait(4000);
    ok(`${id}: and comes to an end`, (lasts === null || (lasts > 0.6 && lasts < 7)) && await flying() === 0, `${lasts?.toFixed(1)} s, ${await flying()} left`);
  }
};
