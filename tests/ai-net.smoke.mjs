/* Hard at a one-turn search, from a game a player won against it (14 rows
   x 13 columns, ten pieces a side, every law; the replay code below is
   the game's own). Checked here:
   - endingLine (engine/ai.js), the exact "can this side end the game on
     its coming turn" Hard verifies its turns with, gives the same answer
     as generating every turn, at every position of the game, both sides;
   - at its 29th turn only two of its 2,576 turns hold, and endingLine
     finds exactly those two;
   - at its 28th turn the turn it played lets a net close (a threat no
     turn of its answers, the reply after), and the retreat that holds
     does not: opponentNet, the look one turn further Hard now takes;
   - a Cabeza beside one black hole is in reach of a one-square piece that
     can drop into the other (the threat walk used to cut it as too far);
   - a Cabeza beside a black hole whose far side is near its goal row is
     that much nearer home to the evaluation (its route goes through it);
   - the look one turn further sees a walk home coming: a reply that
     brings the other Cabeza within a turn of its goal row with nothing
     able to stop it is a net (user: "Teach Hard to see the walk-home
     coming"), and one still two turns out is not;
   - Medium's one-turn limit (oneTurnScoreMs; user: "Yes, retune Medium on
     big boards as you suggest"): where the first look can't score every
     turn in the time, the scoring stops early and the turn is played
     sooner; where it can, nothing is cut; and it never stops before
     Easy's whole time. */
import { setBoardDimensions, setActiveLaws, setBlackHoles, setMissingSquares, setOpeningTurn, maxStepsFor, moveCost, GOAL_ROW } from "../engine/constants.js";
import { legalMovesFor, applyShoves } from "../engine/rules.js";
import { generateTurns, endingLine, cabezaInDanger, cabezaThreats, evaluatePosition, _netCheck, findBestAiTurn, lastSearchInfo, AI_DIFFICULTY } from "../engine/ai.js";
import { decodeReplay, VANILLA_LAWS } from "../engine/replay.js";

let failures = 0;
const check = (label, ok, detail) => { if (!ok) failures++; console.log(`  ${ok ? "ok  " : "FAIL"} ${label}${!ok && detail ? " — " + detail : ""}`); };
const copy = (b) => b.map((p) => ({ ...p }));

const CODE = "ECR1.eyJ2IjoxLCJiIjpbMTQsMTNdLCJsIjpbInNwbGl0TW92ZW1lbnQiLCJzcGxpdFRocmVlIiwic2xpZGUiLCJibGFja0hvbGVTcXVhcmVzIiwiY2FudGlsZXZlclBpdm90IiwidGhyZWVBY3Rpb25zIiwic2hvdmluZyIsInB1bnRvIl0sInMiOjAsImgiOltbNCwxMF0sWzksMl1dLCJtIjpbXSwicCI6W1siZGFyay1ibG9jazJ4MyIsImJsb2NrMngzIiwiZGFyayIsMCw1LDEsMiwzXSxbImxpZ2h0LWJsb2NrMngzIiwiYmxvY2syeDMiLCJsaWdodCIsMTIsNywxLDIsM10sWyJkYXJrLWFyY29DaGljbyIsImFyY29DaGljbyIsImRhcmsiLDEsMiwzLDEsMiwiMCwwLDA7MCwwLDE7MSwwLDE7MiwwLDA7MiwwLDEiXSxbImxpZ2h0LWFyY29DaGljbyIsImFyY29DaGljbyIsImxpZ2h0IiwxMiw4LDMsMSwyLCIwLDAsMDswLDAsMTsxLDAsMTsyLDAsMDsyLDAsMSJdLFsiZGFyay1jcnVjZSIsImNydWNlIiwiZGFyayIsMCw4LDMsMiwxLCIxLDAsMDswLDEsMDsxLDEsMDsyLDEsMCJdLFsibGlnaHQtY3J1Y2UiLCJjcnVjZSIsImxpZ2h0IiwxMiwyLDMsMiwxLCIwLDAsMDsxLDAsMDsxLDEsMDsyLDAsMCJdLFsiZGFyay1yYXlvIiwicmF5byIsImRhcmsiLDAsMSwzLDEsMiwiMCwwLDA7MSwwLDA7MSwwLDE7MiwwLDEiXSxbImxpZ2h0LXJheW8iLCJyYXlvIiwibGlnaHQiLDEzLDksMywxLDIsIjAsMCwxOzEsMCwwOzEsMCwxOzIsMCwwIl0sWyJkYXJrLWNoYXRvIiwiY2hhdG8iLCJkYXJrIiwxLDExLDIsMSwyXSxbImxpZ2h0LWNoYXRvIiwiY2hhdG8iLCJsaWdodCIsMTIsMCwyLDEsMl0sWyJkYXJrLWNvZG8iLCJjb2RvIiwiZGFyayIsMCw2LDIsMiwxLCIwLDEsMDsxLDAsMDsxLDEsMCJdLFsibGlnaHQtY29kbyIsImNvZG8iLCJsaWdodCIsMTIsNSwyLDIsMSwiMCwwLDA7MCwxLDA7MSwwLDAiXSxbImRhcmstYmxvY2sxeDMiLCJibG9jazF4MyIsImRhcmsiLDEsMSwxLDEsM10sWyJsaWdodC1ibG9jazF4MyIsImJsb2NrMXgzIiwibGlnaHQiLDEyLDExLDEsMSwzXSxbImRhcmstYmxvY2sxeDMtMSIsImJsb2NrMXgzIiwiZGFyayIsMSwwLDEsMSwzXSxbImxpZ2h0LWJsb2NrMXgzLTEiLCJibG9jazF4MyIsImxpZ2h0IiwxMiwxMiwxLDEsM10sWyJkYXJrLWNhYmV6YSIsImNhYmV6YSIsImRhcmsiLDAsNCwxLDEsMV0sWyJsaWdodC1jYWJlemEiLCJjYWJlemEiLCJsaWdodCIsMTMsOCwxLDEsMV0sWyJkYXJrLXR1cnJpdG8iLCJ0dXJyaXRvIiwiZGFyayIsMCwxMSwxLDEsMV0sWyJsaWdodC10dXJyaXRvIiwidHVycml0byIsImxpZ2h0IiwxMywxLDEsMSwxXV0sImYiOiJkIiwidCI6WyIxNlNXIiwiMTNOLjE1Ti4xNU4iLCIyUy4xMlMuMTZFIiwiMTNOLjEzTi4xM1ciLCIxNFMuMTRTLjE0UyIsIjNOLjNOLjdOIiwiMFMuMFMuMTZFIiwiN3NsaWRlLVcuMTVOIiwiMFMuMEUuMkUiLCI3c2xpZGUtVy4xM1ciLCIwUy4yRS4xNlNXIiwiOU4uOUUuOUUiLCIxMFcuMTBTLjEwUyIsIjdzbGlkZS1FLjlOIiwiMTRFLjE2U1cuMTZTVyIsIjExTi4xMVcuMTFXIiwiOFMuMTBTLjEyVyIsIjExcGl2b3QtY3cuMTFXLjE5TiIsIjE0RS4xNEUuMTZTRSIsIjEzVy4xM1cuMTNXIiwiNkUuNlMuMTBwaXZvdC1jY3ciLCIxM3NsaWRlLUUuMTNOIiwiME4uNlMuNnBpdm90LWN3IiwiM3NsaWRlLVMuM1ciLCIxMEUuMTBFLjEwUyIsIjE1Vy4xNVMuMTVTIiwiOE4uMTBXLjEwUyIsIjE3RS4xN0UuMTdORSIsIjBzbGlkZS1OIiwiMTNzbGlkZS1TLjVOIiwiMTJFLjEyUy4xNkUiLCIxc2xpZGUtVy4xM0UiLCI4Uy44Uy44UyIsIjFzbGlkZS1XLjFOIiwiNEUuNFMuMTBFIiwiN3NsaWRlLU4iLCIxMFcuMTBwaXZvdC1jdy4xMHBpdm90LWN3IiwiMTdORS4xN04uMTdOIiwiMTBwaXZvdC1jY3cuMTBOLjEwRSIsIjE1c2xpZGUtTi4xN1MiLCIxMHBpdm90LWN3LjEwcGl2b3QtY3cuMTBTIiwiN3NsaWRlLVMuMU4iLCI4Uy40Uy4xMlMiLCI5c2xpZGUtTiIsIjBzbGlkZS1FIiwiNU4uN3NsaWRlLU4iLCIxNlNFLjE2U0UuMTZTIiwiNXNsaWRlLUUuMTlFIiwiMTZTRS4xNkUuMTZFIiwiMTdTVy4xOU4uMTlOIiwiNnNsaWRlLUUiLCIxM1cuMTlOIiwiNnBpdm90LWNjdy42c2xpZGUtUyIsIjE5Uy4xOVMuMTlXIiwiMTJTLjE2Vy4xNlciLCIxc2xpZGUtRS4xOVMiLCI0Vy40Uy40cGl2b3QtY3ciLCIxOXNsaWRlLVMuMTlXIiwiNnBpdm90LWN3LjE0c2xpZGUtTiIsIjE5VyJdLCJyIjoibCJ9";
const rec = decodeReplay(CODE);
function setup() {
  setBoardDimensions(rec.rows, rec.cols);
  setActiveLaws({ ...VANILLA_LAWS, ...rec.laws });
  setBlackHoles(rec.holes);
  setMissingSquares(rec.missing);
  setOpeningTurn(-1);
}
setup();
// The game played back: positions[t] is the board before turn t.
const positions = [];
{
  let board = copy(rec.start), player = rec.opener;
  for (let t = 0; t < rec.turns.length; t++) {
    positions.push({ pieces: copy(board), player });
    setOpeningTurn(t);
    let used = 0;
    for (const { pieceId, dir } of rec.turns[t]) {
      const piece = board.find((p) => p.id === pieceId);
      const move = legalMovesFor(board, piece, maxStepsFor(piece.type) - used)[dir];
      let next = board.map((p) => (p.id === piece.id ? move.candidate : p));
      if (move.shoves) next = applyShoves(next, move.shoves);
      if (move.crushes) next = next.filter((p) => p.id !== move.crushes.id);
      used += moveCost(move);
      board = next;
    }
    setOpeningTurn(-1);
    player = player === "dark" ? "light" : "dark";
  }
}
check("the game replays to its end (60 turns)", positions.length === 60);

// 1. endingLine against every turn generated, every position, both sides.
{
  let same = 0, n = 0, trues = 0;
  for (const pos of positions) {
    for (const side of ["dark", "light"]) {
      const exact = generateTurns(copy(pos.pieces), side).some((t) => t.endsGame);
      const fast = !!endingLine(pos.pieces, side);
      n++; if (exact) trues++; if (exact === fast) same++;
    }
  }
  check(`endingLine agrees with every turn generated (${same} of ${n}, ${trues} where the side could end it)`, same === n && trues > 0);
}

const label = (tu) => (tu.steps ? tu.steps.map((s) => `${s.pieceId.replace(/^(dark|light)-/, "")}:${s.dir}`) : tu.dirs.map((d) => `${tu.pieceId.replace(/^(dark|light)-/, "")}:${d}`)).join(" ");
function after(board, tu) {
  let cur = copy(board);
  const steps = tu.steps ? tu.steps.map((s) => ({ pieceId: s.pieceId, move: s.move })) : tu.moves.map((m) => ({ pieceId: tu.pieceId, move: m }));
  for (const s of steps) {
    const c = s.move.candidate;
    let next = cur.map((p) => (p.id === s.pieceId ? { ...p, row: c.row, col: c.col, w: c.w, h: c.h, z: c.z, vox: c.vox } : p));
    if (s.move.shoves) next = next.map((p) => { const sh = s.move.shoves.find((x) => x.id === p.id); return sh ? { ...p, row: sh.row, col: sh.col } : p; });
    if (s.move.crushes) next = next.filter((p) => p.id !== s.move.crushes.id);
    cur = next;
  }
  return cur;
}

// 2. The 29th turn (Hard is dark): two turns hold, both the Cruce's.
{
  const pos = positions[56];
  const holding = generateTurns(copy(pos.pieces), "dark").filter((tu) => !endingLine(after(pos.pieces, tu), "light")).map(label).sort();
  check("29th turn: exactly two turns hold, the Cruce's", holding.length === 2 && holding.every((l) => l.startsWith("cruce:W cruce:S cruce:pivot")), holding.join(" | "));
}

// 3. The 28th turn: the turn played lets a net close; the retreat doesn't.
{
  const pos = positions[54];
  const turns = generateTurns(copy(pos.pieces), "dark");
  const played = turns.find((tu) => label(tu) === "block1x3:S cabeza:W cabeza:W");
  const retreat = turns.find((tu) => label(tu) === "cabeza:N cabeza:NE cabeza:NE");
  check("28th turn: the turn played holds for one turn", played && !endingLine(after(pos.pieces, played), "light"));
  check("...but lets a net close (a threat no turn of Hard's answers)", played && _netCheck.opponentNet(after(pos.pieces, played), "dark", performance.now() + 60000) === true);
  check("the retreat north-east holds, and no net closes", retreat && !endingLine(after(pos.pieces, retreat), "light") && _netCheck.opponentNet(after(pos.pieces, retreat), "dark", performance.now() + 60000) === false);
}

// 4. Through a black hole: a Turrito beside one hole; the enemy Cabeza
// beside the other, far away. A piece rolling east into a hole comes out
// on the far hole's west side (rules.js), where the Cabeza stands.
{
  setBoardDimensions(10, 10);
  setActiveLaws({ ...VANILLA_LAWS, blackHoleSquares: true });
  setBlackHoles([{ row: 6, col: 2 }, { row: 3, col: 7 }]);
  setMissingSquares([]);
  const board = [
    { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 0, col: 0, w: 1, h: 1, z: 1 },
    { id: "dark-turrito", type: "turrito", owner: "dark", row: 6, col: 1, w: 1, h: 1, z: 1 },
    { id: "light-cabeza", type: "cabeza", owner: "light", row: 3, col: 6, w: 1, h: 1, z: 1 },
  ];
  // East into (6,2): out on (3,7)'s west side, (3,6): the Cabeza.
  const direct = legalMovesFor(board, board[1], 2).E;
  check("rolling east into the hole crushes the Cabeza beside the other (the rules)", !!(direct && direct.crushes && direct.crushes.id === "light-cabeza"));
  check("cabezaInDanger sees it", cabezaInDanger(copy(board), "light"));
  check("...and so does the check alert's list", cabezaThreats(board, "light").some((x) => x.attacker === "dark-turrito"));
}

// 5. A route through a black hole: Light's Cabeza (home is row 0) beside
// the hole at (8,1); stepping west into it brings it out at (1,9), one
// step from home. On foot it's eight rows away.
{
  setBoardDimensions(10, 10);
  setActiveLaws({ ...VANILLA_LAWS, threeActions: true, blackHoleSquares: true });
  setMissingSquares([]);
  const board = [
    { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 0, col: 0, w: 1, h: 1, z: 1 },
    { id: "light-cabeza", type: "cabeza", owner: "light", row: 8, col: 2, w: 1, h: 1, z: 1 },
  ];
  setBlackHoles([]);
  const onFoot = evaluatePosition(copy(board), "dark", undefined, "dark");
  setBlackHoles([{ row: 8, col: 1 }, { row: 1, col: 8 }]);
  const west = legalMovesFor(board, board[1], 3).W;
  check("(the rules: west into the hole, out at (1,9))", !!(west && west.teleports && west.candidate.row === 1 && west.candidate.col === 9));
  const throughHole = evaluatePosition(copy(board), "dark", undefined, "dark");
  check("the evaluation sees Light's Cabeza nearer home through the hole", throughHole < onFoot - 36, `${throughHole} vs ${onFoot}`);
  check("...but not home this turn (the hole ends its walk)", !endingLine(copy(board), "light"));
  setBlackHoles([]);
}

// 6. A walk home seen coming: Light's Cabeza four rows from home on an
// open board, nothing of Dark's anywhere near. Light walks three rows;
// then nothing Dark has can stop the last step.
{
  setBoardDimensions(10, 10);
  setActiveLaws({ ...VANILLA_LAWS, threeActions: true });
  setBlackHoles([]);
  setMissingSquares([]);
  const near = [
    { id: "dark-cabeza", type: "cabeza", owner: "dark", row: 0, col: 9, w: 1, h: 1, z: 1 },
    { id: "dark-turrito", type: "turrito", owner: "dark", row: 9, col: 0, w: 1, h: 1, z: 1 },
    { id: "light-cabeza", type: "cabeza", owner: "light", row: 4, col: 4, w: 1, h: 1, z: 1 },
  ];
  check("(no walk home this turn: four rows, three steps)", !endingLine(copy(near), "light"));
  check("a reply that brings it within a turn of home, unanswerable, is a net", _netCheck.opponentNet(copy(near), "dark", performance.now() + 60000) === true);
  const far = near.map((p) => (p.id === "light-cabeza" ? { ...p, row: 7 } : { ...p }));
  check("...and seven rows out, two turns away still, it isn't", _netCheck.opponentNet(copy(far), "dark", performance.now() + 60000) === false);
}

// 7. Medium's one-turn limit. The 29th turn again: 2,576 turns for Dark.
// A counting clock (each read of the time moves it on by a fixed step)
// says what fits "in time", the same on any machine: at 20 ms a read the
// first look can't score them all in Medium's 1.2 s (a read every 32
// turns: 1.6 s), at 2 ms it can. One turn deep only (maxDepth 1), no
// noise.
{
  setup();
  const pos = positions[56];
  const all = generateTurns(copy(pos.pieces), "dark");
  const keyOf = (tu) => (tu.steps ? tu.steps.map((st) => `${st.pieceId || st.piece.id}:${st.dir}`).join(",") : `${tu.pieceId || tu.piece.id}:${tu.dirs.join(">")}`);
  const legal = new Set(all.map(keyOf));
  const realNow = performance.now;
  const think = async (config, step) => {
    let clock = 0;
    performance.now = () => (clock += step);
    try {
      const turn = await findBestAiTurn(copy(pos.pieces), "dark", { ...AI_DIFFICULTY.medium, maxDepth: 1, jitter: 0, openingJitter: 0, ...config }, 0, 56);
      return { turn, scored: lastSearchInfo.scored, cut: lastSearchInfo.scoreCut, depth: lastSearchInfo.depth, clock };
    } finally {
      performance.now = realNow;
    }
  };
  const off = await think({ oneTurnScoreMs: 0 }, 20);
  const on = await think({ oneTurnScoreMs: 600 }, 20);
  check("without the limit the time itself cuts the scoring short", !off.cut && off.scored >= 32 && off.scored < all.length, `${off.scored} of ${all.length}`);
  check("with it the scoring stops sooner", on.cut && on.scored >= 32 && on.scored < off.scored, `${on.scored} against ${off.scored}`);
  check("...a legal turn is still played, one turn deep", !!on.turn && legal.has(keyOf(on.turn)) && on.depth === 1);
  check("...and sooner (the reply check's clock starts at the cut)", on.clock < off.clock, `${on.clock} against ${off.clock}`);
  const fits = await think({ oneTurnScoreMs: 600 }, 2);
  check("where every turn can be scored in the time, nothing is cut", !fits.cut && fits.scored === all.length, `${fits.scored} of ${all.length}`);
  const tiny = await think({ oneTurnScoreMs: 1 }, 20);
  const easyTime = await think({ oneTurnScoreMs: 0, timeBudgetMs: AI_DIFFICULTY.easy.timeBudgetMs }, 20);
  check("it never stops before Easy's whole time", tiny.cut && tiny.scored >= easyTime.scored - 32 && tiny.scored < on.scored, `${tiny.scored} against ${easyTime.scored} in Easy's time, ${on.scored} at 600 ms`);
  check("Medium has the limit; Easy and Hard don't", AI_DIFFICULTY.medium.oneTurnScoreMs > 0 && !AI_DIFFICULTY.easy.oneTurnScoreMs && !AI_DIFFICULTY.hard.oneTurnScoreMs);
}

console.log(failures ? `\nAI NET CHECKS FAILED (${failures})` : "\nAI NET CHECKS PASSED");
process.exit(failures ? 1 : 0);
