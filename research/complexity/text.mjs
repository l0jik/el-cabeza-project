/* The report's words. Every number comes from the summary; where a
   comparison decides a sentence, the sentence is chosen by the numbers.
   Three setups: the standard game (key "std": Nova as a new game starts,
   every law off) and the full roster with every law on, on Nova's
   10 x 10 ("10") and on Go's 19 x 19 ("19"). */
export function prose(S, pub, rows, { fmt, pct, budgets }) {
  const B19 = S.boards["19"], B10 = S.boards["10"], BS = S.boards.std;
  const R19 = B19.random, R10 = B10.random, RS = BS.random;
  const P19 = B19.positions, P10 = B10.positions, PS = BS.positions;
  const A19 = B19.ai, AS = BS.ai;
  const g = (name) => pub.games.find((x) => x.game.startsWith(name));
  const chess = g("Chess"), go = g("Go"), arimaa = g("Arimaa"), checkers = g("Checkers"), othello = g("Othello");
  const row = (key) => rows.find((r) => r.key === key);
  const n19 = row("19"), n10 = row("10"), nS = row("std");
  // (Exponents without thousands separators: 10^2536, not 10^2,536.)
  const exp = (x, d) => (x === null || x === undefined || !Number.isFinite(x) ? null : Number(x).toFixed(d));
  const pow = (x) => (exp(x, 0) === null ? "–" : `10<sup>${exp(x, 0)}</sup>`);
  const powR = pow;
  const pow1 = (x) => (exp(x, 1) === null ? "–" : `10<sup>${exp(x, 1)}</sup>`);
  const refs = ["Allis 1994", "Schaeffer et al. 2007", "Iida, Sakuta & Rollason 2002", "Tromp & Farneback 2016", "Tromp (chess positions)", "Cox 2006", "Knuth 1975"];
  const cite = (k) => String(refs.indexOf(k) + 1);
  const LABEL = { random: "Random", easy: "Easy", medium: "Medium", hard: "Hard", hard10: "Hard with 10 s" };
  const ORDER = ["random", "easy", "medium", "hard", "hard10"];
  const signed = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v))}`;
  const aiDone = (A, key) => A && A.decided >= S.boards[key].targets.ai * 0.95;
  const ladderLine = (A) => (A ? ORDER.slice(1).filter((p) => A.ratings[p]).map((p) => `${LABEL[p]} ${signed(A.ratings[p].elo)}`).join(", ") : "");
  // A strength's think time and search depth a turn, averaged over its pairings.
  const avgOf = (A, pl, field) => {
    const v = Object.values(A.pairings).map((p) => p[field] && p[field][pl]).filter((x) => Number.isFinite(x));
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const secs = (ms) => (Number.isFinite(ms) ? `${fmt(ms / 1000, ms < 1000 ? 2 : ms < 10000 ? 1 : 0)} s` : "–");
  const pairing = (A, a, b) => A && (A.pairings[`${a}-${b}`] || A.pairings[`${b}-${a}`]);
  // How often the stronger of a pairing won (stronger: later in ORDER), with its interval.
  const strongerWon = (p) => {
    if (!p || !p.aWinRate) return null;
    const aStronger = ORDER.indexOf(p.A) > ORDER.indexOf(p.B);
    return aStronger ? { rate: p.aWinRate.rate, lo: p.aWinRate.lo, hi: p.aWinRate.hi } : { rate: 1 - p.aWinRate.rate, lo: 1 - p.aWinRate.hi, hi: 1 - p.aWinRate.lo };
  };
  const bS = RS ? RS.turnOptions.mean : null;
  const b19 = R19 ? R19.turnOptions.mean : null;
  const gt19 = n19.gameTree, gtS = nS.gameTree, gtGo = go.gameTree, gtGoAllis = go.allis ? go.allis.gameTree : null;

  /* ---------- the top of the page ---------- */
  const asPlayed = !bS ? "" : Math.abs(bS - chess.branching) / chess.branching < 0.25 ? "As many choices as chess" : bS > chess.branching ? "More choices a turn than chess" : "Fewer choices a turn than chess";
  const stretch = !gt19 ? "" : gt19 > gtGo ? "at full stretch, a game tree beyond Go's" : gtGoAllis && gt19 > gtGoAllis ? "at full stretch, a game tree beyond Allis's Go" : "at full stretch, a game tree short of Go's";
  const headline = asPlayed && stretch ? `${asPlayed}; ${stretch}` : "How complex Cabeza Nova is";

  const lede = `Measured with the game's own engine, three ways: the standard game, as a new game starts (10 × 10, five pieces a side, every law off); and at full stretch, every law on and one of each of the 18 piece kinds a side, on Nova's 10 × 10 and on Go's 19 × 19. As it's played, a turn can end in about ${fmt(bS)} different positions (chess: ${fmt(chess.branching)} moves a ply)${AS ? ` and the AI's games last about ${fmt(AS.lengthAmongAi.mean)} turns (chess: ${chess.plies} plies)` : ""}. At full stretch on 19 × 19, a turn can end in about ${fmt(b19)} (Arimaa: ${fmt(arimaa.branching)}; Go: ${fmt(go.branching)}), and there are about ${powR(P19 && P19.log10Positions)} positions (Go: ${pow(go.stateSpace)}).`;

  const lengthLabel = (A) => (A ? "turns in a game (AI against AI)" : "turns in a game (random play)");
  const figGroups = [
    { title: "The standard game", figures: [
      { value: fmt(bS), label: "positions a turn can end in", ref: `chess ${fmt(chess.branching)} moves a ply` },
      { value: powR(PS && PS.log10Positions), label: "positions", ref: `checkers ${pow(checkers.stateSpace)} · chess ${pow(chess.stateSpace)}` },
      { value: gtS ? pow(gtS) : "–", label: "game-tree complexity", ref: `Othello ${pow(othello.gameTree)} · chess ${pow(chess.gameTree)}` },
      { value: fmt(nS.plies), label: lengthLabel(AS), ref: `chess ${chess.plies} plies` },
    ] },
    { title: "Full stretch on 19 × 19", figures: [
      { value: fmt(b19), label: "positions a turn can end in", ref: `Arimaa ${fmt(arimaa.branching)} · Go ${fmt(go.branching)}` },
      { value: powR(P19 && P19.log10Positions), label: "positions", ref: `Go ${pow(go.stateSpace)} · chess ${pow(chess.stateSpace)}` },
      { value: gt19 ? pow(gt19) : "–", label: "game-tree complexity", ref: `Go ${pow(gtGo)}${gtGoAllis ? ` (Allis ${pow(gtGoAllis)})` : ""}` },
      { value: fmt(n19.plies), label: lengthLabel(A19), ref: `Go ${go.plies} plies${go.allis ? ` (Allis ${go.allis.plies})` : ""}` },
    ] },
  ];

  const mapCaption = `Each game by its number of positions (across) and the size of its game tree (up), both as powers of ten. Published games as the Wikipedia table gives them (Go's game tree there is 10<sup>${gtGo}</sup>; Allis's 10<sup>${gtGoAllis}</sup>). Cabeza Nova's three setups as measured here, each game tree from the setup's turn options and the length of its games between the AI's strengths${A19 && AS ? "" : " (random players' where the AI games are still running)"}; the 10 × 10 full roster, which had no AI ladder, from random players' games.`;

  /* ---------- the comparison table ---------- */
  const tableTitle = "Against the classics";
  const tableNote = `Positions and game tree as powers of ten; choices a turn: the branching factor (for Arimaa and Cabeza Nova, distinct positions a whole turn can end in, several actions to a turn; for the rest, moves a ply). Game length in plies (one player's move) for the others, in turns for Cabeza Nova (one player's turn: the same thing). Cabeza Nova's game trees use the length of games between the AI's strengths: ${fmt(BS.gameTreeWithAiLength && BS.gameTreeWithAiLength.d)} turns in the standard game, ${fmt(B19.gameTreeWithAiLength && B19.gameTreeWithAiLength.d)} on 19 × 19; with random players' longer games they would be ${pow(RS && RS.gameTree.log10)} and ${pow(R19 && R19.gameTree.log10)}. The 10 × 10 full roster had no AI ladder, so its game tree comes from random players' games (${fmt(R10 && R10.length.mean)} turns), which run long and overstate it. The standard game's positions count each piece only where its own rolls can take it; with every placement allowed, ${pow1(PS && PS.everyPlacement ? PS.everyPlacement.log10Positions : null)}.`;

  /* ---------- the setups ---------- */
  const problems = [
    ...[["the 19 × 19 full roster", R19], ["the 10 × 10 full roster", R10], ["the standard game", RS]].flatMap(([where, R]) => (R ? R.problems.map((p) => ({ ...p, where, kind: "random" })) : [])),
    ...[["19 × 19", A19], ["the standard game", AS]].flatMap(([where, A]) => (A ? Object.values(A.pairings).flatMap((p) => p.problems.map((q) => ({ ...q, where, kind: `${LABEL[p.B]} v ${LABEL[p.A]}` }))) : [])),
  ];
  const capped = problems.filter((p) => p.ending === "cap"), stuck = problems.filter((p) => p.ending === "stuck");
  const problemsLine = problems.length
    ? `${capped.length ? `${capped.length} game${capped.length === 1 ? "" : "s"} reached it` : "no game reached it"}${stuck.length ? `; ${stuck.length} stopped where the side to move had no legal turn (see the limits below)` : ""}`
    : "no game reached it";

  const setup = `<p><b>The standard game</b> is Nova as a new game starts: ${BS.rows} × ${BS.cols}, five pieces a side (Opa, Chato, Flaco, Cabeza and Turrito) in the standard opening, and every law off. A turn moves one piece, one or two rolls; there are no slides, pushes, pivots, singularities or Punto. Every game starts from the same opening.</p>
<p><b>At full stretch</b> every law is on, as listed, and each side has one piece of each of the 18 kinds in the roster, the Cabeza included: 36 pieces in all. Every game starts from a new random position: each side's pieces set out at random, in poses the game lets them start in, anywhere legal in its own starting area. On ${B19.rows} × ${B19.cols}, Go's board, that is the three back rows the opening formation uses. On Nova's 10 × 10 the 36 pieces can't fit three rows of ten (their smallest footprints need about 40 squares), so each side starts anywhere in its own half, which is what the game does for an army too big for its back three rows. The two sides are drawn independently, nothing stands on a singularity, and, as the game's own random setups do, an opening where either side could end the game on its first turn is drawn again: ${R19 && R19.openingRedraws ? `${fmt(R19.openingRedraws)} times` : "never"} in ${fmt(R19 && R19.games)} games on 19 × 19, ${fmt(R10 && R10.openingRedraws)} times in ${fmt(R10 && R10.games)} on 10 × 10, where the halves touch.</p>
<p>The singularity pair was placed once at random by the game's own picker and kept for every game: on 19 × 19 at ${B19.singularities.map((h) => `row ${h.row}, column ${h.col}`).join(" and ")}, either side of the centre square in the middle column; on 10 × 10 at ${B10.singularities.map((h) => `row ${h.row}, column ${h.col}`).join(" and ")}, at the two ends of the middle rows (rows and columns counted from 1, dark's back row first). A pair is a square and its mirror through the centre, so it favours neither side; sides were swapped in every pairing all the same.</p>
<p>A game ends only as the game ends it: the last Cabeza crushed, or a Cabeza's own move onto its far back row. There is no stall rule; a safety cap of 5,000 turns was there to catch a fault, and ${problemsLine}.</p>`;

  /* ---------- choices ---------- */
  const choicesTitle = "Choices per move";
  const choices = R19 && RS ? `<p>A turn of the standard game moves one piece, one or two rolls. At full stretch a turn is up to three actions (a roll or a pivot costs one, a slide two, an Opa's move two, a push one more), spread over up to three pieces. At each point of a turn the player to move had on average <b>${fmt(RS.stepOptions.mean, 1)}</b> legal single steps in the standard game, ${fmt(R10 && R10.stepOptions.mean, 1)} on the 10 × 10 full roster and <b>${fmt(R19.stepOptions.mean, 1)}</b> on 19 × 19 (${fmt(R19.stepOptions.byStep["1"].mean, 1)} at a turn's first step).</p>
<p>Counted the way Arimaa is, as the distinct positions a whole turn can end in (every legal sequence, each end position once, no passing), a turn of the standard game averages <b>${fmt(bS)}</b> (median ${fmt(RS.turnOptions.median)}; middle half ${fmt(RS.turnOptions.p25)} to ${fmt(RS.turnOptions.p75)}), against chess's ${fmt(chess.branching)} moves. A 10 × 10 full-roster turn averages ${fmt(R10 && R10.turnOptions.mean)}, and a 19 × 19 turn <b>${fmt(b19)}</b> (median ${fmt(R19.turnOptions.median)}; middle half ${fmt(R19.turnOptions.p25)} to ${fmt(R19.turnOptions.p75)}), over ${fmt(R19.turnOptions.samples)} turns counted exactly. The full roster's first turn, Punto's short one of two actions, has ${fmt(R19.turnOptions.opening.mean)} on 19 × 19; the standard game's first has ${fmt(RS.turnOptions.opening.mean)}. In every setup the crowded start holds the count down; once the pieces open out it climbs and stays high.</p>` : "<p>Still running.</p>";

  /* ---------- length ---------- */
  const lengthTitle = "How long a game lasts";
  const homeShare = (e, n) => (n ? (e.goal || 0) / n : null);
  const aiFirst = (A) => A && A.firstPlayer;
  const edge = (f) => (!f ? "" : f.lo > 0.5 ? "a small but clear edge" : f.hi < 0.5 ? "a small disadvantage" : "no clear edge");
  const length = R19 && RS ? `<p>Between random players a standard game lasts <b>${fmt(RS.length.mean)}</b> turns on average (median ${fmt(RS.length.median)}), a 10 × 10 full-roster game ${fmt(R10 && R10.length.mean)} (median ${fmt(R10 && R10.length.median)}), and a 19 × 19 game <b>${fmt(R19.length.mean)}</b> (median ${fmt(R19.length.median)}; the middle half ${fmt(R19.length.p25)} to ${fmt(R19.length.p75)}; the longest ${fmt(R19.length.max)}).${AS || A19 ? ` Between the AI's strengths games are shorter: ${[AS ? `${fmt(AS.lengthAmongAi.mean)} turns in the standard game (median ${fmt(AS.lengthAmongAi.median)})` : null, A19 ? `${fmt(A19.lengthAmongAi.mean)} on 19 × 19 (median ${fmt(A19.lengthAmongAi.median)})` : null].filter(Boolean).join(" and ")}.` : ""}</p>
<p>In the standard game ${pct(homeShare(RS.endings, RS.games))} of random games${AS ? ` and ${pct(homeShare(AS.endings, AS.decided))} of the AI's` : ""} end with a Cabeza home, the rest with a Cabeza crushed. At full stretch a homecoming is rarer: ${pct(homeShare(R19.endings, R19.games))} of random 19 × 19 games${A19 ? ` and ${pct(homeShare(A19.endings, A19.decided))} of the AI's` : ""}, with 35 other pieces in the way.</p>
<p>The side that opens won ${pct(RS.firstPlayer.rate, 1)} of random standard games (95%: ${pct(RS.firstPlayer.lo, 1)} to ${pct(RS.firstPlayer.hi, 1)}), ${pct(R10 && R10.firstPlayer.rate, 1)} on the 10 × 10 full roster and ${pct(R19.firstPlayer.rate, 1)} on 19 × 19.${aiFirst(AS) || aiFirst(A19) ? ` Among the AI's games: ${[aiFirst(AS) ? `${pct(AS.firstPlayer.rate, 1)} in the standard game (95%: ${pct(AS.firstPlayer.lo, 1)} to ${pct(AS.firstPlayer.hi, 1)}), ${edge(AS.firstPlayer)}` : null, aiFirst(A19) ? `${pct(A19.firstPlayer.rate, 1)} on 19 × 19 (95%: ${pct(A19.firstPlayer.lo, 1)} to ${pct(A19.firstPlayer.hi, 1)}), ${edge(A19.firstPlayer)}, Punto's short first turn notwithstanding` : null].filter(Boolean).join("; ")}.` : ""}</p>` : "<p>Still running.</p>";

  /* ---------- depth ---------- */
  const depthTitle = "Depth: how far skill goes";
  const steps = (A) => {
    const r = A.ratings, out = [];
    const present = ORDER.slice(1).filter((p) => r[p] && Number.isFinite(r[p].elo));
    for (let k = 1; k < present.length; k++) out.push(`${LABEL[present[k]]} ${signed(r[present[k]].elo - r[present[k - 1]].elo)}`);
    return out.join(", ");
  };
  const sweepFloor = (A) => {
    const p = pairing(A, "random", "easy");
    return p && p.sweep;
  };
  const deep = pairing(AS, "hard10", "hard"), deepWon = strongerWon(deep);
  const thinkLine = (A, key) => ORDER.slice(1).filter((p) => A.ratings[p]).map((p) => `${LABEL[p]} ${secs(avgOf(A, p, "msPerTurn"))}${budgets[p] ? ` against its ${secs(budgets[p])}` : ""}`).join(", ");
  const depthOf = (A, p) => avgOf(A, p, "depth");
  const allSeeReply = AS && ORDER.slice(1).every((p) => !AS.ratings[p] || (depthOf(AS, p) || 0) >= 2);
  const noneSeeReply = A19 && ORDER.slice(1).every((p) => !A19.ratings[p] || (depthOf(A19, p) || 0) < 1.5);
  const depth = A19 || AS ? `<p>The game's own AI played itself at its three strengths, Easy, Medium and Hard, with a random player beneath them: 200 games a pairing, each side opening half. In the standard game a fifth player, Hard given 10 seconds a turn instead of its usual ${secs(budgets.hard)}, played Hard, to see whether more thinking still pays.</p>
${AS ? `<p>${allSeeReply ? "In the standard game every strength sees past its own turn" : "In the standard game"}: on average Easy searches ${fmt(depthOf(AS, "easy"), 1)} turns deep (its own turn, then the reply), Medium ${fmt(depthOf(AS, "medium"), 1)}, Hard ${fmt(depthOf(AS, "hard"), 1)}${AS.ratings.hard10 ? ` and Hard with 10 seconds ${fmt(depthOf(AS, "hard10"), 1)}` : ""}.${A19 ? ` On 19 × 19 ${noneSeeReply ? `none can: scoring a turn's ${fmt(b19)} options takes the whole budget and more, so every strength looks one turn deep (${thinkLine(A19)}); there the ladder measures judgement, how well each strength reads a position, not lookahead` : `the strengths search ${ORDER.slice(1).filter((p) => A19.ratings[p]).map((p) => `${LABEL[p]} ${fmt(depthOf(A19, p), 1)}`).join(", ")} turns deep`}.` : ""}</p>` : ""}
<p>Ratings above the random player: ${[AS ? `in the standard game, ${ladderLine(AS)}` : null, A19 ? `on 19 × 19, ${ladderLine(A19)}` : null].filter(Boolean).join("; ")}.${AS && sweepFloor(AS) ? " In the standard game Easy won every game against Random, so its distance from Random there is a floor, set by the fit's half-game prior; the steps above Easy are what's measured" : AS ? " Step by step in the standard game" : ""}${AS ? `: ${steps(AS)}.` : ""}${A19 ? ` On 19 × 19: ${steps(A19)}.` : ""}${deepWon ? ` Hard with 10 seconds beat Hard ${pct(deepWon.rate)} of the time (95%: ${pct(deepWon.lo)} to ${pct(deepWon.hi)}): ${deepWon.lo > 0.5 ? "more thinking still wins, so the game's depth goes on past what Hard sees" : "more thinking didn't clearly win"}.` : ""}${(A19 && !aiDone(A19, "19")) || (AS && !aiDone(AS, "std")) ? " (Games still running; these are interim.)" : ""}</p>
<p>From random play to the strongest player is ${[AS ? `${AS && sweepFloor(AS) ? "at least " : ""}${fmt(AS.span)} Elo in the standard game` : null, A19 ? `${fmt(A19.span)} on 19 × 19` : null].filter(Boolean).join(" and ")}: about ${[AS ? fmt(AS.classSteps200, 1) : null, A19 ? fmt(A19.classSteps200, 1) : null].filter(Boolean).join(" and ")} steps of 200 points (a 200-point step is a 76% win rate).</p>` : "<p>The AI games are running; this section fills in as they finish.</p>";

  const pairingsTable = [["std", AS, "The standard game"], ["19", A19, "19 × 19"]].filter(([, A]) => A).map(([k, A, title]) => `<h3>${title}: the pairings</h3><div class="scroll"><table class="stack"><thead><tr><th>Pairing</th><th>Games</th><th>Stronger won</th><th>95% interval</th><th>Opener won</th><th>Turns (median)</th><th>Think a turn</th><th>Search depth</th></tr></thead><tbody>${Object.values(A.pairings).map((p) => {
    const [weak, strong] = ORDER.indexOf(p.A) < ORDER.indexOf(p.B) ? [p.A, p.B] : [p.B, p.A];
    const w = strongerWon(p);
    const players = [strong, weak].filter((x) => x !== "random");
    return `<tr><td>${LABEL[strong]} v ${LABEL[weak]}</td><td>${fmt(p.decided)}${p.problems.length ? ` (+${p.problems.length} problem${p.problems.length === 1 ? "" : "s"})` : ""}</td><td>${pct(w && w.rate, 1)}</td><td>${w ? `${pct(w.lo, 0)} to ${pct(w.hi, 0)}` : "–"}</td><td>${pct(p.firstPlayerWins && p.firstPlayerWins.rate, 0)}</td><td>${fmt(p.length.median)}</td><td>${players.map((x) => `${LABEL[x]} ${secs(p.msPerTurn[x])}`).join(", ")}</td><td>${players.map((x) => `${LABEL[x]} ${fmt(p.depth[x], 1)}`).join(", ")}</td></tr>`;
  }).join("")}</tbody></table></div>`).join("");

  /* ---------- what it means ---------- */
  const times = (x) => (x >= 100 ? fmt(Math.round(x / 10) * 10) : fmt(x));
  const meaning = `${RS && PS ? `<p><b>As it's played</b>, the standard game sits beside chess in the choices it offers${AS ? " and in length" : ""}: about ${fmt(bS)} positions a turn can end in against chess's ${fmt(chess.branching)} moves${AS ? `, about ${fmt(AS.lengthAmongAi.mean)} turns against ${chess.plies} plies` : ""}. It has far fewer positions, about ${powR(PS.log10Positions)}${Math.abs(PS.log10Positions - checkers.stateSpace) < 1.5 ? " (checkers' count" : " ("}${Math.abs(PS.log10Positions - checkers.stateSpace) < 1.5 ? `, against chess's ${pow(chess.stateSpace)})` : `chess: ${pow(chess.stateSpace)})`}: five pieces a side on 100 squares, the Opa kept by its rolls to about a quarter of them. Its game tree, ${gtS ? pow(gtS) : "–"}, ${gtS && gtS > othello.gameTree && gtS < chess.gameTree ? "falls between Othello's and chess's" : gtS && gtS >= chess.gameTree ? "matches or passes chess's" : "is below Othello's"}.</p>` : ""}
<p><b>At full stretch</b>, against chess, Cabeza Nova on 19 × 19 is in another class on every count: ${P19 ? `about ${powR(P19.log10Positions - chess.stateSpace)} times as many positions` : "far more positions"}, about ${times(b19 / chess.branching)} times the choices a turn, and a game tree ${gt19 ? `${pow(Math.round(gt19 - chess.gameTree))} times the size` : "far larger"}. Against Go it splits: fewer positions (${powR(P19 ? P19.log10Positions : null)} to ${pow(go.stateSpace)}, since 36 pieces fill far less of the board than Go's stones can), but far more choices a turn (${fmt(b19)} to ${fmt(go.branching)}), so a ${gt19 && gt19 > gtGo ? "larger" : "comparable"} game tree. Its turns branch like Arimaa's, and for the same reason: a turn is several actions, each with dozens of options, over several pieces.</p>
<p>Size isn't depth. A big game tree only says brute force won't solve the game; depth is whether skill keeps paying. ${deepWon && deepWon.lo > 0.5 ? `In the standard game it pays at every rung, the last included: Hard given ${fmt(10000 / budgets.hard, 1)} times its thinking time still beat Hard ${pct(deepWon.rate)} of the time.` : AS ? "The standard game's ladder shows how far skill climbs there." : ""} ${A19 ? `On 19 × 19 the ladder climbs from random play to Hard ${noneSeeReply ? "by judgement alone, since no strength there sees the reply" : "by search and judgement"}; the top of that ladder is where the AI runs out of thinking time, not where the game runs out of depth.` : "The AI ladder, still running, will show how many skill steps the game's AI finds."}</p>`;

  /* ---------- limits ---------- */
  // Problem games, grouped by setup and players: "two random games on X (games 358 and 546, at turns 16 and 6)".
  const groupLine = (list) => {
    const groups = new Map();
    for (const p of list) { const k = `${p.kind}|${p.where}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
    const words = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
    return [...groups.values()].map((gs) => {
      const n = gs.length, many = n > 1, what = gs[0].kind === "random" ? `random game${many ? "s" : ""}` : `${gs[0].kind} game${many ? "s" : ""}`;
      const and = (xs) => (xs.length < 3 ? xs.join(" and ") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
      return `${n < 10 ? words[n] : fmt(n)} ${what} on ${gs[0].where} (game${many ? "s" : ""} ${and(gs.map((p) => fmt(p.i + 1)))}, at turn${many ? "s" : ""} ${and(gs.map((p) => fmt(p.turns)))})`;
    }).join("; ");
  };
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const problemList = problems.length
    ? `<p><b>Problems.</b> ${capped.length ? `${capped.length} game${capped.length === 1 ? "" : "s"} reached the 5,000-turn cap: ${groupLine(capped)}.` : "No game reached the 5,000-turn cap."} ${stuck.length ? `${cap(groupLine(stuck))} stopped with the side to move having no legal turn at all, its pieces boxed in. The game has no rule for that, so ${stuck.length === 1 ? "it's" : "they're"} counted as problems, not results.` : ""}</p>`
    : `<p><b>Problems.</b> None: no game reached the 5,000-turn cap, and every side always had a legal turn.</p>`;
  const limits = `<p><b>Random players aren't players.</b> They wander, so their games run long; game length for the game tree is taken from games between the AI's strengths instead, and random games give the raw counts.</p>
<p><b>The AI is the yardstick for depth.</b> ${noneSeeReply ? "On 19 × 19, with 36 pieces and every law on, no strength sees the opponent's reply in its thinking time, so the ladder there measures how much better judgement wins, not how far lookahead goes. " : ""}${AS ? "In the standard game every strength sees the reply, and the 10-second rung tests what more lookahead is worth. " : ""}The number of skill steps is a floor: stronger play would add more.</p>
<p><b>Positions are counted, not reached.</b> The estimate counts every legal arrangement of the pieces, every way each can be turned, pieces out past the edge where Stop past the edge allows it, as chess's and Go's counts do; not all are reachable from a start. In the standard game each piece is held to the squares and poses its own rolls can reach, since rolling is all it can do there.</p>
<p><b>One placement of the singularities</b>, as asked; another spot would shift the numbers a little. Turn options are exact for the turns sampled (each turn with the same chance), not for every turn played.</p>
<p><b>The published figures</b> are the Wikipedia table's, which mixes sources and methods (Go's game tree is 10<sup>${gtGo}</sup> there, 10<sup>${gtGoAllis}</sup> in Allis 1994); they were read from search results quoting it, since the page couldn't be opened from the machine that ran this.</p>
${problemList}`;

  /* ---------- method ---------- */
  const method = `<div><h3>The engine</h3><p>Everything was played by the game's own engine (engine/rules.js, shapes.js, ai.js) with the laws set as the game's menus set them; nothing in the game was changed, and the engine didn't change while the study ran. The study's code (research/complexity) only drives it, and was checked against it: its count of a turn's end positions against the game's own turn generator (the same, plus the few split turns the game allows and the AI's generator skips), its sampled positions against the engine's clash, edge and singularity tests.</p>
<h3>Random games</h3><p>${fmt(R19 && R19.games)} games in each setup between random players: at every point of a turn the player takes one of its legal steps at random until its actions run out (a turn that ends where it began, which the game voids, is drawn again). Each turn was counted exactly, every legal sequence and its end position, with a chance of ${pct(0.01)} on 19 × 19 and ${pct(0.02)} on both 10 × 10 setups, and always on a game's first turn.</p></div>
<div><h3>Game tree</h3><p>As Allis did: b<sup>d</sup>, with b the average number of positions a turn can end in and d the average length of a game in turns: ${RS ? `${fmt(bS)}<sup>${fmt(BS.gameTreeWithAiLength ? BS.gameTreeWithAiLength.d : RS.length.mean)}</sup> in the standard game, ` : ""}${R19 ? `${fmt(b19)}<sup>${fmt(B19.gameTreeWithAiLength ? B19.gameTreeWithAiLength.d : R19.length.mean)}</sup> on 19 × 19` : "–"}. Using the geometric mean of b instead, which a few huge turns can't inflate, gives ${[RS ? pow(BS.gameTreeWithAiLength ? BS.gameTreeWithAiLength.log10Geometric : RS.gameTree.log10Geometric) : null, R19 ? pow(B19.gameTreeWithAiLength ? B19.gameTreeWithAiLength.log10Geometric : R19.gameTree.log10Geometric) : null].filter(Boolean).join(" and ")}.</p>
<h3>Positions</h3><p>Knuth's estimator: the pieces placed one at a time, biggest first, each time counting every legal pose and square for the piece given the ones already down and taking one at random; the product of the counts, averaged over ${fmt(P19 && P19.samples)} draws, estimates the number of arrangements without bias (on 19 × 19 the 95% bootstrap interval is ${P19 ? `10<sup>${exp(P19.log10PositionsCi95[0], 2)}</sup> to 10<sup>${exp(P19.log10PositionsCi95[1], 2)}</sup>` : "–"}). Times two for the side to move. Each piece alone on the board, multiplied, bounds it: ${[P19 ? `${pow(Math.round(P19.log10Bound))} on 19 × 19` : null, P10 ? `${pow(Math.round(P10.log10Bound))} on 10 × 10` : null].filter(Boolean).join(", ")}. In the standard game each piece is counted only in the squares and poses its own moves reach from the opening on an empty board (only the Opa is held back: a 2 × 2 × 2 box rolling two squares at a time, it keeps to about a quarter of the squares): ${pow1(PS ? PS.log10Positions : null)}; allowing every placement, ${pow1(PS && PS.everyPlacement ? PS.everyPlacement.log10Positions : null)}.</p>
<h3>The AI ladder</h3><p>The game's AI as the game calls it, at each strength's own thinking time (Easy ${secs(budgets.easy)}, Medium ${secs(budgets.medium)}, Hard ${secs(budgets.hard)}); 200 games a pairing, each strength opening half of them; four pairings on 19 × 19, five in the standard game. Ratings are fitted from every game at once (Bradley–Terry, the random player at 0), with 95% intervals by resampling the games. Four games ran at once, one to a core, so no player's thinking time was shared.</p></div>`;

  const sources = refs.map((k) => `<li>${pub.references[k]}</li>`).join("") + `<li>Wikipedia, "Game complexity", the table of complexities of well-known games (${pub.table}), read ${pub.read}.</li>`;
  const footer = `Made ${S.made.slice(0, 10)} from the game's engine at commit ${S.setup.engineCommit.slice(0, 7)}, unchanged through the study; the study's code, raw results and this page's source are in research/complexity.`;

  return { cite, headline, lede, figGroups, mapCaption, tableTitle, tableNote, setup, choicesTitle, choices, lengthTitle, length, depthTitle, depth, pairingsTable, meaning, limits, method, sources, footer };
}
