# 16. World: Plano (the city drawn in white on blue)

Sources: `themes/plano.js`, `plano-city.js`, `plano-fx.js`, `plano-audio.js` (whole files read). Not run. No asset files: canvas drawing and synthesis only.
Tags as in 01. Shared behaviour (landing detector, resize, silhouette lift, wind-down): 12 s0.3.

## 1. Art direction [ESSENTIAL]

1. An architect's cyanotype: white line work on blue paper. The board is a plaza on a city plan.
2. user: "Let's definitely go with the blueprints version... Make a full full world".
3. The plan is alive: small cars, bikes and people move along the drawn streets; low buildings stand up from the sheet.
4. Pieces are massing models with drawn elevations; legal moves are red pencil.
5. Sound is a drawing office: pencil, paper, ruler, rubber stamp, the street outside the window.

`realityName` Plano; sides **Blue** / **White**; corner menu look `plano`; masthead scale 1.05.

## 2. Palette

| Token | Value | Token | Value |
|---|---|---|---|
| paper / deep | `#1d4c8a` / `#163d72` | plaza | `#2a5d9e` |
| ink / pale | `#eef6ff` / `#dbe9f8` | navy / hatched | `#0f2a52` / `#163f75` |
| pencil (moves) / crush | `#ff8f73` / `#ff6a4d` | muted | `#A9C6EC` |
| panel / alt | `#163a6b` / `#1b4479` | accents dark / light | `#8EC2FF` / `#FFFFFF` |
| piece bodies light / dark | `#cfe0f4` / `#0d2548` | action dots dark / light | `#5f95dc` / `#eef1f5` |
| backdrop | `rgba(6,18,42,.6)` | modal | `rgba(22,58,108,.97)` |
| canvas gradient | `#2a5c9c` to `#163d72` | your-move glow | `#8ec2ff` / `#ffffff` |

Lights (legacy units): ambient `#fff` .5; hemisphere `#eaf3ff`/`#1d4c8a` .42; key `#fff` .78; fill `#dfeaff` .24; back `#fff` .18. Pieces roughness .92, metalness 0. Edge radius .022, outline .017 + .003 lift.

## 3. Board

- 2048 px canvas, unlit and not tone mapped, repainted on size change. Lines at .92; faint quarter grid .09; goal rows hatched at .2; double border.
- **Edge bubbles** like a plan's grid references: letters from A across, numbers down (rows - j). The near and left sets read upright; the far and right ones are turned for the other player. Crop marks at the corners. Sides in paper-deep.
- Shadows only on a shadow-catching layer, `#08183a` at .32, y .0015.
- [BUG] An extra line grid (y .05, .55) and border (y .06, .9) sit above the painted one. The same doubling was reported by the owner as an offset grid on bigger boards and removed in Cromo. Draw **one** grid.

## 4. Pieces [ESSENTIAL]

- Drawn on every outside wall: a floor line each third of a cube, windows per bay of .21 (26-74% across, 30-72% up). Dark side's roofs hatched at 45 degrees every .12. Odd shapes treated the same per outside wall (the owner asked).
- Lines: ink .62 on dark, navy .72 on light, hatch .42. Outline shell: ink round dark pieces, navy round light ones.
- **Cabeza = rotunda**: 16 columns, roof rings at .72 r and .42 r, bands at +-.35 of its height.
- Selected: outline `#ff7a5c`, emissive `#5a1c10`.

## 5. Move marker and landing

- Marker: a red-pencil frame at .86 of the half footprint, .058 wide (crush .075), corner ticks .07, wash .14 (crush .2); a crush adds an X (.62 of the size, .04 wide). y .03. No animation. [OPPORTUNITY] draw it on in 150 ms.
- Landing: a hand-drawn **double pencil circle**, 256 px, random turn, size x2.2 + .5, 2200 ms (in over 12%, out from 55%), scale .92 to 1.02. Ignored when more than two pieces changed at once.

## 6. The city [VISUAL, the point of this world]

Attached to the board; laid out from the half slab EX, EZ and rebuilt on resize; seed 4141.

- **Sheet** 320 u at y -.006, its grid in line with the board's. **Plan** canvas 4096 / 3072 / 2048 by tier at y -.004, covering R = max(half slab) + about 11.2.
- **Streets**: inner ones at EX + .8, outer at EX + 8.8 (half carriageway .5, pavement .3): four each way. Kerbs, dashed centre and bike lanes, zebras, stop lines, bike symbols, arrows (which must match the traffic's direction: a bug the owner found).
- North inner street is the tram's: rails, sleepers, "TRAM ONLY"; a bus bay to the east; paving dots; plots.
- **Named places**: PARQUE DEL TURRITO (with pond), ESCUELA (court), MERCADO, AV. DE LA CABEZA, CALLE DEL OPA, PASEO DEL FLACO, RAMBLA DEL TRAM, PLAZA DE LA CABEZA. Dimension strings: board width x 20 to two decimals.
- **Lettering turns over** when the camera is on the far side (hysteresis +-1.5 u). [PERF COST] it redraws the whole plan canvas; keep the letters as instanced quads instead.
- **Blocks**: three flat blues (`#2f62a2` top, `#22508c` / `#1a447c` sides), floor line each .29, height .45-3.6, low near the board: sawtooth market with six stalls, a 3.6 tower NW, apartments NE, an L-shaped school, housing S, shelters.
- **Trees**: sprite canopy, trunk line, dashed circle on the plan; spacing 1.6 (low tier 2.2).
- **Blocks step aside**: one standing between camera and board (angle cosine > .55, nearer than the camera, taller than .85 of the sight line) fades to .14, its lines to .4. [BUG] .15 per frame is frame-rate dependent.
- **Life**: instanced cars (14% vans), bikes, people, evenly patterned per lane (length 8 v / density; density 1 / .75 / .5 by tier); cars .55-.75 u/s, bikes .2-.28, people .06-.08; two rings of runners round the pond; a standing tram and bus with queues; eight café tables; shoppers, schoolchildren. Cars `#e8f1fc #cfe2f7 #ffe08a`, people `#eef6ff #ffd9a0 #bfe0ff #ffb8a8`; navy outline on cars.
- Fog in paper blue from camera distance + 6 to + 70.

Camera: engine defaults (pitch .86, max 1.25, no free camera).

## 7. Sound (one volume, all synthesised)

Compressor -14 dB 3:1; effects bus .75; .5 s plaster room at .14; ambience in over 3 s from Begin.

| Cue | Sound |
|---|---|
| select / deselect | pencil tick / paper |
| blocked | two knocks, 240 and 210 Hz |
| roll | grainy pencil stroke, .9 of the move, level .012 + .0025 m |
| landing | ruler knock at `320/m^.35` Hz, level .06 + .012 log2 m (m = cubes, 1-8) |
| crush | rubber stamp |
| win | stamp twice .34 s apart, desk bell 1568 Hz |
| begin / end | drawings unrolled / one page |
| dock, rules | page turns; About: a held chord 130.8, 196, 246.9, 329.6 Hz |

Street outside: traffic bed (brown noise below 380 Hz, +300 with tension; level .7 + .4 zoom), a car every 2.5-9 s, tram bell every 28-58 s (1180 Hz twice), bicycle bell 20-46, horn 35-75, bird 14-36, someone drawing 16-36. (Tension is never sent to this world: 06 s7.5.)

## 8. Interface skin

- Architects Daughter for titles, IBM Plex Mono 400/500/600 for the rest. Primary button white, square, stamped, with a double ring.
- Flavour words: views Street / Plan / Site; end "Roll up the plans"; new "A fresh sheet"; log "Revision log"; replay "Watch a sheet"; rules "General notes"; next "Next sheet". The shared menu now uses the plain labels: keep those as the tooltip at least.

## 9. Cost and rebuild

- [PERF COST] Every vehicle and person matrix recomputed on the CPU each frame: move them in the vertex shader from (lane, phase, speed).
- [PERF COST] Each building about 2 draws, each tree its own sprite: merge blocks, instance trees. Target under 20 draws for the city.
- [PERF COST] 4096 canvas redraw on lettering flip (above).

## 10. Keep / drop

Keep all of it: nothing here is story. Checks: one grid at 6 x 6, 10 x 10 and 20 x 20; arrows agree with traffic; labels readable from both ends; blocks never hide a legal square; pencil marks distinct for move and crush without colour (the X).
