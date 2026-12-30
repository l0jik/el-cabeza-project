# 03 — Interface: every control, menu, setting, label and layout rule

Source read: `chassis/ElCabeza3D.jsx` 11500-17174 (plus the state it derives from, 160-800, 2130-5550),
`chassis/corner-menu.js`, `CornerMenu.jsx`, `menu-fan.js`, `menu-lab.js`, `MobileShell.jsx`, `shove-settings.js`,
`idle-fade.js`, `raise-on-tap.js`, `VolumeFader.jsx`, `NowPlaying.jsx`, `LanguageBadge.jsx`, `i18n.js`, `set-out.js`.
Unprefixed `L123` = line in `chassis/ElCabeza3D.jsx`. Rules, shapes, board constants and AI are not re-documented here.

Tags: [ESSENTIAL] keep the behaviour · [VISUAL] looks, may be redesigned · [NARRATIVE - drop] · [BAGGAGE - drop] ·
[BUG] · [PERF COST] · [OPPORTUNITY].

## 0. The shape of it

One full-viewport 3D canvas with DOM over it. The interface has two interchangeable layouts, chosen by the player:

1. **Classic**: a small live 3D Cabeza at the bottom ("the dock piece"). Tapping it opens a radial menu (Calm Rings, s8). Default on every device.
2. **Control bar** ("shell", s10): a bar along the bottom (portrait/wide) or right side (landscape phone). Opt-in from the menu; reversible from its own menu.

Both edit the same settings and run the same commands. In the old code the radial menu finds, reads and clicks buttons of a hidden panel.
[BAGGAGE - drop] [OPPORTUNITY] Build one typed `Command`/`Setting` registry (id, label, tip, value, options, enabled, visible, run) and
render radial menu, control bar, More list, keyboard shortcuts and tooltips from it.

Phases which drive all visibility:

| Phase | Condition |
|---|---|
| `setup` | awaiting Begin |
| `setout` | setup + placing pieces by hand |
| `play` | begun, status `playing` |
| `over` | status `finished` (won) or `ended` (stopped by hand) |
| `replay` | overlays play/over: setup → play → done |
| modal | any sheet/dialog open |

Derived flags to reproduce: [ESSENTIAL]

| Flag | Meaning |
|---|---|
| `foeSide` | the AI's or remote player's side |
| `youSide` | opposite of the AI side, or your online side, else null (two humans) |
| `turnLocked` | at least one action spent this turn |
| `undoMoveBack` | playing, no action spent, not replay/online/setup, history non-empty, your turn, and (no foe, or history contains a turn of yours) |
| `canUndoMove` | playing, not replay, not foe's turn, and (`turnLocked` or `undoMoveBack`) |
| `controlsHideable` | playing, begun, not replaying, no tour, no cinematic |
| `presetsHere` | no replay, not online, and rules can be chosen here |
| `standardGame` | no laws, standard board, pieces and holes |

## 1. Persistence

`localStorage` unless said. Every read and write is wrapped so blocked storage falls back to defaults. [ESSENTIAL]

| Key | Value | Default / rule |
|---|---|---|
| `el-cabeza:opponent` | JSON `{aiPlayer:null\|dark\|light, aiDifficulty, humanStartSide}` | null, `medium`, `dark`; each field validated separately; a world may supply its own fallback |
| `el-cabeza:show-points` | "1"/"0" | on |
| `el-cabeza:piece-guide` | "1"/"0" | on |
| `el-cabeza:why-not` | "1"/"0" | on; independent of the guide (user: "'Why Not?' Should always be turned on by default. The user will need to disengage if they do not want it.") |
| `el-cabeza:check-alert` | "1"/"0" | on |
| `el-cabeza:end-turn-coached` | "1" | absent = still ask on End turn |
| `el-cabeza:hold-to-end-learned` | "1" | absent = slow, large first ring; also an in-memory copy when storage fails |
| `el-cabeza:sound-master` | 0..1 | 1; a stored 0 or invalid reads as 1, so silence via master does not survive a reload |
| `el-cabeza:sound-levels` | JSON `{channel: 0..1}` | channel's own default, else 1 |
| `el-cabeza:sound-channels` | JSON `{channel: off}` | legacy, read only if `sound-levels` is absent [BAGGAGE - drop] |
| `el-cabeza:tour-hush-undone` | "1" | one-off repair [BAGGAGE - drop] |
| `el-cabeza:language` | en/es/vi | `?lang=` (visit only) → stored → first match in device languages → en |
| `el-cabeza:start-position` | "hand"/"standard" | standard |
| `el-cabeza:set-out-half` | "1"/"0" | off |
| `el-cabeza:set-out-last` | JSON | last set-out begun with, shared between worlds |
| `el-cabeza:last-game` | `{v:1, code, winner, why, you, turns, at}` | only real wins/losses; not replays or games ended by hand |
| `el-cabeza:configurations` | saved presets | themes/presets.js |
| `el-cabeza:recent-setups` | recent rule sets | noted when a game begins, not replay/online |
| `el-cabeza:last-world` | world id | |
| `el-cabeza:cloud-save` | code/receipt | |
| `el-cabeza:restore-note` (session) | message shown after the reload of a restore | |
| `el-cabeza:online` (session) | room, side, role for reconnect | |
| `el-cabeza:relay`, `el-cabeza:relay-tab` | relay override | developer |
| `el-cabeza:fit2` (old `fit`) | device quality fit | |
| `elcabeza-device:no-auto-fullscreen` | "1" | after a graphics-context loss in full screen |
| `el-cabeza:fps` | developer read-out | |
| `elcabeza.ciudad.time` | the City's time of day | odd prefix; migrate or drop |
| `el-cabeza:story`, `nova-link`, `realities-visit`, `tienda-orders`, `first-game-tour`, `tour-pictures` | | story/tour [NARRATIVE - drop]; a non-narrative lesson may keep one "done" flag |
| `el-cabeza:nova-setup` | last choices in the custom-game sheet (05 s7.1) | keep [ESSENTIAL] |
| `el-cabeza:nova-layout` | "dock"/"bar": which control layout | `dock`; the tour's preview is not saved. Keep |
| `el-cabeza:game:<place>` | unfinished game of that world | see 06 s3. Keep [ESSENTIAL] |
| `el-cabeza:lab-theme` | last Lab look | fold into `last-world` |
| `el-cabeza:update-skipped` | Android update the player put off | see 06 s6 |
| `ec:way-in`, `ec:reverbs`, `ec:summon-mix` | developer sound overrides | [BAGGAGE - drop] |
| `menu-lab*`, `arrow-lab*` | | [BAGGAGE - drop] |

[OPPORTUNITY] One versioned settings object with a schema and one importer for the keys above.

Window events (old bus): `el-cabeza:language-changed`, `:focus`, `:room-view-lock` `{on,why}`, `:check-quiet`, `:controls` `{can,off}`.
Replace with the store. [BAGGAGE - drop]

## 2. Layering, insets, page

### 2.1 Stacking order (bottom to top)
board 0 · corner title badge 1 · dock aura 1, dock piece in corner 2 · old panel 10 · corner controls, points, turn buttons, piece card, unused note 12 ·
check card, set-out banner, why-not pointer, hold hint 13 · hold ring, why-not card 14 · menu backdrop 14, raised dock piece 15, menu 16 (32 with More open) ·
music chip 16 · set-up title 20 · replay bar 21 (42 with its speed list) · control bar 30, its title 31, its menu button 32 · corner rules menu 40 ·
bar's sheet 1040 · sound and language popovers 1045 · stereo 1046 · move log, replay, saves 1050 · toggle hint, result card 1100 ·
new-game choice, change-rules question 1150 · controls-hidden note 1200 · end-turn question 1500 · labs 2000 · rules/about 2500.

### 2.2 Page (12938-13010) [VISUAL]
- `100dvh`, no scroll. `linear-gradient(160deg, pageBg → pageBgDeep)`; behind the board a radial glow circle at 50% 35%. Text selection off except in inputs; context menu suppressed.
- Type: Fraunces (display), IBM Plex Sans (body), IBM Plex Mono (labels: 10-11 px, 0.1-0.16em, uppercase). Worlds override.
- Safe-area insets are added to every edge offset.
- Side fills: `sideFill(side)` = the side's body colour on the other's, or the world's own material. The unpicked button of a pair fades to 0.35; on a material it keeps full strength and the picked one gets a ring `0 0 0 2px cream, 0 0 0 3.5px charcoal`.
- `prefers-reduced-motion`: cards appear/leave without motion, marquees become swipeable.

### 2.3 Breakpoints

| Test | Effect |
|---|---|
| width ≤ 560 | corner buttons stack in a column; music chip is a 30 px button |
| width < 600 | language badge moves to the status line; set-out uses compact buttons; points hint goes underneath |
| width ≥ 900 and fine pointer | dock piece in corner ×1.75 |
| width ≥ 900 and height ≥ 620 | "big" radial menu |
| bar layout, w > h, h ≤ 520 | bar becomes a right-hand column |
| bar layout, w ≥ 700 | bar floats, 600 px wide, 16 px off the edge |

## 3. Title / masthead (13010-13318, 3258-3322)

Text is the game's name by rules, upper case: **El Cabeza** for a wholly standard game, **Cabeza Nova** for anything non-standard. [ESSENTIAL]
(user: "If it's standard rules, it should say El Cabeza. If there are *any* non-standard rules or pieces being used, then it should say Cabeza Nova.")
A piece on the set-out bench still counts as in the game.

| Phase | Place and size | Opacity |
|---|---|---|
| setup | centred, top 6vh, `clamp(20px, 7vw, 131px) × mastheadScale` | 1 |
| fading (on Begin) | in place | 0.16 (immediately, eased) |
| badge (2000 ms after Begin) | top 14, right 18, `clamp(16px, 2.8vw, 52px)`, behind the board | world's value, else 0.22 |

- Transitions 1.1 s ease on transform/top/right/opacity. Back to setup at once on a new game.
- The badge never meets the rules tab at top left: if it would, it shrinks to the room left (10 px gap, minimum 8 px); if even 8 px fails, its two words stack. (user: "Push it back up, but just make it smaller when it's minimized to fit up there.")
  Old code polls this every 1000 ms with layout reads. [PERF COST] Use a grid/ResizeObserver.
- Tapping the title reveals an "Info" button for a few seconds (0.9 opacity; title dims to 0.3); it opens the rules/about sheet. [ESSENTIAL: a route to the rules on every page]
- Control bar: title at top safe+13, left 16, 21 px, opacity .92, z31 (setup: safe+18). Landscape: 10 px, centred clear of the side bar, `clamp(20px, 9vh, 40px)`.

## 4. Turn display and turn buttons

### 4.1 Status line [ESSENTIAL]

| State | Text |
|---|---|
| won, you play a side | `You win · {why}` / `You lose · {why}` |
| won, two humans | `{side} wins · {why}` |
| stopped by hand | `Game ended` |
| AI's turn | `{side} (AI) thinking…` |
| online peer | `{side} (online) to move…` / `The other player is reconnecting…` |
| action spent | `{piece} · {n} step(s) left` (Cabeza) / `{n} roll(s) left` (others) |
| otherwise | `{side} to move` |

`why`: `Cabeza crushed` / `Cabeza reached the far edge`.

### 4.2 Action points (13362) [ESSENTIAL]
- Shown when Actions left is on, classic layout, game begun, panel shut. Remains after the end with its last values. (The bar has its own, s10.)
- Fixed bottom 22, centred. `{side} (hint) · Actions` mono 11 px .16em uppercase, then one ember per action allowed: 14 px, gap 10 (12 wide).
- Lit: radial gradient in the side's colour, breathing 2.6 s, each staggered 0.25 s. Spent: `#2a221d`, rim `rgba(255,244,226,.28)`. Refunded by an undo: pulse 0.6 s, scale 1.35, brightness 1.8.
- Colour per world and side: `pointsGlow[side]`, optionally `pointsGlowYou.{you,them}`, else the side accent. (user: "action point counter colors reflect the pieces they are standing in for")

### 4.3 Floating Undo move / End turn (5525-5548, 13420-13590)

| Button | Shown | Look |
|---|---|---|
| Undo move | classic, `canUndoMove`, no unused-points note, panel shut | curving-back arrow |
| End turn | classic, playing, action spent, not foe, not replay, (actions left or animating), Actions left on, **and hold-to-end not yet learned** | side-coloured, tick `#3FAE5A` |

- Bottom 50 (60 when stacked) above the points, or 20 (30) without them.
- user, of End turn: "Isn't this end turn button redundant now that we can long press on a piece?"; picked "Hide it once you've ended a turn by holding. New players still see it."
- [BUG] For a mouse user, or with Actions left switched off before learning the hold, the visible End turn disappears; only the hold and the menu remain. Tie it to its own condition, not the points display.

### 4.4 Ending a turn (11740-11990) [ESSENTIAL]
Allowed only with ≥1 action spent, on your own turn, nothing animating. The turn is recorded against the **last moved** piece.
- **Hold to end** (always on): press and hold the moved piece 650 ms; 1500 ms until once completed. Releasing early keeps the turn. On completion vibrate 12 ms and mark learned. If the piece is still animating, queue the stop.
- A plain tap never ends the turn (user: "Let's go with solution D": a double-click used to end it by accident). It shows for 4 s: `A tap keeps your turn going ({n} actions left). Hold the piece to end it.` (bottom 98 with points, 26 without).
- Ring: radius 50 touch / 40 mouse, +14 on the teaching one; stroke 5 (7). Fades in over 140 ms after 90 ms so a tap shows nothing. Words `Keep holding to end your turn`; first time also `When the ring closes, your turn ends. Let go to keep playing.` On touch the words sit **above** the finger.
- **End turn button** with points left, until coached: dialog `You still have {n} action(s) left.` / `Are you sure you don't want to use them?` (`it?` for one); `Keep playing` (ghost) and `End turn` (side colour). 340 px, scrim `rgba(10,8,6,.35)`, scrim tap = keep. Closes if turn or status changes. Coached once any game finishes or is ended.
- **Unused points note** when a turn ends itself with points that could not be used: bottom 44 (22), 3.6 s, trailing ›, tap opens the "Your turn" rules.

### 4.5 Undo (11800-12144) [ESSENTIAL]

| Command | Behaviour |
|---|---|
| Undo move (Ctrl/Cmd+Z, not in inputs) | mid-turn: undoes the last action; with ≤1 action it undoes the turn so far. Between turns: steps back through the AI's turn(s) and reopens your last turn one action short |
| Whole turn back, mid-turn (drag the piece back; no button for it) | animates every action backwards, per piece (split movement), then restores the exact snapshot |
| Undo last turn (between turns) | restores the previous turn; against the AI, back to before your own last turn. Not online |

- Teleport steps jump back (360 ms); shoved pieces return (80 ms); a crushed piece is re-added, then 60 ms before the motion starts.
- Undoing a winning move returns to play and rewinds the end-of-game audio.
- The bar's Undo move is not disabled while busy, though its Undo turn is. [BUG, minor] One `canRun` predicate.

## 5. Help on the board

### 5.1 Piece guide (5469, 13597)
Card at left 18, 250 px: piece name, `More ›` (opens that piece in the MOVES rules), one paragraph. Shown when: guide on, playing, own piece selected on your turn, no replay/tour/panel/why-not, not dismissed for this selection. Sits above the measured corner buttons (default bottom 66). If the piece is under it, fades 170 ms and moves away.

### 5.2 Why not (5380-5460, 13685) [ESSENTIAL]
On a refused destination: X on the square; card with tag `WHY NOT`, title, one-sentence reason, 270 px, in over 160 ms; a line with an end dot runs from the card to the X and follows the camera. The card is placed on whichever side fits and does not cover the piece (6 px margin). Stays until a press elsewhere or Escape; dragging to turn the camera does not dismiss it.

### 5.3 Check alert (3580-3690, 11989, 14098) [ESSENTIAL]
On your turn against an AI or remote player: lists enemy pieces that could crush your Cabeza next turn, calculated as if the opponent has a **full** turn, from the board as it stands; it comes and goes as you move.

- Card: top 12 + safe, 460 px, left border 4 px `#e5392d`, warning triangle, `Check`; in over 0.35 s.
- Text: one attacker `The {a} can {tumble onto | slide onto | crush} {your Cabeza | a Cabeza of yours} on the computer's next turn.`; two `The {a} and the {b} can…`; more `Its pieces can crush…`.
- Advice, by a real search of your remaining turn:
  - a safe square exists: `Move your Cabeza to a green square, or block its way.` (safe squares marked green)
  - none: `No square your Cabeza can reach this turn is safe: block its way if you can.`
  - it can't move again: `Your Cabeza can't move again this turn: block its way if you can.`
  - turn held: `Your turn waits: take it back and move another way, or end it as it is.`
- Buttons: `Show me ▸`; `Alert` switch; when held `Take it back` (red) and `End turn`.
- **Turn held:** if a move would end your turn with your Cabeza in reach, the turn is not handed over until you choose. (user's pick: "Hold the turn"). Holding the piece also ends it; switching Alert off ends it. A held card cannot be dismissed.
- **Dismiss:** tap elsewhere (<10 px travel, <800 ms), or swipe: >70 px, or >24 px at >0.5 px/ms; sideways or up only; opacity fades by distance/260, minimum .25; else springs back in 180 ms. Exit 200 ms. The tap still does its normal job.
- Dismissal is keyed by `turn number + sorted attacker>cabeza`; new threats or a new turn bring it back. While dismissed a chip remains: `Check · Show again`.
- [BUG] The alert also runs in online games, yet its text always says "the computer's next turn". Say "their next turn" online.
- Switched off from the card: `Check alert off. Turn it back on in the menu.` 3.6 s.

**Show me camera** (11505-11600): saves the camera once, frames attacker + path + Cabeza, restores it when the card goes (user: "move the camera to observe the animation, & when dismissed, return camera to original attitude").
- Azimuth puts the attack's principal axis across the screen, choosing the less obstructed of the two sides (blockers at 0.3-3.5 units; ties within 0.05 go to the nearer turn).
- Pitch: pivots `min(viewPitch, 0.8)`; others `min(maxPitch ?? 1.25, max(viewPitch, 1.0))`. View pitch default 0.86 rad from vertical.
- Fits 0.5 of the free area under the card (12 px margins; whole screen if under 160 px tall); minimum radius `max(zoomMin, 11)`; 16 bisection steps, 2 Newton steps for centring. No glide when changes are under 0.01 rad / 0.05 units.

### 5.4 Tooltips and switch notes
Mouse: hover tooltip. Touch (or no hover): a switch says what it just became, over itself, max 260 px, 4.4 s. [ESSENTIAL] Copy:
- `Actions left: shown. The dots count the actions you have left this turn.` / `Actions left: hidden.`
- `Piece guide: on. A card says what the chosen piece does.` / off
- `Why not: on. When a move can't be made, an X on the square and a note say why.` / off
- `Check alert: on. A warning when the computer could crush your Cabeza on its next turn.` / off
- `Layout: the control bar. Switch back from its menu.`
- `Anywhere in my half: on. Your pieces can go anywhere up to the middle of the board.` / `…off. Your pieces go in your back three rows.`

## 6. Corner buttons and hiding the interface

### 6.1 Bottom-left buttons (5240-5290, 14230-14598)
38 px pitch. Wide: a row from left 18, bottom 18, 40 px apart. ≤560 px: a column, full screen at the foot. Order: full screen, (How to play), Room view, Focus, world action. Each present only if it applies. They fade out if an open panel covers them.

| Button | Shown | Notes |
|---|---|---|
| Full screen | browser supports it; not in the packaged app | opacity .22 (.12 in Focus), .8 hover. Leaving remembers "declined" so the game does not re-enter by itself |
| How to play `?` | only where a world asks for it | redundant with the title; opens rules "quick". Drop as a corner button |
| Room view | world has a room/dollhouse camera | magnifier icon, .5 (user: "it's to zoom up") |
| Focus | world has focus mode | light bulb; key F, Esc leaves; room dims, board stays lit |
| Other realities | the world switcher | ringed planet; **two taps**: first arms for 3000 ms with a ring running down and `Tap again: {what}` / `Click again: {what}`; second opens; tap elsewhere, Esc or timeout disarms |

(user: "Hitting the theme switcher button accidentally makes me realize it needs a double tap or countdown timer, too")
In the new version world choice is a first-class menu entry; keep the guard for anything resting on the board.

### 6.2 Fading when still (idle-fade.js) [ESSENTIAL]
- user: "During gameplay, if the board is not touched for 4 seconds, all hover-over menus, navpads, or displays disappear… allows careful scrutiny or study of the current game state without distraction."
- After 4000 ms without pointer, wheel, key or touch: all resting controls to opacity 0 over .35 s and `pointer-events: none`. Any input restores them **and still performs its normal action**.
- Only while `controlsHideable`. Never while a menu, sheet, question, check alert or result card is open (it re-arms and looks again).

### 6.3 Hide controls [ESSENTIAL]
- H, a four-finger tap (all four down and up within 600 ms, none moving >28 px, not a fifth), or menu `Hide controls · H`. Stays hidden whatever is touched until H, Esc or four fingers again; that Esc does nothing else. End of game or next Begin restores.
- H is ignored in fields, with Ctrl/Cmd/Alt, and on key repeat; on non-Latin layouts the physical H key counts.
- From the menu, a pill says how to return, 3 s: `Controls hidden. Press H or Esc to bring them back.` / `Controls hidden. Tap with four fingers to bring them back.` (user: "we don't do hidden gestures")

## 7. The dock piece (12852-12936, 14598)
A live 3D Cabeza which is the menu button in the classic layout. [ESSENTIAL idea] [VISUAL details]
- Pre-game: bottom 8, centred, `min(260px, 100vw − 184px)` × 220 px.
- In play: bottom right, 120k × 106k px, offset right 108k, bottom −10k; `k` = 1.75 on ≥900 px fine pointer, else 1. Opacity from the world, else 0.35; full when raised or calling.
- Moves 480 ms `cubic-bezier(.34,1.56,.64,1)`; opacity 350 ms after 380 ms. Dragging spins it; tapping squashes, stretches and opens the menu.
- **Calls after a game:** until the menu is opened, full opacity with a breathing pool of light 156k px, 2.4 s, in a glow of ≥3:1 contrast (else the other side's), and a 560 ms hop now and then. (user: "to help guide the user to open to see other options")
- Hidden in the bar layout, while setting out, and in cinematics.
- [PERF COST] It is a second always-running WebGL renderer and scene. Render it in the main scene through a second camera/scissor, or on demand.

## 8. Calm Rings, the classic menu (menu-fan.js 1399-2173)
user: "A, with B in play. Make all appropriate recommended changes that the research indicates." A few wedges in fixed places, and More for everything.

### 8.1 Geometry
| Phase | Piece | Fan |
|---|---|---|
| setup | stays centred, scaled .6 | half ring −180°..0° |
| play | corner piece raised | quarter −177°..−90° |
| over | brought to the centre | half ring |

- Half ring: inner radius 64 (68 big); outer `clamp(132, min(188 (214·tz big), vw/2 − 8, cy − 96), 214·tz)`. Corner: inner 58/62, outer 206/232, minimum 150; plus an offset for the larger corner piece.
- Gap 1.4°. `tz` = measured system text scale, 1..1.6. Labels 14/12 px (15/13 big), shrinking to .6 rather than breaking a word.
- Open .15 s; close fades in .12 s and the layer is removed at 260 ms. Clicks in the first 250 ms are ignored so the opening tap cannot pick. Resize re-lays out without closing.
- Primary button 52 px high above the half ring: Begin / New game. In play the status line reads `Your move · You: {you} · Computer: {level}`.

### 8.2 Wedges
| Phase | Wedges (spares promoted when one does not apply) |
|---|---|
| setup | Opponent, First move, Starting position, world extra · More (spare: Sound, Language) |
| play | View, Sound · More (spare: Focus, Move log) |
| over | Opponent, Move log, View, Watch a replay · More (spare: Plain rules, Sound) |

- More is at the left end of a half ring, the top of the corner fan. The most-wanted wedge is at the top.
- A two-state wedge flips in place. Others open a small card: Opponent + Level; Start + half; View + Focus + Hide controls + world settings.
- End game confirms in place: `End this game?` — `Keep playing` / `End game`.
- Unavailable item pressed: `Not available right now.` 2600 ms.
- Tooltips: hover 380 ms (instant within 500 ms of the last), touch hold 450 ms lingering 2600 ms (the hold does not activate), keyboard focus at once.
- Arrow keys move, Enter picks, Esc steps back then closes, backdrop tap closes.

### 8.3 More list
Bottom sheet below 640 px wide, else a 390 px panel at right/bottom 24. Rows ≥48 px; switch 46 × 28, on = `#3d7049`. Tapping a row's **icon** shows its explanation; the row acts. Groups in order: Game, Board, Help on the board, Sound and language, Your games, Layout; then End game (red), Leave game.

### 8.4 All entries and tips (menu-fan.js 105-140) [ESSENTIAL copy]
| Label | Tip |
|---|---|
| First move | Which side makes the first move. A tap switches it. |
| Opponent | Who you play: someone here with you, the computer, or someone online. |
| Level | How hard the computer plays. |
| Check alert | A warning when the computer could crush your Cabeza on its next turn. |
| Starting position | Standard: the set's own start. Manual: you place your pieces first. |
| My half | Your pieces may go anywhere up to the middle of the board. |
| View | Where the camera looks from. |
| Focus | The room dims and the board stays lit. |
| Hide controls | The board alone: every control put away. H, Esc or a four-finger tap brings them back. |
| Actions left | Dots that count the actions left in your turn. |
| Piece guide | A card that says what the chosen piece does. |
| Why not | When a move can't be made, an X on the square and a note saying why. |
| Sound | The volume, and each kind of sound. |
| Language | The language the game speaks. |
| Move log | Every move of the game, in order. |
| Watch a replay | Watch a replay from a copied move log. |
| Saves | Save your progress and settings to a file or the cloud, or bring them back. |
| Plain rules | The next game with the plain rules. |
| Control bar | Swap the floating piece for a bar of controls along the bottom. |
| End turn | Finish your turn now, actions left or not. |
| Undo move | Take back your last move. |
| Undo turn | Take back the last turn. |
| End game | Stop this game here. |
| Leave game | Save this game and go to the title screen. Continue picks it up. (else: Go to the title screen.) |

Drop: Cart and other story entries [NARRATIVE - drop]; the older fans and ten-version menu lab, and the arrow lab [BAGGAGE - drop].

## 9. Setup, new game, end of game

### 9.1 Setup settings [ESSENTIAL]
| Setting | Options | Rules |
|---|---|---|
| Opponent | Human · AI (dark) · AI (light) · Online | persists |
| Difficulty | Easy · Medium · Hard | only with AI; default Medium |
| First move | dark / light | default dark; tapping the status row before Begin also flips it |
| Check alert | on/off | row offered with an AI; the alert itself also runs online (s5.3) |
| Start | Standard · Manual | Standard `The pieces start where the set puts them`; Manual `Place your pieces yourself before the game; the other side mirrors yours` |
| Anywhere in my half | on/off | only with Manual |

- Primary: `Begin Game` (a world may rename it) / `Place my pieces` with Manual / `Waiting for the host…` for an online guest (disabled).
- Links: Change rules, Watch a replay, Save & carry. Readout: `{side}: AI · {level}` / `You` / `Human`.
- Picking an AI side flashes `AI Opponent: {side}` (160 ms in, 250 hold, 500 out).
- The first-game lock which greys everything except Begin is narrative/tour gating: drop. [NARRATIVE - drop]
- No flavour lines (user: "if it's just there for flavor text, get rid of it").

### 9.2 Placing pieces by hand (4545-4760, 13946) [ESSENTIAL]
Begin with Manual enters it: controls and title step aside, camera tips over the board from your side. Drag a piece, or tap it and then a dot. Tap a chosen piece again to turn it (R). Dropping onto your own piece swaps if it fits, else the other goes to the bench. The other side mirrors every change. A bench lies in front of your edge. Accent `#f2b33d`.

- Banner `Before the game · Place pieces manually`, 640 px. Edge: `#e5392d` danger, `#e8862a` warning, accent otherwise.
- Buttons: `Begin` (.55 with anything benched), `{n} on the bench` (`#c0581c`), `Undo`, `Put it back`, `Turn` (R), `Standard`, `Same as last time`, half switch, `Back`. Compact (<600 or bar): buttons in a scrolling bottom bar.
- `Back` restores the pieces and exact camera from before, and reopens the menu.

| Situation | Title | Line |
|---|---|---|
| default | Drag a piece where you want it | Or tap it, then a dot. Whatever it lands on waits on the bench until you place it. {who} mirrors every move. |
| chosen | Your {piece}: where to? | Tap a dot to move it there, or another of yours to set it there. (+ Tap the {piece} again to turn it.) |
| turned | Your {piece}, turned | as above |
| chosen on bench | Place your {piece} | Tap a dot to set it there, or drag it onto the board. |
| displaced | Your {pieces} to the bench | Drag it back onto the board, or tap it, then a dot. |
| swapped | Your {piece} and {pieces} swapped places | {who} swapped its pair too. |
| Begin, bench not empty | Your {piece} is still on the bench | Begin waits until every piece is on the board: tap a dot to set it there, or drag it on. |
| Begin, first-move crush | A Cabeza could be crushed on the first move | Ringed in red: the Cabeza and what can reach it. Move one of them, then Begin. |
| Begin, first-move win | A Cabeza could reach the far row on the first move | Ringed in red: the Cabezas that could walk there. Move yours back, or a piece into its way, then Begin. |

The last three refuse to begin. A successful Begin saves "Same as last time".

### 9.3 New game (12145-12385) [ESSENTIAL]
- Cancels all animation and AI work. Opponent, level, first side persist. Returns to setup at the player view: pitch 0.86, azimuth 0, or π with dark at the near side.
- A custom game (laws, board, roster, holes) stays custom.
- After a **won/lost** custom game: dialog `NEW GAME`, listing the variants or `No specials — standard rules.`, with `Retain Current Game Settings` (begins at once) / `Reconfigure Game Settings`.
- `Plain rules` / `Reset to the standard rules`: next game standard. An online guest cannot start one.
- Change rules mid-game: `Change the rules?` / `This game ends, and you choose El Cabeza or Cabeza Nova for a new one.` — `Change rules` / `Keep playing` (focused).

### 9.4 End of game
- Win card: 400 px, 28 px side dot, `YOU WIN` / `YOU LOSE` / `{SIDE} WINS` 34 px, reason, AI level, `Move Log`, `New Game`; for non-standard rules a save-as-preset block. Tapping away keeps the finished board.
- `End game` (12807): ignored mid-animation; power-off sound, 2 s fade, status `ended`, board and points stay, no winner, not saved as last game.
- After: New game; `Move log`; `Plain rules` / `Change rules`; `Next game: You vs {level} AI ▾`.

### 9.5 World switch mid-game [ESSENTIAL]
Carries: pieces, side to move, selection, actions spent, turn snapshot and notation, moved pieces, log, status, history, holes, missing squares, laws, winner, AI side, first side, difficulty, begun flag, camera. Waits until nothing is moving. The new world opens on that board and camera with no opening sequence. In the new architecture game state simply lives outside the world, so this is free. [OPPORTUNITY]

## 10. Control bar (MobileShell.jsx)

### 10.1 Layout
| | Portrait | Landscape phone |
|---|---|---|
| Bar | bottom, 122 px in play | right column `min(340px, 44vw)` + safe |
| Board insets | top 60 + safe, bottom 122 + float + safe | top 50, right column width, bottom 8 |

Setup's height is measured. The canvas is reframed into the free area, keeping the current view (top/room/player). Icon buttons 44 px radius 14; buttons 46 px radius 12; blur 18.

### 10.2 Contents
- **Setup:** First move · Opponent (Human / AI / Online) · AI plays (sides) · Level · Check alert (On / Off) · Start (Standard / Manual) · Pieces in (Back 3 rows / My half) · `Begin` 52 px · menu button. Choosing AI gives it the side opposite the current first mover, so you move first.
- **Play:** 14 px side dot with halo, status text, 12 px embers; buttons `Undo move`, `End turn`, `Undo turn` as applicable; otherwise the chosen piece's description (2 lines) or `Tap one of your pieces` / `Tap a marked square to move` (Piece guide on). View toggle icon.
- **Over:** result, `Move Log`, `New Game`.

### 10.3 Its menu
Sheet to 86vh (landscape: side panel 400 px / 70vw), 260 ms `cubic-bezier(.2,.8,.2,1)`.
- **Game:** How to play · Rules in this game · Move log (`{n} moves`) · Watch a replay · Save & carry · End game (second tap within 3500 ms: `Tap again to end the game`) · New game · Take back the last turn · Reset to the standard rules · Change rules.
- **View:** Top-down · Player · Room (`The whole room, the roof off`) · Focus (`The room dims away; just the board`) · Hide controls · H (`Four fingers, H or Esc bring them back`) · Full screen.
- **Settings:** volume faders 104 px · Choose music · Actions left (`Dots for the turn's actions`) · Piece guide · Why not · Check alert · Language.
- **More:** world items · Use the classic dock (`The floating piece`) · About El Cabeza · `v{version}`.

### 10.4 Online (shared page in both layouts) [ESSENTIAL]
`Host a game`; `Join with a code` (placeholder `KQ7M3H`, label `Game code`); `Copy a link` → `Link copied`; `Leave`. Status lines:
`Connecting to the server…` · `Waiting for the other player…` · `The other player is here: Begin when ready.` · `The other player left.` · `In play.` ·
`You play {mine}, first; they play {theirs}.` · `Joining {code}…` · `Joined {code}. Waiting for the host to begin…` · `Your connection dropped; trying again…` · `The online server isn’t set up yet…`.
The host picks rules and begins. No undo of finished turns online.

## 11. Rules menu, top left (corner-menu.js, CornerMenu.jsx)
user: "a consistent upper-left corner hidden menu … thematically appropriate way for each world". Same content everywhere; only the skin changes.

### 11.1 Behaviour
- Shown in play only. Tab 14 px from the corner. Summary: `Standard game · 10 × 10` or `{n} laws · {n} pieces · 10 × 10`.
- Rests at 0.6; the Parrish worlds .5 and scale .8; Focus .3. Mouse hover raises it and one click opens. On touch the first tap raises it (5000 ms, or until a tap elsewhere), the second opens. (user: "Dim the circled buttons")
- Card 304 px (404 with piece pictures) × text scale 1..2; height to the screen foot less 14 px and scrolls. Closes on outside tap, tab or Esc (Esc in the preset form only closes the form).
- Steps aside for the check alert at ≤1000 px and its recall chip at ≤680 px; drops below the replay bar.

### 11.2 Content, in order
1. Opponent.
2. **Laws in force**, each with its settings; tapping one opens its rules page:

| Law | Settings shown |
|---|---|
| Orthogonal slide | |
| Diagonal slide | |
| Shoving | the three in s12 |
| Cantilever pivot | The board's edge: Over the board / Swing past the edge / Stop past the edge |
| Split movement | Pieces: Up to 2 / 3; Actions: 2 / 3 a turn |
| 3 actions per turn | |
| Punto (komi) | |
| **Closed corners** | on = a Cabeza may **not** step diagonally between two pieces that meet at that corner. This is the user's requested toggle ("a rule implementation that will toggle whether the Cabeza can move diagonally between pieces that meet at the corner"); it already exists as law `closedCorners` (engine/rules.js 675-700), default off. Copy: `A Cabeza can't step diagonally between two pieces that touch at their corners. Off, it can slip between them.` Either side's pieces close a corner; the edge, a missing square and a singularity do not; an overhead span does not; it also refuses a diagonal step into a singularity |

3. **Pieces** per side with counts and isometric pictures; anything other than `{cabeza:1, turrito:1, flaco:1, chato:1, opa:1}` is marked changed.
4. **Board:** Size `cols × rows`; Missing squares; Singularities; Singularity exits: `Any other singularity` / `The other half`.
5. `Save as preset ›` (non-standard only, where presets apply), `Change rules ›`, `Rules`.

Preset form: `Preset name`, suggested name prefilled (selected with a mouse; cursor at the end on touch), Enter saves. `These rules, pieces and board, kept on this device. They'll be in Saved presets when you next set up a game.` Results: `✓ Saved “{name}”.` · `Replaced “{name}”.` · `★ Saved as “{name}”` (already kept) · `Couldn't save — this browser is blocking storage.`

### 11.3 Skins [VISUAL]
| World | Head | Palette | Type | Changed mark / extras |
|---|---|---|---|---|
| den | House rules | cream `#F3E6C4`, ink `#4A2A14`, rust `#B4451F`, mustard `#E9B23A`; stripes `#6B3A1E #B4451F #E07B22 #E9B23A` | Caprasimo, Libre Franklin | ● ; tilted −2° |
| futuris | Ruleset | cyan `#22E4FF`, ink `#DDF6FF`, bg `rgba(7,11,17,.9)` | Chakra Petch, Plex Mono | Δ ; cut corners, scanlines |
| store | Your order | paper `#F6EFDE`, red `#A33F33` | Caprasimo, Libre Franklin, Courier Prime | * ; Big Glutts sales slip No. 0475 |
| lluvia | LUẬT / LUẬT CHƠI | neon `#FF3DBB`, ink `#F3ECFF`, bg `rgba(10,7,16,.92)` | Saira Condensed | neon sign |
| cromo | Parameters | steel `#4C4E54`→`#2A2C30` | Michroma, Barlow | brushed plate, screws |
| plano | GAME SPEC, A-1 | blueprint `#1D4C8A`, ink `#EEF6FF` | Architects Daughter, Plex Mono | revision triangle; 9 px board plan, ✕ cut, ◯ singularity |
| luna | Mission rules | orange `#FF7A1A`, bg `rgba(13,17,24,.92)` | Jost, Plex Mono | mission patch |
| noir | RULES | `#0B0B0C`, `#ECECEC`, `#D7262E` | Bebas Neue, Courier Prime | |
| ciudad | Rules | sign `#2F4458`, paper `#F4F4F0`, yellow `#E8B81B` | Overpass | street sign |
| parrish-orinoco | The Rules | cream `#F6ECD6`, cobalt `#1D2C5E`, gold `#C9963B` | Cinzel, Cormorant Garamond | `TÁ MUID BEO` in the head |
| parrish-watermark | The Rules | `#2A0A0E`, ink `#EBDCC0`, gold `#CC9E57` | Cinzel, Cormorant Garamond | `GO DEO NA NDEOR` in the head |

Pictures use the dark pieces in den, store, ciudad and orinoco; light elsewhere. Drawn when idle, cached per world.
[OPPORTUNITY] One semantic card styled by tokens (`surface, ink, muted, accent, displayFont, bodyFont, frame, changedMark`), not eleven HTML-string templates.

## 12. Shoving settings (shove-settings.js) [ESSENTIAL]
| Setting | Options (default bold) | Engine flag |
|---|---|---|
| Shoves on | Slides and rolls · **Slides only** | `shoveOnRolls` |
| Shoves push | All pieces · **Only opponents** | `shoveOwn` |
| Pieces behind | Pushed too · **Block** | `shoveChain` |

- user: "Make the orange highlighted buttons the default, globally."
- **Trap:** when unset, the engine and a reset game use rolls true, own true, chain false, which is not the interface's default. Pass all three explicitly and define defaults once.
- Dependencies are explained, not silently changed. `Slides only` needs Orthogonal slide; the menus keep the two in step. Sentences: `Only slides can shove.` `Diagonal slides never shove.` `A roll into a piece is just blocked.` `Slides and rolls can both shove.` `Only rolls can shove: Orthogonal slide is off, and diagonal slides never shove.`
- `A shove pushes only your opponent's pieces: one of your own pieces in the way blocks the move.`
- `Pieces behind the ones pushed are pushed along too, the whole line, as long as all of it together has fewer cubes than the piece pushing.`
- Old saves without `v:2`: missing flags mean true; a save holding both old defaults moves to the new defaults once; `ownOnRolls` maps to `shoveOwn`. Needed only to import old presets and codes.

## 13. Move log, replay, saves

### 13.1 Move log (16021)
`clamp(280px, 90%, 460px)`, max 80vh. Table: `#`, first mover, other side; last move highlighted; rows 26 px; 5 rows, growing to 15 once scrolled to its end. Empty: `No moves yet.` Actions: Copy Move Log, New Game, `Watch a replay from a copied log`, `Save & carry`.
Copy labels `Copy Move Log` → `Move Log Copied` / `Copy Failed`, 2500 ms; clipboard API then a fallback.
Copied text: result line; blank; `n. Side: notation mark | Side: …`; blank; `Replay code (paste the whole log into Watch a replay): ECR1…` last. A game ended by hand says `Game ended manually, no winner`. [ESSENTIAL: old codes remain readable]

### 13.2 Watch a replay (12387-12793, 16120-16400) [ESSENTIAL]
- Card `Last game` first: `You won · Cabeza crushed · 12 turns`, how long ago, `Watch a replay of the last game`; divider `or paste a move log`; field; `Paste` (where readable), `Watch` / `Watch {n} turns`. If a game is on: `Watching a replay ends the game on the board.`
- Reading replays the text through the real rules. Summary `{n} turns · {side} wins ({why}) · {rules}`. Messages: `Nothing pasted yet.` · `No moves found. Paste a move log copied with Copy Move Log.` · `No replay code in it, so it's read from its moves, from the standard start.` · `Its replay code is damaged or cut short, so it's read from its moves, from the standard start.` · `Turn {n} doesn't fit the rules ({why}). The {n} turns before it can be watched.`
- Playback: 450 ms before the first turn; between turns 650, choosing a piece 380, between steps 320 ms; divided by speed. Speeds 0.5, 0.75, 1, 1.5, 2, 4.
- Bar: pill, top safe+12, centred; 32 px round buttons, mono 11 px: back a turn (only when still between turns), play/pause, next turn (paused only), speed, stop. Label `Replay · setting up` / `Replay · turn {n} of {total}` / `Replay · end · {n} of {total}`.
- Stop finishes the current turn and hands the board to the player. At the end: `Play on` if the game is undecided, else `Close`.

### 13.3 Save & carry (16400-16567)
File: `Download a save`, `Load a save…`. Cloud: `Save to the cloud` (`again`), `Your code` (ABCD-EFGH), `Copy the code`, `Copy a link`, code field, `Restore`. `Restoring replaces what this browser keeps.` A restore reloads after 600 ms and then shows a note. Errors `#b3261e`; `A code is eight letters, like ABCD-EFGH.`; `The cloud isn’t set up yet…`.
[BUG] Error or success is detected by matching English words (`/Couldn/`), so a translated failure looks like success. Return a typed result.

## 14. Sound and music interface
- Speaker icon: slashed at zero, one wave under 50%, two above; in the menu, one wave when some channel is off.
- **Volume is always a vertical fader** (user: "make the slider vertical on all of them for the volume"). Fully down is off; there is no separate mute. `All sounds` first, then one per channel the world has (else a single `Volume`). Track 112 px (104 in the bar), column 62 px, reading `0-100` or `off`; labelled `{what} volume`. Channel gain = channel level (or its default) × master.
- **Now playing** strip: play/pause, title, progress line, `m:ss / m:ss`; back/next where there is a playlist. A long title rests 1.6 s, glides at 28 px/s, and returns; swipeable under reduced motion. Pause holds the position.
- `Choose music` opens the stereo (320 px, 45vh, lists per source, ▶/■, Stop) where the world has one.
- **Music chip** bottom left above the corner buttons: 214 px with title, pause and a 64 px slider for Music; 30 px button on phones, tap to unfold, tap away to fold. Opacity .92.
- `playOriginal` easter egg cue at 0.75 resets to the plain game: [NARRATIVE - drop] unless wanted as an ordinary "Play the original" entry.

## 15. Rules and About (16569-16853)
- z2500, `clamp(280px, 75%, 560px)`, 88vh, .3 s fade. Bar layout: bottom sheet 620 px, radius 22, 90vh, close X. On desktop no X (outside click, Esc). [OPPORTUNITY] Always show a close button.
- Tabs; opened at a tab and optionally focused on an item (a law, a piece, "Your turn"). Reopening About starts at the top.
- About must keep: Enrique Lindenbaum and Jaime Poniachik, before 1977, Argentina; Revista Humor y Juegos, 1987; `The original El Cabeza is played with its basic rules alone; everything from ANOMALY and SINGULARITY was added later.`; the implementation credit and version; the sound credits (copy from 16688-16848); and in full:
  > This is an unofficial, non-commercial implementation of El Cabeza, the game by Enrique Lindenbaum and Jaime Poniachik, and is not affiliated with or endorsed by them, by Revista Humor y Juegos, or by anyone holding rights in the original game. Music and recordings by others belong to their respective owners; no endorsement by them is implied.

## 16. Language
- English, `Español · Argentina`, `Tiếng Việt`. Change applies at once with the game untouched. Badge EN/ES/VI, 30 px; its 236 px list is headed `Language · Idioma · Ngôn ngữ`, each language in its own name.
- The English sentence is the key; whole sentences with named holes (`t("{side} to move", {side})`); missing entries show English; tables load on demand. Text only; recordings stay as they are.
- [BUG] Some strings are assembled from fragments and stay English. Use message ids with typed parameters, and a check for missing entries.

## 17. Keyboard
| Key | Action |
|---|---|
| Ctrl/Cmd+Z | Undo move |
| H | hide/show controls |
| F | Focus (only in worlds with `focusMode`: the den) |
| R | turn the chosen piece (set-out) |
| Esc | in order: show hidden controls; close topmost popover/sheet; disarm; leave Focus |
| Arrows, Enter | radial menu |
| Enter | save the preset name |

[OPPORTUNITY] There is no way to pick or move a piece by keyboard, and most cards do not trap focus.

## 18. Dropped with the story [NARRATIVE - drop]
Cinematic hiding rules, the den's phone call, cart/orders, story restart, badge-away masthead, first-look lock, scene-driven sheet closing, room-view lock, check-quiet. Every world, law, piece set and board is available from the start.

## 19. Costs, bugs, chances

### 19.1 Performance
1. [PERF COST] A second live WebGL renderer for the dock piece.
2. [PERF COST] `backdrop-filter: blur` (6-22 px) on nearly every panel, over a canvas that repaints each frame. Use near-opaque surfaces in play; blur only over a paused frame.
3. [PERF COST] The whole interface lives in one component with the game loop: each selection, landing and AI state change re-renders thousands of lines and their `<style>` tags. The source itself records a forced layout per render as "the biggest single stall of a move" on a slow phone.
4. [PERF COST] Endless animations of `box-shadow` and `filter` (embers, dock call). Animate opacity/transform.
5. [PERF COST] Layout polling: masthead each 1 s, now-playing 4 Hz, `getBoundingClientRect` per frame for the why-not line. Project from the 3D scene and use observers.
6. [PERF COST] Radial menu reads its data by scraping DOM, then waiting frames between simulated clicks.
7. [PERF COST] Blocking `@import` of fonts, plus fonts per skin. Self-host and preload only the current world's.
8. [PERF COST] Overlays stay mounted while invisible.

### 19.2 Bugs and inconsistencies
- Three different shove defaults (s12). Master volume 0 is forgotten on reload (s1).
- End turn visibility depends on the points display (s4.3). Undo move enabled while busy in the bar (s4.5).
- English-dependent error detection (s13.3); fragments left untranslated (s16).
- `End game` confirmation differs: a question in the radial menu, a double tap within 3.5 s in the bar. Pick one.
- Hover states are set on element styles from handlers, so a re-render can leave them stuck.

### 19.3 Acceptance checklist
- [ ] Every row of s8.4 reachable in at most two steps from either layout, and by keyboard.
- [ ] 360 × 640, 844 × 390, 768 × 1024 and 1920 × 1080: title, rules tab, check card, points, turn buttons and corner buttons never overlap.
- [ ] System text at 1.6×: no clipped labels.
- [ ] A tap never ends a turn; a hold always can; undo always returns the exact earlier state.
- [ ] World switch, language switch and layout switch keep the game, camera and open turn.
- [ ] Controls fade at 4 s, return on any input, and never while a question is open.
- [ ] Closed corners is a visible, explained toggle in rule choice and is listed in the rules menu when on.
