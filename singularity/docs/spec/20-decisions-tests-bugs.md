# 20. Decisions, worlds, acceptance tests, bugs, performance, AI evidence, packaging

Source read: PROJECT_MEMORY.md, ARCHITECTURE.md, AUDIT.md, docs/memory/*, apps/*, build/build.js, package.json, tests/* (headers), research/complexity (branch at 29076fa). Tests were read, not run. "mem/NN" = `docs/memory/NN*.md`. Quotes marked *user:* are the owner's own words as recorded there.
Tags: [ESSENTIAL] [VISUAL] [NARRATIVE - drop] [BAGGAGE - drop] [BUG] [PERF COST] [OPPORTUNITY].
Exact camera maths, menus, setup sheet, copy and per-world visuals live in 01-06 and 10-16; the whole feature inventory is ../FEATURES.md. This file says **what is settled, what must not return, and how to tell the rewrite is right**. Where this file and a more detailed one differ on a number, trust the detailed one.

---

## 1. Closed corners: the rule the owner asked for in this round [ESSENTIAL]

*user:* "I also want to have a rule implementation that will toggle whether the Cabeza can move diagonally between pieces that meet at the corner." and earlier "Add rules toggle switch for Cabeza pieces allowed / not allowed to move diagonally between pieces touching at their corners".

It **already exists** as `ACTIVE_LAWS.closedCorners`. Carry it over exactly. (engine/rules.js `closedCorner`, `legalCabezaSteps`; mem/odd-shaped-pieces; tests/closed-corners.smoke.mjs, tests/e2e-closed-corners.mjs)

| Aspect | Exact behaviour |
|---|---|
| Default | Off. Last in the Rules list. Turning it on makes the game "Cabeza Nova". |
| Refused | A diagonal Cabeza step when **both** orthogonal squares flanking the step hold a piece, of either side, in any mix. |
| "Hold a piece" | A cube at the Cabeza's own level (ground). An overhang above a square closes nothing. |
| Never closes | Board edge, missing square, singularity square. One flank open = step allowed. |
| Also blocked | A diagonal step **into** a singularity between two such pieces. |
| Unaffected | Every other piece, including diagonal slides. |
| Markers | The blocked diagonal has no marker; the other ways do. |
| Tap on that square | Nothing moves. Why not note "Closed corner", names both pieces, says they "touch at their corners" and the Cabeza "can't step between them"; X on the square; Cabeza stays selected. With or without Why not, the soft "blocked" sound plays (F:10957; the note plays it itself); with it off, only the sound. Still no move. |
| Boxed-in Cabeza | The reason is listed among the others. |
| Listed in | Corner menu, This game, MOVES tile, replay code, presets, online setup. |
| Computer | Turn generation, `endingLine`, walk-home evaluation and check alert's safe squares all obey it. |
| Words | es "Esquina cerrada" / "Esquinas cerradas"; vi "Góc khép kín". |

Acceptance fixture: Cabeza on (6,4), a piece south and a piece east. On: no SE marker, five other ways marked. Off: SE marker, and the tap moves it there.

---

## 2. Names and words (mem/nova-naming, rules-access, languages)

### 2.1 El Cabeza or Cabeza Nova [ESSENTIAL]
*user:* "If it's standard rules, it should say El Cabeza. If there are *any* non-standard rules or pieces being used, then it should say Cabeza Nova."

"El Cabeza" only when **all** hold: no law on (Punto counts as one); exactly the five classic pieces, one each; 10 x 10; no missing square; no singularity; no shuffled start; not "Anywhere in your half" (`halfStart`, the random deal). The other half switch, "My half" when placing by hand (`el-cabeza:set-out-half`), only sets where you may put pieces and does not change the name. Standard pieces placed by hand in the usual rows are still El Cabeza. The settings of a law that is off do not count.
- Recomputed live from the rules, everywhere: title badge, rules heading, phone menu heading, preset names, replays, online, painted titles in worlds (Swiss, New Typography, Parrish lettering).
- Never "Standard Cabeza" or "Standard El Cabeza". The app is "El Cabeza Nova" (*user:* "a combination of the 2 game titles").
- Keep "El Cabeza" on one line with a no-break space.

### 2.2 Vocabulary [ESSENTIAL]
| Use | Not | Why |
|---|---|---|
| rules | laws (outside Futuris) | *user:* "It should say new rules, not new laws." |
| actions | points | *user:* "the word points is unnecessary, so have it removed from all instances" |
| singularity | black hole | player-facing copy only |
| Human | 2 humans | opponent choice |
| Orthogonal slide / Diagonal slide | - | names settled, keep the blurb short |
| Watch a replay | Replay | *user:* "Switch to watch": "Replay" read as playing again |
| Futuris | Neon | old `?world=neon` links should forward |
| Monolith | Bauhaus | the Lab id was renamed too |
| world's side names | dark / light | section 2.3 |

Creators: "Enrique Lindenbaum and Jaime Poniachik", Lindenbaum first. Foot of About: "This is an unofficial, non-commercial implementation and is not affiliated with or endorsed by them." About ends with "The original El Cabeza" link: resets to the standard game.
Taglines are the owner's: "A Game of Unparalleled Intention." / "For the Discerning Few." Allowed in metadata; **not** on the splash (removed by the owner). Oxford commas throughout.

### 2.3 Side names and swatches [ESSENTIAL] (themes/side-names.js)
First column is the engine's `dark`: near side, opens by default. Hint shown in brackets where given; a swatch dot always sits beside the name.

| World | dark | light | swatches | hints |
|---|---|---|---|---|
| Den, Big Glutts, both Parrish | Walnut | Ash | #4A2C1C / #D9B77E | dark / light |
| Futuris | Photon | Plasma | #0D1116 / #FFFFFF | dark / light |
| Lluvia | Mưa | Nắng | #0B3B47 / #FFD0EF | teal / pink |
| Cromo | Steel | Chrome | #49433B / #F2F3F5 | dark / bright |
| Plano | Blue | White | #163F75 / #DBE9F8 | - |
| Luna | Mare | Terra | #2C3038 / #ECEEF0 | dark / light |
| Noir | Shadow | Silver | #2B2B2B / #C4C4C4 | dark / light |
| The City | Slate | Chalk | #5A6A78 / #ECEAE4 | grey-blue / white |
| Swiss | Black | White | #111111 / #FAFAF8 | - |
| Monolith | Basalt | Sandstone | #2C2E33 / #C4A47A | dark / light |
| De Stijl | Red | Blue | #D7261E / #1B3FA0 | - |
| Brutalism | Iron | Concrete | #2B2A28 / #C9C5BC | dark / light |
| New Typography | Ink | Paper | #141210 / #F1EADB | dark / light |
| Corporate Swiss | Navy | Platinum | #1A2B4A / #D8DEE8 | - |
| Neo-Brutalism | Pink | Yellow | #FF4F9A / #FFE14D | - |
| Minimal Mono | Black | White | #0A0A0A / #FFFFFF | - |
| Ultimate Fusion | Charcoal | Bone | #2B2B2B / #EAE6DF | - |
| fallback | Dark | Light | #2E2E2E / #ECECEC | - |

---

## 3. The twenty worlds (themes/realities.js; build/build.js) [ESSENTIAL]

*user:* "consolidate everything into a single link". In the old game only The City lived inside Nova's page; the others were separate pages with full reloads. The rewrite should hold all twenty in one page, lazily loaded, all free from the start.

| id | Name | Picker line | Old page theme-color |
|---|---|---|---|
| den | The Den, 1975 | Home. The fire, the records, the set. | #120C08 (Nova) |
| futuris | Futuris | The board in light, at the edge of the Singularity. | - |
| store | Big Glutts | Everyone's favorite department store, just like the day you found the game. | #2B2219 |
| lluvia | Lluvia | A city in the rain, far below. | - |
| cromo | Cromo | Steel and stone, quiet and exact. | - |
| plano | Plano | The city drawn in white on blue, its streets alive. | #1D4C8A |
| luna | Luna | A moon base under the Earth, its corridors laid again every move. | #05070B |
| noir | Noir | Rain on a 1940s city at night, in black and white. | #0B0B0C |
| ciudad | The City | Glass towers and cranes, alive at the hour you pick. | #2F4458 |
| parrish-orinoco | Tá muid beo | A painted terrace by the sea, in cobalt, cream and gold. | #0E1A3D |
| parrish-watermark | Go deo na ndeor | The same terrace in wine and umber, the light gone low. | #0E1A3D |
| lab-swiss | Swiss Design | A rational grid, one red, nothing extra. | #F8F9FA |
| lab-monolith | Monolith | Great stones on a barren plain, at dusk. | " |
| lab-destijl | De Stijl | Mondrian's black lines and primary fields. | " |
| lab-brutalist | Brutalism | Raw concrete: poured, cast, stencilled. | " |
| lab-newTypography | New Typography | The board set like a Tschichold page. | " |
| lab-corporateSwiss | Corporate Swiss | A 1960s information system, consoles and all. | " |
| lab-neoBrutalist | Neo-Brutalism | Flat paint, thick outlines, hard shadows. | " |
| lab-minimalMono | Minimal Mono | Black, white, and almost nothing else. | " |
| lab-ultimateFusion | Ultimate Fusion | Swiss, De Stijl and Brutalism in one machine. | " |

Picker picture: 512 x 384 JPEG per world (`el-cabeza-channel-<id>.jpg`). The "just like the day you found the game" half of the store's line leans on the story; it can stay as plain flavour or be trimmed.
The old "Other realities" corner button needed two taps (3 s armed ring) because the owner wanted accidental leaves prevented; keep some guard mid-game, or make the switch lossless (section 3.3), which removes the need.

### 3.1 What each world has beyond the shared game

| World | Living scenery | Player-operated extras | Sound channels (label: hint) |
|---|---|---|---|
| Den | fire, mantel clock, stereo console, TV set | record / 8-track choice; free look-around; zoom 4.5-140, reach 70, y -8..30; whole-room view | The room: The fire and the clock; Music: The record player and the 8-track; Pieces: The wood on the board |
| Futuris | static, sparks, glass depth, singularity | spherical custom-game menu; Anomaly (random rotationally symmetric opening) | Ambience: The hum, the static, the far-off sparks; Pieces: Selecting, landing, capturing; Interface: Menus, the rules, connecting |
| Big Glutts | aisles, fluorescents, shoppers far off, exit mural | newsprint rules leaflet, order form as setup; zoom 4.5-82, reach 60, y -14..30, dollhouse view (radius 82, phi 0.6), pitch to 1.38; two fingers lift the view up the walls | Music: The ceiling speakers; Store sounds: Lights, air, the far-off shoppers; Pieces: The wood, the paper, the register |
| Lluvia | rain, city below, neon | - (the old "go down and buy the rules" button is [NARRATIVE - drop]) | default set |
| Cromo | Shungite board, chromed pieces | - | default set |
| Plano (spec 16) | blueprint streets with moving traffic | - | default set |
| Luna | rover everywhere, crew collecting samples, corridors re-laid each move, Earth | pitch to 1.4; room x/z +-60, y -10..150 | default set |
| Noir | rain, thunder, 1935-55 American cars, El train | pitch to 1.36; room x/z +-40, y -1..120 | Rain: The rain on the street, and the thunder; The city: The cars going by, the El, a siren far off; Pieces: The typewriter, the knocks, the flashbulb |
| The City | cranes and construction tape by day, traffic, lit windows, occupants | **clock: morning, afternoon, golden, overcast, night**; pitch to 1.32; room x/z +-34, y -1..120 | The city: Real streets recorded, a different one each hour; Pieces: The buildings moving, landing, crushing |
| Parrish x2 | painted stop-motion terrace, trees, pool, birds | opening portrait pitch 1.14 / landscape 1.1 | The terrace or The evening; Pieces: The wood on the board; Soundtrack |
| Lab x9 | per-look motion, HUD composition | direction bar, keys, random, reset | per-look sound notes |

Opening camera pitch, portrait (height > 1.25 x width) / landscape: den 1.08 / 1.0; store 1.12 / 1.04; Parrish 1.14 / 1.1.
Den tracks (themes/standard.js:224-235). Record: "Dangerous Dashing", influentialdistortion257. 8-tracks: "Interesting Plus", Charlie C. & the Fresh Heaven Denizens; "Late Night Chef the Ultimate Grilling Machine", Weiss Haus Trio; "The Longest Song", Seven Minutes of Euphoria; "Permafrost in your Bed", Subtle Silence Serenity; "Parse", Rudimentary Pennies. Panel title "The stereo", hint "Records and tapes on the console"; choosing a track turns the Music channel back on.

### 3.2 Neutral Big Glutts facts worth keeping [VISUAL] (mem/tienda, tienda-*)
- Muzak treatment: playback 0.94 x speed, low-pass 3.1 kHz, volume 0.24, sound swells in evenly over 5 s.
- Slow opening pan: 120 degrees total (+-60), about 40 s a sweep, resumes after 10 s idle, before play only; the owner asked that it run **even with reduced motion**.
- Camera kept 1.4 off solid things. Move squares throb on a 1.15 s cycle. Standee at (36, 24), cart at (-34, -30). No price tag on the box.
- `invertTilt` applies to a mouse only, and only in the store.

### 3.3 Switching worlds
- [ESSENTIAL] A switch must carry the **whole** game: positions, side to move, mid-turn actions used, piece bound this turn, log, undo, rules, opponent and level. The Lab proves this across nine looks; extend it to twenty.
- Wait for motion to settle (Lab: up to 8 s, then re-check after 170 ms); curtain in 170 ms, out from 240 ms, gone at 560 ms (apps/lab.jsx). Entrance per look: fade, wipe, slam, flap, pop, machine, bars, rise.
- [VISUAL] The CRT disconnect / connect (about 2000 / 1900 ms, apps/unifiedTransition) is a good all-purpose transition once its story meaning is gone.
- [OPPORTUNITY] The den's TV as a physical world picker: each knob click shows the next world's picture.
- Loading pill copy: "Loading {world}...".
- Lab controls: `[` `]` previous / next, `1`-`9` direct, `L` panel, `M` sound, `Esc`; buttons Random, Full screen, Hide controls · H, Sound on/off, Volume, Reset presentation, Return to game; `?theme=<id>`.

### 3.4 Lab identities (themes/lab/specs.js)
| Look | page bg | accents | materials line |
|---|---|---|---|
| 01 Swiss | #F8F9FA | #E63946, #000000 | Matte polymer board, printed paper finish; flat matte tokens. |
| 02 Monolith | #14161C | #D98C5F, #8EA2C4, #C7A06A | The board chiseled into the plateau's own rock; basalt and sandstone, rough cut. |
| 03 De Stijl | #F4F2EC | #D7261E, #1B3FA0, #F2C914 | Enamel fields, porcelain-glazed blocks, structural black bars. |
| 04 Brutalism | #B8B4AC | #111111, #FF3B00 | Raw board-formed concrete; cast iron and concrete monoliths. |
| 05 New Typography | #F1EADB | #D0021B, #141210 | Parchment board, letterpress ink; printed type blocks. |
| 06 Corporate Swiss | #0F1D33 | #FFC400, #5E6E88 | Anodised aluminium, micro-engraved markings; machined components. |
| 07 Neo-Brutalism | #C9F2DD | #FF4F9A, #7B5CFF, #FFE14D | Flat painted board; glossy injection-moulded plastic tokens. |
| 08 Minimal Mono | #FFFFFF | #000000 | Pure matte white; pure matte black. Nothing else. |
| 09 Ultimate Fusion | #2B2B2B | #C1121F, #F2B705, #FDF0D5 | Weathered industrial composite, painted metal, raw stone channels. |

---

## 4. Settled owner decisions: keep [ESSENTIAL]

### 4.1 Rules
- **No turning in a narrow arch.** *user:* "This is a global rule." A piece with a cube in the opening of an Arco Chico or Alto, standing or lying, cannot pivot. Under an Arco Ancho it may. (shapes.js `caughtInNarrowArch`)
- **Shoving is never diagonal**, even with diagonal slide on. Its "all pieces / only opponents" choice is offered for slides-only as well as rolls.
- **Pushing pieces behind** is its own toggle. *user:* "...push however many blocks are in the path behind it, as long as the total number of cubes is less than the pushing piece" (strictly fewer).
- **Punto (Komi)**: *user:* "the first player always gets one less action per turn on their first turn", and in the standard game "this rule does not hold ... it should be toggleable". Default **on** in every custom setup; never in the standard game. The opener has one action fewer on the game's first turn only.
- **No passing.** "You must move at least 1 piece, 1 time. Skipping your turn is not allowed." A turn that ends exactly where it began is voided.
- **Two hole sets**: a piece may come out of either singularity on the far half of the board (the entered one's mirror first); with "Exit from any other singularity" on, also the other one on its own half (rules.js:166). With one set there is one exit, the partner.
- Missing squares: 1-5 mirrored pairs, never walling a side off. Custom openings are always 180-degree rotationally symmetric (a hard invariant, mem/13).
- Cantilever pivot defaults to "Over the board" (edge overhang is the option).
- Board 6 to 20 each way, independently. A roster that does not fit raises the "too many pieces" pop-up instead of silently trimming.
- Three-piece Split Movement is a separate choice from two-piece.
- **No legal move**: *user:* "This can't happen, period." Do not raise it with the owner again. See section 6 for the guard the engine needs all the same.

### 4.2 Playing feel
| Decision | Detail | Source |
|---|---|---|
| Hold moved piece to end turn | Always on, no switch. 650 ms with ring; the first time a 1.5 s teaching ring. Tap only shows a note with actions left. Drag off cancels. | e2e-hold-to-end |
| Undo move always to hand | Floating button at the foot, plus Ctrl+Z. Takes back one move; after a computer reply, the reply goes first. Undo turn is separate. | e2e-undo-move |
| Drag back = undo | Unless a legal slide goes that way. If refused, undo and say "Move taken back". | e2e-why-not |
| Turn "where you touch" | Side of the board under the pointer follows it; hand-over past the middle needs more than 7% of view height, at least 24 px. *user:* "'C. Where you touch' seems the most correct option". Settled, do not change. | mem/05:378 |
| Tilt | Finger up tilts toward the horizon, whole screen, every world identical to Futuris in play. | e2e-touch-in-game |
| Pinch toward the fingers; zoomed-in pan to the board's edge | Screen always over the board. | e2e-zoom-pan |
| View jumps glide about 1 s, ease in and out | Never snap. | e2e-camera-glide |
| Camera makes room for a piece past the edge | Glides out; returns when the piece does; a deliberate zoom-in wins, a slip of the wheel does not. | e2e-edge-camera |
| Pressed piece beats a hidden marker | But an enemy standing **on** a target square is that move. | e2e-hidden-marker |
| Interlocked odd pieces press together | 0.093 each; drawn only, squares unchanged; must not wiggle when others move. | e2e-press |
| Idle fade | 4 s without input in play; quick fade; any input restores; open menus hold it. | e2e-idle-fade |
| Hide controls | Four-finger tap or H; stays until repeated; Escape restores. | same |
| Everything visible | *user:* "I want everything out in the open". No feature reachable only by a hidden gesture. | mem/everything-in-the-open |
| Several fingers are never a tap | Last lift of a pinch selects nothing. | mem/05:635 |

### 4.3 Information
- Actions dots in each side's **piece colour**, lit enough to tell from spent ones; side word small beneath on <=600 px.
- **Why not** on by default; own switch, separate from the piece guide (*user:* "they need to be separated out"). Note stays until a click outside; turning the view or the wheel leaves it up. Piece card hides meanwhile.
- **Check alert**: whenever there is a "you" (against the computer, and online in the old code, though its words always say "the computer"), never hot-seat; card across the top naming the piece, Show me, its own switch; ghosts of the attacker and its arc (two-move attacks get a fainter stop), each reachable Cabeza square green or red. If your own last move walks into it, the turn waits until you undo or end.
- **Piece card** avoids covering the selected piece and does not hop about as the view moves.
- Results speak to you: "YOU WIN" / "YOU LOSE", "Against the {level} AI" / "To the {level} AI". Two humans, or a replay: "{side} WINS".
- **Last game**: only finished games, one kept, on this device; card at the top of Watch a replay. Speeds 0.5, 0.75, 1, 1.5, 2, 4; the moves themselves scale, not just the gaps.
- Corner menu top left in every world, in its own look: rules, settings, pieces, board; dimmed to 60% (Parrish 50%) until hovered or tapped.
- No move-cost badges on markers.
- Change rules at any time (*user:* "Do we need to have a button in every game...?" "Go with A + B"), asked first: "Change the rules?" Change rules / Keep playing.
- Save as preset in play, Keep these rules after a game, Recent (last five) in setup with a star to keep.
- Set out by hand: tap or drag, mirrored for the opponent, swap on drop, back three rows or whole half, Same as last time; Begin refuses a Cabeza crushable on move one.

### 4.4 Menu and dock
- **Calm Rings**: before play a half ring of five fixed wedges round the dock piece; in play a quarter fan (View, Sound, More); More is one grouped list; End game last, asked first. No rotation, straight text in sentence case, 14 px names / 12 px values, targets at least 44 px, motion under 0.2 s. Ignore clicks on a wedge in the first 250 ms.
- The dock piece shows the true relative size of the piece (fixed `baseScale`); drag spins it; it glows after a game until opened.
- Retain settings starts the next game at once.

### 4.5 Look and sound
- Pieces to scale, "per spec", nothing invented: PIECE_SCALE 0.87, CABEZA_SCALE 0.84, SQUARE_SIZE 1.056.
- Each world owns its marker, outline and sound. *user:* "I do not want all worlds to have the exact same piece noises". Wood only in wood worlds.
- The Cabeza only slides; it never knocks. Landing pitch follows the size of the landing face.
- Prefer real recordings (city, rain, sirens, stone, steel) to synthesis. Cromo steel must not ring like a bell.
- Per-channel sliders, remembered. Gain was squared in the den, the store and Futuris and linear in Noir, the City and Parrish; a single-volume world is linear. Use squared everywhere, applied once, in the shared mixer. Mute on hidden tab. Now-playing strip with previous / next, never two tracks at once.
- City windows follow a floor plan; the lights go out floor by floor and flat by flat at 2% per minute of playing time, stopping at 80% dark (40 minutes; a fifth always stay lit) (*user:* "Originally it was 1%, now it's 2%.", "Do not go fully dark at 100 minutes."). Noir windows must not look like a Rubik's cube.
- Dark Swiss pieces and both Minimal Mono sides need an edge that shows.
- **Reduced motion** removes movement, never information; a pulsing sequence becomes steps on the same beat.
- Text follows the phone's text-size setting up to 1.5 x.

### 4.6 Leaving and keeping
- Every world must keep its unfinished game (in the old build only Nova's own places did, 06 s3): saved on `visibilitychange` / `pagehide` (old key `el-cabeza:game:<place>`). A finished game keeps nothing.
- Back asks "Leave El Cabeza?" / "Your game is kept: Continue on the title screen picks it up." / "Back again closes it." / Keep playing / Leave game.
- Title: Begin, Continue, Other realities, EN · ES · VI. The first tap also goes full screen (*user:* "That should be the first thing it does").

---

## 5. Removed or rejected: must NOT come back

### 5.1 Product
| Removed | Note |
|---|---|
| "Cabeza [the_system]" name; seesaw circle markers; standing-stone markers; tour check mark; caption flavour after games | dropped by the owner |
| Turning rings, `?menulab`, `?arrowlab`, `?cabeza`, `?marker`, `?paint`, `?look` trials | decided; [BAGGAGE - drop] |
| Move costs display; hold-to-end toggle | *user:* "The toggle is unnecessary" |
| Elementarism and Bauhaus looks; Shungite / Tungsten choice in Cromo (Shungite won) | |
| Wheel flick for views (the two-finger touch flick stays, 02 s3.9); masthead long-press as a hidden way to change worlds (its code is still live in `apps/unified.jsx`; don't port it) | |
| Splash taglines; realities subtitle; price tag on the box; house icon (now a zoom-out magnifier, "Zoom out: up over the whole room") | |
| "So you'd like to try it, eh?"; anti-chess barbs | |
| Two extra ways to place singularities; a rule about having no legal move | |
| Parrish ruined-paper perforation; Luna birdcage, server racks, ball joints, cylinders (forms there are squircles) | |
| Pale ring on Monolith moves; short codes in the Move Log | |

### 5.2 Engineering
1. Resonant / modal synthesis for wood: always reads as a metallic boing (mem/12.1).
2. `transform: scale()` on text with a `clamp()` floor: illegible on narrow phones, tried 4+ times.
3. Re-centring the orbit pivot at each drag start.
4. `depthTest: false`, or a Line, for the board's edge. Use quads with polygonOffset.
5. One shared move marker for all worlds.
6. Closed-form camera visibility clamp. It must be numeric bisection.
7. Rescaling the dock piece per session.
8. CSS `blur()` on a huge canvas. Blur into a small canvas (64x52 to 256x208), at most 18 paints/s.
9. Typed "x" glyphs for close buttons; use SVG.

### 5.3 Narrative [NARRATIVE - drop]
Steve, clerk and manager; box purchase, receipt, PA closing; den phone call, trip, hall; TV commercial, lure, pull; clerk's special order; summons, revelation, void, crawl, ending; lost hand; story captions; the locks on extras until the singularity was seen; the first-look lock; "Restart the story"; `?fresh ?restart ?jump ?scene ?switcher ?tour`; "Purchase another copy · $7.97", "Go home, confused."; keys `story`, `journey`, `singularity-seen`, `reality-gate`, `clerk*`, `commercial-aired`, `lights-thought`, `order-paper-taken`, `special-order-noted`, `tienda-*`.
**Unlock at once** what these gates hid: Futuris's custom-game sphere and Anomaly, the store's order form, Other realities, Change rules.
Salvage as neutral features: the 8-card tutorial (words or pictures: "Full step-by-step instructions" / "At a glance: pictures only"; "How would you like to learn?"), the CRT transition, the singularity way-in as Futuris's custom-game entrance. In the old game the first tutorial could not be skipped; that served the story, so make it optional.

### 5.4 Still undecided (do not invent answers)
- A preferred Cabeza Nova standard rule set; the owner wants it settled before any public launch.
- An About page rewrite around *user:* "Cabeza Nova is essentially a different game" / "the game that you want to play".
- What replaces the triple tap on Futuris's sphere (a live "Your game" strip was the recommendation).

---

## 6. Known bugs and gaps

| Tag | Issue | What the rewrite should do |
|---|---|---|
| [BUG] | A side with **no legal move** does occur: 2 of 2,000 random 10x10 full-roster games (turns 6 and 16) | Engine must not hang or throw. Resolve quietly (hand the turn over) and log it. Not a player-facing rule. |
| [BUG] | Losing the WebGL context for good ends in a reload that loses the game | State lives outside the renderer; rebuild the renderer, or restore the kept game after reload. |
| [BUG] | Going full screen can kill the GPU context on some Android phones (seen: Moto G Stylus 5G 2022) | Cover at once ("Bringing the picture back..."), card after 4 s ("The picture went out" / "Bring the picture back"), remember a loss within 6 s of full screen and stop automatic full screen on that device. No WebGL: "The 3D picture won't start" / Try again. |
| [BUG] | Parrish music stutters on weak devices | Music in its own AudioContext with latencyHint about 0.1, or a media element. Offered, not built. |
| [BUG] | The City's chosen hour and lights reset on reload | Persist per world. |
| [BUG] | Painted signs keep the old language until reload | Repaint canvas textures on language change. |
| [BUG] | Swallowed pointer-up leaves a ghost finger; every later drag is a two-finger pan | Reconcile live pointers from the event itself; clear on cancel, blur, lost capture. |
| [BUG] | Lab: switching world mid-step occasionally carried a stale state (3 of 7 runs, never root-caused) | State is a value from the engine; the view derives from it. Then a switch needs no wait at all. |
| [BUG] | `endingLine` disagreed with full generation once, never reproduced | Keep the property test (section 8.1). |
| gap | Fall into the singularity was silent on a Chromebook; a recorded version was added, fix unconfirmed | Play recordings on every device. |
| gap | Relay address is a placeholder: online play and cloud saves have never run in public | Hide them unless configured. |
| gap | Glass layering in Futuris has cases sorting cannot solve | Depth pre-pass per translucent piece. |
| gap | Tutorial, videos, voices and painted titles are English only | |
| idea | Roll, then a cheaper push of the same piece; other Lab grounds turning with the board; fewer extras on the weakest devices; stronger AI with large armies | backlog |

Traps already paid for (mem/10, 11):
- `camera.lookAt` with a plain object gives NaN and makes every "does it fit" test pass. Always a real `Vector3`.
- Clamp before `pow`, `sqrt`, `log` of anything read from geometry. NaN vertex colours draw black bands.
- Floors made of strips crack at T-junctions and shimmer. Split pieces where their lines cross. SwiftShader hides this.
- Chrome can punch a hole in a full-screen WebGL canvas; old fix: rotate it by 0.0001 degrees.
- A paused or preloaded video never uploads its first frame to a texture; set `needsUpdate` once it has data and after a seek.
- Board textures stretch on resize; repaint them when rows or columns change.
- Decorative glow larger than its button causes scrollbars; use `contain: layout`.
- `overscroll-behavior: contain` on a list with nothing to scroll still blocks the page's scroll.
- Phone keyboards cover inputs. Follow `visualViewport`; in full screen Chrome under-reports, and some phones report nothing.
- iOS blocks typing where `user-select: none` is inherited by inputs.
- Animate an inner element, never the one whose transform the layout code owns.

---

## 7. Performance

### 7.1 Measured (mem/04, 09; AUDIT)
| Tag | Cost | Rewrite |
|---|---|---|
| [PERF COST] | Turning the board spins the world under a fixed key light, so **shadows redraw on every orbit frame** (store pan: 170 draw calls, 40 of them shadow; 44.5k triangles, 23 programs, 40 textures) | [OPPORTUNITY] Orbit the camera, keep the world still, render shadows only when a caster moves. |
| [PERF COST] | Second WebGL renderer for the dock piece | Scissored viewport in the main renderer. |
| [PERF COST] | Mounting on a slow phone: 7.5 s of long tasks, longest 2.5 s | Split loading, build in slices, `compileAsync`, decode textures off thread. |
| [PERF COST] | Shaders compile at first sight | Warm up behind the transition. |
| [PERF COST] | 5-14 React renders of a ~10k-line component for one move | Fine-grained store; the renderer reads state directly. |
| [PERF COST] | Layout read and written every frame | Cache rects; ResizeObserver. |
| [PERF COST] | Den about 120-195 draw calls (unlit, baked) | Merge static geometry, instance, atlas. |
| [PERF COST] | Parrish: about 40,000 strokes per painting, about 1.25 s each on SwiftShader | Paint to texture once, cache. |
| [PERF COST] | Long convolution reverbs about 5% of a core each; live singularity audio 35% of the audio thread, 4% once recorded | Bake reverbs into recordings. |
| [PERF COST] | Decoded songs about 80 MB each | Stream music through media elements; decode effects only. |
| [PERF COST] | AI turn listing on a 19x19, all-rules game | was 1.42 s, tuned to 0.46 s; keep it in a worker. |

Sizes: Nova's page 2.5 MB minified (1.11 MB gzip); all pages 19 MB, then about 4 MB with shared chunks. Assets: den 46 MB, Parrish 37, City 25, title 18, store 17, Noir 12. Load a world's assets only when chosen.

### 7.2 Governor [ESSENTIAL] (chassis/device-fit.js; tests/device-fit.smoke.mjs)
*user:* "increase the smoothness of the animation, yet ensuring that we get the maximum resolution and movement".
1. Cannot hold the refresh rate, or uneven: cap at an even 30 fps first, full quality.
2. Still short: halve the shadow map.
3. Still short: lower pixel ratio, floor 0.85 (paintings 0.6).
4. Room again: restore in reverse (pixel ratio, shadows, then 60), slowly. A step up that fails within 12 s is undone and not retried.
5. If slow only while something moves: shadow map first.
6. Remember the settled level per device (`el-cabeza:fit2`); `?fps` readout.
Pixel ratio may also be capped at 1.25 on weak devices. Never lower the game's logic or input rate.

---

## 8. Acceptance checklist (from about 125 test scripts)

### 8.1 Engine (pure, fast, run on every change)
- [ ] Every rule on **non-square** boards: at 10 x 10 a rows/columns mix-up is invisible.
- [ ] Box pieces behave the same through the shape system as by dimensions.
- [ ] Overhang shelters rather than crushes: a Codo's overhang over a Cabeza; an Arco Chico rolling up to stand over one.
- [ ] Shove property test on random boards: nothing off the board, overlapping, on a missing square or left on a singularity; pushed cubes < mover's cubes; only along the move; only opponents when so set; only one-square pieces (Turrito, Cabeza) through a singularity. Every shove legal without chaining is identical with it.
- [ ] Two hole sets: two exits, or three with the switch, each its own move key; survives replay codes; the computer uses them.
- [ ] Closed corners: section 1.
- [ ] Punto only on turn 1 and only for the opener. Free detour returns the action. A turn ending where it began is void.
- [ ] Placement: mirror, swap, bench, turn through every resting pose, half switch, missing squares, safe start, same as last time for either side.
- [ ] Every refused move has a reason, and no legal move has one.
- [ ] Replay code round trip for every rule and size; a log without a code plays from the standard start; a damaged code says so.
- [ ] Rule selections to laws and back; presets round trip; El Cabeza / Cabeza Nova naming with one change at a time.
- [ ] Dots' colours: within 30 degrees of the pieces' hue, legible lit versus spent, in all twenty worlds.
- [ ] Governor on synthetic frame times (7.2).
- [ ] Relay protocol: rooms, rejoin, size limits.

### 8.2 Computer
- [ ] Sees a two-roll crush (a Flaco rolling west then south onto a lone Cabeza) at Medium.
- [ ] `endingLine` equals exhaustive generation at every position of the stored 14 x 13, ten-a-side, all-rules game; at its turn 29 it finds exactly the 2 safe turns of 2,576; at turn 28 it takes the retreat that avoids the net.
- [ ] A Cabeza beside one singularity is in reach of a one-square piece that can drop into the other.
- [ ] Legal turns under every rule; the page never blocks; a worker failure recovers.
- [ ] The worker gets rows, columns, laws, singularities and missing squares **with every request**; it shares no module state with the page.

### 8.3 Play in the browser
- [ ] A full game in every world with no page error; win by crush and by far edge.
- [ ] Dragging and tapping a marker give the same move; double click moves once and never ends the turn.
- [ ] Hold to end, undo, drag back, refused moves: section 4.2.
- [ ] Grabbing an arm of a balanced piece pivots it the way it is dragged, selected or not; hover does not drop the drag.
- [ ] Undo returns a piece through a singularity. Sound still works after undoing a finished game.
- [ ] Three-piece split: turn stays after pieces 1 and 2, passes after 3. Two-piece split: a third is refused.
- [ ] Opponent, level, sides, first move; computer opening; side names everywhere.
- [ ] Move log lists the opener first; copy includes the replay code.
- [ ] Check alert appears and goes with the position; never between two humans.
- [ ] Corner menu for a two-law 10 x 12 game shows each law, its settings, both rosters, the board; outside press and Escape close it.
- [ ] Change rules, presets, recent, last game: section 4.3.
- [ ] Set out by hand in every world, then Begin, no errors.

### 8.4 View and touch (use real touch input)
- [ ] One-finger turn and tilt match in every world; crossing the middle never reverses mid-drag along the centre line.
- [ ] Pinch keeps the point under the fingers; zoomed out, at least the promised share of board stays visible (the 50% / 75% clamps are product decisions).
- [ ] Den, store and city cameras never enter solids.
- [ ] Piece card, notes and title clear of each other, the notch and the selected piece at phone, foldable, tablet and laptop sizes.
- [ ] Idle fade, H, four-finger tap; a four-finger tap over a piece selects nothing.
- [ ] All text fields visible above the keyboard: presets (three places), replay paste, online code, save code.

### 8.5 Platform
- [ ] Wake lock on during play, released after 10 idle minutes, taken again on touch.
- [ ] Language from `?lang`, stored choice, then device; switch is live; no English left in setup or corner menu in es and vi.
- [ ] Context lost and returned: cover, then redraw, shadows included. Lost for good: card. No WebGL: card, no exception.
- [ ] Sound starts only after a gesture; channels remembered; now-playing pauses, resumes, moves on without overlap.
- [ ] Leave, Back, hidden page and reload resume the same position, side and mid-turn state.
- [ ] Online: link join, each turn mirrored, no moves out of turn, no taking back a settled turn, reload rejoins, leaving is announced.
- [ ] Saves: file and code restore on a fresh browser.
- [ ] Reduced motion keeps every sequence's information.

### 8.6 World-specific
- [ ] City: five hours, each its own light and recording; Cabezas read as such among buildings.
- [ ] Luna: corridors re-laid after each move, no gaps in floors; rover never drives through a piece.
- [ ] Noir: streets re-laid; cars, El and siren under The city channel.
- [ ] Cromo: no NaN colours in the cube below the board; its top row matches the slab.
- [ ] Store and den: no floor T-junctions; records do not z-fight.
- [ ] Swiss, New Typography and Parrish repaint their titles when the game's name changes.
- [ ] Lab: nine switches mid-turn leave the game identical.

Drop with the story: story, store-nudge, try-it, first-look, clerk, summon, den-spot, den-phone, tv-lure, tv-pull, hall-*, ending, journey, scene-aside, story-save, and the locked half of gate; also menu-lab and arrow-lab.

### 8.7 How to test well (lessons)
- Poll for conditions; never fixed waits. Two equal readings are not "at rest": a glide's first frames do not move. Let the game expose "settled".
- Real wheel, touch and click input. `el.click()` presses hidden buttons.
- Read WebGL pixels in the same frame as the draw.
- One state hook on `window` in test builds; boot overrides for board and rules.
- The old e2e suite took several hours (set-out 858 s, store 785, corner-menu 706, touch 640). Aim for state-level tests plus one short smoke per world.
- Owner's working rule: small tweaks ship without the full sweep; the sweep runs after.

---

## 9. Computer opponent: tuning and evidence

### 9.1 Tiers (engine/ai.js:2387) [ESSENTIAL]
| | Easy | Medium | Hard |
|---|---|---|---|
| maxDepth / timeBudgetMs | 3 / 450 | 8 / 1200 | 11 / 2800 |
| beam (x3 at root) | 0 (none) | 8 | 12 |
| verifyReplies, forcedCrush | verify off | on, on | on, on |
| verifyGraceMs | - | 800 | 1500 |
| netGuard, netGraceMs, netMax | - | - | on, 2500, 3 |
| oneTurnScoreMs | - | 150 | - |
| cabezaRepeat / pieceRepeat / backtrack | 12 / 8 / 10 | 11 / 6 / 10 | 9 / 5 / 8 |
| twoStepBias | 0 | 0 | 10 |
| blockAdvance / wall / centrality | 0 / 0 / 0 | 0.8 / 2.0 / 0 | 1.4 / 4 / 0.8 |
| cabezaSafety | 0 | 8 | 8 |
| jitter / openingJitter (first 6 turns) | 2.5 / 2.0 | 1.8 / 3.0 | 0.5 / 1.2 |

Win score 1e6. Backtrack bias applies in fast games only (3 actions, split, slides). Players see the worst case as thinking time: Hard can pass 5 s on big boards.

### 9.2 Lessons to keep
- Losses the owner reported came from (a) not seeing two-roll crushes, (b) leaving a crush at the last ply, (c) nets closing one turn further. Each has its own check; do not rely on depth alone, since large games never pass depth 1.
- Without repeat bias the computer shuffled one piece (about 60% of Easy's turns before it).
- An unfinished depth is only trusted for its first (previous best) move.
- Threat order: score terminal turns first; killers and history by ply from the root.

### 9.3 Measurements (research/complexity/results/summary.json, 2026-12-18, engine e7452f2)
| | Standard 10x10 | 10x10 full roster, all rules | 19x19 full roster, all rules |
|---|---|---|---|
| Options per turn (max) | 36 (56) | 216 (1,749) | 15,843 (41,339) |
| Random game, turns | 65 | 268 | 604 |
| AI game, turns | 61 (median 54) | - | 190 |
| Positions / game tree | 10^19.8 / 10^95-101 | 10^79.7 / 10^625 | 10^115 / 10^797 |
| Opener wins | 50.8% | - | 55.5% |
| Ends by crush | 80% | - | 92% |
| Elo Easy / Medium / Hard | 1041 / 1201 / 1339 | - | 850 / 983 / 1398 |
| ms per turn | 338 / 1010 / 2400 | - | 1100 / 1750 / 5000 |
| Depth reached | 2.5 / 3.9 / 4.0 | - | 1 |

Standard head to head: Medium beats Easy 73%, Hard beats Medium 70.5%, Hard beats Easy 83.5%; Hard with 10 s beats Hard 65% (Elo 1446, depth 4.9). These are the bars for a new engine: no tier weaker, no slower.
Later tuning (2026-12) on the large board: Medium 95% against Easy, 6% against Hard, about 0.66 s a turn. That post-dates the table, so its big-board Medium figures are out of date.
For scale: chess 35 options, 10^44 positions; Go 250, 10^170; Arimaa 17,281 options.
[OPPORTUNITY] Typed-array boards, incremental hashing and several workers would buy depth at the same wait.

---

## 10. Languages [ESSENTIAL] (chassis/i18n.js, mem/languages)
- en, es-AR (voseo: tocá, elegí, mové), vi. `<html lang>` follows (es-AR). Order: `?lang`, stored `el-cabeza:language`, device, en.
- Pickers: a line on the title (EN · ES · VI) and a two-letter badge by the dock. Live switch.
- Piece names, world names and El Cabeza are not translated. Vietnamese side names in Lluvia stay in all languages.
- Old catalogue is keyed by the English sentence, so changing copy silently loses its translation. [OPPORTUNITY] Use typed ids, and fail the build on a missing one.
- "GANASTE" for YOU WIN; "Última partida"; "Ver la repetición de la última partida"; "VER UNA REPETICIÓN".

---

## 11. Android and packaging (mem/android-app)
- Capacitor 8.6.2, appId `io.github.l0jik.elcabeza`, name "El Cabeza", targetSdk 36, minSdk 24, background #120C08, user-agent suffix `ElCabezaApp`. APK 55-61 MB, sideloaded.
- Offline: 369 WOFF2 files, 40 families, 6.2 MB. Opus only in the app; the web also carries MP3 for old Safari.
- Immersive full screen, so no full-screen buttons in the app. Back goes through the page (section 4.6). The native side reports the keyboard's height to the page (`el-cabeza:keyboard`).
- Update note from `el-cabeza-app.json`, 8 s timeout: "An update is ready, from {date}." / Get it · N MB / Not now / "Downloading in your browser: open it when it's done to install it."
- Play Store would need a private signing key (the sideload one is in the repo), a developer account, a 12-tester 14-day trial, a privacy policy, and cleared music and video rights: the Parrish soundtrack clips are commercial recordings.
- Web manifest: `display: fullscreen`, background and theme #120C08, icons 192, 512, maskable. No service worker existed.

---

## 12. Storage and links
- Old keys worth importing once: `configurations` (presets), `recent-setups`, `last-game`, `game:<place>`, `nova-setup`, `nova-layout`, `hold-to-end-learned`, `end-turn-coached`, `language`, `sound-channels`, `sound-levels`, `sound-master`, `check-alert`, `why-not`, `piece-guide`, `show-points`, `opponent`, `start-position`, `set-out-last`, `set-out-half`, `lab-theme`, `last-world`, `fit2` (all prefixed `el-cabeza:`), and `elcabeza-device:no-auto-fullscreen` (deliberately outside the prefix, so saves and resets leave it alone).
- Links to honour: `?world=` (with `neon` = futuris), `?theme=`, `?lang=`, `?join=CODE`, `?restore=CODE`, `?nova` (opens custom rules), `?time=`, `?quality=`, `?fps`, `?relay=`. Forward the old page names to the new page with the right world.
- Replay codes start `ECR1.`; codes players already copied should still play.
- Relay (server/relay.js): codes from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, six letters for a room; 2,000 rooms, 64 KB a message, 512 KB a save.

---

## 13. What to do differently
1. Engine state is an immutable value; board size, rules and holes travel **in it**, not in module globals. This removes the worker mismatch, stale switch and non-square bugs at once.
2. One renderer, one page, worlds as lazily loaded modules with an explicit typed contract. The old theme contract was 43 optional hooks on one 9,700-line component, and features leaked through it (AUDIT H3, M4).
3. A world supplies scene, materials, marker, sounds, words and CSS tokens. It never decides rules or hides features.
4. One list of floating controls and one of blocking sheets, so idle fade, hide and "keep clear" cannot miss a new button (the old PLAY_UI / IDLE_UI / KEEP_UP lists were forgotten more than once).
5. One animation clock that knows when the board is settled, used by undo, switching, the computer and tests.
