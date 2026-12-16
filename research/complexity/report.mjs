/* Builds the study's report page from results/summary.json,
   results/setup.json and published.json:

     node research/complexity/report.mjs   ->  research/complexity/report.html

   The page is self-contained (its data inline, its charts drawn by its
   own script at the width they're given). Its words are written here,
   with every number read from the summary; text.mjs holds the prose. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TYPES } from "./lib.mjs";
import { PIECE_META } from "../../engine/constants.js";
import { prose } from "./text.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RESULTS = process.env.COMPLEXITY_RESULTS || path.join(HERE, "results");
const S = JSON.parse(fs.readFileSync(path.join(RESULTS, "summary.json"), "utf8"));
const setup = JSON.parse(fs.readFileSync(path.join(RESULTS, "setup.json"), "utf8"));
const pub = JSON.parse(fs.readFileSync(path.join(HERE, "published.json"), "utf8"));

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n, d = 0) => (n === null || n === undefined || !Number.isFinite(n) ? "–" : Number(n).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d }));
const pct = (x, d = 0) => (x === null || x === undefined ? "–" : `${(100 * x).toFixed(d)}%`);
const B19 = S.boards["19"], B10 = S.boards["10"];

// The comparison: the published games, then Cabeza Nova's two boards.
function novaRow(b, label) {
  const R = b.random, P = b.positions, gtAi = b.gameTreeWithAiLength;
  return {
    game: label, nova: true, board: b.rows * b.cols,
    stateSpace: P ? P.log10Positions : null,
    gameTree: gtAi ? gtAi.log10 : R ? R.gameTree.log10 : null,
    gameTreeRandom: R ? R.gameTree.log10 : null,
    plies: gtAi ? gtAi.d : R ? R.length.mean : null,
    pliesRandom: R ? R.length.mean : null,
    branching: R ? R.turnOptions.mean : null,
    stepBranching: R ? R.stepOptions.mean : null,
  };
}
const rows = [
  ...pub.games.map((g) => ({ game: g.game, board: g.board, stateSpace: g.stateSpace, gameTree: g.gameTree, plies: g.plies, branching: g.branching, note: g.note, sources: g.sources })),
  novaRow(B10, "Cabeza Nova, 10 × 10"),
  novaRow(B19, "Cabeza Nova, 19 × 19"),
];
const DATA = {
  rows,
  phases: Object.fromEntries(["19", "10"].map((k) => [k, S.boards[k].random ? S.boards[k].random.turnOptions.byPhase : null])),
  stepPhases: Object.fromEntries(["19", "10"].map((k) => [k, S.boards[k].random ? S.boards[k].random.stepOptions.byPhase : null])),
  lengths: Object.fromEntries(["19", "10"].map((k) => [k, S.boards[k].random ? S.boards[k].random.lengthHist : null])),
  ai: Object.fromEntries(["19", "10"].map((k) => [k, S.boards[k].ai ? { ratings: S.boards[k].ai.ratings } : null])),
};

// A board drawn: its squares, each side's starting area, the singularities.
function boardSvg(b, key) {
  const n = b.rows, cell = 10, pad = 1, W = n * cell + 2 * pad;
  const start = b.startRows;
  const holes = b.singularities;
  let s = `<svg class="board" viewBox="0 0 ${W} ${W}" role="img" aria-label="${n} by ${n} board: dark's starting area the top ${start} rows, light's the bottom ${start}, singularities at ${holes.map((h) => `row ${h.row}, column ${h.col}`).join(" and ")}">`;
  s += `<rect x="${pad}" y="${pad}" width="${n * cell}" height="${n * cell}" class="b-ground"/>`;
  s += `<rect x="${pad}" y="${pad}" width="${n * cell}" height="${start * cell}" class="b-dark"/>`;
  s += `<rect x="${pad}" y="${pad + (n - start) * cell}" width="${n * cell}" height="${start * cell}" class="b-light"/>`;
  for (let i = 0; i <= n; i++) s += `<line x1="${pad}" y1="${pad + i * cell}" x2="${pad + n * cell}" y2="${pad + i * cell}" class="b-line"/><line x1="${pad + i * cell}" y1="${pad}" x2="${pad + i * cell}" y2="${pad + n * cell}" class="b-line"/>`;
  for (const h of holes) {
    const cx = pad + (h.col - 0.5) * cell, cy = pad + (h.row - 0.5) * cell;
    s += `<circle cx="${cx}" cy="${cy}" r="${cell * 0.36}" class="b-hole"/><circle cx="${cx}" cy="${cy}" r="${cell * 0.16}" class="b-core"/>`;
  }
  return s + "</svg>";
}

const P = prose(S, pub, rows, { fmt, pct });
const roster = TYPES.map((t) => PIECE_META[t].name).join(", ");
const laws = [
  ["Orthogonal slide", "on"], ["Diagonal slide", "on"],
  ["Shoving", "on: on slides and rolls; any piece, yours or the opponent's; pieces behind pushed too"],
  ["Cantilever pivot", "on: Stop past the edge"], ["3 actions per turn", "on"], ["Split movement", "3 pieces"],
  ["Punto (komi)", "on: the opener's first turn one action short"], ["Singularity squares", "one set"],
];

const table = `<div class="scroll"><table class="cmp stack"><thead><tr><th>Game</th><th>Board</th><th>Positions</th><th>Game tree</th><th>Choices a turn</th><th>Game length</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.nova ? "nova" : ""}"><td>${esc(r.game)}${r.sources ? `<sup>${esc(r.sources.map((s) => P.cite(s)).join(", "))}</sup>` : ""}</td><td>${fmt(r.board)}</td><td>${r.stateSpace === null ? "–" : `10<sup>${fmt(r.stateSpace)}</sup>`}</td><td>${r.gameTree === null ? "–" : `10<sup>${fmt(r.gameTree)}</sup>`}</td><td>${fmt(r.branching, r.branching < 10 ? 1 : 0)}</td><td>${fmt(r.plies)}${r.nova ? " turns" : " plies"}</td></tr>`).join("")}</tbody></table></div>`;

const html = `<title>Cabeza Nova complexity study</title>
<meta name="claude:search" content="A research report measuring how complex and deep the board game Cabeza Nova is on a 19 by 19 board, against chess, Go, shogi, checkers, Othello and Arimaa. Charts of game-tree size against number of positions, choices per turn, game length and an AI skill ladder, with a comparison table, the method and its limits. Like the game-complexity tables in AI textbooks.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Jost:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light dark;
--bg:light-dark(#efe6d3,#0b0a09);--panel:light-dark(#f8f2e5,#15130f);--ink:light-dark(#1b1712,#eadfc9);--muted:light-dark(#5f5546,#b3a68f);
--line:light-dark(#d3c6ac,#2b261e);--gold:light-dark(#8a6513,#d7b25a);--gold-soft:light-dark(#e7d6a9,#3a3020);
--cool:light-dark(#2f5e9e,#86aee6);--ref:light-dark(#6e6658,#8e836f);--dark-zone:light-dark(#d8ccb2,#26211a);--light-zone:light-dark(#ece2cc,#1c1813)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{background:var(--bg);color:var(--ink);font:16.5px/1.6 Jost,"Segoe UI",system-ui,sans-serif;margin:0;overflow-x:clip}
.band{padding-block:clamp(28px,4vw,60px);padding-left:max(5vw,16px,env(safe-area-inset-left,0px));padding-right:max(5vw,16px,env(safe-area-inset-right,0px))}
.wrap{max-width:1180px;margin:0 auto}
h1,h2{font-family:Cinzel,Georgia,serif;font-weight:700;line-height:1.08;text-wrap:balance;margin:0}
h1{font-size:clamp(32px,4.6vw,50px);max-width:20ch}
h2{font-size:clamp(24px,3vw,32px);margin-bottom:.6em}
h3{font:600 18px/1.3 Jost,system-ui,sans-serif;margin:1.4em 0 .4em}
p{max-width:68ch;margin:.5em 0 .9em}
.lede{font-size:19px;color:var(--muted);max-width:62ch}
.hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:clamp(20px,4vw,56px);align-items:center}
@media(max-width:860px){.hero{grid-template-columns:minmax(0,1fr)}}
.figs{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:18px 28px;margin-top:26px}
.fig b{display:block;font:500 clamp(24px,3vw,32px)/1.1 "IBM Plex Mono",ui-monospace,monospace;color:var(--gold)}
.fig span{display:block;font-size:14px;color:var(--muted);margin-top:4px}
.fig i{font-style:normal;font-size:13px;color:var(--ref)}
.chart{width:100%;display:block}
.chart text{font:12.5px Jost,system-ui,sans-serif;fill:var(--muted)}
.chart .lab{fill:var(--ink);font-size:13px}
.chart .lab.n{fill:var(--gold);font-weight:600}
.chart .axis{stroke:var(--line)}
.chart .grid{stroke:var(--line);stroke-dasharray:2 4}
.panel{background:var(--panel);border-radius:14px;padding:clamp(14px,2.4vw,24px)}
.tip{position:fixed;pointer-events:none;background:var(--ink);color:var(--bg);font-size:13px;padding:6px 9px;border-radius:7px;max-width:260px;z-index:5;opacity:0;transition:opacity .12s}
.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%;font-size:15px}
th{text-align:left;font-weight:600;color:var(--muted);border-bottom:2px solid var(--line);padding:8px 10px;white-space:nowrap}
td{border-bottom:1px solid var(--line);padding:9px 10px;font-variant-numeric:tabular-nums}
tr.nova td{background:var(--gold-soft)}
tr.nova td:first-child{font-weight:600}
sup{font-size:.68em;color:var(--muted);margin-left:2px}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px 40px}
.boards{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:24px}
.board{width:100%;max-width:360px;display:block}
.b-ground{fill:var(--panel)}.b-dark{fill:var(--dark-zone)}.b-light{fill:var(--light-zone)}
.b-line{stroke:var(--line);stroke-width:.35}.b-hole{fill:var(--ink)}.b-core{fill:var(--gold)}
figcaption{font-size:14px;color:var(--muted);margin-top:8px}
dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 18px;margin:0}
dt{color:var(--muted)}dd{margin:0}
.key{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:14px;color:var(--muted);margin:6px 0 10px}
.key i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:6px;vertical-align:-1px}
.note{font-size:14px;color:var(--muted)}
ol.src{font-size:14px;color:var(--muted);padding-left:1.2em}
a{color:var(--gold)}
@media(max-width:600px){table{font-size:13px}.stack thead{display:none}.stack tr{display:grid;padding-block:10px}.stack td{display:flow-root;border:0;padding:3px 0;padding-inline-start:8em;text-align:start}.stack td::before{content:attr(data-l);float:inline-start;width:7.5em;margin-inline-start:-8em;white-space:normal;color:var(--muted)}.stack td:empty{display:none}}
@media(prefers-reduced-motion:reduce){.tip{transition:none}}
</style>
<script>new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})</script>

<header class="band"><div class="wrap hero">
<div>
<h1>${esc(P.headline)}</h1>
<p class="lede">${P.lede}</p>
<div class="figs">${P.figures.map((f) => `<div class="fig"><b>${f.value}</b><span>${esc(f.label)}</span>${f.ref ? `<i>${f.ref}</i>` : ""}</div>`).join("")}</div>
</div>
<figure class="panel" style="margin:0"><svg class="chart" id="map" height="420" role="img" aria-label="Game-tree complexity against number of positions, as powers of ten, for chess, Go, shogi, checkers, Othello, Arimaa and Cabeza Nova on 10 by 10 and 19 by 19"></svg>
<figcaption>${P.mapCaption}</figcaption></figure>
</div></header>

<section class="band"><div class="wrap">
<h2>${esc(P.tableTitle)}</h2>
${table}
<p class="note">${P.tableNote}</p>
</div></section>

<section class="band"><div class="wrap">
<h2>The setup</h2>
<div class="cols">
<div>${P.setup}
<dl>${laws.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
<p class="note">Pieces, one of each per side: ${esc(roster)}.</p></div>
<div class="boards">
<figure style="margin:0">${boardSvg(B19, "19")}<figcaption>19 × 19: each side starts in its three back rows (shaded); the singularity pair (gold) at ${B19.singularities.map((h) => `row ${h.row}, column ${h.col}`).join(" and ")}.</figcaption></figure>
<figure style="margin:0">${boardSvg(B10, "10")}<figcaption>10 × 10: each side starts in its half; the pair at ${B10.singularities.map((h) => `row ${h.row}, column ${h.col}`).join(" and ")}.</figcaption></figure>
</div></div>
</div></section>

<section class="band"><div class="wrap">
<h2>${esc(P.choicesTitle)}</h2>
<div class="cols"><div>${P.choices}</div>
<figure class="panel" style="margin:0"><div class="key"><span><i style="background:var(--gold)"></i>19 × 19</span><span><i style="background:var(--cool)"></i>10 × 10</span></div>
<svg class="chart" id="phases" height="300" role="img" aria-label="Distinct end-of-turn positions by stage of the game, both boards"></svg>
<figcaption>Distinct positions a whole turn can end in, by how far into the game the turn is (random-player games; the median of the turns sampled in each stage, on a log scale).</figcaption></figure></div>
</div></section>

<section class="band"><div class="wrap">
<h2>${esc(P.lengthTitle)}</h2>
<div class="cols"><div>${P.length}</div>
<figure class="panel" style="margin:0"><div class="key"><span><i style="background:var(--gold)"></i>19 × 19</span><span><i style="background:var(--cool)"></i>10 × 10</span></div>
<svg class="chart" id="lengths" height="300" role="img" aria-label="How many turns random-player games lasted, both boards"></svg>
<figcaption>Share of random-player games by length in turns.</figcaption></figure></div>
</div></section>

<section class="band"><div class="wrap">
<h2>${esc(P.depthTitle)}</h2>
<div class="cols"><div>${P.depth}</div>
<figure class="panel" style="margin:0"><div class="key"><span><i style="background:var(--gold)"></i>19 × 19</span><span><i style="background:var(--cool)"></i>10 × 10</span></div>
<svg class="chart" id="ladder" height="300" role="img" aria-label="The AI's strengths as Elo ratings above a random player, with 95% intervals, both boards"></svg>
<figcaption>Elo above the random player, fitted from every game at once; bars are 95% intervals.</figcaption></figure></div>
${P.pairingsTable}
</div></section>

<section class="band"><div class="wrap cols">
<div><h2>What it means</h2>${P.meaning}</div>
<div><h2>Limits of the method</h2>${P.limits}</div>
</div></section>

<section class="band"><div class="wrap">
<h2>How it was measured</h2>
<div class="cols">${P.method}</div>
<h3>Sources</h3>
<ol class="src">${P.sources}</ol>
<p class="note">${P.footer}</p>
</div></section>
<div class="tip" id="tip"></div>

<script>
{
const D = ${JSON.stringify(DATA)};
const NS = "http://www.w3.org/2000/svg";
const tip = document.getElementById("tip");
const el = (name, attrs, parent) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const txt = (parent, x, y, s, cls, anchor) => { const t = el("text", { x, y, class: cls || "", "text-anchor": anchor || "start" }, parent); t.textContent = s; return t; };
const hover = (node, html) => {
  node.addEventListener("pointerenter", (e) => { tip.textContent = html; tip.style.opacity = 1; });
  node.addEventListener("pointermove", (e) => { tip.style.left = Math.min(innerWidth - 270, e.clientX + 14) + "px"; tip.style.top = (e.clientY + 14) + "px"; });
  node.addEventListener("pointerleave", () => { tip.style.opacity = 0; });
};
const css = (v) => "var(" + v + ")";

const sup = (parent, x, y, exp, cls, anchor) => { const t = el("text", { x, y, class: cls || "", "text-anchor": anchor || "start" }, parent); t.appendChild(document.createTextNode("10")); const s = el("tspan", { dy: -5, "font-size": "9.5" }, t); s.textContent = exp; return t; };
const SHORT = (g) => g.replace("Cabeza Nova, ", "Nova ").replace(/ [(].*[)]/, "");
function drawMap(svg) {
  svg.textContent = "";
  const W = svg.clientWidth, H = +svg.getAttribute("height"), m = { l: 58, r: 14, t: 16, b: 46 };
  const pts = D.rows.filter((r) => r.stateSpace !== null && r.gameTree !== null);
  const xMax = Math.ceil(Math.max(...pts.map((p) => p.stateSpace)) / 25) * 25 + 10;
  const yMax = Math.ceil(Math.max(...pts.map((p) => p.gameTree)) * 1.05 / 100) * 100;
  const pw = W - m.l - m.r, ph = H - m.t - m.b;
  const x = (v) => m.l + (v / xMax) * pw, y = (v) => H - m.b - (v / yMax) * ph;
  const nice = (span, px, minPx) => [10, 25, 50, 100, 250, 500].find((s) => (s / span) * px >= minPx) || 500;
  const xs = nice(xMax, pw, 52), ys = nice(yMax, ph, 34);
  for (let v = 0; v <= xMax; v += xs) { el("line", { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, class: "grid" }, svg); sup(svg, x(v), H - m.b + 20, v, "", "middle"); }
  for (let v = 0; v <= yMax; v += ys) { el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "grid" }, svg); sup(svg, m.l - 8, y(v) + 4, v, "", "end"); }
  txt(svg, (m.l + W - m.r) / 2, H - 8, "number of positions", "", "middle");
  txt(svg, m.l + 4, m.t - 4, "game tree", "", "start");
  const boxes = [];
  const fits = (b) => b.x0 >= m.l && b.x1 <= W - m.r && b.y0 >= m.t - 2 && b.y1 <= H - m.b && !boxes.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0);
  for (const p of pts) boxes.push({ x0: x(p.stateSpace) - 8, x1: x(p.stateSpace) + 8, y0: y(p.gameTree) - 8, y1: y(p.gameTree) + 8 });
  const order = pts.slice().sort((a, b) => (b.nova ? 1 : 0) - (a.nova ? 1 : 0));
  for (const p of order) {
    const cx = x(p.stateSpace), cy = y(p.gameTree), name = SHORT(p.game), w = name.length * (p.nova ? 7.6 : 7) + 4, h = 16;
    // Nearby first; farther out (with a leader line) where it's crowded.
    const tries = [];
    for (const d of [0, 18, 36, 54]) {
      tries.push([10 + d, 4], [-10 - d - w, 4], [-w / 2, -16 - d], [-w / 2, 22 + d], [10 + d, -14 - d], [10 + d, 20 + d], [-10 - d - w, -14 - d], [-10 - d - w, 20 + d]);
    }
    const box = (t) => ({ x0: cx + t[0], x1: cx + t[0] + w, y0: cy + t[1] - 13, y1: cy + t[1] + 3 });
    const spot = tries.find((t) => fits(box(t))) || tries[0];
    const bx = box(spot);
    boxes.push(bx);
    const lx = Math.max(bx.x0, Math.min(cx, bx.x1)), ly = Math.max(bx.y0, Math.min(cy, bx.y1));
    if (Math.hypot(lx - cx, ly - cy) > 16) el("line", { x1: cx, y1: cy, x2: lx, y2: ly, stroke: css("--line"), "stroke-width": 1 }, svg);
    txt(svg, bx.x0 + 2, cy + spot[1], name, "lab" + (p.nova ? " n" : ""), "start");
  }
  for (const p of pts) {
    const cx = x(p.stateSpace), cy = y(p.gameTree);
    el("circle", { cx, cy, r: p.nova ? 7 : 5, fill: p.nova ? css("--gold") : css("--ref"), stroke: css("--panel"), "stroke-width": 2 }, svg);
    hover(el("circle", { cx, cy, r: 16, fill: "transparent" }, svg), p.game + ": about 10^" + Math.round(p.stateSpace) + " positions, game tree about 10^" + Math.round(p.gameTree));
  }
}

function drawPhases(svg) {
  svg.textContent = "";
  const W = svg.clientWidth, H = +svg.getAttribute("height"), m = { l: 58, r: 14, t: 12, b: 50 };
  const order = ["0", "1-9", "10-49", "50-99", "100-199", "200-499", "500-999", "1000+"];
  const keys = order.filter((k) => ["19", "10"].some((b) => D.phases[b] && D.phases[b][k]));
  const all = ["19", "10"].flatMap((b) => keys.map((k) => D.phases[b] && D.phases[b][k] ? D.phases[b][k].median : null)).filter((v) => v);
  const lo = Math.floor(Math.log10(Math.min(...all))), hi = Math.ceil(Math.log10(Math.max(...all)));
  const x = (i) => m.l + (i + 0.5) * (W - m.l - m.r) / keys.length, y = (v) => H - m.b - ((Math.log10(v) - lo) / (hi - lo)) * (H - m.t - m.b);
  for (let e = lo; e <= hi; e++) { el("line", { x1: m.l, x2: W - m.r, y1: y(10 ** e), y2: y(10 ** e), class: "grid" }, svg); txt(svg, m.l - 8, y(10 ** e) + 4, (10 ** e).toLocaleString("en-US"), "", "end"); }
  keys.forEach((k, i) => txt(svg, x(i), H - m.b + 18, k === "0" ? "1st" : k, "", "middle"));
  txt(svg, (m.l + W - m.r) / 2, H - 8, "turn of the game", "", "middle");
  for (const [b, col] of [["19", "--gold"], ["10", "--cool"]]) {
    if (!D.phases[b]) continue;
    const pts = keys.map((k, i) => D.phases[b][k] ? [x(i), y(D.phases[b][k].median), k, D.phases[b][k]] : null).filter(Boolean);
    el("path", { d: pts.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join(" "), fill: "none", stroke: css(col), "stroke-width": 2 }, svg);
    for (const p of pts) { const c = el("circle", { cx: p[0], cy: p[1], r: 4.5, fill: css(col), stroke: css("--panel"), "stroke-width": 2 }, svg); hover(el("circle", { cx: p[0], cy: p[1], r: 14, fill: "transparent" }, svg), (b === "19" ? "19 × 19" : "10 × 10") + ", turns " + p[2] + ": median " + Math.round(p[3].median).toLocaleString("en-US") + " end positions (" + p[3].samples + " turns counted)"); }
  }
}

function drawLengths(svg) {
  svg.textContent = "";
  const W = svg.clientWidth, H = +svg.getAttribute("height"), m = { l: 44, r: 10, t: 12, b: 50 };
  const h19 = D.lengths["19"], h10 = D.lengths["10"];
  const base = h19 || h10; if (!base) return;
  const edges = base.edges, nb = edges.length - 1;
  const share = (h) => h ? h.counts.map((c) => c / Math.max(1, h.counts.reduce((a, b) => a + b, 0))) : null;
  const s19 = share(h19), s10 = share(h10);
  const top = Math.max(...(s19 || [0]), ...(s10 || [0]));
  const bw = (W - m.l - m.r) / nb, y = (v) => H - m.b - (v / top) * (H - m.t - m.b);
  for (let v = 0; v <= top + 1e-9; v += top > 0.3 ? 0.1 : 0.05) { el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: "grid" }, svg); txt(svg, m.l - 6, y(v) + 4, Math.round(v * 100) + "%", "", "end"); }
  for (let i = 0; i < nb; i++) {
    const lab = edges[i + 1] > 5000 ? edges[i] + "+" : edges[i] + "–" + (edges[i + 1] - 1);
    if (i % 2 === 0 || W > 640) txt(svg, m.l + (i + 0.5) * bw, H - m.b + 16, lab, "", "middle");
    [[s10, "--cool", 0], [s19, "--gold", 1]].forEach(([s, col, j]) => {
      if (!s) return;
      const w = (bw - 6) / 2, xx = m.l + i * bw + 3 + j * w, yy = y(s[i]);
      const r = el("rect", { x: xx, y: yy, width: Math.max(1, w - 2), height: Math.max(0, H - m.b - yy), rx: 2, fill: css(col) }, svg);
      hover(r, (j ? "19 × 19" : "10 × 10") + ": " + Math.round(s[i] * 1000) / 10 + "% of games lasted " + lab + " turns");
    });
  }
  txt(svg, (m.l + W - m.r) / 2, H - 8, "turns in the game", "", "middle");
}

function drawLadder(svg) {
  svg.textContent = "";
  const W = svg.clientWidth, H = +svg.getAttribute("height"), m = { l: 120, r: 20, t: 10, b: 40 };
  const players = ["random", "easy", "medium", "hard", "hard10"];
  const label = { random: "Random", easy: "Easy", medium: "Medium", hard: "Hard", hard10: "Hard, 10 s" };
  const vals = ["19", "10"].flatMap((b) => D.ai[b] ? Object.values(D.ai[b].ratings).flatMap((r) => [r.elo, ...(r.ci95 || [])]) : []).filter((v) => Number.isFinite(v));
  if (!vals.length) { txt(svg, W / 2, H / 2, "The AI games are still running.", "", "middle"); return; }
  const lo = Math.min(0, ...vals), hi = Math.max(...vals);
  const span = hi - lo || 1, step = span > 1200 ? 400 : span > 600 ? 200 : 100;
  const x = (v) => m.l + ((v - lo) / span) * (W - m.l - m.r);
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) { el("line", { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, class: "grid" }, svg); txt(svg, x(v), H - m.b + 18, (v > 0 ? "+" : "") + v, "", "middle"); }
  txt(svg, (m.l + W - m.r) / 2, H - 6, "Elo above the random player", "", "middle");
  const rowsP = players.filter((p) => ["19", "10"].some((b) => D.ai[b] && D.ai[b].ratings[p]));
  const rh = (H - m.t - m.b) / rowsP.length;
  rowsP.forEach((p, i) => {
    const cy = m.t + (i + 0.5) * rh;
    txt(svg, m.l - 10, cy + 4, label[p], "lab", "end");
    [["19", "--gold", -7], ["10", "--cool", 7]].forEach(([b, col, dy]) => {
      const r = D.ai[b] && D.ai[b].ratings[p]; if (!r || !Number.isFinite(r.elo)) return;
      if (r.ci95) el("line", { x1: x(r.ci95[0]), x2: x(r.ci95[1]), y1: cy + dy, y2: cy + dy, stroke: css(col), "stroke-width": 2 }, svg);
      el("circle", { cx: x(r.elo), cy: cy + dy, r: 5, fill: css(col), stroke: css("--panel"), "stroke-width": 2 }, svg);
      hover(el("rect", { x: m.l, y: cy + dy - 7, width: W - m.l - m.r, height: 14, fill: "transparent" }, svg), (b === "19" ? "19 × 19" : "10 × 10") + ", " + label[p] + ": " + (r.elo > 0 ? "+" : "") + r.elo + " Elo" + (r.ci95 ? " (95%: " + r.ci95[0] + " to " + r.ci95[1] + ")" : ""));
    });
  });
}

const charts = [["map", drawMap], ["phases", drawPhases], ["lengths", drawLengths], ["ladder", drawLadder]];
const ro = new ResizeObserver((entries) => { for (const e of entries) { const f = charts.find((c) => c[0] === e.target.id); if (f) f[1](e.target); } });
for (const [id] of charts) ro.observe(document.getElementById(id));
}
</script>
`;
fs.writeFileSync(path.join(HERE, "report.html"), html);
console.log(`report.html written (${(html.length / 1024).toFixed(0)} KB)`);
