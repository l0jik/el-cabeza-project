/* The rules cards: five ways into the rules, shown as tabs in the INFO
   overlay (see ElCabeza3D.jsx) and opened in place from wherever a rule
   matters (the corner menu, the unused-points note, the
   SINGULARITY LAWS menu, the sphere's help line) through one window event,
   so themes never import the chassis:

     window.dispatchEvent(new CustomEvent(OPEN_RULES_EVENT, { detail: { tab, focus } }))

   tab is one of RULES_TABS' keys ("about" is the chassis's own history
   page); focus names a MOVES tile (a law key or a move key) to scroll to
   and highlight. Colours come from the theme's COLORS, so the cards sit
   in Standard's paper and Futuris's glass alike. The text states the rules
   exactly as the engine plays them (engine/constants.js, engine/rules.js). */
import React, { useEffect, useRef } from "react";
import { LINE_PUSHED } from "./shove-settings.js";
import { t, rich } from "./i18n.js";

export const OPEN_RULES_EVENT = "el-cabeza:open-rules";
// Sent when the player asks for the original game (ABOUT's link): the
// sphere closes and Nova returns to the Standard theme.
export const PLAY_ORIGINAL_EVENT = "el-cabeza:play-original";

export function openRules(tab = "quick", focus = null) {
  window.dispatchEvent(new CustomEvent(OPEN_RULES_EVENT, { detail: { tab, focus } }));
}

export const RULES_TABS = [
  { key: "about", label: "About" },
  { key: "quick", label: "Quick" },
  { key: "costs", label: "Costs" },
  { key: "game", label: "This game" },
  { key: "moves", label: "Moves" },
  { key: "turn", label: "Your turn" },
];

// One sentence per law, shared by "This game" and the MOVES tiles.
export const LAW_TEXT = {
  splitMovement: { name: "Split Movement, 2 Pieces", text: "Your actions can be shared between up to two pieces in one turn." },
  slide: { name: "Orthogonal Slide", text: "Any piece can move one open square along its row or column (north, south, east or west, not corner to corner) without tipping. A slide costs 2 actions." },
  diagonalSlide: { name: "Diagonal Slide", text: "Any piece can move one open square corner to corner without tipping, for 2 actions. On its own, or with Orthogonal Slide for all eight ways. A diagonal slide never shoves." },
  blackHoleSquares: { name: "Singularity Squares", text: "Two linked singularities. A piece standing on one square that enters one comes out of the other, one square past it on the same side it went in, and the turn ends. With two sets, the player picks which singularity it comes out of, either one in the other half of the board (with Exit from any other singularity, any of the other three), and it comes out of that one the same way; a piece pushed in comes out of that singularity's own partner." },
  cantileverPivot: { name: "Cantilever Pivot", text: "A Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro balanced on one cube can turn a quarter turn around it, for 1 action. Not while it's caught in a narrow Arco's opening (a Chico or an Alto); under an Arco Ancho, it can." },
  threeActions: { name: "3 Actions Per Turn", text: "Each turn has 3 actions instead of 2." },
  splitThree: { name: "Split Movement, 3 Pieces", text: "Your 3 actions can be shared between up to three pieces in one turn, one action each." },
  shoving: { name: "Shoving", text: "A piece rolling or sliding into pieces with fewer cubes than it, all together, pushes them along, for 1 extra action. A slide pushes them one square; a roll pushes them just past where it lands. Never diagonally, even with Diagonal Slide. Nothing may be behind them." },
  punto: { name: "Punto (komi)", text: "The side that opens has one action fewer on the game's first turn, to blunt the first strike: one action with 2 actions a turn, two with 3. Every turn after is whole." },
  closedCorners: { name: "Closed Corners", text: "A Cabeza can't step diagonally between two pieces that touch at their corners." },
};
// The sentence Swing past the edge adds (ACTIVE_LAWS.pivotPastEdge, off
// unless set; user: "make it a toggleable rules option. Off by default").
export const PIVOT_EDGE_TEXT = "With Swing past the edge, where a quarter turn would leave its arm out past the board's edge, it can go on round instead: a half turn the long way, out past the edge and back over the board, for 2 actions.";
// ...and Stop past the edge, the setting's third choice (ACTIVE_LAWS.
// pivotStopPastEdge; user's checklist, 2026-12-10).
export const PIVOT_STOP_TEXT = "With Stop past the edge, any part of a piece held up in the air may stay out past the board's edge, as long as every cube standing on the board is on a square of it. A piece can turn, slide, roll or be pushed out there, and back.";
// Cantilever pivot as this game has it.
export const pivotText = (laws = {}) => (laws.pivotStopPastEdge ? `${LAW_TEXT.cantileverPivot.text} ${PIVOT_STOP_TEXT}` : laws.pivotPastEdge ? `${LAW_TEXT.cantileverPivot.text} ${PIVOT_EDGE_TEXT}` : LAW_TEXT.cantileverPivot.text);

// Black holes as this game has them: one set, or two letting out on the
// other half (ACTIVE_LAWS.holeAnyExit off) or anywhere (on). `holes`: how
// many there are on the board, 2 or 4 (0: say it all).
export function blackHoleText(laws = {}, holes = 0) {
  if (holes === 2) return "Two linked singularities. A piece standing on one square that enters a singularity comes out of the other, one square past it on the same side it went in, and the turn ends.";
  if (holes === 4) {
    // (The player picks the singularity, not where it lands: user.)
    return laws.holeAnyExit
      ? "Two sets of linked singularities. A piece standing on one square that enters a singularity comes out of the singularity the player picks, any of the other three, one square past it on the same side it went in, and the turn ends; a piece pushed in comes out of that singularity's own partner."
      : "Two sets of linked singularities. A piece standing on one square that enters a singularity comes out of the singularity the player picks, either one in the other half of the board, one square past it on the same side it went in, and the turn ends; a piece pushed in comes out of that singularity's own partner.";
  }
  return LAW_TEXT.blackHoleSquares.text;
}

// Shoving as this game plays it: its settings (chassis/shove-settings.js)
// say whether rolls shove too (ACTIVE_LAWS.shoveOnRolls, on unless set to
// slides only), and whether a shove, a slide's or a roll's, may push your
// own pieces (ACTIVE_LAWS.shoveOwn, on unless set to opponents' only),
// and whether pieces behind block it or are pushed along too, the whole
// line (ACTIVE_LAWS.shoveChain, off unless set to push them).
export function shovingText(laws = {}) {
  // (A sentence at a time, as the tables have them: chassis/i18n.js.)
  const own = laws.shoveOwn === false ? "A shove pushes only the opponent's pieces: one of your own pieces in the way blocks the move." : "";
  const behind = laws.shoveChain ? LINE_PUSHED : "Nothing may be behind them.";
  const say = (...xs) => xs.filter(Boolean).join(" ");
  if (laws.shoveOnRolls === false)
    return say("Slides only: a piece sliding into pieces with fewer cubes than it, all together, pushes them one square along, for 1 extra action (a shoving slide costs 3), never diagonally.", "A roll into a piece is blocked.", behind, own);
  return say(LAW_TEXT.shoving.text.replace(/ Nothing may be behind them\.$/, ""), behind, own);
}

const mono = "'IBM Plex Mono', monospace";
const sans = "'IBM Plex Sans', sans-serif";

function Dots({ n, C, plus = false }) {
  const fill = C.accentDark || C.charcoal;
  return (
    <span style={{ display: "inline-flex", gap: 4, verticalAlign: "-1px" }}>
      {Array.from({ length: n }, (_, i) => (
        <span
          key={i}
          style={{
            width: 9, height: 9, borderRadius: "50%", boxSizing: "border-box",
            background: plus ? "transparent" : fill,
            border: plus ? `1.25px dashed ${C.accentLight || C.slate}` : "none",
            boxShadow: !plus && C.accentDark ? `0 0 5px ${C.accentDark}` : "none",
            opacity: plus ? 0.9 : 0.75,
          }}
        />
      ))}
    </span>
  );
}

const Label = ({ children, C }) => (
  <span style={{ fontFamily: mono, fontSize: 10.5, letterSpacing: "0.12em", textTransform: "uppercase", color: C.accentDark || C.slate }}>{children}</span>
);

/* ---------------------------------------------------------------- A */
function QuickCard({ C, budget }) {
  const rows = [
    // (Each line whole, its bold words marked, for the language tables:
    // chassis/i18n.js rich.)
    ["Win", rich("Get your <b>Cabeza</b> to the far row, or crush the enemy Cabeza by landing a block on it.")],
    ["Must", rich("<b>Move at least 1 piece, 1 time.</b> Skipping your turn is not allowed.")],
    ["Turn", <>{rich("Spend up to <b>{n} actions</b>", { n: budget })} <Dots n={budget} C={C} /> on one piece. You can stop after one move: hold the piece you moved, or press End turn.</>],
    ["Blocks", rich("Every piece but the Cabeza. Tip over an edge: north, south, east or west. <b>1 action</b> a roll.")],
    // The Opa is a block with its own cost, so it sits indented under Blocks.
    ["Opa", rich("The big cube's move costs <b>2 actions</b>, and it moves once per turn."), true],
    ["Cabeza", rich("Steps one square in any of 8 directions. <b>1 action</b>. It can't crush.")],
    ["Free", <>Moving back to where you already were this turn costs nothing.</>],
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
      {rows.map(([k, v, sub]) => (
        <div key={k} data-testid={`rules-quick-${k.toLowerCase()}`} style={{ display: "grid", gridTemplateColumns: "72px 1fr", gap: 10, alignItems: "baseline", marginTop: sub ? -4 : 0 }}>
          <span style={{ paddingLeft: sub ? 12 : 0, whiteSpace: "nowrap" }}>
            {sub && <span style={{ color: C.slate, marginRight: 4 }}>└</span>}
            <Label C={C}>{k}</Label>
          </span>
          <span>{v}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- B */
function CostsCard({ C, classic }) {
  const all = [
    ["Roll a block", "Tip it over one edge", <Dots n={1} C={C} />],
    ["Cabeza step", "Any of 8 directions", <Dots n={1} C={C} />],
    ["Opa move", "Roll or slide; once per turn", <Dots n={2} C={C} />],
    ["Slide", "One square, no tipping", <Dots n={2} C={C} />, true],
    ["Pivot", "Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro on one cube", <Dots n={1} C={C} />, true],
    ["Shove", "Added to the move that pushes", <Dots n={1} C={C} plus />, true],
    ["Back to an earlier spot", "This turn only", <span style={{ color: C.slate }}>free</span>],
  ];
  // The classic game (engine/journey.js): no laws.
  const rows = classic ? all.filter((r) => !r[3]) : all;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: mono, fontSize: 11, letterSpacing: "0.08em", textTransform: "uppercase", border: `1px solid ${C.slateSoft}`, background: C.slateFaint, padding: "8px 10px" }}>
        <span>Actions per turn</span>
        <span>2{!classic && <span style={{ color: C.slate }}> · 3 with 3 Actions</span>}</span>
      </div>
      <div>
        {rows.map(([name, sub, cost, law]) => (
          <div key={name} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderTop: `1px solid ${C.slateSoft}` }}>
            <div>
              <div>
                {name}
                {law && <span style={{ marginLeft: 7, fontFamily: mono, fontSize: 8.5, letterSpacing: "0.14em", color: C.accentLight || C.slate, border: `1px solid ${C.slateSoft}`, padding: "1px 4px", verticalAlign: 1 }}>LAW</span>}
              </div>
              <div style={{ fontSize: 11.5, color: C.slate }}>{sub}</div>
            </div>
            <div style={{ flexShrink: 0 }}>{cost}</div>
          </div>
        ))}
      </div>
      <div style={{ fontFamily: mono, fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: C.slate, textAlign: "center" }}>
        {classic ? "Actions don't carry over" : "Anything costing 3 needs 3 Actions · actions don't carry over"}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- C */
function GameCard({ C, game, onFocus, classic, reality }) {
  // (Three pieces says it all: not two-piece Split Movement beside it.)
  const on = classic ? [] : Object.keys(LAW_TEXT).filter((k) => game.laws[k] && !(k === "splitMovement" && game.laws.splitThree));
  const extras = [];
  if (game.rows !== 10 || game.cols !== 10) extras.push(t("{rows} × {cols} board", { rows: game.rows, cols: game.cols }));
  if (game.missing && !classic) extras.push(t("{n} missing squares", { n: game.missing }));
  if (game.newTypes.length && !classic) extras.push(...game.newTypes);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Where this game is being played (user: always at the top). */}
      {reality && (
        <div data-testid="game-reality" style={{ paddingBottom: 10, marginBottom: 2, borderBottom: `1px solid ${C.slateSoft || C.slate}` }}>
          <div style={{ fontFamily: mono, fontSize: 10.5, letterSpacing: "0.14em", textTransform: "uppercase", color: C.slate }}>Playing in</div>
          <div style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.3, marginTop: 2 }}>{reality}</div>
        </div>
      )}
      {on.length === 0 ? (
        <div style={{ color: C.slate }}>{classic ? "This game plays the classic rules." : "No laws are on: this game plays the standard rules."}</div>
      ) : (
        on.map((k) => {
          const text = k === "shoving" ? shovingText(game.laws) : k === "blackHoleSquares" ? blackHoleText(game.laws, game.holes) : k === "cantileverPivot" ? pivotText(game.laws) : LAW_TEXT[k].text;
          return (
            <button
              key={k}
              type="button"
              data-testid={`rules-game-law-${k}`}
              onClick={() => onFocus(k)}
              style={{ all: "unset", cursor: "pointer", display: "grid", gridTemplateColumns: "8px 1fr", gap: 10 }}
            >
              <span style={{ width: 8, height: 8, marginTop: 6, background: C.accentDark || C.charcoal }} />
              <span>
                <span style={{ display: "block", fontWeight: 600 }}>{LAW_TEXT[k].name}</span>
                <span style={{ display: "block", fontSize: 13 }}>{text}</span>
              </span>
            </button>
          );
        })
      )}
      <div style={{ fontSize: 12.5, color: C.slate, borderTop: `1px solid ${C.slateSoft}`, paddingTop: 10 }}>
        Always true: win by reaching the far row or crushing the enemy Cabeza. Rolls and Cabeza steps cost 1, an Opa move 2.
      </div>
      {extras.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {extras.map((x) => (
            <span key={x} style={{ fontFamily: mono, fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", border: `1px solid ${C.slateSoft}`, borderRadius: 999, padding: "4px 8px" }}>{x}</span>
          ))}
        </div>
      )}
      {on.length > 0 && <div style={{ fontFamily: mono, fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: C.slate, textAlign: "center" }}>Tap a law to see it move</div>}
    </div>
  );
}

/* ---------------------------------------------------------------- D */
/* Each tile is a small looping SVG, seen from directly above the board
   so the move reads as squares crossed: a 120 x 60 box holding a grid of
   16-unit squares. A roll shows a quick flip (the piece narrows as it
   tips over the edge between squares); a slide glides flat. `ink` is the
   piece colour (every piece shown is the same side's), `glow` the
   grid/arrow colour, `alt` the goal-row highlight,
   `warn` the crush/void colour. */
const SQ = 16;
const X0 = 12, Y0 = 6; // top-left of the 6 x 3 grid
const cx = (c) => X0 + c * SQ;
const cy = (r) => Y0 + r * SQ;
function tiles(C) {
  const ink = C.accentDark || C.charcoal;
  const glow = C.accentDark || C.slate;
  const alt = C.accentLight || C.slate;
  const warn = C.accentDanger || "#c0392b";
  const grid = (cols = 6, rows = 3, x0 = X0, y0 = Y0) => {
    const out = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++)
        out.push(<rect key={`${r}-${c}`} x={x0 + c * SQ} y={y0 + r * SQ} width={SQ} height={SQ} fill="none" stroke={glow} strokeOpacity=".28" />);
    return out;
  };
  // A piece covering w x h squares from square (c, r), inset 2 units.
  const piece = (c, r, w = 1, h = 1, colour = ink, extra = {}) => (
    <rect x={cx(c) + 2} y={cy(r) + 2} width={w * SQ - 4} height={h * SQ - 4} fill={colour} fillOpacity=".35" stroke={colour} strokeWidth="1.2" {...extra} />
  );
  const ghost = (c, r, w = 1, h = 1) => (
    <rect x={cx(c) + 2} y={cy(r) + 2} width={w * SQ - 4} height={h * SQ - 4} fill="none" stroke={glow} strokeOpacity=".45" strokeDasharray="2 2" />
  );
  const disc = (c, r, colour = C.charcoal) => <circle cx={cx(c) + 8} cy={cy(r) + 8} r="5" fill={colour} />;
  const fb = { transformBox: "fill-box", transformOrigin: "center" };
  const fbLeft = { transformBox: "fill-box", transformOrigin: "left center" };
  const vb = { transformBox: "view-box" };
  // Two-panel tiles: seen from ABOVE on the left (a 12-unit grid), from the
  // SIDE on the right (ground at y = 48, 12-unit cubes, looking north).
  const MS = 12, MX = 4, MY = 12;
  // r0: the first row drawn (a one-row strip can sit in the middle).
  const miniGrid = (cols = 4, rows = 3, r0 = 0) => {
    const out = [];
    for (let r = r0; r < r0 + rows; r++)
      for (let c = 0; c < cols; c++)
        out.push(<rect key={`m${r}-${c}`} x={MX + c * MS} y={MY + r * MS} width={MS} height={MS} fill="none" stroke={glow} strokeOpacity=".28" />);
    return out;
  };
  const mini = (c, r, w = 1, h = 1, extra = {}) => (
    <rect x={MX + c * MS + 1.5} y={MY + r * MS + 1.5} width={w * MS - 3} height={h * MS - 3} fill={ink} fillOpacity=".35" stroke={ink} strokeWidth="1.1" {...extra} />
  );
  // The two panels' labels, the divider and the SIDE panel's floor; gaps
  // lists SIDE columns (see SX below) where the floor is open: a black
  // hole, a missing square.
  const panelsWith = (gaps = []) => {
    const cuts = gaps.map((c) => [66 + c * MS, 66 + (c + 1) * MS]).sort((a, b) => a[0] - b[0]);
    const floor = [];
    let x = 64;
    cuts.forEach(([a, b]) => { if (a > x) floor.push([x, a]); x = Math.max(x, b); });
    if (x < 116) floor.push([x, 116]);
    return (
      <>
        <text x="28" y="7" fontFamily={mono} fontSize="5.5" letterSpacing=".6" fill={glow} fillOpacity=".75" textAnchor="middle">ABOVE</text>
        <text x="90" y="7" fontFamily={mono} fontSize="5.5" letterSpacing=".6" fill={glow} fillOpacity=".75" textAnchor="middle">SIDE</text>
        <line x1="59" y1="10" x2="59" y2="52" stroke={glow} strokeOpacity=".2" />
        {floor.map(([a, b]) => <line key={a} x1={a} y1="48.5" x2={b} y2="48.5" stroke={glow} strokeOpacity=".4" />)}
      </>
    );
  };
  const panels = panelsWith();
  const cube = (x, y, extra = {}) => <rect x={x} y={y} width={MS} height={MS} fill={ink} fillOpacity=".3" stroke={ink} strokeWidth="1.1" {...extra} />;
  /* The SIDE panel's squares: column c from x = 66, ticked along the
     floor, so a roll reads as squares crossed there too. A piece turns
     about the floor edge it tips over (rot: a group rotated about a
     point). */
  const SX = (c) => 66 + c * MS;
  const ticks = (n = 5) => (
    <g stroke={glow} strokeOpacity=".35">
      {Array.from({ length: n }, (_, i) => <line key={i} x1={SX(i)} y1="48.5" x2={SX(i)} y2="51.5" />)}
    </g>
  );
  const sideGhost = (c, w = 1, h = 1) => <rect x={SX(c)} y={48 - h * MS} width={w * MS} height={h * MS} fill="none" stroke={glow} strokeOpacity=".45" strokeDasharray="2 2" />;
  const rot = (cls, px, py, children) => <g className={cls} style={{ ...vb, transformOrigin: `${px}px ${py}px` }}>{children}</g>;
  const miniGhost = (c, r, w = 1, h = 1) => <rect x={MX + c * MS + 1.5} y={MY + r * MS + 1.5} width={w * MS - 3} height={h * MS - 3} fill="none" stroke={glow} strokeOpacity=".45" strokeDasharray="2 2" />;
  const miniDisc = (c, r, colour = C.charcoal) => <circle cx={MX + c * MS + 6} cy={MY + r * MS + 6} r="3.5" fill={colour} />;
  return [
    {
      key: "roll", title: "Roll", cost: <Dots n={1} C={C} />, text: "A block tips over one edge into the next square: north, south, east or west.",
      svg: (
        <>
          {panels}
          {miniGrid()}
          {miniGhost(2, 1)}
          <g className="ec-rc-rollM" style={fb}>{mini(1, 1)}</g>
          {ticks()}
          {sideGhost(1)}
          {rot("ec-rc-rotate", SX(1), 48, cube(SX(0), 36))}
        </>
      ),
    },
    {
      key: "flaco", title: "Tall pieces tumble", cost: <Dots n={1} C={C} />, text: "A standing Flaco tips over and lands lying down across the next two squares. Roll it on and it stands back up.",
      svg: (
        <>
          {panels}
          {miniGrid()}
          <rect x={MX + MS + 1.5} y={MY + MS + 1.5} width={2 * MS - 3} height={MS - 3} fill="none" stroke={glow} strokeOpacity=".45" strokeDasharray="2 2" />
          <g className="ec-rc-tumbleM" style={fbLeft}>{mini(0, 1, 1, 1, { strokeWidth: 2 })}</g>
          <g className="ec-rc-rotate" style={{ ...vb, transformOrigin: "82px 48px" }}>{cube(70, 24)}{cube(70, 36)}</g>
        </>
      ),
    },
    {
      key: "cabeza", title: "Cabeza step", cost: <Dots n={1} C={C} />, text: "The Cabeza steps one square in any of 8 directions. It never crushes.",
      svg: (
        <>
          {grid(3, 3, 36, 6)}
          <g stroke={glow} strokeWidth="1" strokeOpacity=".6">
            <path d="M60 22v-10M60 38v10M52 30h-10M68 30h10M54 24l-7-7M66 24l7-7M54 36l-7 7M66 36l7 7" />
          </g>
          <g className="ec-rc-step" style={vb}><circle cx="60" cy="30" r="5" fill={C.charcoal} /></g>
        </>
      ),
    },
    {
      key: "opa", title: "Opa", cost: <Dots n={2} C={C} />, text: "The big cube covers four squares and rolls two squares at once. Its move costs 2 actions, and it moves only once per turn.",
      svg: (
        <>
          {panels}
          {miniGrid()}
          {miniGhost(2, 0, 2, 2)}
          <g className="ec-rc-opaM" style={fb}>{mini(0, 0, 2, 2)}</g>
          {ticks()}
          {sideGhost(2, 2, 2)}
          {rot("ec-rc-rotate", SX(2), 48, <rect x={SX(0)} y={48 - 2 * MS} width={2 * MS} height={2 * MS} fill={ink} fillOpacity=".3" stroke={ink} strokeWidth="1.1" />)}
        </>
      ),
    },
    {
      key: "crush", title: "Crush", cost: null, text: "Roll a block onto the enemy Cabeza's square to crush it. Crushing their last Cabeza wins.",
      svg: (
        <>
          {panels}
          {miniGrid()}
          <g className="ec-rc-crushdisc" style={fb}>{miniDisc(2, 1, warn)}</g>
          <g className="ec-rc-rollM" style={fb}>{mini(1, 1)}</g>
          {ticks()}
          <g className="ec-rc-flatten" style={{ transformBox: "fill-box", transformOrigin: "center bottom" }}><rect x={SX(1) + 1.5} y="45" width={MS - 3} height="3" rx="1.5" fill={warn} /></g>
          {rot("ec-rc-rotate", SX(1), 48, cube(SX(0), 36))}
        </>
      ),
    },
    {
      key: "win", title: "Reach the far row", cost: null, text: "Step your Cabeza onto the opponent's back row to win.",
      svg: (
        <>
          {grid(5, 3, 20, 6)}
          <rect className="ec-rc-goal" x="20" y="6" width="80" height="16" fill={alt} fillOpacity=".25" />
          <g className="ec-rc-win" style={vb}><circle cx="60" cy="30" r="5" fill={C.charcoal} /></g>
        </>
      ),
    },
    {
      key: "free", title: "Free way back", cost: <span style={{ color: C.slate }}>free</span>, text: "Change your mind: moving back to where you already were this turn gives the actions back.",
      svg: (
        <>
          {panels}
          {miniGrid()}
          <g className="ec-rc-rollbackM" style={fb}>{mini(1, 1)}</g>
          {ticks()}
          {rot("ec-rc-rotback", SX(1), 48, cube(SX(0), 36))}
          <circle cx="102" cy="20" r="3" fill={ink} opacity=".75" />
          <circle className="ec-rc-refund" cx="110" cy="20" r="3" fill={ink} />
        </>
      ),
    },
    {
      key: "shelter", title: "Shelter", cost: null, text: "A Cabeza can shelter under a Codo's overhang or in an Arco's opening. It never stops a piece rolling over it.",
      svg: (
        <>
          {panels}
          {miniGrid()}
          <g className="ec-rc-shelterM" style={fb}><circle cx={MX + MS + 6} cy={MY + MS + 6} r="3.5" fill={C.charcoal} /></g>
          {mini(0, 1, 1, 1)}
          {mini(1, 1, 1, 1, { fillOpacity: ".12", strokeDasharray: "2 1.5" })}
          <g className="ec-rc-shelterM" style={fb}><ellipse cx="88" cy="45.5" rx="5" ry="2.5" fill={C.charcoal} /></g>
          {cube(70, 36)}{cube(70, 24)}{cube(82, 24)}
        </>
      ),
    },
    {
      key: "slide", law: "slide", title: "Orthogonal Slide", cost: <Dots n={2} C={C} />, text: "Any piece glides one square along its row or column (north, south, east or west, not corner to corner) without tipping, so a lying Flaco stays lying down (a roll would stand it up). Costs 2 actions.",
      svg: (
        <>
          {grid()}
          {ghost(2, 1, 2, 1)}
          <g className="ec-rc-slideT" style={fb}>{piece(1, 1, 2, 1)}</g>
        </>
      ),
    },
    {
      key: "diagonalSlide", law: "diagonalSlide", title: "Diagonal Slide", cost: <Dots n={2} C={C} />, text: "A piece glides one square corner to corner without tipping. On its own, or with Orthogonal Slide for all eight ways. A diagonal slide never shoves.",
      svg: (
        <>
          {grid(3, 3, 36, 6)}
          <g className="ec-rc-diag" style={vb}><rect x="38" y="40" width="12" height="12" fill={ink} fillOpacity=".35" stroke={ink} strokeWidth="1.2" /></g>
        </>
      ),
    },
    {
      key: "shoving", law: "shoving", title: "Shove", cost: <Dots n={1} C={C} plus />, text: "Rolling or sliding into pieces with fewer cubes, all together, pushes them along, for 1 extra action: a slide one square, a roll just past where it lands. Never diagonally. Anything behind them blocks, unless set to push a line. Set to slides only, a roll can't shove.",
      svg: (
        <>
          {grid()}
          <g className="ec-rc-slideT" style={fb}>{piece(0, 0, 2, 2)}</g>
          <g className="ec-rc-slideT" style={fb}>{piece(2, 1)}</g>
        </>
      ),
    },
    {
      key: "shoveRoll", law: "shoving", title: "Shove by rolling", cost: <Dots n={1} C={C} plus />, text: "A roll shoves too (unless the game is set to slides only; set to the opponent's pieces only, one of your own pieces in the way blocks it): the pieces go just past where it lands. Here a standing Flaco tips over and pushes a Turrito two squares.",
      svg: (
        <>
          {panels}
          {miniGrid()}
          {miniGhost(1, 1, 2, 1)}
          <g className="ec-rc-push2" style={fb}>{mini(1, 1)}</g>
          <g className="ec-rc-tumbleM" style={fbLeft}>{mini(0, 1, 1, 1, { strokeWidth: 2 })}</g>
          {ticks()}
          <g className="ec-rc-push2" style={fb}>{cube(SX(1), 36)}</g>
          {rot("ec-rc-rotate", SX(1), 48, <>{cube(SX(0), 24)}{cube(SX(0), 36)}</>)}
        </>
      ),
    },
    {
      // (User: "allow you to push however many blocks are in the path
      // behind it, as long as the total number of cubes is less than the
      // pushing piece.")
      key: "shoveLine", law: "shoving", title: "Shove a line", cost: <Dots n={1} C={C} plus />, text: "Set to push pieces behind too, a shove pushes the whole line in its way, as long as all of it together has fewer cubes than the piece pushing: here an Opa slides two Turritos along one square. Otherwise anything behind them blocks.",
      svg: (
        <>
          {grid()}
          <g className="ec-rc-slideT" style={fb}>{piece(0, 0, 2, 2)}</g>
          <g className="ec-rc-slideT" style={fb}>{piece(2, 1)}</g>
          <g className="ec-rc-slideT" style={fb}>{piece(3, 1)}</g>
        </>
      ),
    },
    {
      key: "cantileverPivot", law: "cantileverPivot", title: "Pivot", cost: <Dots n={1} C={C} />, text: "A Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro balanced on one cube turns a quarter turn around it. Its arm is held up, so it swings right over a Cabeza. Not while it's caught in a narrow Arco's opening (a Chico or an Alto); under an Arco Ancho, it can. " + PIVOT_EDGE_TEXT + " " + PIVOT_STOP_TEXT,
      svg: (
        <>
          {panels}
          {miniGrid()}
          <circle cx={MX + 2 * MS + 6} cy={MY + MS + 6} r="3.5" fill={C.charcoal} />
          {mini(1, 1, 1, 1, { fillOpacity: ".5" })}
          <g className="ec-rc-pivot" style={{ ...vb, transformOrigin: `${MX + MS + 6}px ${MY + MS + 6}px` }}>
            {mini(1, 0, 1, 1, { fillOpacity: ".18", strokeDasharray: "2 1.5" })}
          </g>
          <circle cx={MX + MS + 6} cy={MY + MS + 6} r="1.4" fill={glow} />
          <ellipse cx="88" cy="45.5" rx="5" ry="2.5" fill={C.charcoal} />
          {cube(70, 36)}{cube(70, 24)}
          <g className="ec-rc-armGrow" style={fbLeft}>{cube(82, 24)}</g>
        </>
      ),
    },
    {
      key: "blackHoleSquares", law: "blackHoleSquares", title: "Singularity", cost: null,
      text: "Only a piece standing on one square can enter: a Cabeza, a Turrito, or an upright Flaco or 1×3. It comes out of the other singularity on the same side it went in (here: in from the west, out to the west), and the turn ends. With two sets of singularities, it may come out of either one in the other half of the board (with Exit from any other singularity, any of the other three), the same way.",
      svg: (
        <>
          {panelsWith([1, 3])}
          {miniGrid(4, 1, 1)}
          <circle cx={MX + MS + 6} cy={MY + 18} r="4.5" fill="#000" stroke={glow} strokeOpacity=".8" />
          <circle cx={MX + 3 * MS + 6} cy={MY + 18} r="4.5" fill="#000" stroke={glow} strokeOpacity=".8" />
          <text x={MX + MS + 6} y={MY + 9} fontFamily={mono} fontSize="5.5" fill={glow} textAnchor="middle">IN</text>
          <text x={MX + 3 * MS + 6} y={MY + 9} fontFamily={mono} fontSize="5.5" fill={glow} textAnchor="middle">OUT</text>
          {/* In: it moves onto the hole and shrinks into it (the move and the
             shrink on separate groups, so it shrinks toward the hole). */}
          <g className="ec-rc-bh-inS" style={{ ...vb, transformOrigin: `${MX + MS + 6}px ${MY + 18}px` }}>
            <g className="ec-rc-bh-inT" style={fb}>{mini(0, 1)}</g>
          </g>
          {/* Out: it grows out of the other hole, then rolls back west. */}
          <g className="ec-rc-bh-outS" style={{ ...vb, transformOrigin: `${MX + 3 * MS + 6}px ${MY + 18}px` }}>
            <g className="ec-rc-bh-outT" style={fb}>{mini(3, 1)}</g>
          </g>
          {/* From the side: the holes are gaps in the floor. In it drops;
             out of the other it rises and tips back the way it came in. */}
          <rect x={SX(1)} y="48.5" width={MS} height="5" fill="#000" stroke={glow} strokeOpacity=".6" />
          <rect x={SX(3)} y="48.5" width={MS} height="5" fill="#000" stroke={glow} strokeOpacity=".6" />
          <g className="ec-rc-bh-drop" style={vb}>{rot("ec-rc-bh-tipIn", SX(1), 48, cube(SX(0), 36))}</g>
          <g className="ec-rc-bh-rise" style={vb}>{rot("ec-rc-bh-tipOut", SX(3), 48, cube(SX(3), 36))}</g>
        </>
      ),
    },
    {
      key: "splitMovement", law: "splitMovement", title: "Split Movement, 2 Pieces", cost: null, text: "Your actions can be shared between up to two pieces. Here a Turrito rolls for 1 action, then a lying Flaco rolls over its long side, one square, and stays lying down, for the other. With Split Movement, 3 Pieces (and 3 actions), up to three pieces, an action each.",
      svg: (
        <>
          {panels}
          {miniGrid()}
          <text x={MX + 6} y={MY + 8} fontFamily={mono} fontSize="6" fill={glow} textAnchor="middle">1</text>
          <text x={MX + 2 * MS + 6} y={MY + MS + 14} fontFamily={mono} fontSize="6" fill={glow} textAnchor="middle">2</text>
          <g className="ec-rc-rollM" style={fb}>{mini(0, 0)}</g>
          <g className="ec-rc-roll2M" style={fb}>{mini(2, 1, 1, 2)}</g>
          {ticks()}
          {/* Seen from the south the lying Flaco's end is one square: it
             rolls over its long side and stays lying down. */}
          {rot("ec-rc-rotate", SX(1), 48, cube(SX(0), 36))}
          {rot("ec-rc-rotate2", SX(3), 48, cube(SX(2), 36, { fillOpacity: ".45" }))}
          <text x={SX(0) + 6} y="32" fontFamily={mono} fontSize="6" fill={glow} textAnchor="middle">1</text>
          <text x={SX(2) + 6} y="32" fontFamily={mono} fontSize="6" fill={glow} textAnchor="middle">2</text>
        </>
      ),
    },
    {
      key: "threeActions", law: "threeActions", title: "3 Actions", cost: <Dots n={3} C={C} />, text: LAW_TEXT.threeActions.text + " A slide plus a roll now fits in one turn.",
      svg: (
        <>
          {[40, 60, 80].map((x, i) => (
            <circle key={x} className={`ec-rc-dot${i}`} cx={x} cy="30" r="7" fill={ink} />
          ))}
        </>
      ),
    },
    {
      key: "punto", law: "punto", title: "Punto (komi)", cost: null, text: LAW_TEXT.punto.text + " One action is one roll or one Cabeza step: no Opa move, no slide.",
      svg: (
        <>
          <circle className="ec-rc-dot0" cx="48" cy="30" r="7" fill={ink} />
          <circle cx="72" cy="30" r="7" fill="none" stroke={ink} strokeWidth="1.2" strokeDasharray="3 2" opacity=".6" />
          <text x="60" y="52" fontFamily={mono} fontSize="6" fill={glow} textAnchor="middle">TURN 1 · ONE ACTION FEWER</text>
        </>
      ),
    },
    {
      // (User: "Add rules toggle switch for Cabeza pieces allowed / not
      // allowed to move diagonally between pieces touching at their
      // corners." Two pieces touching at one corner, the Cabeza's step
      // between them refused: the X on the corner.)
      key: "closedCorners", law: "closedCorners", title: "Closed corners", cost: null, text: LAW_TEXT.closedCorners.text + " If either square beside its path is open, it can.",
      svg: (
        <>
          {grid(3, 3, 36, 6)}
          <rect x="38" y="24" width="12" height="12" fill={ink} fillOpacity=".35" stroke={ink} strokeWidth="1.2" />
          <rect x="54" y="40" width="12" height="12" fill={ink} fillOpacity=".35" stroke={ink} strokeWidth="1.2" />
          <circle cx="60" cy="30" r="5" fill="none" stroke={glow} strokeOpacity=".45" strokeDasharray="2 2" />
          <g className="ec-rc-nudge" style={vb}><circle cx="44" cy="46" r="5" fill={C.charcoal} /></g>
          <g className="ec-rc-xflash" stroke={warn} strokeWidth="1.6" strokeLinecap="round"><path d="M49 35l6 6M55 35l-6 6" /></g>
        </>
      ),
    },
    {
      key: "missing", title: "Missing squares", cost: null, text: "A topology option: nothing can stand on a missing square, though an overhang may reach over one. A piece can't move onto it.",
      svg: (
        <>
          {panelsWith([2])}
          {miniGrid()}
          <rect x={MX + 2 * MS} y={MY + MS} width={MS} height={MS} fill={C.cream} stroke={warn} strokeOpacity=".7" strokeDasharray="2 1.5" />
          <g className="ec-rc-approachM" style={fb}>{mini(0, 1)}</g>
          <g className="ec-rc-xflash" stroke={warn} strokeWidth="1.6" strokeLinecap="round"><path d={`M${MX + 2 * MS + 3} ${MY + MS + 3}l6 6M${MX + 2 * MS + 9} ${MY + MS + 3}l-6 6`} /></g>
          {ticks()}
          {/* The missing square is a gap in the floor: the block tips toward
             it and settles back. */}
          <rect x={SX(2)} y="48.5" width={MS} height="4" fill="none" stroke={warn} strokeOpacity=".7" strokeDasharray="2 1.5" />
          {rot("ec-rc-rollA", SX(1), 48, rot("ec-rc-tipA", SX(1), 36, cube(SX(0), 36)))}
          <g className="ec-rc-xflash" stroke={warn} strokeWidth="1.6" strokeLinecap="round"><path d={`M${SX(2) + 3} 38l6 6M${SX(2) + 9} 38l-6 6`} /></g>
        </>
      ),
    },
  ];
}

const KEYFRAMES = `
.ec-rc-anim .ec-rc-tumbleM { animation: ecRcTumbleM 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-rotate { animation: ecRcRotate 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-shelterM { animation: ecRcShelterM 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-armGrow { animation: ecRcArmGrow 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-xflash { animation: ecRcX 3.6s linear infinite; }
.ec-rc-anim .ec-rc-rollM { animation: ecRcRollM 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-roll2M { animation: ecRcRoll2M 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-opaM { animation: ecRcOpaM 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-rollbackM { animation: ecRcRollBackM 4s ease-in-out infinite; }
.ec-rc-anim .ec-rc-rotback { animation: ecRcRotBack 4s ease-in-out infinite; }
.ec-rc-anim .ec-rc-rotate2 { animation: ecRcRotate2 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-flatten { animation: ecRcFlatten 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-push2 { animation: ecRcPush2 3.2s linear infinite; }
.ec-rc-anim .ec-rc-approachM { animation: ecRcApproachM 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-rollA { animation: ecRcRollA 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-tipA { animation: ecRcTipA 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-bh-inT { animation: ecRcBhInT 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-bh-inS { animation: ecRcBhInS 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-bh-outT { animation: ecRcBhOutT 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-bh-outS { animation: ecRcBhOutS 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-bh-tipIn { animation: ecRcBhTipIn 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-bh-drop { animation: ecRcBhDrop 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-bh-rise { animation: ecRcBhRise 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-bh-tipOut { animation: ecRcBhTipOut 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-refund { animation: ecRcRefund 4s ease-in-out infinite; }
.ec-rc-anim .ec-rc-step { animation: ecRcStep 4.8s ease-in-out infinite; }
.ec-rc-anim .ec-rc-crushdisc { animation: ecRcCrush 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-win { animation: ecRcWin 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-goal { animation: ecRcGoal 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-slideT { animation: ecRcSlideT 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-diag { animation: ecRcDiag 3.2s ease-in-out infinite; }
.ec-rc-anim .ec-rc-nudge { animation: ecRcNudge 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-pivot { animation: ecRcPivot 3.6s ease-in-out infinite; }
.ec-rc-anim .ec-rc-dot0 { animation: ecRcDot 3s ease-in-out infinite; }
.ec-rc-anim .ec-rc-dot1 { animation: ecRcDot 3s ease-in-out 0.25s infinite; }
.ec-rc-anim .ec-rc-dot2 { animation: ecRcDot 3s ease-in-out 0.5s infinite; }
@keyframes ecRcRefund { 0%,20% { opacity: .75 } 35%,60% { opacity: .15 } 80%,100% { opacity: .75 } }
@keyframes ecRcStep { 0%,8% { transform: translate(0,0) } 20%,30% { transform: translate(16px,0) } 42%,52% { transform: translate(0,0) } 64%,74% { transform: translate(-16px,-16px) } 86%,100% { transform: translate(0,0) } }
@keyframes ecRcCrush { 0%,38% { transform: scale(1); opacity: 1 } 46%,82% { transform: scale(.35); opacity: .35 } 90% { opacity: 0 } 100% { transform: scale(1); opacity: 1 } }
@keyframes ecRcWin { 0%,15% { transform: translate(0,0) } 45%,85% { transform: translate(0,-16px) } 100% { transform: translate(0,0) } }
@keyframes ecRcGoal { 0%,42% { opacity: .15 } 50%,80% { opacity: .9 } 100% { opacity: .15 } }
@keyframes ecRcSlideT { 0%,15% { transform: translate(0,0); opacity: 1 } 45%,80% { transform: translate(16px,0); opacity: 1 } 90% { transform: translate(16px,0); opacity: 0 } 91% { transform: translate(0,0); opacity: 0 } 100% { transform: translate(0,0); opacity: 1 } }
@keyframes ecRcDiag { 0%,15% { transform: translate(0,0); opacity: 1 } 45%,80% { transform: translate(16px,-16px); opacity: 1 } 90% { opacity: 0; transform: translate(16px,-16px) } 91% { transform: translate(0,0); opacity: 0 } 100% { opacity: 1 } }
@keyframes ecRcPivot { 0%,15% { transform: rotate(0) } 45%,80% { transform: rotate(90deg) } 100% { transform: rotate(0) } }
/* (Closed corners: the Cabeza leans at the corner as the X flashes, ecRcX, and settles back.) */
@keyframes ecRcNudge { 0%,28% { transform: translate(0,0) } 44%,62% { transform: translate(5px,-5px) } 76%,100% { transform: translate(0,0) } }
@keyframes ecRcDot { 0%,10% { opacity: .15 } 25%,85% { opacity: .85 } 100% { opacity: .15 } }
@keyframes ecRcTumbleM { 0%,15% { transform: translate(0,0) scaleX(1); opacity: 1 } 30% { transform: translate(9px,0) scaleX(.35) } 45%,80% { transform: translate(12px,0) scaleX(2.333); opacity: 1 } 90% { transform: translate(12px,0) scaleX(2.333); opacity: 0 } 91% { transform: translate(0,0) scaleX(1); opacity: 0 } 100% { transform: translate(0,0) scaleX(1); opacity: 1 } }
@keyframes ecRcRotate { 0%,15% { transform: rotate(0); opacity: 1 } 45%,80% { transform: rotate(90deg); opacity: 1 } 90% { transform: rotate(90deg); opacity: 0 } 91% { transform: rotate(0); opacity: 0 } 100% { transform: rotate(0); opacity: 1 } }
@keyframes ecRcShelterM { 0%,10% { transform: translate(12px,0) } 45%,80% { transform: translate(0,0) } 100% { transform: translate(12px,0) } }
@keyframes ecRcArmGrow { 0%,15% { transform: scaleX(0) } 45%,80% { transform: scaleX(1) } 100% { transform: scaleX(0) } }
@keyframes ecRcRollM { 0%,15% { transform: translate(0,0) scaleX(1); opacity: 1 } 30% { transform: translate(6px,0) scaleX(.3) } 45%,80% { transform: translate(12px,0) scaleX(1); opacity: 1 } 90% { transform: translate(12px,0); opacity: 0 } 91% { transform: translate(0,0); opacity: 0 } 100% { transform: translate(0,0); opacity: 1 } }
@keyframes ecRcRoll2M { 0%,45% { transform: translate(0,0) scaleX(1); opacity: 1 } 58% { transform: translate(6px,0) scaleX(.3) } 70%,82% { transform: translate(12px,0) scaleX(1); opacity: 1 } 90% { transform: translate(12px,0); opacity: 0 } 91% { transform: translate(0,0); opacity: 0 } 100% { transform: translate(0,0); opacity: 1 } }
@keyframes ecRcOpaM { 0%,15% { transform: translate(0,0) scaleX(1); opacity: 1 } 30% { transform: translate(12px,0) scaleX(.3) } 45%,80% { transform: translate(24px,0) scaleX(1); opacity: 1 } 90% { transform: translate(24px,0); opacity: 0 } 91% { transform: translate(0,0); opacity: 0 } 100% { transform: translate(0,0); opacity: 1 } }
@keyframes ecRcRollBackM { 0%,10% { transform: translate(0,0) scaleX(1) } 22% { transform: translate(6px,0) scaleX(.3) } 35%,55% { transform: translate(12px,0) scaleX(1) } 67% { transform: translate(6px,0) scaleX(.3) } 80%,100% { transform: translate(0,0) scaleX(1) } }
@keyframes ecRcRotBack { 0%,10% { transform: rotate(0) } 35%,55% { transform: rotate(90deg) } 80%,100% { transform: rotate(0) } }
@keyframes ecRcRotate2 { 0%,45% { transform: rotate(0); opacity: 1 } 70%,82% { transform: rotate(90deg); opacity: 1 } 90% { transform: rotate(90deg); opacity: 0 } 91% { transform: rotate(0); opacity: 0 } 100% { transform: rotate(0); opacity: 1 } }
@keyframes ecRcFlatten { 0%,36% { transform: scaleY(1); opacity: 1 } 45%,82% { transform: scaleY(.3); opacity: .45 } 90% { opacity: 0 } 100% { transform: scaleY(1); opacity: 1 } }
/* The pushed piece keeps just ahead of the tipping Flaco (ec-rc-rotate,
   15% to 45%): its far corner sweeps 24 x sin(angle) along the floor, so
   the push runs at an even pace, keyframe to keyframe, a step ahead. */
@keyframes ecRcPush2 { 0%,15% { transform: translate(0,0); opacity: 1 } 24% { transform: translate(8px,0) } 30% { transform: translate(16px,0) } 36%,80% { transform: translate(24px,0); opacity: 1 } 90% { transform: translate(24px,0); opacity: 0 } 91% { transform: translate(0,0); opacity: 0 } 100% { transform: translate(0,0); opacity: 1 } }
@keyframes ecRcApproachM { 0%,12% { transform: translate(0,0) scaleX(1); opacity: 1 } 26% { transform: translate(6px,0) scaleX(.3) } 38% { transform: translate(12px,0) scaleX(1) } 46% { transform: translate(16px,0) } 54%,84% { transform: translate(12px,0); opacity: 1 } 92% { transform: translate(12px,0); opacity: 0 } 93% { transform: translate(0,0); opacity: 0 } 100% { transform: translate(0,0); opacity: 1 } }
@keyframes ecRcRollA { 0%,12% { transform: rotate(0); opacity: 1 } 38%,84% { transform: rotate(90deg); opacity: 1 } 92% { transform: rotate(90deg); opacity: 0 } 93% { transform: rotate(0); opacity: 0 } 100% { transform: rotate(0); opacity: 1 } }
@keyframes ecRcTipA { 0%,38% { transform: rotate(0) } 46% { transform: rotate(22deg) } 54%,100% { transform: rotate(0) } }
@keyframes ecRcBhInT { 0%,10% { transform: translate(0,0) } 30%,92% { transform: translate(12px,0) } 93%,100% { transform: translate(0,0) } }
@keyframes ecRcBhInS { 0%,30% { transform: scale(1); opacity: 1 } 40%,92% { transform: scale(.1); opacity: 0 } 93% { transform: scale(1); opacity: 0 } 100% { transform: scale(1); opacity: 1 } }
@keyframes ecRcBhOutS { 0%,44% { transform: scale(.1); opacity: 0 } 50%,85% { transform: scale(1); opacity: 1 } 92%,100% { transform: scale(1); opacity: 0 } }
@keyframes ecRcBhOutT { 0%,50% { transform: translate(0,0) scaleX(1) } 58% { transform: translate(-6px,0) scaleX(.3) } 68%,100% { transform: translate(-12px,0) scaleX(1) } }
@keyframes ecRcBhTipIn { 0%,10% { transform: rotate(0) } 28%,92% { transform: rotate(90deg) } 93%,100% { transform: rotate(0) } }
@keyframes ecRcBhDrop { 0%,28% { transform: translate(0,0); opacity: 1 } 40% { transform: translate(0,14px); opacity: 0 } 92% { transform: translate(0,14px); opacity: 0 } 93% { transform: translate(0,0); opacity: 0 } 100% { transform: translate(0,0); opacity: 1 } }
@keyframes ecRcBhRise { 0%,44% { transform: translate(0,14px); opacity: 0 } 52% { transform: translate(0,0); opacity: 1 } 85% { transform: translate(0,0); opacity: 1 } 92%,100% { transform: translate(0,0); opacity: 0 } }
@keyframes ecRcBhTipOut { 0%,54% { transform: rotate(0) } 68%,92% { transform: rotate(-90deg) } 93%,100% { transform: rotate(0) } }
@keyframes ecRcX { 0%,45% { opacity: 0 } 46%,51% { opacity: 1 } 52%,56% { opacity: 0 } 57%,62% { opacity: 1 } 63%,100% { opacity: 0 } }
/* Reduced motion: the calm version, the same moves at half speed (every
   tile's parts share one duration, so they stay in step). */
@media (prefers-reduced-motion: reduce) { .ec-rc-anim * { animation-duration: 7.2s !important; } }
`;

// Tiles that belong to the extras (pieces past the five, the board's cuts),
// besides every law's: hidden while the classic game is all there is.
const EXTRA_TILES = ["shelter", "missing"];
function MovesCard({ C, focus, classic }) {
  const refs = useRef({});
  useEffect(() => {
    const el = focus && refs.current[focus];
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [focus]);
  const list = classic ? tiles(C).filter((t) => !t.law && !EXTRA_TILES.includes(t.key)) : tiles(C);
  return (
    <div className="ec-rc-anim" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 8 }}>
      <style>{KEYFRAMES}</style>
      <div style={{ gridColumn: "1 / -1", fontFamily: mono, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: C.slate, textAlign: "center" }}>
        From above, and from the side wherever a piece tips · a roll tips over an edge, a slide glides
      </div>
      {list.map((t) => {
        const hot = focus && (focus === t.key || focus === t.law);
        return (
          <div
            key={t.key}
            ref={(el) => { refs.current[t.key] = el; }}
            data-testid={`rules-tile-${t.key}`}
            data-focus={hot ? "true" : "false"}
            style={{
              border: `1px solid ${hot ? (C.accentDark || C.charcoal) : C.slateSoft}`,
              boxShadow: hot && C.accentDark ? `0 0 12px ${C.slateSoft}` : "none",
              background: C.slateFaint,
              padding: 10,
              display: "flex", flexDirection: "column", gap: 6,
            }}
          >
            <svg viewBox="0 0 120 60" style={{ width: "100%", height: 64, display: "block", overflow: "visible" }} aria-hidden="true">{t.svg}</svg>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
              <span style={{ fontFamily: mono, fontSize: 11, letterSpacing: "0.1em", textTransform: "uppercase", fontWeight: 600 }}>
                {t.title}
                {t.law && <span style={{ marginLeft: 6, fontSize: 8.5, letterSpacing: "0.14em", color: C.accentLight || C.slate }}>LAW</span>}
              </span>
              {t.cost}
            </div>
            <div style={{ fontSize: 12, lineHeight: 1.45, color: C.charcoal, opacity: 0.72 }}>{t.text}</div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- E */
function TurnCard({ C, budget, classic }) {
  const steps = [
    rich("<b>You must move at least 1 piece, 1 time.</b> Skipping your turn is not allowed."),
    rich(classic ? "Pick <b>one piece</b>." : "Pick <b>one piece</b>. (With Split Movement, 2 Pieces, up to two.)"),
    classic
      ? <>Spend your actions <Dots n={budget} C={C} /> on its moves: a roll or Cabeza step is 1, an Opa move is 2.</>
      : <>Spend your actions <Dots n={budget} C={C} /> on its moves: a roll or Cabeza step is 1, a slide or any Opa move is 2, a pivot 1, a shove 1 more.</>,
    <>Changed your mind? Moving back to where you were this turn gives the actions back.</>,
    <>The turn ends when the actions run out, when nothing left can use them, or when you stop early after your first move: hold the piece you moved, or press End turn.</>,
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 12 }}>
        {steps.map((s, i) => (
          <li key={i} style={{ display: "grid", gridTemplateColumns: "24px 1fr", gap: 10 }}>
            <span style={{ width: 22, height: 22, borderRadius: "50%", border: `1px solid ${C.slateSoft}`, fontFamily: mono, fontSize: 11, lineHeight: "22px", textAlign: "center", color: C.accentDark || C.charcoal }}>{i + 1}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      <div style={{ fontSize: 13, borderLeft: `2px solid ${C.accentLight || C.slate}`, padding: "8px 10px", background: C.slateFaint }}>
        <b style={{ color: C.accentLight || C.charcoal }}>Example:</b>{" "}
        {classic
          ? "an Opa roll spends both your actions, so it's the turn's one move. A Turrito could roll twice instead."
          : "with 3 Actions, an Opa roll spends 2. The last action goes unused, because an Opa moves only once per turn. (With Split Movement, another piece could use it.)"}
      </div>
    </div>
  );
}

/* The tab row plus the chosen card. `game` describes the game in play
   (laws, board size, missing squares, new piece types) for "This game". */
export function RulesTabs({ tab, onTab, C, hidden = [] }) {
  return (
    <div role="tablist" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 14px", margin: "0 0 20px" }}>
      {RULES_TABS.filter((t) => !hidden.includes(t.key)).map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={tab === t.key}
          data-testid={`rules-tab-${t.key}`}
          onClick={() => onTab(t.key)}
          style={{
            all: "unset", cursor: "pointer",
            fontFamily: mono, fontSize: 10.5, letterSpacing: "0.12em", textTransform: "uppercase",
            padding: "4px 0",
            color: tab === t.key ? C.charcoal : C.slate,
            borderBottom: `1px solid ${tab === t.key ? (C.accentDark || C.charcoal) : "transparent"}`,
          }}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* `classic`: the extras are still locked (engine/journey.js): every card
   tells the classic game alone, no laws, no pieces past the five, no
   holes or cuts, no Anomaly or Singularity. */
export function RulesCard({ tab, focus, onFocus, C, budget, game, classic = false, reality = null }) {
  return (
    <div data-testid={`rules-card-${tab}`} data-classic={classic ? "true" : "false"} style={{ fontFamily: sans, fontSize: 14, lineHeight: 1.55, color: C.charcoal }}>
      {tab === "quick" && <QuickCard C={C} budget={budget} />}
      {tab === "costs" && <CostsCard C={C} classic={classic} />}
      {tab === "game" && <GameCard C={C} game={game} onFocus={onFocus} classic={classic} reality={reality} />}
      {tab === "moves" && <MovesCard C={C} focus={focus} classic={classic} />}
      {tab === "turn" && <TurnCard C={C} budget={budget} classic={classic} />}
    </div>
  );
}

/* The piece card (ElCabeza3D.jsx, data-testid piece-card): what the
   selected piece is, how it moves and what that costs, in this game's
   rules. `piece` is a live piece ({ type, w, h, z }); `laws` is
   ACTIVE_LAWS. Returns { name, text, tile }, tile being the MOVES tile
   its "More" link opens. */
const CRUSH = "Land on the enemy Cabeza to crush it.";
const CUBE_CRUSH = "It crushes only with a cube that comes down on the Cabeza.";
const PIECE_TEXT = {
  cabeza: ["Steps one square in any of 8 directions, 1 action a step. It never crushes. Reach the far row to win.", "cabeza"],
  turrito: ["Rolls one square north, south, east or west, 1 action a roll. " + CRUSH, "roll"],
  opa: ["The big cube rolls two squares at once. Its move costs 2 actions, once per turn. " + CRUSH, "opa"],
  chato: ["Rolls over one edge into the next squares, 1 action a roll. " + CRUSH, "roll"],
  block1x3: ["Rolls over one edge, 1 action a roll. Standing on one square, it can enter a singularity. " + CRUSH, "roll"],
  block2x3: ["Rolls over one edge, 1 action a roll. " + CRUSH, "roll"],
  codo: ["Three cubes in an L. Rolls for 1 action; its overhang can shelter a Cabeza. " + CUBE_CRUSH, "shelter"],
  arcoChico: ["An arch. Rolls for 1 action; a Cabeza in its opening is sheltered. " + CUBE_CRUSH, "shelter"],
  arcoAlto: ["A tall arch. Rolls for 1 action; a Cabeza in its opening is sheltered. " + CUBE_CRUSH, "shelter"],
  arcoAncho: ["A wide arch. Rolls for 1 action; a Cabeza in its opening is sheltered. " + CUBE_CRUSH, "shelter"],
  rayo: ["Four cubes in an S. Rolls for 1 action. " + CUBE_CRUSH, "roll"],
  zeta: ["Five cubes in a Z. Rolls for 1 action. " + CUBE_CRUSH, "roll"],
  hombro: ["Four cubes: a Codo with one standing on its corner. Rolls for 1 action. " + CUBE_CRUSH, "roll"],
  cruce: ["Four cubes in a T. Rolls for 1 action. " + CUBE_CRUSH, "roll"],
  bota: ["Four cubes in an L: a Codo with one more on an arm. Rolls for 1 action. " + CUBE_CRUSH, "roll"],
  zurdo: ["Four cubes twisting left, the Diestro in a mirror. Rolls for 1 action. " + CUBE_CRUSH, "roll"],
  diestro: ["Four cubes twisting right, the Zurdo in a mirror. Rolls for 1 action. " + CUBE_CRUSH, "roll"],
};
const PIVOTERS = ["codo", "hombro", "cruce", "bota", "rayo", "zeta", "zurdo", "diestro"];

export function pieceCardInfo(piece, laws = {}, name = piece.type) {
  let [text, tile] = PIECE_TEXT[piece.type] || ["Rolls over one edge, 1 action a roll. " + CRUSH, "roll"];
  if (piece.type === "flaco") {
    const standing = piece.z > 1;
    text = standing
      ? "Standing, it tips over and lands lying across the next two squares, 1 action. " + CRUSH
      : "Lying down, it rolls one square, 1 action; rolled along its length it stands back up. " + CRUSH;
    tile = "flaco";
  }
  return { name, text: [text, ...lawExtras(piece, laws)].join(" "), tile };
}

// What this game's laws add to a piece's moves (slides, the pivot, shoves).
function lawExtras(piece, laws = {}) {
  const extra = [];
  if ((laws.slide || laws.diagonalSlide) && piece.type !== "cabeza") {
    const way = laws.slide ? (laws.diagonalSlide ? "both" : "straight") : "diagonal";
    extra.push(piece.type === "opa"
      ? { both: "It can also slide one square, diagonals too, still 2 actions.", straight: "It can also slide one square, still 2 actions.", diagonal: "It can also slide one square corner to corner, still 2 actions." }[way]
      : { both: "Or slide one square, diagonals too, without tipping, 2 actions.", straight: "Or slide one square without tipping, 2 actions.", diagonal: "Or slide one square corner to corner without tipping, 2 actions." }[way]);
  }
  // (With Swing past the edge, its half turn the long way round too; with
  // Stop past the edge, its arm may stop out there.)
  if (laws.cantileverPivot && PIVOTERS.includes(piece.type)) {
    extra.push(laws.pivotStopPastEdge ? "Or pivot a quarter turn on one cube, 1 action; its arm may stop out past the board's edge."
      : laws.pivotPastEdge ? "Or pivot a quarter turn on one cube, 1 action; at the board's edge, a half turn the long way round, out past it, 2 actions." : "Or pivot a quarter turn on one cube, 1 action.");
  }
  if (laws.shoving && piece.type !== "cabeza") {
    // (Set to the opponent's pieces only: "the opponent's lighter pieces".)
    const theirs = laws.shoveOwn === false;
    extra.push(laws.shoveOnRolls === false
      ? (laws.slide ? (theirs ? "Sliding into the opponent's lighter pieces (fewer cubes, all together) shoves them one square, 1 action more." : "Sliding into lighter pieces (fewer cubes, all together) shoves them one square, 1 action more.") : "")
      : theirs ? "Rolling or sliding into the opponent's lighter pieces (fewer cubes, all together) shoves them along, 1 action more." : "Rolling or sliding into lighter pieces (fewer cubes, all together) shoves them along, 1 action more.");
  }
  return extra.filter(Boolean);
}

/* The first game's lesson on a piece (chassis/FirstGameTour.jsx; user:
   "They click on a piece and it'll say what it is ... this can move how
   many spaces? Like if they click on the OPA ... It can only move once
   per turn. And if they click on any other piece, it'll say, that's
   what the name of it is, how many times it can move"): what it is, how
   far a move takes it, how many moves a turn allows (`budget`, the
   turn's actions; an Opa's move costs two, engine/constants.js
   OPA_MOVE_COST), what it's for, and what this game's laws add. `foe` is
   what the other side is called. Returns { name, what, moves, turn, aim,
   extra }, any of them but the name possibly empty; and, for the tour in
   pictures (chassis/TourPictures.jsx), cost (the actions a move takes)
   and times (how many moves a turn allows). */
const TIMES = ["", "once", "twice", "three times", "four times"];
export function pieceLesson(piece, laws = {}, name = piece.type, budget = 2, foe = "the other side") {
  const type = piece.type;
  const cost = type === "opa" ? 2 : 1;
  const n = Math.max(1, Math.floor(budget / cost));
  const times = TIMES[n] || t("{n} times", { n });
  const crush = t("Roll it onto {side}'s Cabeza to crush it.", { side: foe });
  const rolls = t("One action a roll: it can roll {times} a turn.", { times });
  const LESSON = {
    cabeza: ["Your Cabeza", "The disc: the piece you win with.", "One square any way, corners too.", t("One action a step: it can step {times} a turn.", { times }), t("Reach {side}'s back row to win. It can't crush, so keep it out from under their blocks.", { side: foe })],
    turrito: ["The Turrito", "The small cube.", "It rolls over an edge into the next square, never corner to corner.", rolls, crush],
    opa: ["The Opa", "The big cube.", "It rolls two squares at once, over an edge.", budget > cost ? t("Its move takes {n} of your {total} actions, so it moves once a turn.", { n: cost, total: budget }) : "Its move takes both your actions, so it moves once a turn.", crush],
    chato: ["The Chato", "The flat block.", "It tips over an edge into the next squares; how far depends on how it's lying.", rolls, crush],
    flaco: ["The Flaco", "The long block.", piece.z > 1 ? "Standing, it tips over to lie across the next two squares." : "Lying down, it rolls one square to the side; rolled along its length, it stands up.", rolls, crush],
  };
  const own = LESSON[type];
  if (own) return { name: own[0], what: own[1], moves: own[2], turn: own[3], aim: own[4], extra: lawExtras(piece, laws), cost, times: n };
  return { name: t("The {piece}", { piece: name }), what: "", moves: PIECE_TEXT[type] ? PIECE_TEXT[type][0] : "Rolls over one edge, 1 action a roll. " + CRUSH, turn: rolls, aim: "", extra: lawExtras(piece, laws), cost, times: n };
}
