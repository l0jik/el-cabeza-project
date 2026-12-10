/* Replay codes (engine/replay.js): random games, plain and under laws,
   go through encode -> decode -> the rules check and come back the same;
   a code wrapped over lines still reads; a damaged one says so; a log
   copied before codes existed is read from its lines; a move that
   doesn't fit is caught at its turn. */
import { createInitialPieces, legalMovesFor, applyShoves, turnContinues, pairLog, sameState } from "../engine/rules.js";
import { setActiveLaws, maxStepsFor, turnBudget, moveCost, maxPiecesPerTurn, PIECE_META, GOAL_ROW, ACTIVE_LAWS, getBoardDimensions, setOpeningTurn, FIRST_TURN_CUT } from "../engine/constants.js";
import { encodeReplay, decodeReplay, checkReplay, parseLogText, readPastedLog, VANILLA_LAWS, REPLAY_TAG } from "../engine/replay.js";

let failures = 0;
const check = (label, ok) => { if (!ok) failures++; console.log(`  ${ok ? "ok  " : "FAIL"} ${label}`); };

// A small seeded generator, so a failure can be run again.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const pick = (r, list) => list[Math.floor(r() * list.length)];
const sameBoard = (a, b) => a.length === b.length && a.every((p) => { const q = b.find((x) => x.id === p.id); return q && sameState(p, q); });

/* A random game played as the board plays it: a piece, its moves while
   the turn goes on (now and then "stop here", now and then, under Split
   Movement, another piece taking the points), never back to a board the
   turn already had (a human's would be refunded, so a record never has
   one). Returns the record and the board it ends on. */
// `cut`: the Punto law on (the game's first turn one action short: one
// action with 2 a turn, two with 3); 0 leaves it off, every turn at full
// length, as a game from before the law (its code lists no such law, and
// replays as it was played).
function randomGame(seed, laws, maxTurns = 40, cut = FIRST_TURN_CUT) {
  const r = rng(seed);
  laws = { ...laws, punto: cut > 0 };
  setActiveLaws({ ...VANILLA_LAWS, ...laws });
  const start = createInitialPieces();
  let board = start.map((p) => ({ ...p }));
  let player = r() < 0.5 ? "dark" : "light";
  const opener = player;
  const turns = [];
  let winner = null;
  for (let t = 0; t < maxTurns && !winner; t++) {
    setOpeningTurn(cut > 0 ? t : -1);
    const trail = [board];
    let used = 0, selected = null, moved = [];
    const steps = [];
    let turnBoard = board;
    for (;;) {
      const split = !!ACTIVE_LAWS.splitMovement;
      let piece = selected && turnBoard.find((p) => p.id === selected);
      const fresh = (q, remaining) => Object.entries(legalMovesFor(turnBoard, q, remaining)).filter(([, mv]) => {
        let nb = turnBoard.map((p) => (p.id === q.id ? mv.candidate : p));
        if (mv.shoves) nb = applyShoves(nb, mv.shoves);
        if (mv.crushes) nb = nb.filter((p) => p.id !== mv.crushes.id);
        return !trail.some((b) => sameBoard(b, nb));
      });
      if (!piece || (split && used > 0 && r() < 0.35)) {
        const remaining = selected ? turnBudget() - used : Infinity;
        const can = turnBoard.filter((q) => q.owner === player && (!selected || moved.includes(q.id) || moved.length < maxPiecesPerTurn()) &&
          fresh(q, selected ? remaining : maxStepsFor(q.type)).length > 0);
        if (!can.length) { if (!piece) break; }
        else piece = pick(r, can);
      }
      const options = fresh(piece, maxStepsFor(piece.type) - used);
      if (!options.length) break;
      const [dir, move] = pick(r, options);
      let next = turnBoard.map((p) => (p.id === piece.id ? move.candidate : p));
      if (move.shoves) next = applyShoves(next, move.shoves);
      used += moveCost(move);
      if (!moved.includes(piece.id)) moved = [...moved, piece.id];
      selected = piece.id;
      steps.push({ pieceId: piece.id, dir });
      let over = false;
      if (move.crushes) {
        next = next.filter((p) => p.id !== move.crushes.id);
        if (!next.some((p) => p.type === "cabeza" && p.owner === move.crushes.owner)) { winner = player; over = true; }
      }
      if (!over && piece.type === "cabeza" && move.candidate.row === GOAL_ROW[piece.owner]) { winner = player; over = true; }
      turnBoard = next;
      trail.push(next);
      if (over) break;
      const budget = split ? turnBudget() : maxStepsFor(piece.type);
      if (move.teleports || !turnContinues(turnBoard, player, moved, move.candidate, used, budget, split)) break;
      if (r() < 0.3) break; // stop here
    }
    if (!steps.length) break; // nothing to move (shouldn't happen)
    turns.push(steps);
    board = turnBoard;
    if (!winner) player = player === "dark" ? "light" : "dark";
  }
  setOpeningTurn(-1);
  const { rows, cols } = getBoardDimensions();
  const rec = { rows, cols, laws: { ...VANILLA_LAWS, ...laws }, holes: [], missing: [], start, opener, turns, winner };
  setActiveLaws({ ...VANILLA_LAWS });
  return { rec, board, player, winner };
}

// The log's lines as Copy Move Log writes them.
function logText(rec, names) {
  const entries = rec.turns.map((steps, i) => {
    const sideOf = i % 2 === 0 ? rec.opener : rec.opener === "dark" ? "light" : "dark";
    const groups = [];
    for (const s of steps) {
      const last = groups[groups.length - 1];
      const type = rec.start.find((p) => p.id === s.pieceId).type;
      if (last && last.pieceId === s.pieceId) last.dirs.push(s.dir);
      else groups.push({ pieceId: s.pieceId, label: PIECE_META[type].label, dirs: [s.dir] });
    }
    return { player: sideOf, notation: groups.map((g) => `${g.label}: ${g.dirs.join(".")}`).join("  ·  "), mark: "" };
  });
  const lines = pairLog(entries).map((row) => {
    const [a, b] = row.opener === "light" ? ["light", "dark"] : ["dark", "light"];
    const first = `${names[a]}: ${row[a].notation}`;
    return row[b] ? `${row.n}. ${first} | ${names[b]}: ${row[b].notation}` : `${row.n}. ${first}`;
  });
  return ["", ...lines].join("\n");
}

const NAMES = [{ dark: "Photon", light: "Plasma" }, { dark: "Walnut", light: "Ash" }, { dark: "Dark", light: "Light" }];
const sameTurns = (a, b) => a.length === b.length && a.every((t, i) => t.length === b[i].length && t.every((s, j) => s.pieceId === b[i][j].pieceId && s.dir === b[i][j].dir));

const LAW_SETS = [
  {},
  { slide: true },
  { slide: true, diagonalSlide: true, threeActions: true },
  { splitMovement: true, threeActions: true },
  { shoving: true, slide: true },
  { cantileverPivot: true, splitMovement: true },
  // (Shoves set to push only the opponent's pieces, slides' and rolls':
  // the code carries it.)
  { shoving: true, threeActions: true, shoveOwn: false },
  { shoving: true, slide: true, threeActions: true, shoveOnRolls: false, shoveOwn: false },
  // (And pieces behind pushed along too, the whole line.)
  { shoving: true, slide: true, threeActions: true, shoveChain: true },
];

console.log("the opener's first turn");
{
  // Under the law a record's first turn is one action short and its code
  // lists the law; a record without it played a full first turn and
  // replays so.
  const cutGames = [];
  for (let seed = 101; seed <= 110; seed++) cutGames.push({ ...randomGame(seed, LAW_SETS[seed % LAW_SETS.length]), full: LAW_SETS[seed % LAW_SETS.length].threeActions ? 3 : 2 });
  const spent = (steps) => steps.reduce((n, s) => n + (s.dir.startsWith("slide-") ? 2 : 1), 0);
  const firstShort = cutGames.every((g) => g.rec.turns.length && spent(g.rec.turns[0]) <= g.full - 1);
  check("a record's first turn is one action short (ten games)", firstShort);
  const secondWhole = cutGames.every((g) => g.rec.turns.length < 2 || spent(g.rec.turns[1]) <= g.full);
  check("...and its second a whole turn", secondWhole);
  check("...and its code lists the law", cutGames.every((g) => JSON.parse(Buffer.from(encodeReplay(g.rec).slice(REPLAY_TAG.length).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString()).l.includes("punto")));
  check("...and replays by the rules", cutGames.every((g) => checkReplay(decodeReplay(encodeReplay(g.rec))).ok));
  let oldOk = true, oldTwo = 0;
  for (let seed = 201; seed <= 220; seed++) {
    const g = randomGame(seed, {}, 10, 0);
    const first = g.rec.turns[0] || [];
    if (first.length >= 2) oldTwo++;
    const code = encodeReplay(g.rec);
    if (/punto/.test(Buffer.from(code.slice(REPLAY_TAG.length).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString())) oldOk = false;
    const back = decodeReplay(code);
    if (!back || back.error || back.laws.punto !== false || !checkReplay(back).ok) oldOk = false;
    // The same first turn under the law: a two-action first turn doesn't fit.
    if (first.length >= 2 && checkReplay({ ...back, laws: { ...back.laws, punto: true } }).ok) oldOk = false;
  }
  check(`a code without the law replays its full first turn, and the same turn under the law doesn't fit (${oldTwo} two-action openings of 20)`, oldOk && oldTwo > 0);
}

console.log("codes");
let games = 0, allOk = true, legacyOk = true, finals = true, wins = 0;
for (let seed = 1; seed <= 60; seed++) {
  const laws = LAW_SETS[seed % LAW_SETS.length];
  const g = randomGame(seed, laws);
  const code = encodeReplay(g.rec);
  const back = decodeReplay(`Result: whatever\n\n1. ...\n\nReplay code: ${code}`);
  const res = back && !back.error && checkReplay(back);
  games++;
  if (g.winner) wins++;
  if (!(back && !back.error && sameTurns(back.turns, g.rec.turns) && res.ok)) {
    allOk = false;
    console.log(`    seed ${seed}:`, back && back.error, res && res.error, res && res.bad);
    continue;
  }
  if (!sameBoard(res.final.pieces, g.board) || (res.final.won ? res.final.won.winner : null) !== g.winner) finals = false;
  // The log's own lines (no laws but the ones its moves show, and no
  // shoving that can't be read) as a log from before codes.
  if (!laws.shoving) {
    const read = parseLogText(logText(g.rec, { dark: "Photon", light: "Plasma" }), NAMES);
    if (!(read && !read.error && sameTurns(read.turns, g.rec.turns))) {
      legacyOk = false;
      console.log(`    legacy seed ${seed}:`, read && read.error, read && read.bad);
      if (process.env.DEBUG) console.log(logText(g.rec, { dark: "Photon", light: "Plasma" }).split("\n").slice(Math.floor((read.bad) / 2), Math.floor(read.bad / 2) + 3).join("\n"), JSON.stringify(g.rec.turns[read.bad]));
    }
  }
}
check(`${games} random games (${wins} won) through encode, decode and the rules check`, allOk);
{
  // Shoving's pieces setting goes into the code and comes back out (o: 0
  // only when shoves push only the opponent's; otherwise all pieces).
  const g = randomGame(7, { shoving: true, threeActions: true, shoveOwn: false }, 6);
  const back = decodeReplay(`Replay code: ${encodeReplay(g.rec)}`);
  const plain = decodeReplay(`Replay code: ${encodeReplay({ ...g.rec, laws: { ...g.rec.laws, shoveOwn: true } })}`);
  check("shoves pushing only the opponent's survives the code", !!back && back.laws && back.laws.shoveOwn === false && back.laws.shoving === true);
  check("...and all pieces (the default) stays the default", !!plain && plain.laws && plain.laws.shoveOwn === true);
}
{
  // Pieces behind pushed too goes into the code with the laws and comes
  // back out; a code without it has them block.
  const g = randomGame(11, { shoving: true, slide: true, threeActions: true, shoveChain: true }, 6);
  const back = decodeReplay(`Replay code: ${encodeReplay(g.rec)}`);
  const plain = decodeReplay(`Replay code: ${encodeReplay({ ...g.rec, laws: { ...g.rec.laws, shoveChain: false } })}`);
  check("shoves pushing the line behind survives the code", !!back && back.laws && back.laws.shoveChain === true && back.laws.shoving === true);
  check("...and pieces behind blocking (the default) stays the default", !!plain && plain.laws && plain.laws.shoveChain === false);
}
{
  // Swing past the edge: in the code with the laws, back out of it; a code
  // without it has the arm stay over the board; a pasted log with a half
  // turn the long way round shows it was on (and that it cost 2).
  const g = randomGame(12, { cantileverPivot: true, pivotPastEdge: true, slide: true }, 4);
  const back = decodeReplay(`Replay code: ${encodeReplay(g.rec)}`);
  const plain = decodeReplay(`Replay code: ${encodeReplay({ ...g.rec, laws: { ...g.rec.laws, pivotPastEdge: false } })}`);
  check("Swing past the edge survives the code", !!back && back.laws && back.laws.pivotPastEdge === true && back.laws.cantileverPivot === true);
  check("...and off (the default) stays off", !!plain && plain.laws && plain.laws.pivotPastEdge === false && VANILLA_LAWS.pivotPastEdge === false);
  // (The moves needn't replay from the classic start for the laws to be
  // read off them: lawsSeen, before they're followed.)
  const read = parseLogText("\n1. Photon: C: pivot-ccw2 | Plasma: C: S", NAMES);
  check("a log with a half turn the long way round reads as Swing past the edge, on", !!read && !!read.laws && read.laws.pivotPastEdge === true && read.laws.cantileverPivot === true);
  const quarter = parseLogText("\n1. Photon: C: pivot-ccw | Plasma: C: S", NAMES);
  check("...one with only quarter turns, off", !!quarter && !!quarter.laws && quarter.laws.pivotPastEdge === false && quarter.laws.cantileverPivot === true);
}
{
  // Stop past the edge (the setting's third choice): in the code with the
  // laws, and a game that hangs an arm out past the edge replays from it.
  // Dark's Codo on the top row turns its arm out past the edge, slides
  // along the edge still hanging out, and turns back over the board.
  const laws = { ...VANILLA_LAWS, cantileverPivot: true, slide: true, pivotStopPastEdge: true };
  const start = [
    { id: "dark-codo", type: "codo", owner: "dark", row: 0, col: 4, w: 2, h: 1, z: 2, vox: "0,0,0;0,0,1;1,0,1" },
    { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 0, col: 0, w: 1, h: 1, z: 1 },
    { id: "light-cabeza", type: "cabeza", owner: "light", row: 9, col: 9, w: 1, h: 1, z: 1 },
  ];
  const rec = { rows: 10, cols: 10, laws, holes: [], missing: [], start, opener: "dark", winner: null,
    turns: [[{ pieceId: "dark-codo", dir: "pivot-ccw" }], [{ pieceId: "light-cabeza", dir: "W" }], [{ pieceId: "dark-codo", dir: "slide-E" }], [{ pieceId: "light-cabeza", dir: "W" }], [{ pieceId: "dark-codo", dir: "pivot-cw" }]] };
  const back = decodeReplay(`Replay code: ${encodeReplay(rec)}`);
  check("Stop past the edge survives the code", !!back && back.laws && back.laws.pivotStopPastEdge === true && back.laws.cantileverPivot === true && back.laws.pivotPastEdge === false);
  const ran = back && checkReplay(back);
  check("...and its game, hanging out past the edge, replays", !!ran && !ran.error, JSON.stringify(ran && ran.error));
  const plain = decodeReplay(`Replay code: ${encodeReplay({ ...rec, laws: { ...laws, pivotStopPastEdge: false } })}`);
  check("...off (the default) stays off, and then the same moves don't fit", !!plain && plain.laws.pivotStopPastEdge === false && VANILLA_LAWS.pivotStopPastEdge === false && !!checkReplay(plain).error);
}
check("...each ends on the board it was played to, with the same winner", finals);
check("...and their readable lines alone read back to the same moves (no shoving)", legacyOk);

const g = randomGame(7, {}, 30);
const code = encodeReplay(g.rec);
check(`a code starts with ${REPLAY_TAG}`, code.startsWith(REPLAY_TAG));
const wrapped = code.slice(0, 40) + "\n" + code.slice(40, 90) + "\n  " + code.slice(90);
const w = decodeReplay(`Replay code: ${wrapped}`);
check("a code wrapped over lines by a chat app still reads", w && !w.error && sameTurns(w.turns, g.rec.turns));
const signed = decodeReplay(`Replay code: ${wrapped}\nSent from my phone\n\nThanks`);
check("...with text pasted after it, too", signed && !signed.error && sameTurns(signed.turns, g.rec.turns));
const cut = decodeReplay(`Replay code: ${code.slice(0, code.length - 30)}`);
check(`a code cut short says so (${cut && cut.error})`, !!(cut && cut.error));
check("text without a code or moves says so", !!readPastedLog("hello there", NAMES).error);
const fullText = `${logText(g.rec, { dark: "Photon", light: "Plasma" })}\n\nReplay code: ${code.slice(0, code.length - 30)}`;
const fallback = readPastedLog(fullText, NAMES);
check("a cut-short code with the log's lines above it reads from the lines (and says why)", fallback && !fallback.error && fallback.codeDamaged && sameTurns(fallback.turns, g.rec.turns));

// A move that doesn't fit: the turn is named, the turns before it kept.
const bad = JSON.parse(JSON.stringify(g.rec));
bad.turns[5] = [{ pieceId: bad.turns[5][0].pieceId, dir: "slide-N" }];
const badRes = checkReplay(decodeReplay(encodeReplay(bad)));
check(`a move that doesn't fit is caught at its turn (turn ${badRes.bad + 1}: ${badRes.error})`, !badRes.ok && badRes.bad === 5 && badRes.valid === 5);

// The check leaves the engine as it found it.
const splitGame = randomGame(3, { splitMovement: true, threeActions: true }).rec;
setActiveLaws({ ...VANILLA_LAWS, slide: true });
checkReplay(decodeReplay(encodeReplay(splitGame)));
check("the check puts the laws back as they were", ACTIVE_LAWS.slide === true && !ACTIVE_LAWS.splitMovement);
setActiveLaws({ ...VANILLA_LAWS });

// An older log: Light opened, in the wood set's names.
const lg = randomGame(11, {}, 12);
const old = parseLogText(logText(lg.rec, { dark: "Walnut", light: "Ash" }), NAMES);
check(`an older log in the wood set's names reads (${old && old.turns && old.turns.length} turns, opener ${old && old.opener})`, old && !old.error && sameTurns(old.turns, lg.rec.turns) && old.opener === lg.rec.opener);

console.log(failures === 0 ? "\nREPLAY SMOKE PASSED" : `\nREPLAY SMOKE FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
