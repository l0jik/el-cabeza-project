# 02: Scene, camera, input, move animation

Source read in full: `chassis/ElCabeza3D.jsx` 5800-11500 (cited as `J:line`), `engine/geometry.js` (`G:line`). Also read, where the range calls out to them: `chassis/turn-where.js`, `slide-path.js`, `shadow-watch.js`, `device-fit.js`, `set-out.js`, the undo code (J:11514-12143), the setup fit (J:3353-3508), `engine/constants.js`, `pressOffsets` (`engine/shapes.js:762`).
Not covered: how each world draws pieces and markers (world specs), panels and copy unrelated to input.

Tags: [ESSENTIAL] [VISUAL] [NARRATIVE - drop] [BAGGAGE - drop] [BUG] [PERF COST] [OPPORTUNITY].

## 0. Ten rules to carry over

1. The camera's compass bearing never changes. "Orbiting" turns the **board**; camera and lights stay put, so shadows sweep like a lazy Susan under a fixed lamp.
2. Input writes a **goal**; the drawn **view** chases it (exponential damping), except on button and flick jumps, which **glide** on a cubic curve.
3. The board **does not turn by itself between turns**. It faces the first mover at setup and at Begin; after that only the player (or a view button) turns it.
4. Rolls and Cabeza steps are **tapped** (piece, then marker). Slides are **dragged**. Pivots are both. The piece never follows the finger in play; it lights a cue and moves on release.
5. Dragging a moved piece back toward its start square undoes the turn, **mid-drag**, before release.
6. A tap never ends a turn. **Holding** the moved piece ends it.
7. A tap during the first step's animation is queued and played when it lands.
8. The side of the board under the finger follows the finger; it re-decides as the finger crosses the middle.
9. A roll hinges on the piece's own physical edge, and carries a small late catch-up slide that must arrive at zero velocity.
10. Rules state changes only when the animation lands.

## 1. World frame and dimensions [ESSENTIAL]

+x = columns, +z = rows (row 0 at -z), +y = up. Board top is y = 0. All positions below are board-local; `boardGroup.rotation.y = -theta`.

| Constant | Value | Note |
|---|---|---|
| SQUARE_SIZE `Q` | 1.056 | constant at every board size |
| MARGIN | 0.42 | border round the grid |
| SLAB_X / SLAB_Z | cols*Q + 0.84 / rows*Q + 0.84 | 11.4 at 10x10; board 6..20 a side, may be non-square |
| OFF_X / OFF_Z | cols*Q/2 / rows*Q/2 | |
| SLAB_THICKNESS | 0.375 | top face at 0 |
| PIECE_SCALE `S` | 0.87 | one cube's edge and one level's height |
| Cabeza | radius 0.4328 (1.0304*0.84/2), height 0.2066 (0.246*0.84) | cylinder, 40 segments |
| GHOST_SCALE | 0.94 | marker footprint per square |
| EDGE_RADIUS | per world: 0.02 to 0.0625 | bevel |

- `pieceCenter(p)`: x = (col + w/2)*Q - OFF_X, z = (row + h/2)*Q - OFF_Z, y = z_levels*S/2 (G:30).
- `restingY`: disc 0.1033; block z*S/2 (G:40). Meshes are centred on their bounding box, never on the grid corner.
- Because cubes are S wide on a Q grid, a multi-cube piece is packed tight about its own middle: a w-wide piece spans w*0.87, not w*1.056 minus a gap. This causes the "press" problem (section 11).

### 1.1 Piece geometry (G:110-515) [ESSENTIAL shape, implementation disposable]

| Builder | Use | Properties to preserve |
|---|---|---|
| rounded box, seg 6 | box pieces | exact extents; flat faces fully flat; a piece rotated 90 deg must match the freshly built one (under 5e-4), else it visibly snaps on landing |
| smooth polycube | flat odd shapes (Codo, Arcos, Rayo, Zeta, Cruce, Bota) | outline extruded: no seams or grooves between cubes, outward edges rounded, inward corners crisp |
| smooth 3D polycube | non-flat shapes (Hombro, Zurdo, Diestro) | same look. user: "supposed to be smooth like all the others" |
| sharp polycube | outline edges only | outside faces only |

- `grow` parameter = the same solid larger on every side by that much (outline shell).
- [OPPORTUNITY] Cache by `(w,h,z,vox,edgeRadius)`. Old code rebuilds geometry and material on every move of every piece.

## 2. Scene and renderer (J:6563-7078)

| Item | Value |
|---|---|
| Camera | Perspective, vertical FOV 42, near 1, far 200 (near was 0.1; raised to stop z-fighting) |
| Renderer | antialias, alpha (scene background null: the page's gradient shows behind) |
| Tone mapping | ACESFilmic, exposure 1.15. Chosen so lit faces keep a gradient; clipped white faces made rolling pieces look like they changed shape |
| Shadows | PCFSoft; VSM tried and dropped for its cost |
| Canvas CSS | display block; touch-action none; cursor grab |
| Chromium only | canvas `transform: rotate(0.0001deg)`: works around a compositor bug where a mirrored patch of the canvas goes missing under opaque overlays |

### 2.1 Lights (world space, not children of the board) [VISUAL]

Colours and intensities belong to each world. Positions are shared.

| Light | Position | Casts |
|---|---|---|
| Ambient | - | no |
| Hemisphere | - | no |
| Key (directional) | (9, 13, 5) | yes |
| Fill (directional) | (-7, 5, 10) | no |
| Back (directional) | (-5, 4, -11) | no |

- None is axis-aligned with the grid, so every vertical face shades differently. Ambient is deliberately low: it flattens cubes.
- Reference values, Futuris: ambient ffffff 0.16; hemi 8fd8ff over 05070a 0.24; key cfe9ff 1.02; fill b9a8ff 0.34; back dfe8ff 0.18. Den (Standard): ambient fff0dc 0.14; hemi ffeedb over 4a3420 0.44; key fff1de 0.95; fill ffdcb4 0.24; back ffb070 0.22.
- Key shadow: ortho half-extent 9.5 (larger boards: max(9.5, maxSlab*1.4142/2 + 1.5)), near 1, far 40, **bias 0**, **normalBias 0.004**, radius 1.6.
- Lesson: negative bias or a larger normalBias/radius brings back a thin lit line at piece feet when zoomed in. These numbers were tuned against a 4096 map; a different map size needs re-checking.

### 2.2 Board plate (J:6842-7077, rebuild 7120-7180)

| Part | Detail |
|---|---|
| Slab | box SLAB_X x 0.375 x SLAB_Z, receives shadow, six face materials from the world |
| Edge lines | bottom ring plus 4 verticals stopping 0.06 below the top (coplanar ends showed through), colour HEX.charcoal, opacity 0.45 |
| Top ring | a flat quad-frame **mesh** 0.025 wide exactly at y=0, opacity 0.45, polygonOffset factor -1 units -4, no depth write. Not a line: GL lines ignore polygon offset, raised lines float at grazing angles, depthTest off draws over pieces |
| Grid | world's own |

On a size change: rebuild plate, and the board texture if the world paints squares into it; widen the shadow frustum. Everything else reads live dimensions.

Board children: slab, edges, ring, grid, pieces, ghosts, holes, missing squares, check marks, tutorial marks, slide path, refusal X, set-out marks, bench.

### 2.3 Board features drawn by default (a world may override)

**Black hole** (J:8245): sphere r 0.42 at y 0.42, colour 07080b, emissive 161b22 x0.35, roughness 0.22, metalness 0.55, casts; torus ring r 0.4956, tube 0.0315, colour 2a2f37, emissive aeb6c2 x0.85, at y 0.02.

**Missing square** (J:8300): plane 0.96*Q at y 0.006 with a shader: 16x16 sub-tiles each re-rolling on its own beat (rate 0.56 to 1.2 a second), 60% near-black, 36% dark grey (0.13), 4% silver (0.5), dark seams of 8%, alpha 0.96. Below the board a 21-unit open black tube fading by (1-depth)^1.6 from alpha 0.72. Nothing rises above the board ("too distracting in play"). It ran its own second rAF loop [PERF COST]; drive it from the one frame clock.

**Refusal X** (J:7056): two crossed bars 1.15 x 0.03 x 0.13 at +-45 deg, ff3b30, opacity 0.92, depthTest off, renderOrder 20. Placed on the aimed squares' middle, y = levels*S + 0.08, scale = min(cells wide, deep)*Q*0.8.

## 3. Camera model [ESSENTIAL]

### 3.1 State

```ts
interface CameraPose { theta: number; phi: number; radius: number; target: Vector3 }
// goal: input writes; view: what is drawn; dollhouse: Room view flag
```
- `theta`: board heading, unbounded. 0 = Light's side near the viewer; PI = Dark's side near.
- `phi`: pitch from straight down. `radius`: distance to target. `target`: world space (NOT board space: turning the board spins it about its own centre while the pan stays).
- Placement (J:7384): camera = target + (0, r*cos phi, r*sin phi); lookAt(target); board.rotation.y = -theta.
- Initial: theta 0, phi VIEW_PHI, radius 17, target 0.

### 3.2 Constants

| Name | Value |
|---|---|
| VIEW_PHI (player pitch) | world `viewPitch`, default 0.86. Den 1.0 (tall screens 1.08), Store 1.04 (1.12), Parrish 1.1 (1.14). Tall = innerHeight > 1.25*innerWidth |
| Pitch range by hand | 0.012 .. world `maxPitch`, default 1.25. Lower limit is not 0: lookAt loses its roll at vertical |
| maxPitch by world | Ciudad 1.32, Noir 1.36, Store 1.38, Luna 1.4, lab room 1.45. 1.25 existed only for Futuris's translucent-sorting band; with proper transparency it can go lower [OPPORTUNITY] |
| ZOOM_MIN | 9; rooms (Den, Store) 4.5 |
| ZOOM_MAX | 55 * maxSlab/11.4 |
| Actual max | max(ZOOM_MAX, room's zoomMax, Room view radius while in it, 1.8 * last fitted setup radius). user: "pinch zooming out... just does not work very well" |
| CAMERA_DAMPING | 9 per second |
| RESET damping | 6 per second for 1000 ms after New Game |
| ORBIT_SENS | theta 0.0046 rad/px, phi 0.0038 rad/px |

### 3.3 Damping and glide (J:7840-7886)

- Damping: `k = 1 - exp(-dt/1000 * damping)`; theta difference wrapped to [-PI, PI) so it always takes the short way.
- Glide, for view jumps. user: "the camera should move more gracefully. It's a bit too abrupt".
  - ease: cubic in-out `u<.5 ? 4u^3 : 1-(-2u+2)^3/2`.
  - duration ms: `min(1600, 900 + 450*(|dTheta|/PI) + 300*|dPhi| + 350*min(1, |dR|/max(1,R)) + 10*targetDistance)`; an explicit ms overrides; prefers-reduced-motion: 450.
  - radius multiplied by `1 + 0.06*(|dTheta|/PI)*sin(PI*u)` (a half turn lifts away a touch); no lift when ms is explicit.
  - Cancelled the moment the goal differs from the glide's end (finger or wheel); damping continues from where the view is. Damping is paused while gliding.
- `dt` clamped to 100 ms, so a stalled frame can never skip an animation.

### 3.4 Pan limits, ordinary worlds (J:7619-7838), enforced on the goal every frame

Purpose: the board cannot be lost, at any zoom, tilt or turn.

1. halfSpan = radius * tan(min(halfVFov, halfHFov)). Allowed circle: hypot(target.x, target.z) <= halfSpan (at least half the board visible).
2. Zoomed in, the target may also be anywhere the screen stays over the board: in board space |x| <= SLAB_X/2 - halfSpan and |z| <= SLAB_Z/2 - halfSpan, both positive. Outside both shapes, snap to the nearer edge. user: "When zoomed in, two fingers can take the view anywhere over the board, right up to its edges ... Zoomed out, the limit stays as it is today."
3. Vertical: |target.y| <= maxY * sqrt(1 - usage^2), where usage = min(1, horizontal distance / halfSpan) and maxY is the largest offset (either sign) keeping at least 75% of the slab's depth in the vertical frustum. Without the coupling a diagonal drag lost the board.
   - maxY found by 24 bisections of a ray/plane overlap (G:580-627), every frame. Rays level or upward count as reaching the horizon; rays from below the plane count as seeing nothing (conflating those was a past bug).
   - [OPPORTUNITY] Simplify: with ground-plane panning (3.7) target.y only needs to exist for framing offsets and mouse pans. A solve on change, not per frame, suffices.
- [BUG, minor] `camera.fov` is enlarged when phone bars offset the view (section 4), so halfSpan is a little generous there.

### 3.5 Rooms to look around (`freeCamera`)

| World | reach | y range | zoomMin/Max | lift | Room view | walls box |
|---|---|---|---|---|---|---|
| Den | 70 | -8..30 | 4.5 / 140 | yes | r 118, phi 0.78 | room minus margins (den-room.js) |
| Store | 60 | -14..30 | 4.5 / 82 | yes | r 82, phi 0.6 | none |
| Noir | 26 | -0.5..6 | 9 / - | no | - | x,z +-40, y -1..120 |
| Ciudad | 22 | -0.5..6 | 9 / - | no | - | x,z +-34, y -1..120 |
| Luna | 40 | -1..8 | 9 / - | no | - | x,z +-60, y -10..150 |

- Target clamped to a circle of `reach` and to the y range; the board may leave the screen; the view buttons bring it back.
- **Walls** (J:7254): camera distance is cut where the view line leaves the box (min 0.5); a target outside the box is ignored. The box is in board space, so walls turn with the board.
- **Solids** (J:7288): slab, the table under the board, and (within radius 18) every piece. Camera stops 1.4 off the first it meets; pushed out at once, let back at 20% of the difference per frame. user: "you can't zoom in through the board, through the pieces. That's ridiculous ... right up on top of a piece, but not beyond".
  - [BUG, minor] the 0.2-per-frame return is frame-rate dependent.
- **Table floor** (J:188, 10110): a hand cannot sink the target below the tabletop (y 0 over the slab, -0.375 over the rest); a view already lower may only be raised.
- **Zoom base**: pinch and wheel start from the distance actually drawn, max(min(radius, wall limit), solid limit), so there is never a dead zone of invisible zoom.
- **Room view** ("dollhouse"): walls box and solids ignored; ends by itself once goal and view are both back inside the box, or, with no box (Store), inside 0.75 of its radius. user wanted "a dollhouse view... something that can just go to maximum zoom out". A leftover flag used to leave tilt reversed at the board: always clear it on every board framing.
- The Room-view lock during phone scenes (J:11289-11311) [NARRATIVE - drop].

### 3.6 Orbit drag (J:10594-10633, turn-where.js)

- One pointer, plain drag, starting anywhere not claimed by a piece gesture (section 6).
- Dead zone: 10 px of **cumulative** |dx|+|dy|. The crossing move is swallowed, so there is no jump.
- `theta += side * dx * 0.0046`; `phi += tilt * dy * 0.0038`, clamped.
- **side** (user picked "'C. Where you touch'"): +1 if the pointer is above the board's projected centre on screen (far half), else -1. Re-evaluated during the drag with hysteresis: flips only once the pointer is past the middle by max(24 px, 7% of canvas height). If the board centre is behind the camera: +1.
- **tilt**: -1 (finger up tips toward the horizon, down toward overhead); touch always uses this. A mouse can have it inverted by the page (`invertTilt`). In the Room view the sign is reversed for everyone.
- [OPPORTUNITY] There is no inertia after release; only the damping tail.

### 3.7 Two fingers (J:10377-10453)

| Aspect | Rule |
|---|---|
| Zoom | radius = R0 * ratio, ratio = startSpan/span; when zooming out ratio^1.8. Measured from the pinch's start, not per step (jitter would ratchet) |
| Anchor, normal worlds | The board-plane point first under the fingers' midpoint stays under it through zoom and pull. user: "Pinch toward your fingers ... the way maps do" |
| Anchor, lift worlds | The zoom still closes on the midpoint; the pull then moves in the **screen plane**, so drawing down lifts the view up the walls. user: signage "can no longer be seen" otherwise |
| Fallback | If the ground point is over 4 radii away or not hit, use screen-plane pan for the rest of the pinch |
| Twist | Not read. [OPPORTUNITY] twist to turn the board |

- Compute the ground point from the **goal** pose with the live projection matrix (including view offset), not the eased view.
- Screen-plane pan: world per px = 2*radius*tan(fov/2)/canvasHeight; target moves by -right*dx + up*dy. The board follows the pointer.
- A second finger cancels a turn outright. Lifting one finger does not resume it: the remaining finger is inert.

### 3.8 Mouse and trackpad

| Input | Effect |
|---|---|
| Alt+left drag or right drag | Screen-plane pan. Latched at press; no dead zone; never ends as a click |
| Wheel | radius *= exp(dy * 0.0009), and out goes 1.8 times as far (k*1.8 when dy > 0). About 9% a notch in. deltaMode lines x33, pages x800 |
| Ctrl+wheel (trackpad pinch) | k = 0.01, same 1.8 outward |
| Context menu | Suppressed on the whole page. Two contextmenu events under 400 ms apart on the board toggle full screen (trackpad two-finger double tap; a mouse's double right-click too) |

- No wheel-flick gesture: it was removed because fast mouse wheels triggered it. user: "it stutters, and rezooms in".
- [OPPORTUNITY] Wheel zooms on the target, not the cursor. Anchor it at the cursor, as pinch already is.

### 3.9 Two-finger flick and tap (J:9803, 10755)

| Gesture | Conditions | Result |
|---|---|---|
| Double tap | each: under 300 ms, midpoint travel under 12 px; second under 400 ms after the first | Toggle full screen. Also works anywhere off the board, by a document touch listener (J:3073) |
| Flick up | under 350 ms; net vertical at least 70 px; vertical over 1.5x horizontal; finger spacing changed by less than max(40 px, 25%); speed in the last 100 ms at least 0.7 px/ms | Player view |
| Flick down | same | Top view |

- Time by `event.timeStamp`, not handler time. A third finger disqualifies. Both also ran during setup.
- Four-finger tap (or H) hides the controls (idle-fade.js).

## 4. View framing

### 4.1 Buttons

| Label | Title | Does |
|---|---|---|
| Player | Current player's view | theta = PI for Dark, 0 for Light (current player); phi VIEW_PHI; radius = captured player radius; target 0; glide |
| Top | Top-down view | same heading rule; phi 0.012; captured top radius; target 0; glide |
| Room | Room view: the whole room, the roof off | Den and Store only: phi and radius above, heading kept, target 0; glide |

- Radii are captured **once at Begin** so that resizing the window between presses does not change what a button does (user feedback, J:11276). Recaptured when phone bars change, and the current view mode reapplied.
- Fit = 24-step bisection between 9 and ZOOM_MAX for the smallest radius whose projected slab corners, at heights 0 and 1.74, stay within a fraction of the free viewport in both axes:

| View | Fraction | Extra | Fallback |
|---|---|---|---|
| Player | 1.1 (slight overflow) | x1.4 radius on fine-pointer devices (user: too zoomed in on laptop) | 12.5 |
| Top | 0.82; phone layout 0.94 | - | 22.8 |

- `viewMode` starts as "top" and is set only by the buttons; free dragging does not clear it, so the button still looks pressed [BUG, minor].
- Focus on (F key) also calls Player view.

### 4.2 Phone bars (J:7499-7523)
Bars report insets {top,right,bottom,left}. The picture is centred in the free area using `setViewOffset` on a larger virtual image (w + 2|dx|, h + 2|dy|, dx = (left-right)/2), with fov widened so the board keeps its size: tan(fov/2) = tan(21 deg) * fh/h.

### 4.3 Setup and game start

1. Arriving at setup: heading snaps (no spin) so the first mover is nearest; changing "First move" turns the board on normal damping.
2. Fit (J:3382): board and a 1.74-high piece between the title's foot and the dock's top, padding 28 px (phone 18), width at most 84% (phone 90%); then target.y solved by one secant step and one refinement so the board is centred in that gap. Repeated after 950 ms and on resize, unless the player has moved the camera.
3. Begin: capture radii, glide to **Top** view. user feedback: every game opens top-down.
4. New Game: heading to first mover, VIEW_PHI, target snapped to 0, 1 s of slower damping, then the fit again.

### 4.4 Edge fit, "Stop past the edge" option (J:11365-11496)

user: "make the camera zoom out, But if the user chooses to manually zoom back in, it'll keep whatever zoom level they changed it to, as long as it wasn't like just an accidental touch."

- Runs 120 ms after pieces change, 300 ms after a resize, 400 ms after a game starts. Skipped in setup, manual placement, Room view, Show me, tutorial.
- If any piece with a cell past the board is not fully on screen (14 px margin inside the bars): remember the pose, glide 900 ms out along the same heading, pitch and aim, just far enough (20-step bisection).
- When no piece needs it: glide 900 ms back.
- Player change over a slip (10% radius, 0.17 rad turn, 0.1 rad tilt, 0.5 units pan): the view is theirs until no piece is past the edge or a view button is pressed. Under a slip: glides back in 500 ms once let go (60 ms after the last finger, 450 ms after the last wheel tick).

### 4.5 Check alert "Show me" camera (J:11600)

- Saves the pose, restores it when the alert is dismissed; choosing a view meanwhile forgets it.
- Heading lays the attack's principal axis across the screen; of the two ways, the one with fewer pieces in front, else the nearer turn. Pitch max(VIEW_PHI, 1.0) (pivot-only: min(VIEW_PHI, 0.8)), capped by maxPitch.
- Fills half the space under the card, radius at least 11. General helper `fitFootInRegion(theta, phi, footprint, height, rect, fill, rMin, rMax)`: 16 bisections, each centring the box by two Newton steps on target x/z.

## 5. Picking (J:9955-10040) [ESSENTIAL]

Targets: one invisible plane per legal landing (w*Q*0.94 by h*Q*0.94, y 0.02), a fat tube per pivot arrow (radius 0.42*Q), and piece meshes (body only, not shell, not recursive).

**Click order**
1. Nearest hit is a piece: if it is the selected piece, it is that piece. Otherwise, if any of its cubes stands on a marker's footprint, it is that **move** (crush or shove target), whether or not the ray reached the marker. Otherwise the piece. user: "let the piece you press win over a marker behind it".
2. Else a marker, else nothing.

**Hover order**: strictly nearest by depth.

- Taps with no marker available (mid-animation, missing squares, closed corners) use a ray to the y=0 plane, converted to fractional (row, col).
- [PERF COST] Every mouse move raycasts all piece triangles (about 730 each) and then sets component state. Use analytic boxes/voxels and a hover store outside the UI tree.

### 5.1 Hover (mouse only, own turn, nothing animating)
- Over one of your pieces, before the turn has started: cursor pointer, its markers fade in without selecting it. Leaving the piece for anything, its own markers included, clears it. Consequence: hover markers cannot be reached to click without selecting first.
- Over a marker of a selected piece: cursor pointer, marker brightens.
- Else cursor `grab`; `grabbing` during a press.

## 6. Pointer arbitration [ESSENTIAL]

Pointer events only (never also touch events on the canvas: they double-fired). Pointer capture on press. A primary pointerdown first cancels any stale pointers: user's video, "The single finger is panning everything".

### 6.1 On press with one pointer, all that apply are armed

| Gesture | Armed when |
|---|---|
| Set-out drag | manual placement and the press is on your piece (then nothing else) |
| Undo drag | press on the selected piece, which has moved this turn; its start and current squares are over 1 px apart on screen |
| Slide drag | press on the **selected** piece with a legal slide, a blocked diagonal shove, or (Why not on, not a Cabeza) any refused slide |
| Pivot drag | press on any of your pieces that can pivot: the selected one, or any before the turn has started |
| Hold to end | press on the selected, already moved piece; or, during its animation, on the square it is heading to |
| Orbit / pan | always the fallback |

All piece gestures need: your turn (not computer or remote), no replay, not setup, no Alt/right button; and, except hold, nothing animating.

### 6.2 On move, first match wins
two or more pointers, camera -> pivot -> undo -> slide -> pan -> orbit. While a piece gesture is armed the camera holds still, even if the drag points nowhere useful.

A drag starting on an **unselected** piece turns the board (unless it can pivot). A drag on the **Cabeza** also turns the board: its steps are tap-only.
[OPPORTUNITY] In the new version let a drag on any own piece roll/step/slide it in one gesture; keep tapping as is.

### 6.3 On release
two-finger classification -> last of several fingers does nothing -> set-out -> held to end does nothing more -> pivot commit -> slide commit or refusal note -> tap logic (section 8). A press counts as a tap when cumulative travel is at most 10 px.
[OPPORTUNITY] Cumulative Manhattan travel makes a long trembling press fail as a tap; use net distance.

### 6.4 Surviving state changes
A camera gesture in progress must survive the opponent's moves; a piece gesture is dropped. Old code handed state between rebinding effects; in the new version bind once and read current state.
- [BUG] On pointercancel a claimed pivot drag leaves its arrow highlighted (hover not cleared).
- [BUG, minor] pointercancel resets the pinch state but not `pinchSpan0` (J:11017); the release path does (J:10737).

## 7. Piece drags

### 7.1 Drag to slide (J:10202-10252, 10540-10567, 455-467)
- At press, project to the screen the unit direction from the piece's centre to the centre one square over, for each candidate direction (up to 8).
- On move, over 10 px net from the press: pick the direction with the best dot product, needing over 0.5 (60 deg). Legal ways get a 0.03 bonus, so near ties go to them.
- Cue by result: legal: slide path; diagonal shove (never allowed): X on its square; refused: X on the reason's squares.
- Release: legal: move. X: Why-not note with reason (if that option is on, plus the "blocked" sound). Neither: treated as an ordinary release.
- The user may swing to another direction or back inside 10 px to cancel.
- Slides never show as landing markers. Exception: with two sets of black holes, a slide into a hole shows a marker at each possible exit, unless a roll already lands there.

**Slide path cue** (slide-path.js; user: "go with arrow 4, path"), drawn over everything (depthTest off, not tone-mapped):

| Part | Spec |
|---|---|
| Arrow | flat, y 0.03, from the piece's leading face (corner on a diagonal) to the landing's; length max(0.35, d - 0.12); shaft 0.2, head 0.56 x 0.36; face 66d9ff, outline 0a1a20 grown 0.06 |
| Entered squares | only new, real cells: fill 66d9ff at 0.22, rim 0.07 in 66d9ff over 0.12 dark, cell size Q - 0.08, y 0.02 |
| renderOrder | fill 38, rim back 39, rim 40, arrow back 41, face 42 |

### 7.2 Swipe to pivot (J:10256-10305, 10462-10495)
- Pressed piece is found ignoring markers. The lever runs on screen from the planted column to the arm: the pressed cube if it is off the planted column, else the arm's middle; both at height (z - 0.5)*S.
- Over 10 px: sine between lever and swipe; |sine| > 0.55 selects cw (positive) or ccw; falls back to the half turn (`pivot-cw2`/`ccw2`) if only that exists.
- Once chosen, it owns the gesture and cancels slide and undo; the arrow brightens; release commits; pointing elsewhere un-chooses.
- With a slide also armed, pivot takes part only if the press was nearer the arm than the base: "grab the arm to swing it, grab the base to slide".

### 7.3 Drag back to undo (J:10497-10538)
- Direction toward the turn's start square captured at press. Over 10 px net with dot > 0.55 (about 56 deg): the **whole turn** is undone immediately, no release needed.
- Exception: if the drag points at a legal slide or a diagonal shove's X, that wins. user: "I want to slide it, but it's just taking the drag as a reversal".
- If it points at a refused push: undo, then show the note titled "Move taken back". user: "It should undo your move and show the note".

### 7.4 Hold to end the turn (J:10306-10337, 484-510, 11772, 13654)

| | First ever | After one success |
|---|---|---|
| Hold time | 1500 ms | 650 ms |
| Ring radius (mouse/touch) | 54 / 64 px | 40 / 50 px |
| Stroke | 7, glow, breathing outer ring 1 s | 5 |
| Text | "Keep holding to end your turn" + "When the ring closes, your turn ends. Let go to keep playing." | "Keep holding to end your turn" |

- Learned flag in localStorage `el-cabeza:hold-to-end-learned`; it also removes the floating End turn button.
- Ring appears 90 ms after press (140 ms fade), text after 160 ms, so quick taps show nothing. Text sits **above** the ring for touch if it fits, below for mouse. user: "it's not underneath your finger".
- Cancelled by: 10 px net movement, second finger, lift, cancel, turn change.
- On completion: one more frame, vibrate 12 ms, end turn (or queue it if animating); the lift is not a tap.
- A **tap** on the moved piece shows for 4 s: "A tap keeps your turn going ({n} actions left). **Hold** the piece to end it."

### 7.5 Manual placement drag (J:4945-5068, set-out.js) [ESSENTIAL]
The one place pieces physically follow the finger.

- Press your piece (board or bench). Over 10 px net: it lifts 0.3 and follows. Board pieces keep the grab offset; bench pieces are held by their middle.
- Aim = nearest legal anchor within 1.6 squares; its cells light. Release sets it there; no aim returns it.
- Tap piece: choose. Tap the chosen one: turn it (or let go if it has one way round). With one chosen, tap another: set on it (swap or bench). Tap the board: nearest free dot within 0.75, else let go.
- Keys: arrows move the aim in screen terms along legal anchors, Enter sets, R turns, Escape lets go.
- Camera: from your side, phi 0.42, fits board and bench between banner and bar, width 90% (phone 96%).
- Bench: in front of your edge, gap 0.5, pieces 0.45 apart, wraps to a second row at slab width.
- Marks: accent f2b33d over dark 24170c, danger e5392d. Zone wash 0.16 with dashed rim; dots r 0.115 on r 0.17; aim fill 0.45; tray opacity 0.4; words "Your rows" / "Your half" / "Bench".

## 8. Taps in play (J:10893-11010) [ESSENTIAL]

| Tap on | Before the first move | After a move this turn |
|---|---|---|
| Marker or arrow | play it | play it |
| Enemy on a marker | crush/shove it | same |
| Enemy elsewhere, empty square | deselect | hide the piece card and markers; the turn stays |
| Own unselected piece | select (replaces) | Split Movement only: hands remaining actions to it if a point remains, it can move, and the piece cap allows; else nothing |
| Selected piece | deselect | bring back hidden markers; show the hold hint |
| Missing square, piece selected | "blocked" sound, keep selection | same |
| Closed corner, Cabeza selected | sound or Why-not note, keep selection | same |

- **Closed corners** (user: "Add rules toggle switch for Cabeza pieces allowed / not allowed to move diagonally between pieces touching at their corners"): already a law, `closedCorners`, default off. The refused square has no marker, so the tap test is by board cell: exactly one row and one column away. The note names the two pieces.
- Selecting a piece with no move shows why (Why not on).
- Finished game: any tap on the board reopens the result card.
- Worlds with tappable things in the room (record player, television) are tested only when no piece or marker is hit. Story uses of this [NARRATIVE - drop]; music panel by tapping the player keep.

### 8.1 Queued second input (J:9697-9709, 10895-10929)
During a step's animation, follow-up moves are already computed from its landing. A tap on a candidate footprint queues that move; on the landing square queues the hold hint (ignored within 500 ms of the marker tap that started it, i.e. a double click); a hold queues ending the turn. One slot, last wins; played the moment the step commits. Not available after a crush, teleport, goal, or with no actions left.
- Follow-ups are for the same piece only; a Split hand-over cannot be queued.

### 8.2 Keyboard
F focus (the den only in the old game, `theme.focusMode`), H hide controls, Ctrl/Cmd+Z undo move, Escape closes the top card. **No keyboard way to select or move pieces in play** [OPPORTUNITY: accessibility].

## 9. Markers on the board (J:8583-8751)

- Shown for the selected piece, else the hovered one, on your own turn, when idle. Keyed by content (direction, cells, height, crush), so an unchanged set is not rebuilt.
- Hit targets appear and vanish at once; visuals cross-fade. Old visuals always fade out while new ones fade in; never reused by direction.
- Fade 130 ms linear, retargetable midway.

| State | Opacity target |
|---|---|
| move | 0.5; hovered 0.95 |
| crush | 0.8; hovered 1 |
| leaving | 0, then removed |

- Look is the world's: `buildMoveIndicator({cx, cz, hx, hz, isCrush, dir})` returns `{root, setOpacity, tick, dispose}`; hx = w*Q*0.94/2.
- On starting a move all markers vanish instantly (no fade).
- [BUG] That path empties the group with `children.pop()` and never disposes: every move leaks the markers' geometries and materials (J:9398, also undo J:11902, 11944, 12033).

### 9.1 Pivot arrows (J:120-176, 8628-8684)
- Arc round the planted cube at height z*S + 0.14, radius to the arm; 0.2 rad gap at the tail, 0.12 at the head. Tube radius 0.1*Q; cone 2.4x radius wide, 4x long. Colour HEX.glowCyan for Dark, glowAmber for Light.
- Opacity = min(1, target*1.5) with a breathe `0.88 + 0.12*sin(ms/260)`; hovered: lerps 65% to white, no breathe.
- Half turns ("Swing past the edge") draw a half-circle arc.
- Symmetric pieces, where both turns end alike (end angles within 0.6 rad): each arrow crosses a different tip (end angle tip +-45 deg). user: "one could be on the other side of the piece".

## 10. Move animation (J:7894-7949, 9132-9379) [ESSENTIAL]

One animation at a time, plus shoved pieces alongside. t = elapsed/duration; elapsed advances by clamped dt x replay speed.

Main ease (all kinds): quadratic in-out, `e = t<.5 ? 2t^2 : 1-(-2t+2)^2/2`.

| Move | Duration | Motion |
|---|---|---|
| Roll | 500 ms | 90 deg about the contact edge + residual slide |
| Cabeza step, any slide | 500 ms | flat translate along x/z; no hop |
| Pivot, quarter | 500 ms | 90 deg about vertical through the planted cube's centre; cw = -90 about +Y |
| Pivot, half (past the edge) | 800 ms | 180 deg in one swing |
| Shoved pieces | the mover's duration | translate from start to end with the same `e`, starting at t=0 |

500 ms was raised from 300: at 300 a correct rigid roll read as the piece deforming.

### 10.1 Roll geometry (G:635)

| Dir | Hinge point | Axis | Angle | Travel |
|---|---|---|---|---|
| E | (cx + wS/2, 0, cz) | +z | -90 | +x |
| W | (cx - wS/2, 0, cz) | +z | +90 | -x |
| S | (cx, 0, cz + hS/2) | +x | +90 | +z |
| N | (cx, 0, cz - hS/2) | +x | -90 | -z |

- Residual = (Q - S)*(n + z)/2, n = w for E/W, h for N/S. Rotation alone lands the piece short; the residual closes the gap.
- Residual ease = smoothstep(t)^2: late-weighted, zero velocity at the end. Any replacement needs f(0)=0, f(1)=1, f'(1)=0; earlier t^2 and t^3 made pieces snap on landing.
- Hinge on the piece's own edge, not the grid line, or it floats.
- Outline shells carry a small upward rest offset (world `outlineYOffset`, e.g. 0.012 in the wood sets); remove it for the roll or the shell dips through the board.
- Animated parts must live under the board group so the board can be turned mid-roll.

### 10.2 Sequence
1. Validate: piece belongs to the side to move, nothing animating, move legal.
2. Lock input, clear markers, compute follow-ups.
3. Release "press" offsets of the mover, shoved pieces, and any pressed only against them.
4. Start sound: `playRollStart(cubes, ms)`; in wood or `slidesGlide` worlds a slide plays `playSlide(cubes, ms)` if there is one, and no landing sound.
5. World effects at the start: square release pulse; burst at the origin (not for the Cabeza).
6. Animate.
7. Land: world effects (square apply pulse, shockwave, particles, burst; no shockwave, particles or burst for the Cabeza), then commit rules, then `playLanding(cubes, contactArea, drop)`; drop only for true rolls.
8. Commit rebuilds only changed pieces.

### 10.3 Special cases

| Case | What happens now | For the new version |
|---|---|---|
| Crush | The roller passes through the intact Cabeza; it vanishes at landing with the capture sound | [OPPORTUNITY] The tutorial already has the right look: from 55% of the roll, press = ((t-.55)/.45)^2; scale y to 1 - 0.94*press (min 0.06), x/z to 1 + 0.24*press; then a red ring (0.38-0.5) grows 0.7 to 2.4 and fades from 0.95 over 700 ms |
| Teleport | The piece rolls or slides onto the hole mouth, then is simply redrawn at the exit; the turn ends | [OPPORTUNITY] sink and emerge. Landing FX fire at the mouth, not the exit |
| Shove | Pushed pieces start moving with the roller, before contact | [OPPORTUNITY] delay to contact |
| Piece past the board edge | Same animations; no tipping | |
| Returning to an earlier board of the same turn | Turn rewinds to that point and refunds actions, counter flashes. Not after a crush or shove; human turns only | keep |
| Goal reached | win at landing | keep |

### 10.4 Turn flow timing

| Event | ms |
|---|---|
| Computer's first step after its turn begins | at least 500, with the search running alongside. user: "AI is spending too much time thinking" |
| Between computer steps | 500 |
| Remote player's first step | 150 |
| Replay: turn / pick / step gaps | 650 / 380 / 320, divided by speed; speeds 0.5, 0.75, 1, 1.5, 2, 4 also scale the animation |
| Unused-actions note | 3600 |

Computer hands from one piece to another by selecting it, then moving after the same 500 ms. Its markers are never shown.

### 10.5 Undo playback (J:11846-12143)
- Steps play backwards one after another at normal speed, each on its own piece, using the inverse key (N/S, E/W, cw/ccw).
- Teleports jump straight back, then 360 ms pause. Shoved pieces jump back after the mover returns, 80 ms pause.
- A crushed Cabeza is redrawn 60 ms before the reversal.
- "Undo move" takes back one step, "Undo turn" all; against the computer they walk back through its reply to your own turn. Online, only your own unfinished turn can be undone.

## 11. Pressed pieces (J:8109-8154, shapes.js:762) [ESSENTIAL look]

Interlocked odd shapes overlap on screen because each is scaled about its own middle. user: "Press them together". For each pair of cubes of different pieces on the same level in neighbouring squares, split the overlap along the smaller axis (6 passes, cap 0.3 units; two Arco Chicos move 0.093 each). Drawing only; Cabezas ignored.
- Eased with time constant 80 ms, snapping under 0.002, only while nothing moves.
- Only movers and pieces resting on them let go. user, of unrelated pieces twitching: "That must be fixed."
- [OPPORTUNITY] Scaling each cube about its own square, with bridges between, removes the need. That changes silhouettes: ask the owner first.

## 12. Check alert on the board (J:8379-8571)

| Mark | Spec |
|---|---|
| Your Cabeza's square | red ff3b30, 0.5 |
| Squares it can reach this turn | green 2ee59d 0.42 if safe, red 0.3 if not; 0.9*Q square, y 0.015 |
| Final landing ghost | attacker's shape, red 0.34, outline 0.95 |
| Ghost at each stop on the way | red 0.2, outline 0.8 |
| Arc, one-move attack | from attacker's top + 0.12 to the Cabeza's top + 0.32; lift 1.4 + 0.25*distance; tube 0.075; cone 0.2 x 0.44; opacity 0.9 |
| Hops, longer attack | one per move; lift 0.7 + 0.2*distance; intermediate tube 0.06, cone 0.16 x 0.34; none for a turn on the spot |

**Show me**: waits for the camera glide (at most 2.5 s); static ghosts and arcs hide; a ghost at 0.72 plays each move over 1000 ms with 260 ms gaps, same easings as real moves; holds 1000 ms; fades 450 ms; marks return. Several attackers play together.

## 13. Tutorial board work (J:5853-6455)

Teaching, not story: keep the ideas if a tutorial is wanted, drop the machinery that ties it to worlds.

| Element | Spec |
|---|---|
| Rings and bands | glow 0.24, dark edge 160e06 0.6, bright 0.96; bands 0.16-0.42, 0.035-0.195, 0.06-0.17 outside the footprint; pulse 0.55-1 at sin(ms/230) |
| Board framing | phi 0.45, 97% of the space beside the card |
| Picked piece | phi 0.6, never zooms out, at most half the whole-board distance |
| Watching the first computer move | phi 0.72, 80% fill, glide 1800, move starts at 2000, steps 900. user: "slowly pan in ... rather than react after the move is almost completed" |
| Crush demo | cut to phi 0.85, 72% fill; loop 3400: in 380, roll at 650 for 620, out at 2700 over 330 |
| Cabeza reveal | grows in 450, held to 2400, comes down in 1150, settles 300; at most 260 px wide; tilt 0.5 |

All skip or simplify under reduced motion. Rolls themselves do not; consider it.

## 14. Frame loop (J:7579-8009)

Order: governor skip -> clamp dt -> clamp goal -> glide or damp -> place camera -> audio zoom (0 far, 1 near) -> move animation -> marker fades -> world tick -> world camera override -> matrices once (scene.autoUpdate false) -> shadow check -> governor -> frame hooks (labels, cards) -> render (a world may replace it).

- **Shadows on demand** (shadow-watch.js): redrawn only when a caster, light or shadow setting changes, plus once a second. user approved after the efficiency review.
- **Governor** (device-fit.js): 

| Tier | Pixel ratio cap / floor | Shadow map |
|---|---|---|
| low | 1.25 / 0.85 | 1024 |
| mid (phones) | 1.75 / 1 | 2048 |
| high | 2 / 1 | 4096 |

  Under strain: hold an even 30 fps first, then halve shadows (to 512), then lower pixel ratio. Back up in reverse after 8 s of room. Remembered per world. user: "We don't want to hamstring it".
- Marker shaders are compiled at idle (within 6 s) so the first selection does not stall.
- Context loss: cover while lost, card if not restored, shadows redrawn on return.

## 15. Costs and what to do instead

| [PERF COST] | Where | New approach |
|---|---|---|
| Continuous render at 60 fps while nothing moves | loop | render on demand in still worlds |
| Turning the board moves every caster: full shadow pass each frame of an orbit (4096 on desktop) | 7376, shadow-watch | keep lights in board space where a world allows, orbit the camera; or a smaller map while turning |
| 2 meshes per piece (body and inverted-hull shell), each its own geometry and material, both casting: about 4 draws a piece with shadows, before world decoration | 8093 | shared geometry cache, instancing or merged outline, one caster |
| Slab: 6 materials, plus edges, ring, grid | 6845 | one mesh |
| Hover sets state on a 17,000-line component; its renders rerun legal-move searches | 10657-10706 | small stores; compute moves on selection change |
| Seven canvas listeners torn down and re-bound on state changes | 11126 | bind once |
| Vertical clamp: 24 bisections a frame | 7832 | solve on change |
| Solids: every piece's bounds traversed every frame when close (Den, Store) | 7297 | bounds from rules state |
| Second rAF for missing squares | 8365 | one clock |

Also [BUG]: fit helpers borrow and move the live camera (J:7407, 7455, 11525); a pick before the next frame would use the wrong pose. Use a scratch camera. Teardown disposes the renderer only, not scene geometry, materials or textures (J:8012).

## 16. Drop list

- [NARRATIVE - drop] Room-view lock and phone scenes, story input locks, story sheets, `beginGame` from the den's bulb.
- [BAGGAGE - drop] `?arrowlab`, `?shadows=always`, `__EC_TEST_*` hooks in product code (use a debug handle), theme-carry snapshots of the camera, dual slab-building code, dock-suction helpers passed to worlds.
- Keep, re-homed: a world hook set of `tick`, `pickScene`/`sceneTap`/`sceneHover`, `cameraOverride`, `glideTo`, `setFocus`, custom `render`.

## 17. Suggested structure

```ts
CameraRig   { goal, view, glide, limits(world), update(dt), frameBoard(kind), frameRegion(...) }
GestureFSM  { idle | orbit | pan | pinch | slide | pivot | undo | hold | setOut }  // one owner at a time
Picker      { pick(ndc, mode: "click" | "hover"), boardCell(ndc) }                  // from rules state
MoveAnimator{ play(step): Promise<void>, reverse(step), rate }                      // pure pose functions of t
Markers     { show(moves), hover(dir), clear() }
```

Acceptance checks:
1. A roll's final pose equals the rebuilt piece within 5e-4 for every shape and direction.
2. The board stays at least half visible after 1000 random drags in ordinary worlds.
3. Turning the board during a roll leaves the piece on its path.
4. Pinching keeps the board point under the fingers within 2 px.
5. A double click on a marker neither ends the turn nor deselects.
6. A drag back undoes unless a legal slide lies that way.
7. An opponent's move does not interrupt an orbit in progress.
8. 200 moves leave GPU geometry and material counts where they started.
