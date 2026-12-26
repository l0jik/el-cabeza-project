/* Closed corners (user: "Add rules toggle switch for Cabeza pieces allowed /
   not allowed to move diagonally between pieces touching at their
   corners"). Off, the default, a Cabeza steps onto any open square beside
   it, as it always did; on, not diagonally between two pieces, one on each
   of the two squares beside the step. Checked here:
   - the rule itself (engine/rules.js closedCorner, legalCabezaSteps): off
     and on, one of the two squares open, a missing square, a piece's
     overhang, a step into a singularity, and every other piece's moves
     left alone;
   - the computer follows it: its turns, the exact "can this side end the
     game this turn" (endingLine), the evaluation's walk home, the check
     alert's safe squares;
   - the refusal has a reason (engine/why-not.js): for a tap on the square,
     and among a boxed-in Cabeza's;
   - replay codes carry it, and a code from before it plays as it did;
   - the menus' choices: off by default, on with All rules, named in a
     game's summary, kept by presets and the Futuris sphere's shape. */
import { setBoardDimensions, setActiveLaws, setBlackHoles, setMissingSquares, setOpeningTurn, ACTIVE_LAWS, slideKey } from "../engine/constants.js";
import { legalMovesFor, legalCabezaSteps, closedCorner } from "../engine/rules.js";
import { generateTurns, endingLine, evaluatePosition, cabezaEscapes } from "../engine/ai.js";
import { whyNoMove, whyNotCorner } from "../engine/why-not.js";
import { VANILLA_LAWS, encodeReplay, decodeReplay, checkReplay } from "../engine/replay.js";
import { LAW_OPTIONS, RULE_LAWS, defaultSelections, standardSelections, normalizeSelections, toggleLaw, allLawsOn, setAllLaws, lawsForEngine, variantsOf } from "../themes/rules-selections.js";
import { selectionOfGame, suggestName, toSphere, fromSphere } from "../themes/presets.js";

let failures = 0;
const check = (label, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? "ok  " : "FAIL"} ${label}${!ok && detail !== undefined ? " — " + (typeof detail === "string" ? detail : JSON.stringify(detail)) : ""}`); };
const P = (id, type, owner, row, col, extra = {}) => ({ id, type, owner, row, col, w: 1, h: 1, z: 1, ...extra });
const copy = (b) => b.map((p) => ({ ...p }));
const laws = (extra = {}) => { setActiveLaws({ ...VANILLA_LAWS, ...extra }); };
const plain = () => { setBoardDimensions(10, 10); setBlackHoles([]); setMissingSquares([]); setOpeningTurn(-1); laws(); };
const steps = (board, id) => Object.keys(legalCabezaSteps(board, board.find((p) => p.id === id))).sort().join(" ");

// ---- 1. The rule. Light's Cabeza on (5,5), a piece north of it and a
// piece east of it: they touch at the corner a step north-east crosses.
plain();
const pair = [P("lc", "cabeza", "light", 5, 5), P("n", "turrito", "dark", 4, 5), P("e", "turrito", "light", 5, 6), P("dc", "cabeza", "dark", 5, 0)];
check("the law is off unless chosen", ACTIVE_LAWS.closedCorners === false && VANILLA_LAWS.closedCorners === false);
check("off: the Cabeza steps between them, as it always did", steps(pair, "lc") === "NE NW S SE SW W", steps(pair, "lc"));
check("...and nothing is called a closed corner", closedCorner(pair, pair[0], -1, 1) === null);
laws({ closedCorners: true });
check("on: not between them; every other step as before", steps(pair, "lc") === "NW S SE SW W", steps(pair, "lc"));
{
  const two = closedCorner(pair, pair[0], -1, 1);
  check("...the two pieces that close the corner, either side's", !!two && two.map((p) => p.id).sort().join() === "e,n");
  check("...a straight step crosses no corner", closedCorner(pair, pair[0], -1, 0) === null && closedCorner(pair, pair[0], 0, 1) === null);
}
check("one of the two squares open: the step is allowed", steps(pair.filter((p) => p.id !== "e"), "lc").includes("NE") && steps(pair.filter((p) => p.id !== "n"), "lc").includes("NE"));
{
  // A missing square beside the step closes nothing (nor the edge, nor a singularity).
  setMissingSquares([{ row: 5, col: 6 }]);
  check("a missing square is not a piece: the corner is open", steps(pair.filter((p) => p.id !== "e"), "lc").includes("NE"));
  setMissingSquares([]);
}
{
  // A Rayo lying east-west on row 4: cubes on (4,4) and (4,5), its last one
  // held up over (4,6), nothing on the ground there. A Cabeza on (5,6)
  // stepping north-east to (4,7), a piece on (5,7): the square under the
  // overhang isn't a piece's, so the corner is open.
  const rayo = { id: "ry", type: "rayo", owner: "dark", row: 4, col: 4, w: 3, h: 1, z: 2, vox: "0,0,0;1,0,0;1,0,1;2,0,1" };
  const board = [P("lc", "cabeza", "light", 5, 6), rayo, P("e", "turrito", "dark", 5, 7), P("dc", "cabeza", "dark", 9, 0)];
  check("a piece's overhang closes nothing (only a cube at the Cabeza's level)", steps(board, "lc").includes("NE") && steps(board, "lc").includes("N"), steps(board, "lc"));
  const solid = board.map((p) => (p.id === "ry" ? P("ry", "turrito", "dark", 4, 6) : p));
  check("...a cube standing there does", !steps(solid, "lc").includes("NE"), steps(solid, "lc"));
}
{
  // A step into a singularity between the two is a step between them.
  laws({ closedCorners: false, blackHoleSquares: true });
  setBlackHoles([{ row: 4, col: 6 }, { row: 5, col: 3 }]);
  const off = legalCabezaSteps(pair, pair[0]).NE;
  check("off: north-east into the singularity there, and out the far one", !!off && off.teleports === true, off);
  laws({ closedCorners: true, blackHoleSquares: true });
  check("on: not into it between the two", !legalCabezaSteps(pair, pair[0]).NE);
  setBlackHoles([]);
}
{
  // The rule is the Cabeza's: a Turrito still slides between the two.
  laws({ closedCorners: true, diagonalSlide: true });
  const board = pair.map((p) => (p.id === "lc" ? P("t", "turrito", "light", 5, 5) : p)).concat(P("lc", "cabeza", "light", 9, 9));
  check("another piece's diagonal slide is left alone", !!legalMovesFor(board, board[0], 2)[slideKey("NE")]);
}

// ---- 2. The computer. Light's Cabeza a step from home (row 0): the
// squares ahead of it taken but one, north-east, between a piece north of
// it and a piece east of it.
plain();
const home = [
  P("lc", "cabeza", "light", 1, 5),
  P("w3", "turrito", "dark", 0, 3), P("w4", "turrito", "dark", 0, 4), P("w5", "turrito", "dark", 0, 5),
  P("e", "turrito", "dark", 1, 6),
  P("dc", "cabeza", "dark", 5, 0),
];
const endsIt = (board, side) => generateTurns(copy(board), side).some((tu) => tu.endsGame);
check("off: it walks home through the corner (its turns, and endingLine)", endsIt(home, "light") && !!endingLine(home, "light"));
const evalOff = evaluatePosition(copy(home), "dark", undefined, "light");
laws({ closedCorners: true });
check("on: no turn of its ends the game", !endsIt(home, "light"));
check("...and endingLine says the same", endingLine(home, "light") === null);
const evalOn = evaluatePosition(copy(home), "dark", undefined, "light");
check("the evaluation sees the walk home off, and none on", evalOff < -10000 && evalOn > -10000, { evalOff, evalOn });
check("the check alert's squares leave the closed one out", !cabezaEscapes(home, "lc", 2).some((s) => s.row === 0 && s.col === 6));
{
  // endingLine against every turn generated, both ways, on boards where
  // corners matter: pieces scattered round a Cabeza near home.
  let same = 0, n = 0, differ = 0;
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let g = 0; g < 60; g++) {
    const taken = new Set(["2,4"]);
    const board = [P("lc", "cabeza", "light", 2, 4), P("dc", "cabeza", "dark", 9, 9)];
    for (let k = 0; k < 9; k++) {
      const row = Math.floor(rnd() * 3), col = 2 + Math.floor(rnd() * 6), key = `${row},${col}`;
      if (taken.has(key)) continue;
      taken.add(key);
      board.push(P(`x${k}`, "turrito", k % 2 ? "dark" : "light", row, col));
    }
    const ans = {};
    for (const on of [false, true]) {
      laws({ closedCorners: on, threeActions: true });
      const exact = endsIt(board, "light"), fast = !!endingLine(board, "light");
      n++; if (exact === fast) same++;
      ans[on] = exact;
    }
    if (ans.false !== ans.true) differ++;
  }
  check(`endingLine agrees with every turn generated, the law off and on (${same} of ${n}; the law changed the answer on ${differ} boards)`, same === n && differ > 0);
}

// ---- 3. Why not. The note for a tap on the square, and a boxed-in Cabeza.
plain();
laws({ closedCorners: true });
{
  const r = whyNotCorner(home, home[0], "NE", 2);
  check("a tap on the square the rule refuses: a closed corner, the two pieces named, the X on the square aimed at",
    !!r && r.code === "closedCorner" && r.kind === "step" && r.blockers.map((b) => b.id).sort().join() === "e,w5" && JSON.stringify(r.cells) === "[[0,6]]", r);
  check("...not for a straight step, a square with a piece on it, or with no action left",
    whyNotCorner(home, home[0], "W", 2) === null && whyNotCorner(home, home[0], "N", 2) === null && whyNotCorner(home, home[0], "NE", 0) === null);
  // In the board's corner, a piece east and a piece south: only south-east is open, and closed.
  const boxed = [P("lc", "cabeza", "light", 9, 0), P("a", "turrito", "dark", 8, 0), P("b", "turrito", "dark", 9, 1), P("dc", "cabeza", "dark", 0, 9)];
  const why = whyNoMove(boxed, boxed[0], 2);
  check("a Cabeza the rule boxes in: boxed, a closed corner among the reasons", !!why && why.code === "boxed" && why.reasons.some((x) => x.code === "closedCorner") && why.reasons.some((x) => x.code === "edge") && why.reasons.some((x) => x.code === "inTheWay"), why);
  laws();
  check("off: no such reason, and it has its move", whyNotCorner(home, home[0], "NE", 2) === null && whyNoMove(boxed, boxed[0], 2) === null);
}

// ---- 4. Replay codes.
{
  const rec = (on) => ({ rows: 10, cols: 10, laws: { ...VANILLA_LAWS, closedCorners: on }, holes: [], missing: [], start: copy(home), opener: "light", turns: [[{ pieceId: "lc", dir: "NE" }]], winner: "light" });
  const code = encodeReplay(rec(true)), back = decodeReplay(code);
  check("a code carries the law", !!back && back.laws.closedCorners === true);
  const before = decodeReplay(encodeReplay(rec(false)));
  check("a code without it has it off (as every code from before it)", !!before && before.laws.closedCorners === false);
  const off = checkReplay(rec(false)), on = checkReplay(rec(true));
  check("the step replays under the game's own rules: off, it's the winning move", off.ok === true && !!off.final.won && off.final.won.winner === "light", off.final && off.final.won);
  check("...on, it's caught as a move that doesn't fit", on.ok === false && on.bad === 0, on);
  plain();
}

// ---- 5. The menus' choices.
{
  const opt = LAW_OPTIONS.find((l) => l.key === "closedCorners");
  check("a rule in every menu's list, off by default", !!opt && !opt.def && !opt.board && RULE_LAWS.includes(opt) && opt.name === "Closed corners");
  check("off in a custom setup's defaults and in the standard game", defaultSelections().laws.closedCorners === false && standardSelections().laws.closedCorners === false);
  const old = defaultSelections(); delete old.laws.closedCorners;
  check("a save from before the rule: off", normalizeSelections(old).laws.closedCorners === false);
  const sel = defaultSelections();
  check("off: the engine is told so", lawsForEngine(sel).closedCorners === false);
  toggleLaw(sel, "closedCorners");
  check("its switch turns it on for the engine", sel.laws.closedCorners === true && lawsForEngine(sel).closedCorners === true);
  check("...and it's named among the game's rules", variantsOf(sel).some((g) => g.key === "laws" && g.keys.includes("closedCorners") && g.items.includes("Closed corners")));
  const all = setAllLaws(defaultSelections(), true);
  check("All rules turns it on with the rest", all.laws.closedCorners === true && allLawsOn(all));
  all.laws.closedCorners = false;
  check("...and isn't all of them without it", !allLawsOn(all));
  check("All rules off: off", setAllLaws(setAllLaws(defaultSelections(), true), false).laws.closedCorners === false);
  const game = selectionOfGame({ laws: { ...VANILLA_LAWS, closedCorners: true }, pieces: [] });
  check("read back off a game on the board", game.laws.closedCorners === true);
  check("a setup with it alone is named for it", /Closed corners/.test(suggestName(sel)), suggestName(sel));
  check("kept through the Futuris sphere's shape and back", toSphere(sel).laws.closedCorners === true && fromSphere(toSphere(sel)).laws.closedCorners === true);
}

console.log(failures ? `\nCLOSED CORNERS CHECKS FAILED (${failures})` : "\nCLOSED CORNERS CHECKS PASSED");
process.exit(failures ? 1 : 0);
