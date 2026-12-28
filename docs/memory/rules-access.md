# The rules in every world: the two buttons, the ?nova link, Change rules

How a player gets from the standard game to Cabeza Nova's rules (and
back) in each world. Built 2026-11-02 (user, of the Lab: "there is no way
to access rules other than the standard game. What is a solution here?
Do we need to have a button in every game to allow toggling between
standard game and Cabeza Nova rules?"; of the options A-D, "Go with A +
B").

## The gate (since 2026-10-01, history 03)

themes/reality-gate.js. Two buttons as a world comes up with no game
under way, El Cabeza (the classic game at once) and Cabeza Nova
(one scrolling menu of every piece, rule and board), in each world's own
look. The first was "Standard Cabeza" till 2026-12-01 (user: "The game
name is "El Cabeza" and the new version is "Cabeza Nova". Refer to them
both only by these names."): the button, the Change rules titles and the
phone menu's line, the Change the rules? question, the names presets are
given (suggestName) all say El Cabeza now. "Standard" where it describes
rules (Standard rules, not standard, the standard set, the corner card's
"Standard · 10×10") is as it was (user: "Those other instances can stay,
as long as it's not referring to the actual title of the game."): a new
line that names the game says El Cabeza or Cabeza Nova, never "Standard
Cabeza". The app's own title, El Cabeza Nova (the splash's logo, the
pages' tab), stays (user: "Leave El Cabeza Nova as it is."): it's the two
together (user: "the app title is a combination of the 2 game titles:
"El Cabeza" & "Cabeza Nova""). A theme turns it on with `realityGate: { world, deferred?, when?,
story? }` (apps/*.jsx; Lluvia's is deferred, opened after its descent).
Only where the rules are open (below); before that a world plays the
standard game alone (the user's own answer then: "only after the
story").

## The title says which game it is (2026-12-26)

User, the badge at the top right of the Lab's De Stijl ringed on a phone
(a game with Punto on, titled EL CABEZA): "The thing that I have circled
in red in the upper right corner of this image, depending on whether the
standard rules are being used or non-standard rules. If it's standard
rules, it should say El Cabeza. If there are *any* non-standard rules or
pieces being used, then it should say Cabeza Nova."

- The rule: themes/presets.js gameTitle(sel), by isStandardGame: no law on
  (Punto is one), the five pieces, one of each, 10 x 10, no square cut
  out, no singularity, no shuffled start nor Anywhere in your half. A
  setting of a rule that's off changes nothing. Pieces set out by hand
  (Manual) are El Cabeza's still: its own button offers it. Cabeza Nova's
  menu played with everything standard is El Cabeza.
- The chassis's gameName (ElCabeza3D.jsx), from setupNow each render (the
  game on the board, however it began: a menu, a preset, a replay, an
  online game, a New Game of the same rules), in every world: the
  masthead (.ec-title, data-name), the rules card's heading
  (.ec-rules-title), the phone menu's heading (MobileShell, ctl.gameName),
  Plano's corner card's foot (rules.title). Setting out by hand, a piece
  waiting off the board still counts (setOut.before).
- What followed from it: Futuris's one span a letter is made again when
  the words change (futuris.js splitTitleIntoLetters, a MutationObserver);
  the corner badge's fit beside the corner menu's tab is measured again
  (mastheadCheckRef), and where Cabeza Nova wouldn't fit there on one line
  even at 8 px (Cromo at 320 px wide) its words go one over the other
  (mastheadTwo; e2e-cromo); the name painted on two of the Lab's pages, Swiss's
  and New Typography's, is painted again (lab/paint.js nameThePage, told
  by the read-out). Corporate Swiss's "EL CABEZA INFORMATION SYSTEMS" and
  its unit's plate are the maker's name, left; so are the boxes, signs and
  posters in the scenery.
- The names filled in for presets by the same rule: "Cabeza Nova · 1×3
  Block for Flaco", "Cabeza Nova · Punto" (they said El Cabeza). A name
  already kept stays as it was kept.
- The Parrish world's title is the user's own lettering of "el cabeza", a
  picture (assets/parrish/title-mask.webp, "change the presentation, not
  the lettering"). For Cabeza Nova it has a second (2026-12-28; asked
  whether to use the draft shown them beside their own, or to letter it
  themselves: "Yes", to the draft): title-nova-mask.webp, made by
  tools/parrish_title_nova.mjs from theirs. "cabeza" is theirs to the
  pixel, and the last "a" theirs too, a touch larger and turned; only the
  n, the o and the v are drawn, to match. The letters are the size of the
  other's and the whole 1.33 times as wide (themes/parrish.js, by
  data-name), over the masthead, its corner badge (228 to 375 of a 393 px
  phone, clear of the Rules tab) and the rules card's heading, the paint
  that fills it the same.
- Tests: tests/presets.smoke.mjs (each law, piece, board and start on its
  own), tests/e2e-game-title.mjs ("parrish": which picture, and its
  shape).

## Where the rules are open: rulesOpen(gate)

- After the story: storyOver() (localStorage el-cabeza:story .ended, or a
  realities-menu visit this session). ?restart=story and ?fresh undo it;
  ?switcher sets it.
- Or (A) the ?nova link, on any world's page with the two buttons: the
  Lab's nine, Lluvia, Luna, Noir, Plano, Cromo, the City, both Parrish
  looks. Read once (readNovaLink), by the first world that asks; the word
  dropped from the address (history.replaceState); the visit (this tab,
  sessionStorage el-cabeza:nova-link) keeps the rules open after, a reload
  included. The link's first opening is Cabeza Nova's menu itself
  (gateStage), every later one the two buttons.
- Never through the link on Nova's own places (the store, the den,
  Futuris and The City on Nova's page: their gate has `story: true`, so
  rulesOpen goes by the story alone there). Futuris's own page has its
  Custom rules (the sphere) anyway; the store's and the den's own pages
  have no gate at all.
- The story still owns Other realities: the gate's link to them and the
  corner planet show only after the story (storyOver), not through the
  link. saveLastWorld too.
- Lluvia asks rulesOpen() itself, with no gate (lluvia.js reopenCity and
  openCity, lluvia-overlay.js gateNext): right on its own page, the only
  place it plays. Were it ever played in place on Nova's page (only The
  City is, apps/unified.jsx LAZY), those calls would want its gate
  (`story: true`), or the city's settings would open nothing.

## The corner menu at any size of words (2026-11-23)

User, the app on a phone with its large font: "The bottom of the menu
circled in red is cut off. Also, I'm not sure if this menu says what the
current AI level I'm playing against is. Also, some horizontal separator
lines between the different sections in this menu might be helpful to
parse the information."

- Fitted as it opens (chassis/CornerMenu.jsx): the card's max-height the
  room from its measured top to the screen's foot (less 14 px and the
  safe area; in the shell, less --ec-shell-bottom), the rest a scroll
  inside it. The stylesheet's calc(100vh - 96px) guessed where it starts:
  a camera's notch (the app draws round it) and the bigger tab put it
  lower, and its foot ran off the screen.
- As much wider as the words are bigger: --cm-tz, the phone's size of
  words measured (a probe at 100 px, its computed size / 100, 1 to 2),
  the card calc(304px * --cm-tz); a piece's name may wrap, its count
  never leaves its line.
- Who you're playing: a first row, "Opponent", the AI at its level ("AI
  · Medium"), "Human" at one screen, "Online"; none in a replay
  (rulesNow.opponent, ElCabeza3D.jsx; corner-menu.js `cm-opp`,
  data-testid corner-menu-opponent).
- Lines between the sections in the looks that had none (Futuris,
  Lluvia, Luna, the City, Parrish), each in its own colour
  (`.cm-sec + .cm-sec`); the den, store, Cromo, Plano and Noir had their
  own already.

## Change rules (B)

chassis/ElCabeza3D.jsx: rulesChoice = gate && rulesOpen(gate);
askChangeRules / openRulesChoice; rulesAsk (the question).

- In a game: at the foot of the Rules card. The corner menu's card
  (chassis/CornerMenu.jsx onChangeRules, corner-menu.js `change`: a
  `go cm-extra cm-change` button, so each look's own .cm-extra styling
  places it, data-testid corner-menu-change-rules) and the Lab's Rules
  line (themes/lab/hud.js, through the setup extras' `changeRules`;
  lab-rules-change). Not in a replay or an online game. On a touch
  screen both links have a finger's room round them (an unseen ::after,
  8 px above and below, under `pointer: coarse`): the looks' link type is
  small (11 px high in Luna's), and nothing on the card moves for it.
- Asked first while a game is being played: "Change the rules?" with
  Change rules / Keep playing (change-rules-ask, -yes, -no; a tap beside
  it, change-rules-ask-backdrop, or Escape keeps playing). Each world's
  panel styling takes it by its testid (lab/css.js, tienda.js,
  parrish.js PANELS), as the new-game card.
- Between games: the dock's after-game links (change-rules) and under
  Begin Game (change-rules-setup), the phone bar's menu
  (shell-menu-change-rules, "El Cabeza or Cabeza Nova", only when no
  game is being played), and the calm menu (menu-fan.js picks the two
  dock buttons up as before; menu-lab.js too). These replaced the old
  "Cabeza Nova" links (nova-again, nova-again-setup,
  shell-menu-nova-again), and where Change rules shows, "Plain rules"
  (reset-rules, shell-menu-reset-rules) steps aside: El Cabeza from
  the two buttons is the same thing. Elsewhere (Futuris's own page, the
  story's places before the story's over) Plain rules stays.
- What it does: resetGame(false) if a game had begun, then the two
  buttons (stage "choose"). The gate has no way out but a choice, as
  before; Cabeza Nova's menu keeps the last choices (el-cabeza:nova-setup).

Words: i18n/es.js and vi.js ("Change rules", "Change the rules?", its
line, "El Cabeza or Cabeza Nova" and the two link titles).

## Tests

tests/e2e-change-rules.mjs (the link on the Lab, Luna, Lluvia; the Lab's
Rules line and the question; Luna's card, Escape; a reload keeping the
link; nothing without story or link; Nova's page not taking it; Noir
after the story; Spanish on a phone by touch). tests/e2e-gate.mjs (Cromo
after the story: Change rules after a game and under Begin Game; Nova's
phone bar menu).


## Each kind's picture on the corner menu's card (2026-11-28)

User, Cromo's PARAMETERS card on the foldable, the pieces circled, names
and counts only: "Refresh my memory, but weren't we supposed to have
badge-size avatars to indicate what each piece looked like and not just
the name? Wasn't that supposed to be in all of the lab menus?" The Lab's
own read-out has had them since the user's option 3 (themes/lab/hud.js,
docs/memory/theme-lab.md); the corner menu every other world uses
(chassis/corner-menu.js) never had. Now each kind's picture comes before
its name: the world's own piece (the chassis hands CornerMenu its
buildPieceVisual, as it does the Reality Gate), isometric
(reality-gate.js isoPictures, as the Lab's), drawn once for the world and
its kinds in idle time (straight away if the card's opened first) and
kept; in the side that stands out on the card (corner-menu.js PIC_SIDE:
the dark side's pieces on the den's, the store's, the City's and Tá muid
beo's light cards, the light side's on the rest); badge-sized (2.1em
tall in a 3.1em slot, the names lined up after them); a kind with none
faint. The card is a little wider with them (404 px times the size of
words), two kinds side by side as before (one to a line on a phone). Without a piece look (or
if they can't be drawn), names and counts as before. Cromo's chrome mirrors
its own dark studio (each material's envMap), which from the pictures'
35-degree angle shows only the dark: a pale metal with a room of its own
is lent isoPictures' bright room for its picture, its own given back
after (the Lab's Corporate Swiss, pale metal with none, as before).
tests/e2e-corner-menu.mjs (every world: a picture for each kind, before
its name, drawn, 16 to 44 px tall, the card on the screen).

## Cromo's "not standard" in the changed counts' box (2026-11-29)

User, Cromo's PARAMETERS card, the footer's "▮ not standard" circled in red
and a changed count's outlined 0 in green: "not standard circled in red
doesn't Yeah, have a clear meaning. Perhaps outline it. The word's not
standard, like the green circled zero is." The words now sit in the box a
changed count gets (corner-menu.js cromo foot, `.ft .key`: the dark inset
and the light 1 px ring of `.cm-pc.changed .c`). The other looks' keys
already match their marks (the den's ●, Futuris's Δ, the store's and
Noir's *, Lluvia's pink, Plano's revision triangle, Luna's outlined
square, the City's yellow, Parrish's gold).

## Presets: a game's rules kept for another day (2026-11-30)

User: "let's just say we have a configuration and we end up finding that
we like it and we want to save it as a preset or whatever. I mean, I know
there's a way, like when you first set up the board, that you can save
it, but we need to be able to loop back or reconnect with that same sort
of concept or part of the menu. ... I set up just a regular Cabeza game,
perfectly regular standard rules, except I switched up to Flacco for 1x3.
I like it, but when I'm in the game, there's no way to save this for the
future. So what options do we have here?" Of five options (A the corner
card, B the dock, C the end of a game, D the setup remembering, E a
share link), "mock ups of A, C, & D.", then "Do A, C, and D. But isn't
there already a D? For some of them, at least?" Yes, in part: every
world's Cabeza Nova sheet came up with the last setup played
(KEEP_KEY "el-cabeza:nova-setup"), Futuris's sphere had named Saved
presets (its CONFIGURATIONS), and a finished game's RETAIN kept its rules
for the next. New: keeping them from a game, a list of recent games, and
one list in every world.

- themes/presets.js (React-free; tests/presets.smoke.mjs). Saved presets:
  `el-cabeza:configurations`, the sphere's own key, so its list and every
  world's are one; each entry `{ id, name, savedAt, sel, selections }`,
  `sel` in rules-selections.js's shape and `selections` in the sphere's
  (fromSphere/toSphere, lossless both ways; an entry the sphere kept
  before has only `selections`, read through fromSphere). A name already
  kept (any case) is replaced. Recent: `el-cabeza:recent-setups`, the
  last five (RECENT_MAX), newest first, the same rules once (rulesKey:
  what changes the game, squares rolled at random left out). readyToUse
  rolls a preset's random squares again; hand-placed ones stay.
- The game being played, as choices (setupOfGame): the choices it began
  with, three.current.customSetup (set by beginCustomGame and by the
  sphere's finalizeSingularityBegin, fromSphere), while
  singularityGameActive and they're still the game on the board (the same
  engine laws, size, piece counts, numbers of cut-out pairs and hole
  sets), so a shuffled start or squares to be rolled at random stay so;
  else read off the board (selectionOfGame: ACTIVE_LAWS, each kind the
  most either side had at the first turn, the squares just where they
  are, as placed by hand). The chassis's setupNow (ElCabeza3D.jsx).
- Names filled in (suggestName): "El Cabeza"; "Cabeza Nova · 1×3 Block
  for Flaco" (no laws but Punto; one kind swapped for another; "El
  Cabeza · ..." till 2026-12-26: The title says which game it is); two laws
  named and "+n" more, or "All rules"; three or more piece changes as the
  count a side; the board's size, missing squares, singularities, a
  shuffled or half start; 40 characters at most. The line under one
  (describeSetup) is the corner tab's sum: "1 law · 5 pieces · 10 × 10".
  A name the player wrote is never looked up in the language tables
  (withName; a component of its own, data-said in the card's HTML).
- A, the corner card: Save as preset ›, under Change rules
  (corner-menu.js saveBlock, CornerMenu.jsx): tapped, a field with the
  name chosen whole (a mouse) or the cursor at its end (a finger), the
  look's heading (capitals where its headings are), Cancel and Save, Enter
  saves, Escape puts the field away (not the card); saved, "✓ Saved
  “…”." and where to find it; opened again, "★ Saved as “…”". The card's
  markup is held still while the field is open (frozenRef), so a picture
  arriving doesn't remake the field under the fingers. The Lab's Rules
  line has the same (themes/lab/hud.js LabSave, css.js .lab-save).
- C, the end-of-game card: "This game: …" and ☆ Keep these rules
  (chassis/KeepRules.jsx, in the placard's COLORS and its outlined
  buttons): a name to keep or change, Cancel and Save (or Enter); "★ Kept
  as “…”"; rules already kept say so instead.
- D, Cabeza Nova's sheet (reality-gate.js Remembered, first in the sheet):
  Saved presets (★, the name, its line, Use) and Recent (☆ or ★, the name
  filled in or its kept name, its line and the day, Use), with "Your last
  five games' rules. ☆ keeps one for good, with a name." Use puts its
  choices in the sheet (to play as they are or change), said so. A recent
  one's ☆: "Keep it as" a name, Keep. A saved one's ★: let it go, asked
  first ("Keep it" / "Let it go"). Updates as the list changes anywhere
  (onPresetsChange).
- Which one is set (2026-12-07; user, of a recent game used with nothing
  on its row to say so: "If I select a preset, it should highlight the
  use button or something to indicate that that is what's currently
  selected on the screen. There's no feedback that indicates I chose
  that option, so if I go to play the game, I'm not sure which one, if
  any, I've selected."): Remembered gets the sheet's choices as they are
  (`now`), and a row whose rules are those (rulesKey: the squares placed
  at random not counted, so a Use's fresh roll still matches) is lit
  (.rg-now: the world's accent round it and a tint, data-current) and
  its Use filled, "✓ Selected" (aria-pressed; es Elegido, vi Đã chọn),
  still a Use (pressed again, the rules afresh). The sheet opened on the
  last game's choices lights its row; anything changed below, no row is,
  and the "Set to ..." line goes too (said carries the key it was said
  for). The same rules kept and recent: both lit. Futuris's sphere was
  left: its Load goes to the summary, "CONFIGURATION <name>".
- Where: presetsHere in the chassis: where the rules can be chosen (the
  two buttons' worlds) and Futuris (theme.savesPresets: its sphere's Saved
  presets are these); not a replay or a game online. Not on the standard
  game (El Cabeza is there for it). Each game noted in Recent as it
  begins (false to true of gameArmed; a game carried over isn't noted
  again). The sphere's CONFIGURATIONS panel reads and writes the same
  list (futuris-singularity.js: readPresets, savePreset with its own
  shape, removePreset; the name filled in is suggestName's).
- tests/e2e-presets.mjs: A and D in Cromo (the user's own game), C in
  Noir, the Lab, Futuris keeping the sphere's shape, nothing on the
  classic game, A on a foldable by touch.

## Closed corners, a rule (2026-12-26)

User: "Add rules toggle switch for Cabeza pieces allowed / not allowed to
move diagonally between pieces touching at their corners."

- The rule: ACTIVE_LAWS.closedCorners (engine/constants.js), off by
  default: off, allowed, the game as it always was; on, not allowed.
  engine/rules.js `closedCorner(pieces, piece, dr, dc)`: a Cabeza's
  diagonal step crosses the corner where the two squares beside it meet;
  with a piece on each (any two, either side's) the step isn't offered
  (legalCabezaSteps), a step into a singularity there neither. A piece is
  on a square when the Cabeza couldn't stand there for it (a cube at its
  level: a Rayo's or an Arco's part held up over the square isn't). The
  edge, a missing square and a singularity close nothing. One of the two
  squares open: allowed. Only the Cabeza: another piece's diagonal slide
  is left alone.
- Named for what it does when on, as every rule is (off is the standard
  game): "Closed corners", last under Rules in every menu
  (themes/rules-selections.js LAW_OPTIONS: the gate sheets, the order
  form, Lluvia's terminal draw from it; Futuris's sphere has its own
  list, LAWS_ITEMS). All rules turns it on with the rest. A MOVES tile
  with its picture (chassis/RulesCards.jsx: two pieces touching at one
  corner, the Cabeza leaning at it, the X), "This game", the corner
  menu's card, a game's summary, presets' names and counts, replay codes'
  law list (a code from before it: off). Spanish "Esquinas cerradas",
  Vietnamese "Góc khép kín".
- The computer: its turns and the exact end-of-game check (endingLine)
  go through legalMovesFor, so they follow it as they are; the
  evaluation's own walk does too (engine/ai.js cabezaRouteCost and the
  room to run, safeSteps: `blocked` is 1 for a piece, 2 for a missing
  square, which closes nothing).
- In play: the diagonal has no marker. A tap on that square with your
  Cabeza chosen is a soft "no" and, with Why not on, its note: "Closed
  corner", the two pieces named, the X on the square, the Cabeza still
  chosen (engine/why-not.js whyNotCorner, chassis/why-not.js; before, a
  tap on an unmarked square only put the piece down). A Cabeza the rule
  leaves no move names "a closed corner" among what boxes it in.
- Tests: tests/closed-corners.smoke.mjs (in test:engine: the rule, the
  computer, the reasons, replay codes, the menus' choices),
  tests/e2e-closed-corners.mjs (the Lab: on, off, Why not off, Spanish),
  and one more rule in the menus' counts (e2e-gate, e2e-lluvia,
  e2e-rules, e2e-singularity).
