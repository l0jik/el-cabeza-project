/** One tap, several steps: tapping a place further off takes the piece all the way there, square by square. */
export default async ({ p, shot, S, wait, ok }) => {
  const put = (laws, pieces) => S(async ([laws, pieces]) => {
    const { session: s, stage, settings } = window.singularity;
    const { Match } = await import('/src/game/match.ts'); const { NO_LAWS } = await import('/src/core/types.ts');
    settings.value = { ...settings.value, computer: null, first: 'light' };
    s.newGame(); s.begin();
    s.match = new Match({ rules: { rows: 10, cols: 10, laws: { ...NO_LAWS, ...laws }, blackHoles: [], missing: [] }, pieces: pieces.map((q) => ({ w: 1, h: 1, z: 1, ...q, id: `${q.owner}-${q.type}${q.n ?? ''}` })), first: 'light' });
    s.select(null); s.pieces.value = s.match.pieces; s.rules.value = s.match.rules; stage.setBoard(s.match.rules); stage.table.setPieces(s.match.pieces); s.look('player');
    s.turn.value = { player: 'light', left: s.match.left, budget: s.match.budget, steps: 0, turn: 0 };
  }, [laws, pieces]).then(() => wait(1700));
  const at = (id) => S((id) => { const { session: s, stage } = window.singularity, q = s.match.piece(id), [x, , z] = stage.layout.rest(q); return stage.rig.toScreen(x, q.z * 0.4, z); }, id);
  const sq = (row, col) => S(([r, c]) => { const { stage } = window.singularity; return stage.rig.toScreen(stage.layout.x(c + .5), 0, stage.layout.z(r + .5)); }, [row, col]);
  const st = () => S(() => { const s = window.singularity.session, q = s.match.pieces.find((x) => x.owner === 'light'); return { at: `${q.row},${q.col}`, steps: s.turn.value.steps, turns: s.match.turns.length, marks: window.singularity.stage.table.markers.moves.length, status: s.status.value.kind, moving: s.moving.value }; });
  const settle = () => p.waitForFunction(() => !window.singularity.session.moving.value && !window.singularity.session.thinking.value, null, { timeout: 20000 }).then(() => wait(300));
  const tap = async (q) => { await p.mouse.click(q.x, q.y); await wait(250); };
  /** The squares the piece stands on, one after another, until it rests. */
  const follow = () => S(() => { window.__seen = []; const s = window.singularity.session; s.pieces.subscribe((l) => { const q = l.find((x) => x.owner === 'light'); window.__seen.push(`${q.row},${q.col}`); }); });
  const L = { owner: 'light' }, dk = { type: 'cabeza', owner: 'dark', row: 0, col: 9 };

  await put({}, [{ ...L, type: 'cabeza', row: 6, col: 4 }, dk]);
  await tap(await at('light-cabeza')); await wait(300); let s = await st(); ok('eight squares near and sixteen beyond are offered', s.marks === 24, s.marks); await shot('offer');
  await follow(); await tap(await sq(6, 6)); await settle(); s = await st();
  const seen = await S(() => [...new Set(window.__seen)].join(' '));
  ok('two to the right in one tap', s.at === '6,6' && s.turns === 1, JSON.stringify(s)); ok('by way of the square between', seen === '6,4 6,5 6,6', seen);

  await put({ threeActions: true }, [{ ...L, type: 'cabeza', row: 6, col: 3 }, dk]);
  await tap(await at('light-cabeza')); await tap(await sq(6, 5)); await settle(); s = await st();
  ok('with an action to spare the turn stays open', s.at === '6,5' && s.turns === 0 && s.steps === 2, JSON.stringify(s));
  ok('and only single steps are left', s.marks <= 8, s.marks);
  await p.keyboard.press('Control+KeyZ'); await settle(); s = await st(); ok('undo takes back one step', s.at === '6,4' && s.steps === 1, JSON.stringify(s));
  // Undone halfway: the rest of the way must not be walked.
  await put({ threeActions: true }, [{ ...L, type: 'cabeza', row: 6, col: 3 }, dk]);
  await tap(await at('light-cabeza')); await tap(await sq(6, 6)); await wait(150); await p.keyboard.press('Control+KeyZ'); await settle(); await wait(900); s = await st(); ok('undo on the way stops it', s.at !== '6,6' && !s.moving, JSON.stringify(s));
  // A block, over its edge twice, onto the Cabeza.
  await put({}, [{ ...L, type: 'turrito', row: 5, col: 3 }, { ...L, type: 'cabeza', row: 9, col: 0 }, { ...dk, row: 5, col: 5 }]);
  await tap(await at('light-turrito')); await wait(300); await shot('block'); await tap(await sq(5, 5)); await settle(); s = await st(); ok('a block crushes two squares off', s.status === 'won', JSON.stringify(s));
  // The ordinary opening.
  await S(() => { window.singularity.session.newGame(); }); await wait(300); await p.getByRole('button', { name: 'Play', exact: true }).click(); await wait(1900);
  await tap(await at('light-flaco')); await wait(400); await shot('opening');
};
