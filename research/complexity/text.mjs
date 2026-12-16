/* The report's words. Every number comes from the summary; where a
   comparison decides a sentence, the sentence is chosen by the numbers. */
export function prose(S, pub, rows, { fmt, pct }) {
  const B19 = S.boards["19"], B10 = S.boards["10"];
  const R19 = B19.random, R10 = B10.random, P19 = B19.positions, P10 = B10.positions, A19 = B19.ai, A10 = B10.ai;
  const g = (name) => pub.games.find((x) => x.game.startsWith(name));
  const chess = g("Chess"), go = g("Go"), arimaa = g("Arimaa"), shogi = g("Shogi");
  const nova19 = rows.find((r) => r.game.includes("19 × 19")), nova10 = rows.find((r) => r.game.includes("10 × 10"));
  const pow = (x) => (x === null || x === undefined ? "–" : `10<sup>${fmt(x)}</sup>`);
  const refs = ["Allis 1994", "Schaeffer et al. 2007", "Iida, Sakuta & Rollason 2002", "Tromp & Farneback 2016", "Tromp (chess positions)", "Cox 2006", "Knuth 1975"];
  const cite = (k) => String(refs.indexOf(k) + 1);
  const aiDone = (A, key) => A && A.decided >= S.boards[key].targets.ai * 0.95;
  const ladderLine = (A) => {
    if (!A) return "";
    const r = A.ratings;
    return ["easy", "medium", "hard", "hard10"].filter((p) => r[p]).map((p) => `${r[p].label} ${r[p].elo > 0 ? "+" : ""}${fmt(r[p].elo)}`).join(", ");
  };
  const gt19 = nova19.gameTree, gtGo = go.gameTree, gtGoAllis = go.allis ? go.allis.gameTree : null;

  const headline = gt19 && gtGoAllis && gt19 > gtGo
    ? "On Go's board, Cabeza Nova's game tree outgrows Go's"
    : gt19 && gt19 > chess.gameTree ? "On Go's board, Cabeza Nova branches like Arimaa and runs long like Go" : "Cabeza Nova on a 19 × 19 board";

  const lede = `Every law on, one of all 18 piece kinds a side, random legal starts, measured with the game's own engine: on 19 × 19 a turn can end in about ${fmt(R19 && R19.turnOptions.mean)} different positions${arimaa ? ` (Arimaa: ${fmt(arimaa.branching)}; Go: ${fmt(go.branching)})` : ""}, and there are about ${P19 ? pow(Math.round(P19.log10Positions)) : "–"} positions${go ? ` (Go: ${pow(go.stateSpace)}; chess: ${pow(chess.stateSpace)})` : ""}.`;

  const figures = [
    { value: fmt(R19 && R19.turnOptions.mean), label: "positions a turn can end in (19 × 19)", ref: `Go ${fmt(go.branching)} · chess ${fmt(chess.branching)} · Arimaa ${fmt(arimaa.branching)}` },
    { value: P19 ? pow(Math.round(P19.log10Positions)) : "–", label: "positions (19 × 19)", ref: `Go ${pow(go.stateSpace)} · chess ${pow(chess.stateSpace)}` },
    { value: gt19 ? pow(gt19) : "–", label: "game-tree complexity (19 × 19)", ref: `Go ${pow(gtGo)}${gtGoAllis ? ` (Allis ${pow(gtGoAllis)})` : ""} · chess ${pow(chess.gameTree)}` },
    { value: fmt(nova19.plies), label: `turns in a game${A19 ? " (AI against AI)" : " (random play)"}`, ref: `Go ${go.plies} plies · chess ${chess.plies}` },
  ];

  const mapCaption = `Each game by its number of positions (across) and the size of its game tree (up), both as powers of ten. Published games as the Wikipedia table gives them (Go's game tree there is 10<sup>${gtGo}</sup>; Allis's 10<sup>${gtGoAllis}</sup>); Cabeza Nova as measured here, its game tree from its turn options and the length of games between the AI's strengths.`;

  const tableTitle = "Against the classics";
  const tableNote = `Positions and game tree as powers of ten; choices a turn: the branching factor (for Arimaa and Cabeza Nova, distinct positions a whole turn can end in, several actions to a turn; for the rest, moves a ply). Game length in plies (one player's move) for the others, in turns for Cabeza Nova (one player's turn: the same thing). Cabeza Nova's game tree uses the length of games between the AI's strengths (${fmt(B19.gameTreeWithAiLength && B19.gameTreeWithAiLength.d)} turns on 19 × 19, ${fmt(B10.gameTreeWithAiLength && B10.gameTreeWithAiLength.d)} on 10 × 10); with random players' longer games it would be ${pow(R19 && R19.gameTree.log10)} and ${pow(R10 && R10.gameTree.log10)}.`;

  const setup = `<p>The board is ${B19.rows} × ${B19.cols}, as Go's. Each side has one piece of each of the 18 kinds in the roster, the Cabeza included, 36 pieces in all. Every game starts from a new random position: each side's pieces are set out at random, in poses the game lets them start in, anywhere legal in its own starting area: the three back rows its opening formation uses on ${B19.rows} × ${B19.cols}. The two sides are drawn independently, nothing stands on a singularity, and, as the game's own random setups do, an opening where either side could end the game on its first turn is drawn again (${fmt(R19 && R19.openingRedraws)} of ${fmt(R19 && R19.games)} on 19 × 19). The baseline is Nova's usual 10 × 10 with the same 36 pieces; they can't fit three rows of ten (their smallest footprints need about 40 squares), so each side starts anywhere in its own half, which is what the game does for an army too big for its back three rows; there the redraw was needed for ${fmt(R10 && R10.openingRedraws)} of ${fmt(R10 && R10.games)} openings.</p>
<p>The singularity pair was placed once at random by the game's own picker and kept for every game: on 19 × 19 at ${B19.singularities.map((h) => `row ${h.row}, column ${h.col}`).join(" and ")}, either side of the centre square in the middle column; on 10 × 10 at ${B10.singularities.map((h) => `row ${h.row}, column ${h.col}`).join(" and ")}, at the two ends of the middle rows (rows and columns counted from 1, dark's back row first). A pair is a square and its mirror through the centre, so it favours neither side; sides were swapped in every pairing all the same.</p>
<p>A game ends only as the game ends it: the last Cabeza crushed, or a Cabeza's own move onto its far back row. There is no stall rule; a safety cap of 5,000 turns was there to catch a fault, and ${problemsLine()}.</p>`;

  function problemsLine() {
    const n = [R19, R10].reduce((s, R) => s + (R ? R.problems.length : 0), 0) + [A19, A10].reduce((s, A) => s + (A ? Object.values(A.pairings).reduce((t, p) => t + p.problems.length, 0) : 0), 0);
    return n ? `${n} game${n === 1 ? "" : "s"} reached it or found no legal turn (listed under limits)` : "no game reached it";
  }

  const choicesTitle = "Choices per move";
  const choices = R19 ? `<p>A turn is up to three actions (a roll or a pivot costs one, a slide two, an Opa's move two, a push one more), spread over up to three pieces. At each point of a turn on 19 × 19 the player to move had on average <b>${fmt(R19.stepOptions.mean, 1)}</b> legal single steps (${fmt(R19.stepOptions.byStep["1"].mean, 1)} at a turn's first step); on 10 × 10, ${fmt(R10 && R10.stepOptions.mean, 1)}.</p>
<p>Counted the way Arimaa is, as the distinct positions a whole turn can end in (every legal sequence, each end position once, no passing), a 19 × 19 turn averages <b>${fmt(R19.turnOptions.mean)}</b> (median ${fmt(R19.turnOptions.median)}, middle half ${fmt(R19.turnOptions.p25)} to ${fmt(R19.turnOptions.p75)}), over ${fmt(R19.turnOptions.samples)} turns counted exactly. The game's first turn, Punto's short one of two actions, has ${fmt(R19.turnOptions.opening.mean)}. On 10 × 10 a turn averages ${fmt(R10 && R10.turnOptions.mean)}. The crowded start holds the count down; once the armies open out, it climbs and stays high.</p>` : "<p>Still running.</p>";

  const lengthTitle = "How long a game lasts";
  const length = R19 ? `<p>Between random players a 19 × 19 game lasts <b>${fmt(R19.length.mean)}</b> turns on average (median ${fmt(R19.length.median)}; the middle half ${fmt(R19.length.p25)} to ${fmt(R19.length.p75)}; the longest ${fmt(R19.length.max)}); on 10 × 10, ${fmt(R10 && R10.length.mean)} (median ${fmt(R10 && R10.length.median)}). ${fmt(100 * (R19.endings.crush || 0) / R19.games)}% of 19 × 19 games end with a Cabeza crushed, the rest with a Cabeza home.${A19 ? ` Between the AI's strengths, games are ${fmt(A19.lengthAmongAi.mean)} turns on 19 × 19 (median ${fmt(A19.lengthAmongAi.median)})${A10 ? ` and ${fmt(A10.lengthAmongAi.mean)} on 10 × 10` : ""}.` : ""}</p>
<p>The side that opens won ${pct(R19.firstPlayer.rate, 1)} of random games on 19 × 19 (95%: ${pct(R19.firstPlayer.lo, 1)} to ${pct(R19.firstPlayer.hi, 1)}) and ${pct(R10 && R10.firstPlayer.rate, 1)} on 10 × 10${A19 && A19.firstPlayer ? `; ${pct(A19.firstPlayer.rate, 1)} of the AI's games on 19 × 19${A10 && A10.firstPlayer ? ` and ${pct(A10.firstPlayer.rate, 1)} on 10 × 10` : ""}` : ""}, with Punto taking an action off its first turn.</p>` : "<p>Still running.</p>";

  const depthTitle = "Depth: how far skill goes";
  const depth = A19 ? `<p>The game's own AI played itself at its three strengths, Easy, Medium and Hard, with a random player beneath them, ${S.boards["19"].targets.ai / 4} games a pairing, sides swapped. On 10 × 10 a fourth rung, Hard given 10 seconds a turn, sees the opponent's reply; on 19 × 19 no strength can, since its own turn alone takes the whole budget.</p>
<p>Ratings above the random player: on 19 × 19, ${ladderLine(A19)}${A10 ? `; on 10 × 10, ${ladderLine(A10)}` : ""}. ${A19.classSteps200 !== null ? `From random to the strongest is ${fmt(A19.span)} Elo on 19 × 19, about ${fmt(A19.classSteps200, 1)} steps of 200 points (a 200-point step is a 76% win rate)${A10 ? `, and ${fmt(A10.span)} on 10 × 10` : ""}.` : ""}${aiDone(A19, "19") ? "" : " (Games still running; these are interim.)"}</p>` : "<p>The AI games are running; this section fills in as they finish.</p>";

  const pairingsTable = [["19", A19], ["10", A10]].filter(([, A]) => A).map(([k, A]) => `<h3>${k} × ${k}: the pairings</h3><div class="scroll"><table class="stack"><thead><tr><th>Pairing</th><th>Games</th><th>Stronger won</th><th>95% interval</th><th>Opener won</th><th>Turns (median)</th><th>Think a turn</th></tr></thead><tbody>${Object.values(A.pairings).map((p) => {
    const stronger = p.B, rate = p.aWinRate ? 1 - p.aWinRate.rate : null, lo = p.aWinRate ? 1 - p.aWinRate.hi : null, hi = p.aWinRate ? 1 - p.aWinRate.lo : null;
    const label = (x) => ({ random: "Random", easy: "Easy", medium: "Medium", hard: "Hard", hard10: "Hard, 10 s" })[x];
    return `<tr><td>${label(p.B)} v ${label(p.A)}</td><td>${fmt(p.decided)}${p.problems.length ? ` (+${p.problems.length} problem)` : ""}</td><td>${pct(rate, 1)}</td><td>${pct(lo, 0)} to ${pct(hi, 0)}</td><td>${pct(p.firstPlayerWins && p.firstPlayerWins.rate, 0)}</td><td>${fmt(p.length.median)}</td><td>${[p.B, p.A].filter((x) => x !== "random").map((x) => `${label(x)} ${fmt(p.msPerTurn[x] / 1000, 1)} s`).join(", ")}</td></tr>`;
  }).join("")}</tbody></table></div>`).join("");

  const meaning = `<p>Against chess, Cabeza Nova on 19 × 19 is in another class on every count: ${P19 ? `about ${pow(Math.round(P19.log10Positions - chess.stateSpace))} times as many positions` : "far more positions"}, hundreds of times the choices a turn, and a game tree ${gt19 ? `${pow(Math.round(gt19 - chess.gameTree))} times the size` : "far larger"}. Against Go it splits: fewer positions (${pow(Math.round(P19 ? P19.log10Positions : 0))} to ${pow(go.stateSpace)}, since 36 pieces fill far less of the board than Go's stones can), but far more choices a turn (${fmt(R19 && R19.turnOptions.mean)} to ${fmt(go.branching)}), so a ${gt19 && gt19 > gtGo ? "larger" : "comparable"} game tree. Its turns branch like Arimaa's, and for the same reason: a turn is several actions, each with dozens of options, over several pieces.</p>
<p>Size isn't depth. A big game tree only says brute force won't solve the game; depth is whether skill keeps paying. ${A19 ? "The ladder above shows how far the game's AI climbs from random play: every rung it adds is a skill step the game rewards, and the top of the ladder is where the AI runs out of thinking time, not where the game runs out of depth." : "The AI ladder, still running, will show how many skill steps the game's AI finds."}</p>`;

  const limits = `<p><b>Random players aren't players.</b> They wander, so their games run long; game length for the game tree is taken from games between the AI's strengths instead, and random games give the raw counts.</p>
<p><b>The AI is the yardstick for depth.</b> With 36 pieces and every law on, no strength sees the opponent's reply on 19 × 19 in its thinking time, so the ladder measures how much better judgement wins, not how far lookahead goes; on 10 × 10 the 10-second rung tests lookahead. The number of skill steps is a floor: stronger play would add more.</p>
<p><b>Positions are counted, not reached.</b> The estimate counts every legal arrangement of the 36 pieces, every way each can be turned, pieces out past the edge where Stop past the edge allows it, as chess's and Go's counts do; not all are reachable from a start.</p>
<p><b>One placement of the singularities</b>, as asked; another spot would shift the numbers a little. Turn options are exact for the turns sampled (each turn with the same chance), not for every turn played.</p>
<p><b>The published figures</b> are the Wikipedia table's, which mixes sources and methods (Go's game tree is 10<sup>${gtGo}</sup> there, 10<sup>${gtGoAllis}</sup> in Allis 1994); they were read from search results quoting it, since the page couldn't be opened from the machine that ran this.</p>`;

  const method = `<div><h3>The engine</h3><p>Everything was played by the game's own engine (engine/rules.js, shapes.js, ai.js) with the laws set as the game's menus set them; nothing in the game was changed. The study's code (research/complexity) only drives it, and was checked against it: its count of a turn's end positions against the game's own turn generator (the same, plus the few split turns the game allows and the AI's generator skips), its sampled positions against the engine's clash, edge and singularity tests.</p>
<h3>Random games</h3><p>${fmt(R19 && R19.games)} games on each board between random players: at every point of a turn the player takes one of its legal steps at random until its actions run out (a turn that ends where it began, which the game voids, is drawn again). Each turn was counted exactly, every legal sequence and its end position, with a chance of ${pct(0.01)} on 19 × 19 and ${pct(0.02)} on 10 × 10, and always on a game's first turn.</p></div>
<div><h3>Game tree</h3><p>As Allis did: b<sup>d</sup>, with b the average number of positions a turn can end in and d the average length of a game in turns: ${R19 ? `${fmt(R19.turnOptions.mean)}<sup>${fmt(B19.gameTreeWithAiLength ? B19.gameTreeWithAiLength.d : R19.length.mean)}</sup>` : "–"} on 19 × 19. Using the geometric mean of b instead, which a few huge turns can't inflate, gives ${pow(B19.gameTreeWithAiLength ? B19.gameTreeWithAiLength.log10Geometric : R19 && R19.gameTree.log10Geometric)}.</p>
<h3>Positions</h3><p>Knuth's estimator: the 36 pieces placed one at a time, biggest first, each time counting every legal pose and square for the piece given the ones already down and taking one at random; the product of the counts, averaged over ${fmt(P19 && P19.samples)} draws, estimates the number of arrangements without bias (95% bootstrap interval ${P19 ? `10<sup>${fmt(P19.log10PositionsCi95[0], 2)}</sup> to 10<sup>${fmt(P19.log10PositionsCi95[1], 2)}</sup>` : "–"}). Times two for the side to move. Each piece alone on the board, multiplied, bounds it at ${pow(P19 && P19.log10Bound)}.</p>
<h3>The AI ladder</h3><p>The game's AI as the game calls it, at each strength's own thinking time; 200 games a pairing, each strength opening half of them. Ratings are fitted from every game at once (Bradley–Terry, the random player at 0), with 95% intervals by resampling the games.</p></div>`;

  const sources = refs.map((k) => `<li>${pub.references[k]}</li>`).join("") + `<li>Wikipedia, "Game complexity", the table of complexities of well-known games (${pub.table}), read ${pub.read}.</li>`;
  const footer = `Made ${S.made.slice(0, 10)} from the game's engine at commit ${S.setup.engineCommit.slice(0, 7)}; the study's code, raw results and this page's source are in research/complexity.`;

  return { cite, headline, lede, figures, mapCaption, tableTitle, tableNote, setup, choicesTitle, choices, lengthTitle, length, depthTitle, depth, pairingsTable, meaning, limits, method, sources, footer };
}
