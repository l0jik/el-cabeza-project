/* Theme Lab: the stylesheet of one design direction.

   Three layers, in order:
     1. tokens: the spec's values as semantic custom properties on :root
        (--bg-primary, --accent-primary, --border-width, --shadow-x ...),
        read by everything below and by the lab's own chrome;
     2. the chassis's shared UI (menu card, buttons, rules, move log, win
        card, piece card, points) restyled from those tokens, so every
        control keeps working and only its dress changes;
     3. the direction's own composition of the in-game read-out (the HUD,
        themes/lab/hud.js), which is where the nine differ most.
   Motion is state, never decoration: every animation here marks a turn
   changing, a piece taken, a game ending, and all of it stops under
   prefers-reduced-motion. */

export function tokensCss(spec) {
  const c = spec.colors, t = spec.typography, b = spec.borders, s = spec.shadows, a = spec.animation;
  const shadow = s.opacity ? `${s.x}px ${s.y}px ${s.blur}px rgba(${s.color},${s.opacity})` : "none";
  return `
  :root {
    --bg-primary: ${c.bgPrimary}; --bg-secondary: ${c.bgSecondary}; --surface: ${c.surface};
    --text-primary: ${c.textPrimary}; --text-secondary: ${c.textSecondary};
    --panel-ink: ${c.panelInk || c.textPrimary};
    --accent-primary: ${c.accentPrimary}; --accent-secondary: ${c.accentSecondary}; --accent-tertiary: ${c.accentTertiary || c.accentSecondary};
    --board-surface: ${c.boardSurface}; --board-grid: ${c.boardGrid};
    --piece-primary: ${c.pieceDark}; --piece-secondary: ${c.pieceLight};
    --border-width: ${b.width}px; --border-color: ${b.color}; --radius: ${b.radius}px;
    --grid-gap: ${spec.spacing.unit}px; --gutter: ${spec.spacing.gutter}px;
    --shadow-x: ${s.x}px; --shadow-y: ${s.y}px; --shadow-blur: ${s.blur}px; --shadow-opacity: ${s.opacity};
    --shadow: ${shadow};
    --transition-speed: ${a.speed}ms; --ease: ${a.ease};
    --font-display: ${t.display}; --font-body: ${t.body}; --font-mono: ${t.mono};
    --display-weight: ${t.displayWeight}; --tracking: ${t.tracking}; --label-tracking: ${t.labelTracking}; --label-case: ${t.labelCase};
  }`;
}

/* The chassis's own controls, re-dressed. */
function chromeCss(spec) {
  return `
  html, body { background: var(--bg-primary); overscroll-behavior: none; }
  [style*="IBM Plex Mono"] { font-family: var(--font-mono) !important; }
  [style*="IBM Plex Sans"] { font-family: var(--font-body) !important; }
  [style*="Fraunces"] { font-family: var(--font-display) !important; }
  .ec-title { font-family: var(--font-display) !important; font-weight: var(--display-weight) !important; letter-spacing: var(--tracking) !important; color: var(--text-primary) !important; text-shadow: none !important; }
  [data-testid="dock-panel"] {
    background: var(--surface) !important; color: var(--panel-ink);
    border: var(--border-width) solid var(--border-color) !important; border-radius: var(--radius) !important;
    box-shadow: var(--shadow) !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important;
  }
  .ec-btn { border-radius: var(--radius) !important; letter-spacing: var(--label-tracking) !important; font-family: var(--font-body) !important;
    transition: transform var(--transition-speed) var(--ease), box-shadow var(--transition-speed) var(--ease), background-color var(--transition-speed) var(--ease) !important; }
  .ec-btn:focus-visible, [data-testid="how-to-play"]:focus-visible, .lab-ctl:focus-visible { outline: 2px solid var(--accent-primary) !important; outline-offset: 2px; }
  [data-testid="piece-card"], [data-testid="why-not"], [data-testid="new-game-choice"], [data-testid="victory-placard"], [data-testid="movelog-sheet"], [data-testid="change-rules-ask"] {
    background: var(--surface) !important; color: var(--panel-ink) !important;
    border: var(--border-width) solid var(--border-color) !important; border-radius: var(--radius) !important;
    box-shadow: var(--shadow) !important; backdrop-filter: none !important;
  }
  [data-testid="piece-card"] span:first-child, [data-testid="why-not-title"] { font-family: var(--font-display) !important; font-weight: var(--display-weight) !important; letter-spacing: var(--tracking); }
  /* The refused move's note (the Piece guide's): its tag in the accent, as the dock's big button. */
  [data-testid="why-not-tag"] { background: var(--accent-primary) !important; color: var(--surface) !important; }
  [data-testid="info-overlay"] > div {
    background: var(--surface) !important; color: var(--panel-ink) !important;
    border: var(--border-width) solid var(--border-color) !important; border-radius: var(--radius) !important;
    box-shadow: var(--shadow) !important; backdrop-filter: none !important;
  }
  [data-testid="info-overlay"] h2 { font-family: var(--font-display) !important; font-weight: var(--display-weight) !important; letter-spacing: var(--tracking) !important; }
  [data-testid="info-overlay"] [role="tab"][aria-selected="true"] { border-bottom-color: var(--accent-primary) !important; }
  [data-testid="victory-placard"] h2, [data-testid="victory-placard"] [style*="font-size"] { font-family: var(--font-display) !important; }
  [data-testid="points-counter"] { color: var(--text-primary) !important; font-family: var(--font-mono) !important; letter-spacing: var(--label-tracking) !important; }
  [data-testid="how-to-play"], button[aria-label$="full screen"] { color: var(--text-primary) !important; }
  /* The dock by the moment: the big button in the direction's accent and
     display face, its line in the display face too. */
  [data-dock-role="primary"] { background: var(--accent-primary) !important; border-color: var(--accent-primary) !important; color: var(--surface) !important;
    font-family: var(--font-display) !important; font-weight: var(--display-weight) !important; letter-spacing: var(--label-tracking) !important; box-shadow: var(--shadow) !important; }
  [data-dock-role="caption"] { font-family: var(--font-display) !important; font-style: normal !important; color: var(--panel-ink) !important; opacity: 0.75; }
  [data-dock-role="views"] { border-radius: var(--radius) !important; border-color: var(--border-color) !important; }
  [data-testid="unused-points-note"] { color: var(--text-secondary) !important; }
  [data-testid="dock-panel"] { margin-bottom: env(safe-area-inset-bottom); }
  [data-testid="how-to-play"], [data-testid="piece-card"] { margin-left: env(safe-area-inset-left); }
  @media (prefers-reduced-motion: reduce) { .ec-btn { transition: none !important; } }
  `;
}

/* The HUD's shared skeleton: where it sits and how it collapses on a
   small screen. Each direction then sets its own composition. (Below the
   Lab's bar, which stands clear of a camera in the screen, so it's that
   much lower too: the bar was over its first row there once a game had
   ended; seen in the user's recording of De Stijl on a phone, "Yes" to
   moving it down.) */
const HUD_BASE = `
  .lab-hud { position: fixed; z-index: 11; pointer-events: none; box-sizing: border-box;
    left: calc(20px + env(safe-area-inset-left)); top: calc(76px + env(safe-area-inset-top)); width: clamp(200px, 21vw, 290px);
    color: var(--text-primary); font-family: var(--font-body); font-variant-numeric: tabular-nums;
    transition: opacity var(--transition-speed) var(--ease); }
  .lab-hud * { box-sizing: border-box; }
  /* Brought up, over the corner buttons (ElCabeza3D's cornerControlsZ, 12),
     not under them: down to the foot of a phone's or a laptop's screen it
     lies where they are, and a press on the middle of Save as preset was
     one on Other realities. Put down, it's clear of them. */
  .lab-hud[data-compact="open"] { z-index: 13; }
  .lab-hud .lab-label { font-size: 10.5px; letter-spacing: var(--label-tracking); text-transform: var(--label-case); color: var(--text-secondary); }
  /* (The list's own margins and indent reset at no weight, :where(), so a
     look that draws each part as a card, .lab-hud > * with its padding
     and the space below it, keeps them on these too: Brutalism and
     Neo-Brutalism, De Stijl, Corporate Swiss, Ultimate Fusion. At full
     weight the reset won, and the log's numbers sat on its card's border
     (user: "the numbers in Neo-Brutalist are sitting on the border; there
     should be buffer b/t the two."), the stats card butting onto it.) */
  .lab-hud :where(.lab-stats) { margin: 0; }
  .lab-hud .lab-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; }
  .lab-hud .lab-stats div { min-width: 0; }
  .lab-hud .lab-stats dt { margin: 0; }
  .lab-hud .lab-stats dd { margin: 2px 0 0; font-size: 20px; line-height: 1.05; font-weight: 700; white-space: nowrap; }
  /* (The theme's name: a row of its own across the numbers, any grid.) */
  .lab-hud .lab-stats .wide { grid-column: 1 / -1; }
  .lab-hud .lab-stats .wide dd { white-space: normal; }
  .lab-hud :where(.lab-log) { list-style: none; margin: 0; padding: 0; }
  .lab-hud .lab-log li { display: grid; grid-template-columns: 2.2em 1fr; gap: 6px; align-items: baseline; font-size: 13px; }
  .lab-hud .lab-log .n { font-weight: 700; }
  .lab-hud .lab-log .p { display: inline-block; width: 0.7em; height: 0.7em; margin-right: 6px; vertical-align: 0; }
  .lab-hud .lab-log .p[data-p="dark"] { background: var(--piece-primary); }
  .lab-hud .lab-log .p[data-p="light"] { background: var(--piece-secondary); box-shadow: inset 0 0 0 1px var(--text-primary); }
  .lab-hud .lab-over { display: none; }
  .lab-hud[data-status="finished"] .lab-over { display: block; }
  .lab-hud .lab-swatch { display: inline-block; width: 14px; height: 14px; vertical-align: -2px; margin-right: 8px; }
  .lab-hud[data-player="dark"] .lab-swatch { background: var(--piece-primary); }
  .lab-hud[data-player="light"] .lab-swatch { background: var(--piece-secondary); box-shadow: inset 0 0 0 1px var(--text-primary); }
  .lab-hud .lab-turn { animation: lab-turn-in calc(var(--transition-speed) * 2) var(--ease) both; }
  .lab-hud .lab-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .lab-hud[data-focus="selected"] { opacity: 1; }
  @keyframes lab-turn-in { from { opacity: 0; } to { opacity: 1; } }
  @keyframes lab-capture { 0% { transform: none; } 30% { transform: translateX(-3px); } 60% { transform: translateX(3px); } 100% { transform: none; } }
  .lab-hud[data-captured="yes"] .lab-stats { animation: lab-capture 320ms linear; }
  /* The game's rules, in play (hud.js's LabRules): a line of their own
     across the read-out, the list when it's brought up, in the colours of
     the numbers and labels beside them. */
  .lab-hud .lab-rules { grid-column: 1 / -1; margin-top: 12px; padding-top: 10px; border-top: var(--border-width, 1px) solid var(--border-color, currentColor); }
  .lab-hud .lab-rules .row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; column-gap: 10px; }
  .lab-hud .lab-rules .lab-label { display: block; margin: 8px 0 3px; }
  .lab-hud .lab-rules .row .lab-label { margin: 0; }
  .lab-hud .lab-rules .lab-rules-list { overflow-y: auto; overscroll-behavior: contain; }
  .lab-hud .lab-rules ul { list-style: none; margin: 0; padding: 0; font-family: var(--font-body, system-ui); }
  .lab-hud .lab-rules li { font-size: 13px; line-height: 1.45; color: var(--lab-rules-ink, inherit); }
  .lab-hud .lab-rules li i { font-style: normal; display: block; padding-left: 10px; font-size: 11.5px; color: var(--lab-rules-sub, inherit); }
  .lab-hud .lab-rules li button { all: unset; cursor: pointer; }
  .lab-hud .lab-rules li button:hover { text-decoration: underline dotted; text-underline-offset: 3px; }
  .lab-hud .lab-rules li button:focus-visible { outline: 2px solid var(--accent-primary, currentColor); outline-offset: 2px; }
  /* Each side's pieces: a kind's name, then its pictures, one a piece,
     side by side on one line, never broken over two (hud.js); two columns
     where the rules are wide enough, one on a phone or beside the board.
     A kind too wide for its column takes the whole width, on a line of
     its own (data-wide, measured by hud.js); too wide for that too, its
     pictures overlap to fit, the last of them whole, its number after. */
  .lab-hud .lab-rules .pcs { font-size: 13px; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15em), 1fr)); column-gap: 18px; row-gap: 3px; margin-top: 2px; }
  .lab-hud .lab-rules .pcs li { display: flex; flex-wrap: nowrap; align-items: center; column-gap: 8px; min-width: 0; min-height: 2.2em; }
  .lab-hud .lab-rules .pcs li[data-wide="true"] { grid-column: 1 / -1; }
  .lab-hud .lab-rules .pcs .nm { flex: 0 0 auto; min-width: 4.6em; white-space: nowrap; }
  .lab-hud .lab-rules .pcs .cp { display: flex; flex-wrap: nowrap; align-items: center; flex: 0 1 auto; min-width: 0; }
  .lab-hud .lab-rules .pcs .cp .c { display: block; flex: 0 1 auto; min-width: 0; }
  .lab-hud .lab-rules .pcs .cp .c:last-child { flex-shrink: 0; }
  .lab-hud .lab-rules .pcs .cp img { display: block; height: 3em; width: auto; max-width: none; -webkit-user-drag: none; user-select: none; }
  .lab-hud .lab-rules .pcs .cp img.none { opacity: 0.3; filter: grayscale(1); }
  .lab-hud .lab-rules .pcs .ct { flex: 0 0 auto; font-weight: 700; white-space: nowrap; }
  .lab-hud .lab-rules .pcs li.changed .ct { color: var(--accent-primary, currentColor); }
  .lab-hud .lab-rules .mark { font-weight: 700; color: var(--accent-primary, currentColor); margin-left: 1px; }
  .lab-hud .lab-rules .lab-rules-key { display: block; margin-top: 4px; font-size: 11px; color: var(--lab-rules-sub, inherit); }
  .lab-hud .lab-rules .sum { font-size: 12px; white-space: nowrap; color: var(--lab-rules-sub, inherit); }
  /* Change rules, at the list's foot in the direction's accent. */
  .lab-hud .lab-rules .lab-rules-change { all: unset; cursor: pointer; display: block; margin-top: 10px; font-family: var(--font-body, system-ui); font-size: 12.5px; font-weight: 700;
    letter-spacing: var(--label-tracking, 0.04em); color: var(--accent-primary, currentColor); text-decoration: underline; text-underline-offset: 3px; }
  .lab-hud .lab-rules .lab-rules-change:focus-visible { outline: 2px solid var(--accent-primary, currentColor); outline-offset: 2px; }
  /* (On a touch screen, a finger's room round it, unseen.) */
  @media (pointer: coarse) { .lab-hud .lab-rules .lab-rules-change { position: relative; } .lab-hud .lab-rules .lab-rules-change::after { content: ""; position: absolute; inset: -8px -6px; } }
  /* Save as preset (hud.js LabSave): the link as Change rules is; the
     field in the direction's body face and ink, Save in its accent. */
  .lab-hud .lab-rules .lab-save { display: flex; flex-direction: column; gap: 6px; margin-top: 10px; }
  .lab-hud .lab-rules .lab-save-name { box-sizing: border-box; width: 100%; padding: 7px 9px; font: 600 13.5px/1.25 var(--font-body, system-ui); color: inherit; background: transparent;
    border: var(--border-width, 1px) solid var(--border-color, currentColor); border-radius: var(--radius, 3px); outline: none; user-select: text; -webkit-user-select: text; }
  .lab-hud .lab-rules .lab-save-name:focus { border-color: var(--accent-primary, currentColor); box-shadow: 0 0 0 1px var(--accent-primary, currentColor); }
  .lab-hud .lab-rules .lab-save-note { font-size: 11px; line-height: 1.4; color: var(--lab-rules-sub, inherit); }
  .lab-hud .lab-rules .lab-save-said { font-size: 12.5px; font-weight: 700; }
  .lab-hud .lab-rules .lab-save-btns { display: flex; justify-content: flex-end; align-items: center; gap: 14px; }
  .lab-hud .lab-rules .lab-save-btns button { all: unset; cursor: pointer; font-family: var(--font-body, system-ui); font-size: 12.5px; font-weight: 700; letter-spacing: var(--label-tracking, 0.04em); }
  .lab-hud .lab-rules .lab-save-btns .lab-save-cancel { padding: 6px 2px; opacity: 0.75; }
  .lab-hud .lab-rules .lab-save-btns .lab-save-go { padding: 6px 12px; color: var(--accent-primary, currentColor); border: var(--border-width, 1px) solid var(--accent-primary, currentColor); border-radius: var(--radius, 3px); }
  .lab-hud .lab-rules .lab-save-btns button:focus-visible { outline: 2px solid var(--accent-primary, currentColor); outline-offset: 2px; }
  /* The rules above the moves (user: "the rules should be on top and the
     movement listing beneath"): the moves set off from them as the rules
     are from the numbers, at no weight, so a look that draws each part as
     a card (.lab-hud > *, its own margins and borders) keeps its cards. */
  :where(.lab-hud .lab-rules + .lab-log) { margin-top: 14px; padding-top: 10px; border-top: var(--border-width, 1px) solid var(--border-color, currentColor); }
  /* On a computer's or a Chromebook's screen, the rules and the moves a
     quarter larger (user: "On desktop / Chromebook / large screen, this
     text is too small & difficult to read"): each look's own type and
     spacing all scaled together (zoom), the read-out's width kept, its
     lines rewrapped. (Not on a phone: there the moves are put away and
     the rules lie over the board, narrowRules.) */
  @media (min-width: 900px) and (min-aspect-ratio: 1501/1000) {
    .lab-hud .lab-rules, .lab-hud .lab-log { zoom: 1.25; }
  }
  /* Compact: a phone, or any screen without room beside the board. */
  @media (max-aspect-ratio: 3/2), (max-width: 899px) {
    .lab-hud { left: calc(10px + env(safe-area-inset-left)); right: calc(10px + env(safe-area-inset-right)); top: calc(58px + env(safe-area-inset-top)); width: auto; }
    /* (A game over, all of it: two directions keep their narrow column of a
       wide screen, and ran far down over the board.) */
    .lab-hud[data-compact="no"] { width: auto !important; }
    .lab-hud .lab-log, .lab-hud .lab-note { display: none !important; }
    /* One row when it fits; a stat that doesn't drops to the next line
       rather than running off the card (user: Brutalism's time ran past
       its box on a phone). */
    .lab-hud .lab-stats { display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: flex-start; gap: 4px 14px; }
    .lab-hud .lab-stats .wide { flex: 0 0 100%; }
    .lab-hud .lab-stats dd { font-size: 15px; }
    /* (No cell narrower than its own words: they'd run into the next.) */
    .lab-hud .lab-stats div:not(.wide) { min-width: max-content; }
    .lab-hud[data-phase="setup"] { display: none; }
    /* (The rules, brought up, lie over the board here: on the page's own
       ground, in the direction's frame, so they read as they do beside it.) */
    .lab-hud .lab-rules[data-open="true"] { background: var(--bg-primary); border: var(--border-width) solid var(--border-color); border-radius: var(--radius);
      box-shadow: var(--shadow); padding: 10px 12px 12px; }
    /* (Not the whole width of a wide screen: a count beside its name.) */
    .lab-hud .lab-rules { max-width: 420px; }
    /* Brought up, it's there to be read (user, De Stijl's brought up on a
       near-square phone: "When it's maximized, though, the text should be
       bigger too. It's still really small. There's a lot of menu space,
       but there's no text taking up that room ... when you pull it up and
       you want to see it, you have to be able to read it."): the rules
       across the read-out's width and larger, each look's own type and
       spacing scaled together (zoom: 1.3 on a phone, 1.7 where there's
       room, 600 px each way; then, "a little bit larger even", from 1.15
       and 1.45), the numbers 1.35 there too. (The list's own height, hud.js LabRules, minds the zoom.) */
    .lab-hud .lab-rules[data-open="true"] { zoom: 1.3; max-width: none; }
    @media (min-width: 600px) and (min-height: 600px) {
      .lab-hud .lab-rules[data-open="true"] { zoom: 1.7; }
      .lab-hud[data-compact="open"] .lab-stats { zoom: 1.35; }
    }
    /* The game's own notes at the top come down below the Lab's bar (the
       check alert, its note, the replay's bar: they were under it; user,
       a Monolith phone screenshot, the bar over the alert's Show again
       chip, circled: "We have some menu overlap here that needs to be
       addressed."). The chip itself stays up all turn, so it goes on the
       bar's own row, at the right: small, its words on two lines if the
       row is narrow, never over the bar or the read-out. */
    :root { --ec-shell-top: calc(52px + env(safe-area-inset-top)); }
    /* Before a game the title, large at the top, stands below the bar too
       (on an upright phone; the bar lay over it where a camera in the
       screen brings the bar down, as it did over the read-out). */
    @media (orientation: portrait) { [data-masthead="setup"] { top: max(6vh, var(--ec-shell-top)) !important; } }
    [data-testid="check-alert-recall"] {
      top: calc(10px + env(safe-area-inset-top)) !important; left: auto !important; right: calc(12px + env(safe-area-inset-right)) !important;
      transform: none !important; animation: none !important; min-height: 36px !important;
      max-width: calc(100vw - 214px - env(safe-area-inset-left) - env(safe-area-inset-right));
      flex-wrap: wrap; justify-content: flex-start; row-gap: 1px !important; column-gap: 6px !important;
      padding: 5px 10px 5px 8px !important; font-size: 10px !important; letter-spacing: 0.08em !important; line-height: 1.15;
    }
  }
  /* In play, put down (hud.js data-compact="small", at half size in the
     top left; user, of Neo-Brutalism's on a phone: "When in gameplay,
     this menu, when minimized, should be smaller. Much smaller. Well, like
     maybe half the size of what it currently is, and then if you tap on
     it, then you can expand it out."): whose move it is and the turn's
     number only, as wide as they are, a small down-arrow saying there's
     more; the theme, the numbers, the rules and the moves come up with it
     at a tap (data-compact="open", full size), as before. */
  .lab-hud[data-compact="small"] { width: max-content !important; max-width: calc((100vw - 24px) * 2); }
  .lab-hud[data-compact="small"] > :not(.lab-turn):not(.lab-big) { display: none !important; }
  .lab-hud[data-compact="small"] .lab-turn { white-space: nowrap; }
  .lab-hud[data-compact="small"] .lab-turn::after { content: "▾"; margin-left: 0.6em; font-size: 0.8em; opacity: 0.75; }
  @media (prefers-reduced-motion: reduce) { .lab-hud, .lab-hud * { animation: none !important; transition: none !important; } }
`;
/* In the compact strip the turn number floats top right; these
   directions keep a column clear for it so nothing sits on it. */
const COMPACT_FLOAT = `
  @media (max-aspect-ratio: 3/2), (max-width: 899px) {
    .lab-hud { padding-right: 92px; }
    .lab-hud .lab-big { position: absolute !important; right: 0 !important; top: 0 !important; width: 84px; margin: 0 !important; text-align: right; z-index: 1; }
  }
`;
const FLOATS = new Set(["swiss", "monolith", "brutalist", "newTypography", "neoBrutalist", "minimalMono", "ultimateFusion"]);

/* ------------------------------------------------------------ the nine */

/* (On a phone, the two narrow read-outs, a column beside the turn number:
   the rules, brought up, are wider than the column, so they don't wrap a
   word a line. All of it scrolling as one, a phone on its side (hud.js,
   data-whole), it would cut them off at the column: it's as wide as they
   are then, zoom and all, and what's above them keeps to its column.) */
const narrowRules = (column) => `
  @media (max-aspect-ratio: 3/2), (max-width: 899px) {
    .lab-hud .lab-rules[data-open="true"] { width: min(300px, calc(100vw - 24px)); }
    .lab-hud[data-compact="open"][data-whole="true"] { --lab-over: calc(min(300px, 100vw - 24px) * var(--lab-rules-zoom, 1.3) - ${column}); width: calc(${column} + var(--lab-over)); padding-right: calc(92px + var(--lab-over)); }
    .lab-hud[data-compact="open"][data-whole="true"] .lab-big { right: var(--lab-over) !important; }
  }
  @media (min-width: 600px) and (min-height: 600px) { .lab-hud { --lab-rules-zoom: 1.7; } }`;

const HUD = {
  swiss: `
  .lab-hud { color: #000; }
  .lab-hud .lab-id { display: flex; gap: 10px; align-items: baseline; font-size: 12px; font-weight: 700; border-top: 1px solid #000; padding-top: 6px; }
  .lab-hud .lab-id .num { color: var(--accent-primary); }
  .lab-hud .lab-big { font-family: var(--font-display); font-weight: 800; font-size: clamp(64px, 8vw, 112px); line-height: 0.82; letter-spacing: -0.055em; margin: 22px 0 10px; }
  .lab-hud .lab-big small { display: block; font-size: 11px; letter-spacing: 0.02em; font-weight: 700; margin-bottom: 8px; color: var(--text-secondary); }
  .lab-hud .lab-turn { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; border-top: 4px solid var(--accent-primary); padding-top: 8px; margin-bottom: 22px; }
  .lab-hud .lab-turn { animation-name: lab-swiss-wipe; }
  @keyframes lab-swiss-wipe { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }
  .lab-hud .lab-stats { border-top: 1px solid #000; padding-top: 10px; margin-bottom: 22px; }
  .lab-hud .lab-stats dd { font-weight: 800; letter-spacing: -0.02em; }
  .lab-hud .lab-log li { border-top: 1px solid rgba(0,0,0,0.18); padding: 5px 0; }
  .lab-hud .lab-log .n { color: var(--accent-primary); }
  .lab-hud .lab-over { font-size: 42px; font-weight: 800; letter-spacing: -0.04em; line-height: 0.9; margin-top: 18px; border-top: 4px solid var(--accent-primary); padding-top: 10px; }
  @media (max-aspect-ratio: 3/2), (max-width: 899px) { .lab-hud .lab-big { font-size: 40px; margin: 6px 0 0; position: absolute; right: 0; top: 0; } .lab-hud .lab-big small { display: none; } .lab-hud .lab-turn { font-size: 16px; margin-bottom: 8px; } }
  `,
  /* The Monolith: the read-out as a stele. The turn number cut into a
     standing stone, lit from the dusk's side (an ember edge, incised
     figures); the rest carved small beside it, in spaced capitals, over
     the land itself (a shadow under every word, so the plain behind
     never takes it). */
  monolith: `
  .lab-hud { color: var(--text-primary); text-shadow: 0 1px 2px rgba(0,0,0,0.9), 0 0 12px rgba(0,0,0,0.55); }
  .lab-hud .lab-label { color: #C9C3B8; }
  .lab-hud .lab-id { display: flex; gap: 10px; align-items: baseline; font-family: var(--font-display); font-size: 11px; font-weight: 700; letter-spacing: 0.28em; text-transform: uppercase; color: #C9C3B8; }
  .lab-hud .lab-id .num { color: var(--accent-primary); }
  .lab-hud .lab-big { position: relative; margin: 16px 0 14px; padding: 20px 18px 16px; width: max-content; min-width: 116px;
    background: linear-gradient(180deg, #2B2E36 0%, #1D1F25 100%); border: 1px solid #454955; border-radius: 4px 4px 1px 1px;
    box-shadow: inset 3px 0 0 rgba(217,140,95,0.55), inset 0 1px 0 rgba(255,255,255,0.06), 0 18px 34px rgba(0,0,0,0.55);
    font-family: var(--font-display); font-weight: 900; font-size: clamp(58px, 6.4vw, 92px); line-height: 0.88; letter-spacing: 0.02em; color: #E9E4D8;
    text-shadow: 0 -1px 0 rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.1); }
  .lab-hud .lab-big small { display: block; font-family: var(--font-body); font-size: 10.5px; font-weight: 700; letter-spacing: 0.26em; text-transform: uppercase; color: #A39E95; margin-bottom: 10px; text-shadow: none; }
  .lab-hud .lab-turn { font-family: var(--font-display); font-size: 18px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; border-left: 3px solid var(--accent-primary); padding: 2px 0 2px 12px; margin-bottom: 20px;
    animation-name: lab-monolith-rise; }
  @keyframes lab-monolith-rise { from { transform: translateY(10px); opacity: 0; } to { transform: none; opacity: 1; } }
  /* (Each side's swatch a little standing stone.) */
  .lab-hud .lab-swatch { width: 10px; height: 17px; border-radius: 2px 2px 0 0; vertical-align: -3px; box-shadow: inset 0 0 0 1px rgba(233,228,216,0.35) !important; }
  .lab-hud .lab-stats { border-top: 1px solid rgba(233,228,216,0.22); padding-top: 10px; margin-bottom: 18px; }
  .lab-hud .lab-stats dd { font-family: var(--font-display); font-weight: 700; font-size: 20px; letter-spacing: 0.02em; }
  .lab-hud .lab-log li { border-top: 1px solid rgba(233,228,216,0.12); padding: 4px 0; }
  .lab-hud .lab-log .n { font-family: var(--font-display); color: var(--accent-tertiary); }
  .lab-hud .lab-log .p { width: 0.55em; height: 0.85em; border-radius: 1px 1px 0 0; vertical-align: -1px; }
  .lab-hud .lab-log .p[data-p="light"] { box-shadow: none; }
  .lab-hud .lab-over { font-family: var(--font-display); font-weight: 900; font-size: 30px; line-height: 1.05; letter-spacing: 0.04em; border-top: 2px solid var(--accent-primary); padding-top: 10px; margin-top: 16px; }
  @media (max-aspect-ratio: 3/2), (max-width: 899px) { .lab-hud .lab-big { font-size: 32px; min-width: 0; padding: 7px 10px 6px; text-align: center !important; } .lab-hud .lab-big small { display: none; } .lab-hud .lab-turn { font-size: 14px; margin-bottom: 8px; } .lab-hud .lab-id { display: none; } }
  `,
  destijl: `
  .lab-hud { display: grid; grid-template-columns: 1.6fr 1fr; gap: 7px; background: #0E0E0E; padding: 7px; }
  .lab-hud > * { background: #FFFFFF; padding: 10px; margin: 0; }
  .lab-hud .lab-id { grid-column: 1 / -1; font-family: var(--font-display); font-size: 12px; display: flex; gap: 10px; }
  .lab-hud .lab-id .num { color: var(--accent-primary); }
  .lab-hud .lab-big { background: var(--accent-primary); color: #FFF; font-family: var(--font-display); font-size: 44px; line-height: 1; display: grid; align-content: end; min-height: 108px; }
  .lab-hud .lab-big small { font-family: var(--font-body); font-size: 10px; letter-spacing: 0.12em; }
  .lab-hud .lab-turn { font-family: var(--font-display); font-size: 13px; display: grid; align-content: center; animation: lab-destijl-steps 400ms steps(4, end) both; }
  /* (Put down in play, its down-arrow in the swatch's row, at the right:
     a row of its own under the words, in this grid.) */
  .lab-hud[data-compact="small"] .lab-turn { position: relative; }
  .lab-hud[data-compact="small"] .lab-turn::after { position: absolute; top: 4px; right: 6px; margin: 0; }
  .lab-hud[data-player="light"] .lab-turn { background: var(--accent-secondary); color: #FFF; }
  @keyframes lab-destijl-steps { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0); } }
  .lab-hud .lab-stats { grid-column: 1 / -1; }
  .lab-hud .lab-stats dd { font-family: var(--font-display); font-size: 17px; font-weight: 400; }
  .lab-hud .lab-log { grid-column: 1 / 2; }
  .lab-hud .lab-note { background: var(--accent-tertiary); grid-column: 2 / 3; }
  .lab-hud .lab-log li { font-size: 12px; padding: 2px 0; }
  .lab-hud .lab-over { grid-column: 1 / -1; background: var(--accent-tertiary); font-family: var(--font-display); font-size: 20px; }
  .lab-hud:not([data-status="finished"]) .lab-over { display: none; }
  @media (max-aspect-ratio: 3/2), (max-width: 899px) { .lab-hud { grid-template-columns: auto 1fr; } .lab-hud .lab-big { min-height: 0; font-size: 26px; } .lab-hud .lab-id { display: none; } .lab-hud > * { padding: 6px 8px; } }
  `,
  brutalist: `
  .lab-hud { text-transform: uppercase; font-family: var(--font-mono); }
  .lab-hud > * { background: var(--surface); border: 4px solid #111; box-shadow: 8px 8px 0 #111; margin: 0 0 14px; padding: 10px 12px; }
  .lab-hud .lab-id { font-size: 12px; font-weight: 800; display: flex; justify-content: space-between; background: #111; color: var(--surface); }
  .lab-hud .lab-id::before { content: "[SYS]"; }
  .lab-hud .lab-big { font-size: clamp(56px, 7vw, 96px); font-weight: 800; line-height: 0.85; letter-spacing: -0.06em; }
  .lab-hud .lab-big small { display: block; font-size: 11px; letter-spacing: 0.04em; margin-bottom: 4px; }
  /* The label reads [TURN] once (user: it said "[TURN] TURN"). */
  .lab-hud .lab-big small::before { content: "["; }
  .lab-hud .lab-big small::after { content: "]"; }
  .lab-hud .lab-turn { font-size: 18px; font-weight: 800; background: var(--accent-secondary); color: #111; animation-name: lab-brutal-slam; }
  @keyframes lab-brutal-slam { from { transform: translate(-8px, -8px); box-shadow: 16px 16px 0 #111; } to { transform: none; } }
  .lab-hud .lab-stats dt { font-size: 10.5px; }
  .lab-hud .lab-stats dd { font-size: 22px; font-weight: 800; }
  .lab-hud .lab-log li { border-bottom: 2px solid #111; padding: 3px 0; font-size: 12px; }
  .lab-hud .lab-log li:last-child { border-bottom: 0; }
  .lab-hud .lab-over { font-size: 30px; font-weight: 800; background: #111; color: var(--accent-secondary); }
  .lab-hud:not([data-status="finished"]) .lab-over { display: none; }
  @media (max-aspect-ratio: 3/2), (max-width: 899px) { .lab-hud > * { margin-bottom: 8px; padding: 6px 8px; box-shadow: 5px 5px 0 #111; border-width: 3px; } .lab-hud .lab-big { font-size: 34px; padding: 4px 8px; } .lab-hud .lab-id { display: none; } .lab-hud .lab-stats dd { font-size: 18px; } }
  `,
  newTypography: `
  .lab-hud { width: clamp(220px, 23vw, 320px); }
  .lab-hud .lab-id { font-size: 11px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; border-bottom: 3px solid #141210; padding-bottom: 6px; display: flex; justify-content: space-between; }
  .lab-hud .lab-id .num { color: var(--accent-primary); }
  .lab-hud .lab-big { font-family: var(--font-display); font-weight: 900; font-stretch: 62%; font-size: clamp(110px, 13vw, 200px); line-height: 0.76; letter-spacing: -0.05em; margin: 10px 0 0; }
  .lab-hud .lab-big small { display: block; font-size: 11px; font-weight: 800; letter-spacing: 0.14em; font-stretch: 100%; text-transform: uppercase; color: var(--accent-primary); margin-bottom: 6px; }
  .lab-hud .lab-turn { font-weight: 900; font-stretch: 125%; font-size: 17px; text-transform: uppercase; letter-spacing: 0.02em; background: var(--accent-primary); color: var(--bg-primary); padding: 6px 10px; display: inline-block; margin: 10px 0 18px; animation-name: lab-nt-set; }
  @keyframes lab-nt-set { from { letter-spacing: 0.6em; opacity: 0; } to { letter-spacing: 0.02em; opacity: 1; } }
  .lab-hud .lab-stats { grid-template-columns: repeat(3, 1fr); border-top: 1px solid #141210; border-bottom: 1px solid #141210; padding: 8px 0; margin-bottom: 18px; }
  .lab-hud .lab-stats dd { font-weight: 900; font-size: 22px; }
  .lab-hud .lab-log li { grid-template-columns: 2.4em 1fr; border-bottom: 1px solid rgba(20,18,16,0.25); padding: 6px 0; }
  .lab-hud .lab-log .n { font-weight: 900; font-stretch: 62%; font-size: 30px; line-height: 0.9; letter-spacing: -0.04em; }
  .lab-hud .lab-log li:first-child .n { color: var(--accent-primary); }
  .lab-hud .lab-over { font-weight: 900; font-stretch: 62%; font-size: 64px; line-height: 0.85; letter-spacing: -0.04em; border-top: 8px solid var(--accent-primary); padding-top: 8px; margin-top: 10px; }
  @media (max-aspect-ratio: 3/2), (max-width: 899px) { .lab-hud .lab-big { font-size: 64px; position: absolute; right: 0; top: 0; } .lab-hud .lab-big small { display: none; } .lab-hud .lab-turn { font-size: 13px; margin: 6px 0 6px; } .lab-hud .lab-stats { gap: 4px 18px; } .lab-hud .lab-stats dd { font-size: 16px; } }
  ${narrowRules("clamp(220px, 23vw, 320px)")}
  `,
  corporateSwiss: `
  .lab-hud { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .lab-hud > * { background: var(--surface); border: 1px solid #5E6E88; border-radius: 2px; padding: 8px 10px; margin: 0; box-shadow: 0 2px 6px rgba(0,0,0,0.45); }
  .lab-hud .lab-id { grid-column: 1 / -1; display: flex; justify-content: space-between; font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase; color: var(--text-secondary); border-top: 3px solid var(--accent-primary); }
  .lab-hud .lab-id .num { color: var(--accent-primary); }
  .lab-hud .lab-big, .lab-hud .lab-turn { font-family: var(--font-mono); }
  .lab-hud .lab-big small, .lab-hud .lab-turn small { display: block; font-family: var(--font-body); font-size: 10px; letter-spacing: 0.18em; color: var(--accent-primary); margin-bottom: 5px; text-transform: uppercase; }
  .lab-flap { display: inline-flex; gap: 2px; }
  .lab-flap b { display: inline-grid; place-items: center; min-width: 0.78em; padding: 1px 2px; background: #0A1424; color: #F2F4F7; border-radius: 2px; position: relative; font-weight: 400; line-height: 1.15; }
  .lab-flap b::after { content: ""; position: absolute; left: 0; right: 0; top: 50%; height: 1px; background: rgba(0,0,0,0.75); }
  .lab-hud .lab-big .lab-flap { font-size: 34px; }
  .lab-hud .lab-turn .lab-flap { font-size: 22px; }
  .lab-hud .lab-turn .lab-flap b { animation: lab-flap 340ms var(--ease) both; transform-origin: 50% 50%; }
  .lab-hud .lab-turn .lab-flap b:nth-child(2) { animation-delay: 40ms; } .lab-hud .lab-turn .lab-flap b:nth-child(3) { animation-delay: 80ms; }
  .lab-hud .lab-turn .lab-flap b:nth-child(4) { animation-delay: 120ms; } .lab-hud .lab-turn .lab-flap b:nth-child(5) { animation-delay: 160ms; }
  @keyframes lab-flap { 0% { transform: rotateX(90deg); } 60% { transform: rotateX(-20deg); } 100% { transform: rotateX(0); } }
  .lab-hud .lab-stats { grid-column: 1 / -1; grid-template-columns: repeat(3, 1fr); gap: 8px 10px; }
  .lab-hud .lab-stats dt { font-size: 9.5px; color: var(--accent-primary); }
  .lab-hud .lab-stats dd { font-family: var(--font-mono); font-weight: 400; font-size: 19px; }
  .lab-hud .lab-log { grid-column: 1 / -1; }
  .lab-hud .lab-log li { grid-template-columns: 2.6em 1fr; font-family: var(--font-mono); font-size: 13px; border-bottom: 1px solid rgba(143,163,196,0.2); padding: 3px 0; }
  .lab-hud .lab-log .n { color: var(--accent-primary); font-weight: 400; }
  .lab-hud .lab-over { grid-column: 1 / -1; background: var(--accent-primary); color: #0F1D33; font-family: var(--font-mono); font-size: 22px; }
  .lab-hud:not([data-status="finished"]) .lab-over { display: none; }
  @media (max-aspect-ratio: 3/2), (max-width: 899px) { .lab-hud { grid-template-columns: auto auto 1fr; } .lab-hud .lab-id { display: none; } .lab-hud .lab-big .lab-flap { font-size: 20px; } .lab-hud .lab-turn .lab-flap { font-size: 15px; } .lab-hud .lab-stats { grid-column: 3 / 4; display: grid; grid-template-columns: repeat(3, auto); } .lab-hud > * { padding: 5px 7px; } }
  `,
  neoBrutalist: `
  .lab-hud > * { background: #FFF; border: 3px solid #000; border-radius: 10px; box-shadow: 5px 5px 0 #000; padding: 12px 14px; margin: 0 0 14px; }
  .lab-hud .lab-id { display: inline-flex; gap: 8px; align-items: center; background: var(--accent-tertiary); font-weight: 800; text-transform: uppercase; font-size: 13px; transform: rotate(-3deg); padding: 6px 12px; }
  .lab-hud .lab-id .num { background: #000; color: #FFF; border-radius: 999px; padding: 1px 8px; }
  .lab-hud .lab-big { font-family: var(--font-display); font-size: clamp(56px, 7vw, 92px); line-height: 0.9; background: var(--accent-secondary); color: #FFF; -webkit-text-stroke: 2px #000; paint-order: stroke fill; }
  .lab-hud .lab-big small { display: block; font-family: var(--font-body); font-size: 12px; font-weight: 800; -webkit-text-stroke: 0; color: #FFF; text-transform: uppercase; }
  .lab-hud .lab-turn { font-family: var(--font-display); font-size: 22px; text-transform: uppercase; animation-name: lab-neo-pop; }
  .lab-hud[data-player="dark"] .lab-turn { background: var(--piece-primary); } .lab-hud[data-player="light"] .lab-turn { background: var(--piece-secondary); }
  @keyframes lab-neo-pop { 0% { transform: scale(0.8); box-shadow: 0 0 0 #000; } 70% { transform: scale(1.06); } 100% { transform: none; } }
  .lab-hud .lab-swatch { border: 2px solid #000; border-radius: 4px; box-shadow: none !important; }
  .lab-hud .lab-stats { background: #B6F2D2; }
  .lab-hud .lab-stats dt { color: #000; font-weight: 800; }
  .lab-hud .lab-stats dd { font-weight: 800; }
  .lab-hud .lab-log li { padding: 4px 0; border-bottom: 2px dashed #000; }
  .lab-hud .lab-log li:last-child { border-bottom: 0; }
  .lab-hud .lab-log .p { border: 2px solid #000; border-radius: 3px; box-shadow: none !important; }
  .lab-hud .lab-over { font-family: var(--font-display); font-size: 30px; background: var(--accent-primary); transform: rotate(2deg); }
  .lab-hud:not([data-status="finished"]) .lab-over { display: none; }
  @media (max-aspect-ratio: 3/2), (max-width: 899px) { .lab-hud > * { padding: 6px 9px; margin-bottom: 8px; box-shadow: 3px 3px 0 #000; } .lab-hud .lab-id { display: none; } .lab-hud .lab-big { font-size: 32px; padding: 4px 8px; text-align: center !important; } .lab-hud .lab-turn { font-size: 15px; } }
  `,
  minimalMono: `
  .lab-hud { color: #000; opacity: 0.9; width: 200px; font-weight: 300; }
  .lab-hud[data-focus="selected"] { opacity: 0.28; }
  .lab-hud .lab-id { font-family: var(--font-mono); font-size: 11px; color: rgba(0,0,0,0.4); letter-spacing: 0.2em; text-transform: lowercase; display: flex; gap: 12px; }
  .lab-hud .lab-big { font-family: var(--font-mono); font-size: 44px; font-weight: 300; margin: 26px 0 4px; letter-spacing: -0.02em; }
  .lab-hud .lab-big small { display: block; font-size: 10px; color: rgba(0,0,0,0.35); letter-spacing: 0.2em; }
  .lab-hud .lab-turn { font-size: 13px; letter-spacing: 0.2em; text-transform: lowercase; margin-bottom: 26px; }
  .lab-hud .lab-swatch { width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1px #000 !important; }
  .lab-hud .lab-stats { grid-template-columns: 1fr 1fr; gap: 12px 18px; }
  .lab-hud .lab-stats dt { font-family: var(--font-mono); font-size: 10px; color: rgba(0,0,0,0.35); }
  .lab-hud .lab-stats dd { font-family: var(--font-mono); font-weight: 300; font-size: 15px; }
  .lab-hud .lab-log { margin-top: 26px; }
  .lab-hud .lab-log li { font-family: var(--font-mono); font-size: 11px; color: rgba(0,0,0,0.55); padding: 2px 0; }
  .lab-hud .lab-log li:nth-child(n+4) { display: none; }
  .lab-hud .lab-log .n { font-weight: 400; color: rgba(0,0,0,0.3); }
  .lab-hud .lab-log .p { border-radius: 50%; width: 6px; height: 6px; }
  .lab-hud .lab-over { font-family: var(--font-mono); font-size: 13px; letter-spacing: 0.2em; margin-top: 26px; }
  .lab-hud .lab-turn { animation-duration: 600ms; }
  @media (max-aspect-ratio: 3/2), (max-width: 899px) { .lab-hud .lab-big { font-size: 22px; position: absolute; right: 0; top: 0; margin: 0; } .lab-hud .lab-big small { display: none; } .lab-hud .lab-turn { margin-bottom: 8px; } .lab-hud .lab-id { display: none; } }
  ${narrowRules("200px")}
  `,
  ultimateFusion: `
  .lab-hud { background: #1F1F1F; border: 3px solid #EAE6DF; box-shadow: 6px 6px 0 #0A0A0A; padding: 0; width: clamp(220px, 22vw, 300px);
    background-image: radial-gradient(circle, #6d6a64 1.6px, transparent 2px), radial-gradient(circle, #6d6a64 1.6px, transparent 2px), radial-gradient(circle, #6d6a64 1.6px, transparent 2px), radial-gradient(circle, #6d6a64 1.6px, transparent 2px);
    background-size: 12px 12px; background-repeat: no-repeat; background-position: 6px 6px, calc(100% - 6px) 6px, 6px calc(100% - 6px), calc(100% - 6px) calc(100% - 6px); }
  .lab-hud > * { padding: 10px 14px; margin: 0; }
  .lab-hud .lab-id { font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; display: flex; justify-content: space-between;
    background: repeating-linear-gradient(-45deg, var(--accent-secondary) 0 10px, #1A1A1A 10px 20px); color: #1A1A1A; padding: 4px 14px; }
  .lab-hud .lab-id span { background: var(--accent-secondary); padding: 0 4px; }
  .lab-hud .lab-big { font-family: var(--font-display); font-weight: 900; font-size: clamp(64px, 8vw, 104px); line-height: 0.82; letter-spacing: -0.05em; border-left: 10px solid var(--accent-primary); }
  .lab-hud .lab-big small { display: block; font-family: var(--font-mono); font-size: 10px; letter-spacing: 0.1em; color: var(--text-secondary); margin-bottom: 6px; font-weight: 400; }
  .lab-hud .lab-turn { font-family: var(--font-display); font-weight: 900; font-size: 22px; letter-spacing: -0.02em; background: var(--surface); color: #2B2B2B; border-top: 3px solid #0A0A0A; border-bottom: 3px solid #0A0A0A; animation-name: lab-fusion-slide; }
  @keyframes lab-fusion-slide { from { transform: translateX(-100%); } to { transform: none; } }
  .lab-hud .lab-stats dt { font-family: var(--font-mono); font-size: 9.5px; color: var(--accent-secondary); }
  .lab-hud .lab-stats dd { font-family: var(--font-display); font-weight: 900; font-size: 22px; }
  .lab-hud .lab-log li { font-family: var(--font-mono); font-size: 11.5px; border-top: 1px solid #3a3836; padding: 4px 0; }
  .lab-hud .lab-log .n { color: var(--accent-primary); }
  .lab-hud .lab-over { font-family: var(--font-display); font-weight: 900; font-size: 34px; background: var(--accent-primary); color: var(--surface); letter-spacing: -0.03em; }
  .lab-hud:not([data-status="finished"]) .lab-over { display: none; }
  @media (max-aspect-ratio: 3/2), (max-width: 899px) { .lab-hud { width: auto; } .lab-hud .lab-id { display: none; } .lab-hud .lab-big { font-size: 36px; border-left-width: 6px; padding: 6px 8px 6px 8px; background: #1F1F1F; border: 3px solid #EAE6DF; } .lab-hud .lab-big small { display: none; } .lab-hud > * { padding: 6px 10px; } .lab-hud .lab-turn { font-size: 16px; } }
  `,
};

/* A little per-direction tailoring of the chassis's own controls. */
const CHROME = {
  // (Its inverted buttons black, and their words white: the win card's
  // Move log had kept its black ink, black on black, user.)
  swiss: `.ec-btn-invert { background: #000 !important; color: #FFF !important; } [data-testid="dock-panel"] { border-top: 4px solid var(--accent-primary) !important; }`,
  // (The dock a slab with the dusk along its top; the title in spaced
  // inscription capitals.)
  // (The Actions counter and the unused-actions note each on a slab of
  // their own, as the read-out's turn number is: bone words bare over the
  // lit plain and the grey board could go under 4.5 to 1. The note lifted
  // clear of the counter, and on a phone over two lines. On a phone the
  // side's "(dark)" sits small under its name, so the counter's slab is
  // deeper there to hold it: it hung below the slab.)
  monolith: `[data-testid="dock-panel"] { border-top: 2px solid var(--accent-primary) !important; } .ec-title { letter-spacing: 0.1em !important; } .ec-btn { letter-spacing: 0.06em !important; }
  [data-testid="points-counter"], [data-testid="unused-points-note"] { background: #1C1F27; border: 1px solid #454955; border-radius: 3px; box-shadow: inset 0 1px 0 rgba(255,255,255,0.05), 0 10px 22px rgba(0,0,0,0.5); }
  [data-testid="points-counter"] { padding: 4px 12px 4px 14px; bottom: 16px !important; }
  [data-testid="unused-points-note"] { padding: 4px 12px; }
  body:has([data-testid="points-counter"]) [data-testid="unused-points-note"] { bottom: 56px !important; }
  @media (max-width: 600px) { [data-testid="unused-points-note"] { white-space: normal !important; text-wrap: balance; text-align: center; line-height: 1.45; width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box; }
    [data-testid="points-counter"] { padding-bottom: 17px; } body:has([data-testid="points-counter"]) [data-testid="unused-points-note"] { bottom: 70px !important; } }`,
  destijl: `[data-testid="dock-panel"] { box-shadow: inset 0 0 0 6px #0E0E0E !important; border: 0 !important; } [data-testid="victory-placard"] { border: 8px solid #0E0E0E !important; } [data-testid="victory-placard"]::before { content: ""; position: absolute; left: 0; top: 0; width: 34%; height: 18px; background: var(--accent-primary); }`,
  brutalist: `.ec-btn { border: 3px solid #111 !important; box-shadow: 4px 4px 0 #111 !important; text-transform: uppercase; } .ec-btn:active { transform: translate(4px, 4px) !important; box-shadow: none !important; } [data-testid="dock-panel"] { border-width: 4px !important; }`,
  newTypography: `[data-testid="dock-panel"] { border-width: 0 0 0 !important; border-top: 6px solid #141210 !important; } .ec-title { font-stretch: 62%; }`,
  corporateSwiss: `[data-testid="dock-panel"] { border-top: 3px solid var(--accent-primary) !important; }`,
  // (The opponent picked shown pressed in, as its buttons press: their hard
  // shadows hide the ring the other inked designs show it with.)
  neoBrutalist: `.ec-btn { border: 3px solid #000 !important; box-shadow: 4px 4px 0 #000 !important; font-weight: 800 !important; } .ec-btn:hover { transform: translate(-2px, -2px); box-shadow: 6px 6px 0 #000 !important; } .ec-btn:active { transform: translate(4px, 4px) !important; box-shadow: none !important; } .ec-btn-invert { background: var(--accent-secondary) !important; color: #FFF !important; } [data-opponent][aria-pressed="true"] { transform: translate(4px, 4px); box-shadow: none !important; }`,
  minimalMono: `[data-testid="dock-panel"] { box-shadow: none !important; } .ec-btn { font-weight: 400 !important; }`,
  // (The turn line's bar is the machine's near-black, so its words, and the
  // ring round the side's dot, in bone: in the panel's ink they were dark
  // on dark, user.)
  // (The Actions counter and the unused-actions note on the machine's own
  // plate, as its read-out has: charcoal in a bone rule, a hard shadow.
  // Bare, their bone and grey words were lost on the concrete and the
  // board, user. The counter a little lower, clear of End turn and Undo
  // above it; the note lifted clear of the counter, and on a phone over
  // two lines, its wide type cut short on one.)
  ultimateFusion: `.ec-btn { border: 2px solid #2B2B2B !important; box-shadow: 3px 3px 0 #0A0A0A !important; text-transform: uppercase; } .ec-btn:active { transform: translate(3px, 3px) !important; box-shadow: none !important; } [data-testid="dock-panel"] { border-top: 8px solid var(--accent-primary) !important; } .ec-title { color: var(--surface) !important; } [data-testid="turn-status"] > span + span { color: #EAE6DF !important; } [data-testid="turn-status"] > span:first-child { border-color: rgba(234,230,223,0.75) !important; }
  [data-testid="points-counter"], [data-testid="unused-points-note"] { background: #1F1F1F; border: 2px solid #EAE6DF; box-shadow: 4px 4px 0 #0A0A0A; }
  [data-testid="points-counter"] { padding: 4px 12px 4px 14px; bottom: 16px !important; }
  [data-testid="unused-points-note"] { padding: 4px 12px; }
  body:has([data-testid="points-counter"]) [data-testid="unused-points-note"] { bottom: 56px !important; }
  @media (max-width: 600px) { [data-testid="unused-points-note"] { white-space: normal !important; text-wrap: balance; text-align: center; line-height: 1.45; width: max-content; max-width: calc(100vw - 32px); box-sizing: border-box; } }`,
};

export function styleSheetFor(spec) {
  return [`@import url('${spec.typography.url}');`, tokensCss(spec), chromeCss(spec), HUD_BASE, HUD[spec.hud] || "", FLOATS.has(spec.hud) ? COMPACT_FLOAT : "", CHROME[spec.id] || ""].join("\n");
}
