/* Presets, offline (themes/presets.js): a game's rules kept by name and
   the last five games', on this device (a stand-in localStorage); the
   same list as Futuris's sphere's Saved presets, its shape read and
   written both ways; the game on the board read back as choices; and the
   names filled in for the player. */
import {
  PRESETS_KEY, RECENT_KEY, RECENT_MAX, fromSphere, toSphere, rulesKey, sameRules, isStandardGame, selectionOfGame, setupOfGame,
  readPresets, savePreset, removePreset, presetOf, readRecent, noteRecent, readyToUse, suggestName, describeSetup, whenLabel, NAME_MAX, gameTitle,
} from "../themes/presets.js";
import { defaultSelections, standardSelections, normalizeSelections, toggleLaw, setAllLaws, fillSpots, lawsForEngine, mirrorCell, LAW_OPTIONS, PIECE_OPTIONS } from "../themes/rules-selections.js";
import { createInitialPieces } from "../engine/rules.js";

let failures = 0;
const check = (l, c, extra) => { if (!c) failures++; console.log(`  ${c ? "ok  " : "FAIL"} ${l}${!c && extra ? " — " + extra : ""}`); };

// A stand-in for the browser's storage.
const mem = new Map();
globalThis.window = { localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) } };

/* ------------------------------------------------------------ names */

const std = standardSelections();
check("the standard game is the standard game", isStandardGame(std));
check("...named El Cabeza", suggestName(std) === "El Cabeza", suggestName(std));
check("...and said to be the classic game", describeSetup(std) === "The classic game", describeSetup(std));
// The title's words, by the rules (user: "If it's standard rules, it should say El Cabeza. If there are *any* non-standard rules or pieces being used, then it should say Cabeza Nova.").
check("the title of the standard game: El Cabeza", gameTitle(std) === "El Cabeza");
{
  const one = (f) => { const s = standardSelections(); f(s); return normalizeSelections(s); };
  const others = [
    ...LAW_OPTIONS.map((l) => [l.name, one((s) => { s.laws[l.key] = true; })]),
    ...PIECE_OPTIONS.filter((p) => p.key !== "cabeza").map((p) => [`one more ${p.name}`, one((s) => { s.counts[p.key] += 1; })]),
    ["two Cabezas", one((s) => { s.counts.cabeza = 2; })], ["no Opa", one((s) => { s.counts.opa = 0; })],
    ["9 x 10", one((s) => { s.rows = 9; })], ["10 x 12", one((s) => { s.cols = 12; })],
    ["missing squares", one((s) => { s.missing = true; })], ["a shuffled start", one((s) => { s.random = true; })], ["anywhere in your half", one((s) => { s.halfStart = true; })],
  ];
  const wrong = others.filter(([, s]) => gameTitle(s) !== "Cabeza Nova").map(([n]) => n);
  check(`...any one thing not standard, each law, piece, board and start on its own: Cabeza Nova (${others.length})`, others.length > 25 && wrong.length === 0, wrong.join(", "));
  check("...a setting of a rule that's off changes nothing: El Cabeza", gameTitle(one((s) => { s.shove = { onRolls: true, own: true, chain: true }; s.pivotPastEdge = true; s.holeSets = 2; })) === "El Cabeza");
}
// The user's own: "perfectly regular standard rules, except I switched up to Flacco for 1x3".
const flaco = standardSelections();
flaco.counts.flaco = 0; flaco.counts.block1x3 = 1;
check("a 1×3 Block for the Flaco: \"Cabeza Nova · 1×3 Block for Flaco\"", suggestName(flaco) === "Cabeza Nova · 1×3 Block for Flaco", suggestName(flaco));
check("...its line: No laws · 5 pieces · 10 × 10", describeSetup(flaco) === "No laws · 5 pieces · 10 × 10", describeSetup(flaco));
const flacoPunto = normalizeSelections({ ...flaco, laws: { ...flaco.laws, punto: true } });
check("...the same with Punto on (Cabeza Nova's default)", suggestName(flacoPunto) === "Cabeza Nova · 1×3 Block for Flaco", suggestName(flacoPunto));
check("Cabeza Nova's starting choices: \"Cabeza Nova · Punto\"", suggestName(defaultSelections()) === "Cabeza Nova · Punto", suggestName(defaultSelections()));
const all = setAllLaws(defaultSelections(), true);
all.rows = 12; all.cols = 12;
check("every rule on a 12 × 12 board: \"All rules · 12 × 12\"", suggestName(all) === "All rules · 12 × 12", suggestName(all));
const two = toggleLaw(toggleLaw(standardSelections(), "shoving"), "splitMovement");
check("two laws named: \"Orthogonal slide, Shoving +1\" (Shoving on Slides only brings Orthogonal slide)", suggestName(two) === "Orthogonal slide, Shoving +1", suggestName(two));
const many = standardSelections();
many.counts.codo = 2; many.counts.opa = 0; many.counts.turrito = 3;
check("many piece changes: the count instead (5, +2 Codo, +2 Turrito, no Opa: 8)", suggestName(many) === "Cabeza Nova · 8 pieces", suggestName(many));
const long = setAllLaws(defaultSelections(), false);
["diagonalSlide", "cantileverPivot"].forEach((k) => toggleLaw(long, k));
long.counts.codo = 1; long.rows = 14; long.cols = 15; long.missing = true; long.halfStart = true;
check("a name filled in never longer than 40", suggestName(long).length <= 40, suggestName(long));
// (User: "the keyboard comes up but you can't type anything": a filled-in
// name could be as long as a name may be, and nothing more went in.)
check("...so there's always room to write 20 more on the end of it", NAME_MAX - 40 >= 20, String(NAME_MAX));

/* ------------------------------------------------------------ the sphere's shape */

const rich = toggleLaw(toggleLaw(defaultSelections(), "blackHoleSquares"), "shoving");
rich.rows = 12; rich.cols = 11; rich.counts.zeta = 2; rich.random = true;
rich.missing = true; rich.missingCount = 2; fillSpots(rich, "missing");
rich.holeSets = 2; fillSpots(rich, "hole");
rich.holeSpots[0].random = false;
const sphere = toSphere(rich);
check("to the sphere's shape: its laws, roster, board", sphere.laws.shoving && sphere.matter.roster.zeta === 2 && sphere.topologies.rows === 12 && sphere.topologies.cols === 11 && sphere.matter.randomizeStart === true);
check("...its black holes (two sets, one placed by hand) and cut-out squares", sphere.blackHole.sets === 2 && sphere.blackHole.manual && sphere.blackHole.random === false && sphere.blackHole.second && sphere.missingSquare.count === 2 && sphere.missingSquare.spots.length === 2);
check("...and back, nothing lost", JSON.stringify(fromSphere(sphere)) === JSON.stringify(normalizeSelections(rich)), JSON.stringify(fromSphere(sphere)).slice(0, 200));

/* ------------------------------------------------------------ saved */

check("none saved to begin with", readPresets().length === 0);
const a = savePreset("Friday night", rich, { at: 1000 });
check("kept under its name", a && !a.replaced && readPresets().length === 1 && readPresets()[0].name === "Friday night");
const kept = JSON.parse(mem.get(PRESETS_KEY))[0];
check("...in the sphere's shape too (an older sphere reads that)", kept.selections && kept.selections.topologies.rows === 12 && kept.sel && kept.sel.rows === 12);
const b = savePreset("Flaco out", flaco, { at: 2000 });
check("a second, newest first", b && readPresets().map((p) => p.name).join("|") === "Flaco out|Friday night");
const c = savePreset("friday NIGHT", flaco, { at: 3000 });
check("the same name (any case) replaces it, its id kept", c && c.replaced && readPresets().length === 2 && c.entry.id === a.entry.id && sameRules(readPresets()[0].sel, flaco));
check("which saved one a game is (presetOf)", presetOf(flaco) && presetOf(flaco).name === "friday NIGHT" && !presetOf(std));
check("removed", removePreset(c.entry.id) && readPresets().length === 1 && readPresets()[0].name === "Flaco out");
// One the sphere kept before this (its shape only).
const old = JSON.parse(mem.get(PRESETS_KEY));
old.push({ id: "c-old", name: "Sphere's own", savedAt: 500, selections: toSphere(all) });
mem.set(PRESETS_KEY, JSON.stringify(old));
const oldOne = readPresets().find((p) => p.name === "Sphere's own");
check("one the sphere kept in its own shape reads the same", oldOne && sameRules(oldOne.sel, all));
check("a blank name takes the one filled in", savePreset("  ", all).entry.name === "All rules · 12 × 12");
const longest = "The one from the beach with the two black holes and no Opa!!";
check("a name of 60 kept whole", longest.length === NAME_MAX && savePreset(`${longest} and more`, flaco).entry.name === longest, savePreset(longest, flaco).entry.name);
removePreset(readPresets().find((p) => p.name === longest).id);

/* ------------------------------------------------------------ recent */

mem.delete(RECENT_KEY);
const rolled = toggleLaw(defaultSelections(), "blackHoleSquares");
noteRecent(std, 1); noteRecent(flaco, 2); noteRecent(rolled, 3);
check("the last games, newest first", readRecent().map((r) => r.at).join(",") === "3,2,1");
const rolledAgain = normalizeSelections(JSON.parse(JSON.stringify(rolled)));
rolledAgain.holeSpots = []; fillSpots(rolledAgain, "hole", true);
noteRecent(rolledAgain, 4);
check("the same rules again (their holes rolled elsewhere): once, first", readRecent().length === 3 && readRecent()[0].at === 4);
noteRecent(std, 5);
check("an older one played again moves up", readRecent().map((r) => r.at).join(",") === "5,4,2");
for (let i = 0; i < 6; i++) { const s = standardSelections(); s.rows = 6 + i; noteRecent(s, 10 + i); }
check(`never more than ${RECENT_MAX}`, readRecent().length === RECENT_MAX && readRecent()[0].sel.rows === 11);
const ready = readyToUse(rolled);
check("made ready to use: holes rolled at random are rolled again, placed ones stay", ready.holeSpots.length === 1 && ready.holeSpots[0].random === true);

/* ------------------------------------------------------------ the game on the board */

const pieces = createInitialPieces();
const plain = selectionOfGame({ laws: {}, pieces, missing: [], holes: [], rows: 10, cols: 10 });
check("the plain game read off the board is the standard game", isStandardGame(plain), rulesKey(plain).slice(0, 160));
const swapped = pieces.filter((p) => p.type !== "flaco");
const read1x3 = selectionOfGame({ laws: { punto: true }, pieces: [...swapped, { id: "b1", type: "block1x3", owner: "light" }, { id: "b2", type: "block1x3", owner: "dark" }], rows: 10, cols: 10 });
check("a 1×3 Block for the Flaco read off the board", read1x3.counts.flaco === 0 && read1x3.counts.block1x3 === 1 && read1x3.laws.punto && suggestName(read1x3) === "Cabeza Nova · 1×3 Block for Flaco", suggestName(read1x3));
const taken = selectionOfGame({ laws: {}, pieces: pieces.filter((p) => !(p.type === "opa" && p.owner === "dark")), rows: 10, cols: 10 });
check("a piece one side lost still counts (the most either side has)", taken.counts.opa === 1);
const cut = [{ row: 4, col: 3 }, mirrorCell(4, 3, 10, 10), { row: 5, col: 1 }, mirrorCell(5, 1, 10, 10)];
const holes = [{ row: 3, col: 6 }, mirrorCell(3, 6, 10, 10)];
const board = selectionOfGame({ laws: { blackHoleSquares: true, splitMovement: true, splitThree: true, threeActions: true, shoving: true, shoveOnRolls: true, shoveOwn: false, shoveChain: true }, pieces, missing: cut, holes, rows: 10, cols: 10 });
check("its cut-out squares, as placed (two pairs)", board.missing && board.missingCount === 2 && board.missingSpots.length === 2 && board.missingSpots.every((p) => !p.random) && board.missingSpots[0].row === 4 && board.missingSpots[0].col === 3);
check("its black holes, as placed (one set)", board.laws.blackHoleSquares && board.holeSets === 1 && board.holeSpots.length === 1 && board.holeSpots[0].row === 3 && board.holeSpots[0].col === 6);
check("Split movement with three pieces (the engine's both on)", board.laws.splitThree && !board.laws.splitMovement && board.laws.threeActions);
check("Shoving's settings from the engine's laws", board.shove.onRolls === true && board.shove.own === false && board.shove.chain === true);
const engine = lawsForEngine(board);
check("...and back to the engine's laws the same", engine.splitThree && engine.splitMovement && engine.shoveOnRolls && !engine.shoveOwn && engine.shoveChain);
// The choices it began with, while they're the game on the board.
const shuffled = standardSelections(); shuffled.random = true;
const game = { laws: {}, pieces, missing: [], holes: [], rows: 10, cols: 10 };
check("begun shuffled: kept as begun (what the board can't show)", setupOfGame(game, shuffled).random === true);
const other = toggleLaw(standardSelections(), "diagonalSlide");
check("begun with other rules than the board's: the board's", setupOfGame(game, other).laws.diagonalSlide === false && isStandardGame(setupOfGame(game, other)));
check("nothing begun: the board's", isStandardGame(setupOfGame(game, null)));

/* ------------------------------------------------------------ when */

const now = new Date(2026, 10, 29, 15, 0).getTime();
check("today", whenLabel(new Date(2026, 10, 29, 1, 0).getTime(), now) === "Today");
check("yesterday", whenLabel(new Date(2026, 10, 28, 23, 0).getTime(), now) === "Yesterday");
check("before that, the day", whenLabel(new Date(2026, 10, 27, 12, 0).getTime(), now) === "Nov 27", whenLabel(new Date(2026, 10, 27, 12, 0).getTime(), now));

// Swing past the edge (Cantilever pivot's switch): to the sphere and back,
// read off a game, and a game with it is another game than one without.
{
  const on = normalizeSelections({ ...defaultSelections(), laws: { ...defaultSelections().laws, cantileverPivot: true }, pivotPastEdge: true });
  check("Swing past the edge: to the sphere's shape and back", fromSphere(toSphere(on)).pivotPastEdge === true);
  check("...read off a game's laws", selectionOfGame({ laws: { cantileverPivot: true, pivotPastEdge: true }, pieces, rows: 10, cols: 10 }).pivotPastEdge === true);
  check("...a different game from the same without it", !sameRules(on, { ...on, pivotPastEdge: false }));
  // ...and the setting's third choice, Stop past the edge, the same way.
  const stop = normalizeSelections({ ...on, pivotPastEdge: false, pivotStopPastEdge: true });
  check("Stop past the edge: to the sphere's shape and back", fromSphere(toSphere(stop)).pivotStopPastEdge === true && fromSphere(toSphere(stop)).pivotPastEdge === false);
  check("...read off a game's laws", selectionOfGame({ laws: { cantileverPivot: true, pivotStopPastEdge: true }, pieces, rows: 10, cols: 10 }).pivotStopPastEdge === true);
  check("...a different game from Swing past the edge", !sameRules(on, stop));
}

console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
