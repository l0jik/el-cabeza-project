# 14. World: Tienda ("Big Glutts", a 1975 discount department store)

Sources read in full: `themes/tienda.js` (T), `tienda-store.js` (S), `tienda-textures.js` (X), `tienda-fx.js` (F), `tienda-audio.js` (A), `tienda-overlay.js` (O), `tienda-order.js` (OR), `tienda-showcase.js` (SH), `tienda-shopping.js` (SP), `tienda-quality.js` (Q), `docs/memory/tienda.md` (M). The board, pieces and markers live in `themes/wood-set.js` (W) and `themes/wood-sfx.js` (WS), shared with the den. Engine rules, the full law list and selection logic: spec 05. Tour, rules text, replay: spec 04.
Units: 1 u = 5 cm approx.; a board square = 1.056 u; margin .42; slab thickness .375, top at y = 0; pieces scaled .87 (Cabeza .84). FT = 6.1 u. y up, -Z = the back of the store ("north"), +X = east. `r()` = seeded random; every layout below is seeded so the store is identical each visit.
No checks or browser runs were made for this spec: everything is from reading. Counts marked "approx." are estimates.

## 0. Art direction in ten lines

1. A discount department store on a weeknight in the fall of 1975, about 7:30 PM. The game is the demonstration set on a display table in the centre court. [ESSENTIAL]
2. **Ordinary, not retro.** User's brief: 1974-75 suburban America, earth tones, Muzak, "faintly liminal quiet but never horror"; no disco, no parody; CRT effects only on real screens.
3. Light is flat, cool, slightly green fluorescent from hundreds of ceiling troffers, with a warm bounce from the waxed floor. Low contrast on purpose.
4. Colours are dirty, faded, printed: chocolate, tobacco, harvest gold, burnt orange, avocado, dusty blue, almond, cream. Nothing saturated except small vinyl red.
5. The room is huge and nearly empty (860 x 710 u): long aisles, shelving runs, hanging signs, a service desk, checkout lanes, dark front windows.
6. Depth is sold by haze (fog the colour of the wall paint), repeated troffers and their soft smears on the floor.
7. Things are slightly alive: a clock that keeps time, TVs with a newscast, one tube that fails to strike, far-off carts, a register, a PA you cannot make out.
8. The board is the warmest, best-lit, most tactile object: lacquered walnut and maple, brass latches, hand-finished blocks of walnut and olive ash.
9. Menus are **printed matter, never screens**: box lid, catalog order form, newspaper circular (rules), register tape (move log), tally tag (points), price stickers, sale signs.
10. What makes it Tienda and not "vintage": wear, small imprecision (off-register red, hand-stacked boxes), deadpan retail copy, and quiet.

Reference picture for the world chooser: `assets/front/world-store.webp` (1800x1125, 109060 B). It shows the box lid over a **dimmed** scene (.62 dark layer), so do not colour-match the 3D from it; use the hexes below.

## 1. Identity [ESSENTIAL] (T:85-190, 575-798; side-names.js:22-31; points-glow.js:28,92; realities.js:36)

| Item | Value |
|---|---|
| ids / display name | `tienda` (world id `store`) / "Big Glutts" |
| World-chooser line | "Everyone's favorite department store, just like the day you found the game." [NARRATIVE tail: shorten to "Everyone's favorite department store."] |
| Sides | dark = **Walnut** (#4A2C1C, hint "dark"), light = **Ash** (#D9B77E, hint "light") |
| Action dots | dark #ff5470, light #ffd23f. Against the computer: you #ffd23f, computer #ff5470 |
| Dock words | views "Your side" / "From above" / "The aisle"; end "Put them down"; new "Set up the demo again"; log "Register tape"; replay "Watch a replay"; plain rules "Plain rules"; next "Next customer" |
| Begin button | "Try a Demo Game" (user, replacing "Try a Game") |
| Setup button beside it | "Custom rules" (phone: "Custom rules ›"); title "Order the pieces, rules and board you want from the catalog" |
| Default opponent (nothing saved) | computer on, **Easy**, computer = Walnut, you = Ash, **you move first**. User: "You get to be the ash pieces, and the computer will be the walnut pieces ... Automatically selects easy" |
| Full screen | requested on first tap; in the store re-requested on any later tap even after leaving it (O:795) (user: these pages "should always auto-maximize"). [OPPORTUNITY: a real setting; re-forcing after an explicit exit is hostile outside the story] |
| Sound channels | Music "The ceiling speakers"; Store sounds "Lights, air, the far-off shoppers"; Pieces "The wood, the paper, the register" |
| First-game tour skin | title "Welcome to your first game of El Cabeza.", fine print "© 1975", band "In-store demonstration", coach band "Big Glutts shows you how" |

[NARRATIVE - drop]: `lockExtrasUntilSingularity`, `rulesTabsHidden ["game"]`, `cornerMenu` story branches, cart/purchase buttons ("Put one in the cart · $7.97", "Check out · $7.97", "Purchase another copy · $7.97", "Purchase and bring home"), "Go home, confused.", "Other realities". Every piece, law, board size and option is available immediately.

### Palette (T:41-88)

| Name | Hex | Name | Hex | Name | Hex |
|---|---|---|---|---|---|
| chocolate | #3B2618 | mustard | #C9A227 | beige | #D8C6A5 |
| brown | #5A3E2B | avocado | #6B7536 | tan | #BFA27A |
| walnut | #5C3A21 | olive | #5E6130 | grayBeige | #B8AE9C |
| tobacco | #7A5230 | institutionalGreen | #A3B79B | cream | #EFE4CB |
| rust | #9C4A26 | dustyBlue | #7D95A6 | offWhite | #F0EADB |
| burntOrange | #C0632C | mutedTeal | #4E7C78 | paper | #EDE3C9 |
| harvestGold | #D3A13B | vinylRed | #A33F33 | ink | #2E2118 |

UI tokens: panel #ECE1C6, panelAlt #E2D5B5, text #2E2118, muted #6E5D4A, muted soft rgba(110,93,74,.30), faint .10, page bg #2B2219 / deep #1A140F, accent #D3A13B, accent light #F3E8CF, danger #A33F33, modal backdrop rgba(26,18,11,.55), modal surface rgba(236,225,198,.98). Circular (rules): paper #E2D8BD, ink #28231F, red #A8321F, red ink #B0382A, muted #5A5046. Big Glutts stripes, always in this order from outside in: **#6B3A1E, #B4451F, #E07B22, #E9B23A**. Canvas gradient while loading: #CFC4AA to #6E6250.

### Fonts

| Use | Face |
|---|---|
| Signs, buttons, headings | Libre Franklin 400-900 (`assets/tienda/fonts/libre-franklin-latin.woff2`, 29292 B) |
| Typed / printed by a machine | Courier Prime 400, 700 |
| Game title, box | Bodoni Moda 500, 700, 800, italic |
| Big Glutts logo | Caprasimo (`assets/tienda/fonts/caprasimo-latin.woff2`, 20888 B) |
| Fine print on the flyer | Archivo Narrow 500-700 |
| One glyph, U+261E pointing hand | Noto Sans Symbols 2 subset; [OPPORTUNITY] draw as SVG |

Old code fetched them from Google at run time, painted signs with fallbacks, then repainted at 2.5, 4, 6, 12 s. [BAGGAGE - drop] Self-host subsets, `await document.fonts.load()` **before** painting any sign; paint once.

## 2. Board, pieces, markers (wood-set.js; shared with the den) [ESSENTIAL]

### 2.1 Woods and lacquer (W:120-330)

| Wood | base | grain | figure |
|---|---|---|---|
| maple squares | #B8935E | #8A6538 | #A5804E |
| walnut squares | #744429 | #3E2415 | #58331E |
| frame and sides | #4E2F1A | #26160C | #3A2213 |

`paintWood(rect, colours, direction, seed, density)`, 2D: fill base; broad bands (max(2, lines/7), 5-19% wide, base x .86 or x 1.07, alpha .35-.65); lines = across/3.2 x density wavy strokes (72% grain at .18-.52 alpha, rest base x 1.12 at .14-.30), amplitude .4-1.6% of the width, 1.5-4.5 cycles; 2-5 long figure streaks alpha .12-.30; pores = area/90 x density ticks 2-7 px long, alpha .10-.28.

Board top, one texture (1024 or 2048 on the long side), repainted when the board size changes:
- Frame grain runs along each edge. Square (row+col) odd = walnut, even = maple. Grain turned a quarter by `(r+c)%4 < 2`. Per-square seed 100 + 31r + 7c.
- Glue lines rgba(40,24,14,.35), .008 u wide.
- Stringing round the field: dark rgba(30,17,9,.9) .016 u wide at .012 u out; pale holly rgba(232,214,176,.85) .022 at .05; dark .6 alpha .010 at .075.
- **Fold** across the middle between two ranks: dark .55 line .016 u, light rgba(255,240,210,.16) .006 u beside it. For an odd number of rows it cuts through the middle rank (accepted).
- Wear: centre radial rgba(255,240,215,.05), radius 45% of the short side.
- Roughness map: base 92/255, +/- 900 soft streaks at .05, 170 on glue lines, 190 along the fold.

Material: Physical, roughness from map (sides .5), clearcoat .55, clearcoatRoughness .28, envMap intensity .55; low tier Standard. Edge texture 1024x64 frame wood with a light veneer line on top. Field border hairline #1E1109 at .55, y .05.
Slab edge colour 0x2a1a10.

Brass (W buildBrass): colour #C9A24A, metal 1, rough .34, env 1.1. A latch plate 1.1 x .2325 x .05 plus knob .34 x .12 x .09 at the middle of each Z side; a hinge barrel r .075, length 1.3 along Z, at each X end of the fold.

### 2.2 Blocks

- Rounded-box / polycube geometry, edge radius .055. Cabeza is a 40-segment disc.
- **Solid 3D wood in the fragment shader**, sampled at object-space position (not a texture), so end grain shows rings and long faces show stripes:

| | light | dark | streak | ring freq | clearcoat |
|---|---|---|---|---|---|
| Walnut (dark) | #4E2F1B | #24130A | #3A2213 | 7.5 | .5 |
| Olive ash (light) | #B08A55 | #6E4E28 | #957343 | 5.5 | .45 |

  q = p + offset(hash of piece id; x up to 7, y,z up to 1.5). warp = .7·N(q·(.45,2.4,2.4)) + .2·N(q·(1.1,7,7)). r = |q.yz - (-2.6,1.3)| + .22·warp + .04·sin(1.3·q.x). ring = fract(r·freq). latewood = smoothstep(.62,.84,ring)·(1 - smoothstep(.9,1,ring)). fibre = .6·N(2x,60y,60z) + .4·N(.9x,22y,22z). streak = smoothstep(.6,.92,N(.3x,4y,4z)). colour = mix(light, dark, .42·latewood + .34·(fibre-.5)), then mix to streak colour by .4·streak. roughness .46 + .12·latewood, clearcoatRoughness .32, env .5. N = value noise.
- **Grain follows rolls** [ESSENTIAL, subtle]: each piece keeps its accumulated quarter-turn (a 3x3 matrix), applied to the position before sampling. The old game rebuilt meshes after each move, so it had to diff quaternions and snap. [OPPORTUNITY] In the rebuild keep one mesh per piece with persistent orientation, or store the matrix with the piece: replay, undo and jumps must also set it.
- Outline: back-face shell .009 u larger, unlit #120A05 on walnut, #2C1A0E on ash, so a block on a square of its own wood still reads. Its floor sits .003 u above the board; flush it z-fought into crawling dashes under the Cabeza. During rolls the lift is removed.
- Both mesh and shell cast shadows; blocks receive them. [OPPORTUNITY] only the block should cast.
- Side buttons and chips wear a real rendered swatch of their wood (480x120 JPEG .86; ortho view of a 2.4 x .6 patch, room lights, exposure 1.15). Walnut ink #F6EAD2 with shadow `0 1px 1px rgba(18,9,3,.9), 0 0 4px rgba(18,9,3,.55)`; ash ink #23150A with halo `0 0 2px rgba(255,246,228,.95), 0 0 5px rgba(255,246,228,.6)`. [PERF COST] one throwaway WebGL context each: bake two image files instead.

### 2.3 Move markers

- Per target footprint (half sizes hx,hz): a frame at .92 of the footprint, y .03: dark edge #24150B width w+.03, over it gold **#E2B54E** width w = .05. Opacity .95 x shown.
- Crush: **#B04A3A**, w .07, plus a second frame at .62 (dark .06, red .036).
- Over it a **throb**: 1150 ms cosine, amber #FFC22E (crush #E8674C) band 3w+.04 wide at up to .95, dark rim .035 at .55, scale swelling 7%. All markers of a piece in phase. Reduced motion: brightness only, no swell. User: targets needed "like a throb" to stand out from the steady yellow round the chosen piece.
- Unlit, not tone-mapped, no depth write, polygon offset -2/-4.

### 2.4 Board features

- **Missing square**: flush decal .985 of a square, y .004 (the slab is not really cut). 256 px: floor of dark table Formica (#2B1C11 + streaks, radial shade .15 to .6), four plywood walls inset 17% with 7 plies [#C9A878, #8E6A40, #B99562, #6E4E2C, #C4A070, #8A653A, #B08A58], shaded top .05, right .3, left .38, bottom .55; bright lip rgba(255,236,200,.55) on two sides, dark on the other two.
- **Singularity (black hole)**: a felt-lined pocket disc, radial #030202, #0C0806 .65, #24170F, fine lint, faint lit far lip; brass ring torus R·1.04, tube R·.085, flattened to .55, y .012, casts shadow. The old board gives no colour difference between two pairs in this world. [OPPORTUNITY] tint the ring per pair (the order form uses red #A33F33 and blue #1F3A6B).

## 3. Room geometry (S:47-826) [VISUAL unless noted]

| Constant | Value |
|---|---|
| Table height; FLOOR y | 15; -15.375 |
| CEIL y | FLOOR + 82 = 66.625 |
| Walls | x = ±430, back z = -410, front z = +300 |
| Centre court half-size | 64 |
| Main aisle half-width | 40 (a cross through the origin) |
| Shelving run | depth 20, height 33, section 24.4 (4 ft), run pitch 54 |

The store and table are fixed to the **board**: turning the board means walking round the table. The old chassis rotated the board group under fixed lights; hence baked room light. [OPPORTUNITY] Orbit the camera instead; then the key light, shadow and room are all static, and most of section 3.6 becomes free.

### 3.1 Baked light
Everything except the table and what stands on it is unlit, vertex-colour x texture, fogged, not tone-mapped. Vertex shade: up faces 1, sides .86 + .03·nz + .02·nx, down faces .6; non-up faces multiplied by mix(.72, 1, sqrt(clamp((y-FLOOR)/26))). [OPPORTUNITY] bake to a glTF with one atlas offline.

### 3.2 Shell
- **Floor**: 12-inch tile, 8x8 tiles per texture repeat of 48.8 u, mapped by world position. Field #E2D9C4 (chips #9C8E78 #B8A58A #7D7466 #C9B894 #A56F4F); the aisles' cross #CDBA96 (chips #8C7458 #A98B66 #6F604E #E0D0AC). Each tile shade .96-1.03, seams rgba(70,55,40,.28), 26 heel scuffs. Top shade .96. Lay as a **3x3 grid of non-overlapping quads sharing corners**: earlier overlays z-fought, and T-junctions left hairline cracks of light (user reported both).
- **Ceiling**: 2x4 ft tile #E3E0D4, 90 fissures and 260 pinholes per tile, T-bar #D2CEC2. One water-stained tile at (-64,-140), one missing (black #15130F) at (170,-214).
- **Troffers**: 4x2 ft panels, 23 x 14 = 322 instances, x from -404 step 36.6, z from -384 step 48.8, at CEIL-.2. Lens #E9EDE2/#FAFCF4 with two tube bands, frame #CFCDC4. Per-fixture tint: k .93-1, x(.98-1, 1, .93-.98). The fixture near (-122,-110) is dim (.5,.5,.47). The one nearest (38,-62) flickers.
- **Sheen**: under each troffer, an additive soft ellipse on the floor, 26.8 x 31.7 u, white-warm, opacity .24. [PERF COST] 322 overlapping blended quads. Paint into a floor lightmap or do it in the floor shader.
- **Hidden when the camera is above CEIL - 3** (ceiling and troffers), for the dollhouse view. [ESSENTIAL]

### 3.3 Shelving
Four quadrants. Up to 7 runs each (4 on low), starting at x = ±(40 + 10 + 54k); each run is cut into blocks of up to 6 sections with 36 u cross-gaps, starting at |z| = 72 near the court, else 48, ending at z = -364 or +212.

| Quadrant | Department | Sign bg / ink | Aisle numbers and lines |
|---|---|---|---|
| NE (+x,-z) | GAMES · PUZZLES / HOBBY · CRAFT | #B7572B / #F1E6CE | 8 BOARD GAMES, PUZZLES · CARDS; 9 HOBBY KITS, MODELS · PAINT; 10 CRAFTS, YARN · FELT; 11 PARTY GOODS, GIFT WRAP; 12 BOOKS, COLORING BOOKS; 13 SEASONAL; 14 STATIONERY, SCHOOL SUPPLIES |
| NW | TOYS / DOLLS · TRUCKS · BIKES | #8E3A2E / #F2E7D0 | 1 DOLLS, DOLL CLOTHES; 2 TRUCKS · CARS, TRACK SETS; 3 OUTDOOR TOYS, BALLS · BATS; 4 PRESCHOOL, BLOCKS; 5 BIKES, WAGONS; 6 TOY GUNS · CAPS; 7 BABY, INFANTS' WEAR |
| SE | RECORDS · TAPES / TELEVISION · RADIO | #4F6F7A / #F0E8D2 | 22 RECORDS, LP · 45; 23 8-TRACK TAPES, CASSETTES; 24 RADIOS, PHONOGRAPHS; 25 TELEVISION, ANTENNAS; 26 CAMERAS, FILM · FLASH; 27 CALCULATORS, BATTERIES; 28 CLOCKS, WATCHES |
| SW | HOUSEWARES / SMALL APPLIANCES | #6E7A3E / #EFE5C8 | 15 SMALL APPLIANCES; 16 COOKWARE, BAKEWARE; 17 GLASSWARE, DISHES; 18 TABLE LINENS, TOWELS; 19 CLEANING, MOPS · PAILS; 20 STORAGE, PLASTICWARE; 21 LAMPS, LIGHT BULBS |

[BUG, tiny] All copy says the game is in "Aisle 9", but board games hang over aisle 8 and 9 is hobby kits. Start NE at 9 or swap the two lines.

- Run faces are flat painted textures (1024x512 = 3 sections): pegboard #CFC4AA, shelf lines at 90, 68, 46, 24% of height, goods as coloured blocks (games = flat stacks 2-5 high; toys = upright; housewares = cartons; records = thin sleeves), price channel #B8AE9C with paper tags #F4EFE2 (20% yellow #F2D26B), 6% sold-out gaps, uprights #A9A08E, kick plate #4A3A2C. Colour lists X:280-286 are all palette colours.
- Tops: dusty cartons #8E7E64 / #B39A72. Ends: pegboard panel. Contact shadow strip under each run (+9 u each way, opacity .55).
- **Endcaps with real 3D goods** only within 170 / 260 / 340 u (low/mid/high): 4 shelves at y 4, 12, 20, 28. Games and toys: two stacks of 2-4 boxes (9 x 1.45 x 5, turned up to .03 rad); housewares: 3 cartons (5.6 x 6.6 x 4.6); records: 14 sleeves (6.2 sq, .3 thick) stepped back .37 u each with at most .008 rad jitter. **Every overlapping face must be stepped more than its thickness** (user reported z-fighting on the records).
- Sleeve colours: #2F4F5E #A33F33 #D3A13B #6B7536 #C0632C #5A2E4A #EFE4CB #7D95A6.

Box fronts (4x4 atlas; bg, band, ink, simple printed picture), all invented brands: FAMILY BINGO "75 Cards · 2 to 12 Players" #C0632C; WORD HUNT "The Crossword Game" #6B7536; STOCK EXCHANGE "Buy · Sell · Trade" #2F4F5E; SPACE STATION "Ages 8 to Adult" #1F2A3A; CROSSROADS "A Game of Travel" #D3A13B; DETECTIVE "Solve the Mystery" #3E3A36; BASEBALL "All-Star Edition" #4E7C78; AUTO RACE "Electric Track Set" #A33F33; CHINESE CHECKERS "Metal Board · Marbles" #7D95A6; DOMINOES "Double Six · 28 Pieces" #EFE4CB; JIGSAW PUZZLE "1000 Pieces · Mountain Lake" #5E6130; MAGIC SET "50 Tricks" #5A2E4A; TOASTER "2-Slice · Harvest Gold" #D3A13B; HAND MIXER "5 Speeds · Avocado" #6B7536; PERCOLATOR "10 Cup · Automatic" #9C4A26; EL CABEZA "A Game of Unparalleled Intention" #3B2618, gold band #D3A13B.

### 3.4 Signs (one atlas, one draw call)
- Department signs 64x16 at (±92, FLOOR+60, ±92), facing the table, double-sided (two planes, both read forwards), hung on thin rods to the ceiling.
- Aisle signs 20x10 at FLOOR+55 where each aisle meets the main aisle: blue-grey #4F6B78 header "AISLE n", cream #EFE8D6 body.
- Sale cards on sticks: "SALE / 97¢ / Rubber balls · all sizes" (ball bin); "SPECIAL / $3.97 / LP records · this week" #4F6B78 (record bin); "SAVE / 2 for $5 / Board games · selected" #9C4A26 and "NEW! / $7.97 / El Cabeza · Aisle 9" #3B2618, alternating on pallet displays. Card stock #F4EEDC.
- Service desk sign 120x22 at FLOOR+68: "CUSTOMER SERVICE" / "LAYAWAY · CREDIT · RETURNS", #5A3E2B on #E9C46A ink. EXIT signs #E0483A on #2A2420 at x ±70 over the front doors. "STORE HOURS / Mon – Fri  9:30 – 9:30 / Saturday  9:30 – 9:30 / Sunday  12:00 – 6:00".
- Soda machine front: "ICE COLD", "Soft Drinks" (Bodoni italic), six selections, "25¢".
- Sign text is translated and shrunk to at most 112% of the English width (X:54-84). Keep: signs must be paintable per language.

### 3.5 Walls and fixtures
- Paint #D9CDB2 (front #D6CCB4, east #D4C8AC, west #DACEB3), wainscot #A9B79D 22 u high, cove base #4A3A2C 1.2 u, faint roller patches.
- **Back**: service window with counter 128x17x10, clock above it at FLOOR+76 (11 u), EMPLOYEES ONLY double doors at x 150/170, "REST ROOMS  →" at -177, drinking fountain -146, TELEPHONE -96, soda machine -122, big letters LAYAWAY at -300 and CATALOG DESK at +300.
- **East** letters: SPORTING GOODS, AUTOMOTIVE, HARDWARE · PAINT. **West**: FABRICS · NOTIONS, APPAREL, SHOES. Letters 9 u tall #7A5230 at 62 u, coloured goods shelves beneath.
- **Front**: a band of night windows from +4 to +50 u: sky #1B2230 to #141414, 9 sodium lamps #FFD9A0 with orange pools, parked car shapes, faint reflections, backwards "SALE". Mullions #9A9486 every 30 u; doors at ±70.
- **Exit mural** (user asked for it): the four stripes, each 1.6 u, gaps .45, rise from each EXIT and arch over at 81.3 u with outer corner radius 10, cream field #EFE4CB; "Thank you for shopping at" Franklin 800 italic #B4451F; "Big Glutts!" Caprasimo 15 u #6B3A1E with a .5 u gold #E9B23A drop shadow.
- 8 checkout lanes at x = -154 + 44n, z 244: counter, register, candy rack, light pole with number. Only lane 3 is lit (#F4EEDC, red number), others #6E675C.
- 8 pallet displays of kraft cartons (4 on low) at (0,-104) (0,-196) (0,118) (118,0) (-118,0) (214,0) (-214,0) (0,-300).
- **Wire ball bin** at (44,-40), r 8.5, h 12, balls r 1.6 dropped into a non-overlapping heap (settle each at the lowest of 48 random spots, last 7 in the middle 55%); deeper balls darker (x .55 to 1). Colours #B8392E x2, #2F5D8A, #D3A13B, #3F7A4A. Precompute positions.
- **Record bin** 24x10x12 at (52,48) with 20 sleeves stepped .43.
- **Advertising standee** at (36, 24) facing the table: `ad-couple.jpg` on 15 x 33.4 u, base card "NOW IN STOCK / Games Dept. · Aisle 9".
- **Shopping cart** at (-34,-30), yaw π-.7: 17 x 10.5, basket y 9-17, wire .1 u every 1.4 u, #C9C8C2, handle #A3372C, wheels #2A2724, a **crossbar** between the caster rails (user asked), soft shadow. User swapped the cart and the standee to these spots.

### 3.6 The display table (S:917-1191) [ESSENTIAL: it carries the board]
- Top W = slabX + 15 by D = slabZ + 5, .9 thick, its top flush with the slab's underside; rebuilt on board resize. Walnut Formica #6E4A30 with printed grain tinted 0xB9A48A, rough .5, repeat every 7 u; ribbed aluminium edge; four chrome legs .9 sq inset 1.2.
- Lower shelf at FLOOR+3, unlit 0x8C6C50 lightest at the rim (user: it had been "practically pitch black"), 4 boxed sets on it.
- On top, **only at the two open X ends, never in front of or behind the board**: two boxed games (9 x 1.1 x 4.5) stacked slightly askew at +X; the tent card at x = -(slabX/2 + 3.1).
- Box lid art: brown #3B2618, `box-art.jpg` in a gold frame, "EL / CABEZA", gold rule, "A Game of Unparalleled Intention", "2 PLAYERS · AGES 10 TO ADULT", sticker "7.97".
- **Tent card**, two leaves 3.4 x 2.55 leaning .34 rad. Red #A33F33 header "TRY IT!"; "El Cabeza"; "Demonstration Game"; "Please leave pieces on the board."; "Complete set $7.97 · Aisle 9". It is tappable (section 7.4).
- Tent glow (invitation): colours 66D9FF to 8C6EFF. Hollow rim behind each leaf (falloff e^(-d/.16)·.95 + e^(-d/.5)·.45, nothing inside the card), a pool on the table 8.4 x 6, a haze sprite 8.4 x 6.4 that grows 8% and fades out below its middle so it never cuts the table. opacity = k·base·(.62 + .38·pulse), bases 1/.9/.85; card emissive .05-.12. Order haze 3, leaves 4, rim and pool 5. User on the first version: "a distinct line as it pans ... the glow is not correct".
- **Table shadow, two parts**: (1) fluorescent occlusion ray-sampled at load: about 160x160 texels x (troffers within 110 u) x 6 samples, h²/d⁴ weight, blocked by top, shelf and legs, 3x3 blur, max darkness .46, colour rgb(40,30,20), pad 26 u; (2) the key light's cast: soft quads for top (.24), shelf (.2), each leg (.18), repositioned **every frame** as the board turned. User: the old blob was "off", and "consistent no matter which way you spin it". [PERF COST] (1) runs on the main thread at load **and on every board resize**. Do it once in a shader, or bake a few sizes and scale. (2) disappears if the camera orbits instead.

### 3.7 Live things (S:742-782, X:558-751)

| Thing | Behaviour |
|---|---|
| Clock | starts at **7:31:12 PM** when the store is built and then runs in real time; repaints each second; white face #F4F1E6, black hands, red sweep hand #A8322A |
| Flickering tube | first after 8-16 s, then every 14-36 s, for 700-1600 ms; level .45 / .8 / 1 from sin(.09t)+sin(.23t+1.3); tells audio for a matching buzz |
| TVs | 4 sets in 2 rows + 1 floor console at the records endcap (50, 72), facing the court; one shared picture; repaint every 70 ms (220 on low) **only while in view**; blue additive glow 0x8FB8FF at .38 ± .1 |

TV newscast, all sets on the same channel: 7000 ms shots over 10 stories (MARS, IN ORBIT, SUPERSONIC, ARCHAEOLOGY, LOCH NESS, MESSAGE TO THE STARS, SHARKS, OIL, TORONTO, GAMES); every 4th shot is a full story card with a 12% push-in, otherwise an anchor at a desk (talks in phrases, blinks about every 4.3 s, turns his head, shuffles papers) with the story icon at his shoulder. Red #C8462A bar "NEWS AT 7:30", story title, "CH 4" bug, and a gold crawl at 11% of the width per second. Tube: 1/8-res light bleed at .32, scan line every 3 px at .24, snow, slow rolling band, vignette .6, and a 520 ms vertical-hold slip every 41 s. [PERF COST] was "a fifth of the store's frame". [OPPORTUNITY] do the tube in a shader over a small sprite sheet at 10-14 Hz.

Crawl copy is good; keep it, joined by " • ". Complete list (X:593-626), one per line:

```
APOLLO AND SOYUZ CREWS SHAKE HANDS IN ORBIT; SOUP EXCHANGED, FLAVOR UNDISCLOSED
VIKING 1 LANDER REPORTS MARS "POLITE BUT DISTANT"
CONCORDE BEGINS SUPERSONIC SERVICE; SOME PASSENGERS ARRIVE BEFORE THEY LEAVE, COMPLAIN
PET ROCK SALES PASS ONE MILLION; ROCKS DECLINE TO COMMENT
8,000 CLAY SOLDIERS UNEARTHED IN CHINA; NONE WILL SAY WHO SENT THEM
"LUCY" FOUND IN ETHIOPIA, 3.2 MILLION YEARS OLD, STILL LOOKS WONDERFUL
ALTAIR 8800 HOME COMPUTER SOLD BY MAIL: DOES NOTHING, VERY QUICKLY
FIRST BAR CODE SCANNED, ON A PACK OF GUM IN OHIO; GUM ACCEPTS
SKYLAB CREW HOME AFTER 84 DAYS; SAYS THE DISPUTE WAS MOSTLY ABOUT CHORES
NATIONAL SPEED LIMIT NOW 55; CARS REPORTED SULKING IN DRIVEWAYS
OIL EMBARGO LIFTED; GAS LINES DISPERSE, SOME MOTORISTS STAY OUT OF HABIT
STREAKING CRAZE PEAKS; OFFICIALS URGE CITIZENS TO SLOW DOWN AND DRESS
LOCH NESS EXPEDITION FAILS TO FIND MONSTER; MONSTER FAILS TO FIND EXPEDITION
ARECIBO BEAMS MESSAGE TO STAR CLUSTER M13; REPLY DUE IN 50,000 YEARS, PLEASE STAND BY
MARINER 10 PHOTOGRAPHS MERCURY: HOT, CRATERED, "FRANKLY A LOT LIKE HERE"
VENERA 9 SENDS FIRST PICTURE FROM THE SURFACE OF VENUS; ROCKS UNIMPRESSED
SUEZ CANAL REOPENS; SHIPS STRANDED THERE SINCE 1967 ASK WHAT THEY MISSED
PUZZLE CUBE INVENTED IN BUDAPEST; INVENTOR STILL WORKING ON IT
PONG ARRIVES IN THE LIVING ROOM; FAMILIES REPORT PERSISTENT BOUNCING
CN TOWER COMPLETED IN TORONTO; RESIDENTS INSIST IT IS STILL GROWING
CB RADIO CRAZE: MILLIONS SAY "BREAKER ONE-NINE", NOBODY ASKS ABOUT ONE THROUGH EIGHTEEN
COMET KOHOUTEK A NO-SHOW; ASTRONOMERS CALL IT SHY
SPACE SHUTTLE NAMED ENTERPRISE; CANNOT GO TO SPACE, SAYS IT IS FINE WITH THAT
KING TUT'S TREASURES BEGIN U.S. TOUR; PHARAOH REQUESTS A WINDOW SEAT
VIDEO HOME SYSTEM DEBUTS IN JAPAN: NOW YOU CAN WATCH THIS AGAIN
BEACHES EMPTY NATIONWIDE AFTER SHARK PICTURE; SHARKS ISSUE STATEMENT
NATION TURNS 200, ASKS FOR NO FUSS
"THE HUSTLE" TOPS CHARTS; NATION DANCES IN STRAIGHT LINES
LEISURE SUIT SALES SOAR; POLYESTER RESERVES AT RECORD LOW
WEATHER: TOMORROW, MORE OF TODAY
LOCAL STORE STOCKS NEW GAME "OF UNPARALLELED INVENTION"; BOARD SAID TO BE WATCHING SHOPPERS
STRANGE LIGHTS REPORTED IN SUBURBAN HALLWAYS; RESIDENTS ADVISED TO CALL AN ELECTRICIAN TOMORROW
```
The last one is a story hint; harmless as a joke. "INVENTION" is deliberate.

[NARRATIVE - drop]: the "revisited" store (board hidden, six appliances on the table, `ad-housewares.jpg` on the standee). S:1193-1315. [OPPORTUNITY] at most a rare easter egg.

## 4. Lighting (T:173-236, F:336) [ESSENTIAL]

Lights affect only the board, pieces, brass, table top and its props. Tone mapping ACES, exposure 1.15.

| Light | Colour | Intensity (old, pre-r155 units) |
|---|---|---|
| ambient | #FFF4E2 | .14 |
| hemisphere | sky #EEF3E2, ground #7A6650 | .46 |
| key (only shadow caster), from (9,13,5) | #F3F6EA | .78 |
| fill | #FFF0DA | .22 |
| back | #E4EEE4 | .26 |

Current Three.js uses physical light units and sRGB management: multiply by about π and re-match by eye.
Shadow map 1024 / 2048 / 4096 by tier over a ±9.5 u frustum. Fog #CBC3AD linear 260 to 1150; camera far 1600.

Environment reflection (1024x512 painted equirectangular): vertical gradient #D9D8CC 0, #C9C2AE .36, #B6AA90 .47, #8F8068 .53, #C2B69C .62, #9D917A 1; blocks of palette colour round the horizon (y .44-.47 H, 3-8% tall); 7 rows of troffers at elevations 88, 77 ... 22 deg, 6 + 3·row each, sizes 60-7·row by 16-2·row px, near-white; 30 soft floor streaks alpha .12-.24. [OPPORTUNITY] run through PMREM once so roughness works.

## 5. Camera (T:88-170, F:40-250)

| Setting | Value |
|---|---|
| Default pitch (phi from vertical) | 1.04; 1.12 when height > 1.25 x width, so the store shows behind the table |
| Lowest pitch | **1.38** (others 1.25), to read wall signs (user: "Let's go with 1 and 2") |
| Zoom radius | 4.5 to 82 |
| Pan reach | 60 u; target y -14 to 30 |
| Lift | two fingers dragged down raise the view up the walls (right-drag on a mouse) (user: wall signage "can no longer be seen") |
| "The aisle" (room view) | radius 82, phi .6 |
| Solids | table box (slab +15 by +5, floor to slab underside), board, pieces: the camera stops short of them and never sinks under the table top when over it. User: "you can't zoom in through the board, through the pieces ... right up on top of a piece, but not beyond" |

**Standee fades** when the camera is inside its box (|across| < 10.5, depth -5 to 6) or behind it with it covering over 45% of the screen width: out .25 s, in .35 s. User's video: "just brown". Keep; same rule should apply to any large prop.

**Opening attract pan** [VISUAL, keep; ungate it from the story]:
- View: theta π - .1, phi 1.25, radius 66, target (2.2, -2.87, 0): the table from the aisle.
- Pans ±60° about it at .052 rad/s (120° in about 40 s), rightward first; velocity eases to target with gain 1.5; past an end a spring (K 4.4, damping .6) turns it: user's "soft bounce".
- Runs behind the box lid too. Any press, drag, pinch, wheel, view button or opened overlay stops it at once. 10 s after the last input with nothing open it glides back (3.2 s) to the nearest point of its arc and resumes.
- Runs with reduced motion too, at the user's explicit request ("Play the pan and rewind even with reduced motion").
- Before the first game only; ends for good once a game begins. Frame dt capped at .1 s.
- The tent card's glow comes 6 s after the last input (and at least 1 s after the lid opened); pulse period 2400 ms, fade time-constant .5 s; stops when the card is tapped or a game begins.

## 6. Audio (tienda-audio.js, wood-sfx.js)

### 6.1 Graph
master -> compressor (-16 dB, 3:1, 5 ms, 250 ms) -> out.
- Big reverb: generated noise, 2.6 s (1.8 on low), one-pole darkness .72, predelay 35 ms, envelope (1-t)^2.2 x 2.2, return .55. Small: .6 s, .35, 5 ms, return .35.
- Three channel gates. **A slider value v is heard as v²**; change over .08-.15 s.
- Store bus level .85 + .15·(1 - zoom), smoothed .4 s.
- Far bus (distant things): low-pass 1900 Hz, dry .22, big reverb .9.
- Pieces bus: dry 1, small reverb .22, big reverb .1.
- **Ceiling speakers**: high-pass 210 (Q .8) -> low-pass 4300 (Q .6) -> peak +4 dB at 1400 (Q .9) -> tanh(1.4x) -> volume **.24** (user cut it 50%, then 40%, then 20%) -> dry .8, plus delays 13 / 27 / 41 ms at .26 / .20 / .14 panned -.5 / +.5 / -.5, plus big reverb .7.
- Tape wow on all music: .55 Hz ± 5 cents and 5.8 Hz ± 1.2 cents.

### 6.2 Entry
Hum, air and (separately) music each swell from 0 over **5 s** on an exponential curve: (e^(3u)-1)/(e³-1), 24 linear steps. User: "the sound starts low, then suddenly jumps up ... should come in a more graduated way".

### 6.3 Ambience (constant)
- Fluorescent hum: sines 120, 240, 360, 480 Hz at .0055, .0032, .0016, .0008, amplitude wobble .13 Hz ± .18; ballast buzz: saw 120 through band-pass 2600 Q 2.5 at .0007 (jitters to .0067 while the tube flickers, with a 5200 Hz tick).
- Air: brown noise low-pass 320 at .05 + white band-pass 1300 Q .5 at .0045.
- When the position gets tense the hum rises to 1 + .8·tension over about 2 s. Subtle, good.

### 6.4 Far-off events
First after 12-22 s, then every 24-62 s; only while the page is visible and unmuted.

| Share | Event | Recipe |
|---|---|---|
| 26% | cart | 3-6 s swell to .5; noise band-pass 2600 gated by an 8-12 Hz square + brown rumble below 220 |
| 20% | register | 5-8 key ticks (square 900-1200 Hz, .16-.34 s apart), bell 2630 Hz, drawer noise below 900 |
| 18% | footsteps | 4-9 noise taps at 1800 Hz, .52-.64 s apart, swelling and fading |
| 6% | desk phone | 2-4 rings, 1040+1320 Hz triangles gated at 20 Hz, 2 s on, 4 s off |
| 7% | PA | chime G 783.99, E-flat 622.25 at +.62 s; from +1.8 s, 3-5 s of a voice you cannot understand: saw at 118-138 Hz through 3 moving formants in .11-.24 s syllables; overall .8 |
| 10% | door | brown thump below 260 + a latch tick |
| 13% | nothing | (user halved phone and PA; silence took their share) |

Bell = partials 1, 2.76, 5.4 at 1, .4, .18. Tick = square through band-pass 1.5f Q 3, 20-30 ms.

### 6.5 Music
Alternates: reel, 4-7 s gap, a generated arrangement, 3.5-6.5 s gap, next reel.

| Reel (`assets/tienda/`) | Title | opus / mp3 bytes |
|---|---|---|
| muzak-1974 | Muzak, 1974 | 594793 / 769357 |
| reel-2-coupon-gloss-reverie | Coupon Gloss Reverie | 530904 / 736679 |
| reel-3-twilight-at-the-atrium | Twilight at the Atrium | 788807 / 1065511 |
| reel-4-tuesday-morning-at-the-atrium | Tuesday Morning at the Atrium | 653759 / 957684 |
| reel-5-tuesday-night-at-the-emporium | Tuesday Night at the Emporium | 682814 / 962073 |
| reel-6-midday-clearance-sale | Midday Clearance Sale | 726893 / 1072563 |

Tape playback: rate **.94** (slow, flat), wow applied to rate, level .21, low-pass 3100, extra big reverb. First reel fetched 2.5 s after load unless data-saver. Give it 8 s to be ready, else start with an arrangement. At most two decoded at once; a reel stopped by a game ending or by pause resumes from its position. A missing reel is skipped. [OPPORTUNITY] stream with `<audio>` + MediaElementSource: no decoded PCM in memory. Confirm the rights to "Muzak, 1974" before any public release; the repo does not settle this.

**Generated arrangements** (compose at A:101-280): four 38-bar easy-listening tunes in 4/4. Form: intro (last 4 bars of A2) + A + A2 + B + A2 + 2-bar tag. Key each time from tonics [53,58,51,56,48,55,50]; next key index +2-4, tune never repeats immediately. Chords as [semitones above key, type], a bar each; `/` = two in a bar:

| # | Tempo, lead | A | A2 | B | piano comp [beat,len] |
|---|---|---|---|---|---|
| 1 | 96, vibes | 0maj7 9m7 2m7 7dom7 4m7 9dom7 2m7 7dom7 | 0maj7 9m7 2m7 7dom7 5maj7 5m6 2m7/7dom7 0maj6 | 5maj7 5maj7 4m7 9dom7 2m7 2m9 7dom7 7dom9 | [0,1.5] [2.5,1] |
| 2 | 92, flute | 2m7 7dom7 0maj7 0maj9 2m7 7dom7 0maj7 9dom7 | 2m7 7dom7 4m7 9dom7 2m7 7dom7 0maj6 0maj6 | 7m7 0dom7 5maj7 5maj9 5m6 5m6 2m7 7dom7 | [1,1] [2.5,1.5] |
| 3 | 100, vibes | 0maj7 5maj7 0maj7 5maj7 9m7 2dom7 2m7 7dom7 | 0maj7 5maj7 4m7 9m7 2m7 7dom7 0maj9 0maj7 | 9m7 4dom7 9m7 4dom7 5maj7 5m6 2m7 7dom9 | [0,1] [1.5,1] [3,.8] |
| 4 | 88, flute | 0maj6 2m7 4m7 2m7 0maj6 9m7 2m7 7dom7 | 0maj6 2m7 4m7 9dom7 2m7 7dom7 0maj7 0maj6 | 5maj7 7dom7 4m7 9m7 2m7 7dom7 4m7 7dom9 | [.5,1] [2,1] [3.5,.5] |

- Types: maj7 0-4-7-11, m7 0-3-7-10, dom7 0-4-7-10, maj6 0-4-7-9, m6 0-3-7-9, maj9 4-7-11-14, m9 3-7-10-14, dom9 4-10-14-7.
- Melody in two-bar phrases (eighths [start,len]): (0,3)(3,1)(4,2)(6,2)(8,4)(12,4) | (0,2)(2,2)(4,3)(7,1)(8,6)(14,2) | (1,1)(2,2)(4,2)(6,2)(8,3)(11,1)(12,4) | (0,4)(4,2)(6,2)(8,8) | (0,1)(1,1)(2,2)(4,4)(10,2)(12,4); last phrase (0,2)(2,2)(4,4)(8,8). Strong beats take the nearest chord tone to an arching aim, others a scale step; end on root or third; never the same note three times. A and A2 share a seed so the tune returns; B swaps vibes and flute. Range vibes 67-84, flute 69-86.
- Strings hold each chord (closest inversion, 55-74, .62, .9 in B and tag); e-piano comps an octave up; bass root on 1, fifth on 3, 40% chromatic pick-up; brush on 2 and 4, soft kick on 1 and 3, sweeps on the off-beats; no drums in the first two bars or tag.
- Voices: **vibes** partials 1/4/10.1 at 1/.14/.04 x .085, tremolo 5.2 Hz; **flute** triangle + octave .18, vibrato 5 Hz .6%, breath noise, .05; **e-piano** sine FM 1:1, index 1.3f to .1f in .3 s, .022; **strings** 3 saws (-6, 0, +7 cents) low-pass 1700, attack .45 s, release 1.1 s, .0085; **bass** triangle + sine, low-pass 900 to 380, .09; **brush** noise 4200 Hz .03; **sweep** 6500 Hz .008; **kick** 95 to 52 Hz, .09.
- [OPPORTUNITY] render these offline to a few short opus files; it avoids hundreds of live oscillators.

Now-playing strip shows title, position and length (at .94 speed), pause/resume "right where it is" (.12 s out, .4 s in); an arrangement is titled "The store's own arrangement (vibes)". Pause persists across games.
Loudness targets from notes: tape -25 dB, arrangements -24.7 dB, ambience -39.5 dB.

End of a game: music fades over at least 1.5 s leaving hum and air; 7-10 s later a PA announcement (4.5 s). Undo or a new game brings the music back.
Tour hush: music off, store sounds at most .09, for this visit only, sliders untouched.

### 6.6 Game sounds (wood) [ESSENTIAL]
`hit(size, level, bright, board)`: base 1650/√size·bright; modes x1, 1.58, 2.43, 3.6 at 1, .55, .3, .15, decays 50, 35, 22, 15 ms x (.8 + .15·size), ±1.5% detune; click of noise above 2500 at .6·level, 12 ms; folding board: 230/√(.6·size+.4) to 150 Hz, .9·level·board, 130 ms; table thud 90 to 55 Hz, .7·level·board·min(1.6, size/2), 160 ms.

| Event | Recipe |
|---|---|
| select / deselect | size .8 level .07 bright 1.15 board .2 / size .9 level .06 board .5 |
| blocked | two dull hits 110 ms apart (1.6, .06, .7, .6) (1.8, .05, .65, .6) |
| roll start | noise band-pass 900/√cubes Q 1.1, peak .012 + .003·cubes at 40% |
| slide | noise band-pass 620/√cubes Q .8, low-pass 1800, .01 + .002·cubes, held 25-70%. **No knock**: the Cabeza always, and any slid block (user: "should not have a tap or falling tone, as they are only slid") |
| landing | size = contactSquares x cbrt(cubes); level .09 + .03·log2(cubes): pitch follows the face it lands on |
| crush | size 4 level .2 board 1.4, then 4 small bounces at .09, .20, .28, .34 s |
| win | vibes 72 76 79 83 86, .16 s apart, bell 1046.5 at 1.2 s |
| begin | two latches (.08, .07, .14 s apart), then a board hit at .32 s |
| dock, menu, rules | paper rustles .14-.32 s (noise with random 12-42 ms crinkles) at .028-.06 |
| pencil mark | .09 s rustle, 2400 |
| order filled | whoosh 500 to 2400 Hz landing at .21 s with a dull stamp, 3 keys, bell 2630 at +.68, drawer at +.76 |

[NARRATIVE - drop] `playPage` (clerk's louder PA). [BAGGAGE - drop] a dozen empty Futuris methods.

## 7. UI skin and Tienda's own screens

### 7.1 Chassis panels (T:326-573) [VISUAL]

| Surface | Look |
|---|---|
| Dock panel, cards, tour card | #ECE1C6 + paper texture, radius 3, border 1px rgba(46,33,24,.55), inset 4px paper + 1px rule, shadow 0 10px 26px rgba(20,12,6,.45). No blur |
| Primary button | #A8321F, text #F6EEDA, border 2px #2E2118, hard shadow 3px 3px 0 #2E2118, Franklin 800, .14em, radius 2 |
| Other buttons | radius 2, .08em, press moves down 1px (not with reduced motion) |
| Dock caption | Courier Prime 13px |
| Title | #EFE5CC plate, 1px border, second rule at 5px, Bodoni 700 .05em, scale .56 |
| Move log | register tape: min(360px, 92vw), #F4F0E4, all Courier, heading .2em over a dashed rule, zigzag torn foot (14x10 px teeth) |
| Win card | printed sign, 12px #A33F33 band on top |
| Points | tally tag #ECE1C6, padding 5px 11px; on phones extra bottom padding calc(.8lh + 6px) for the "(light)" hint (user: text fell outside); sized in `lh` so it survives large-text settings |
| Corner controls | 30px scraps of card rgba(236,225,198,.9); room button opacity .22, .8 on hover or focus, .16 when already in that view |
| Tour | red #B0382A head band 800 12px .18em; labels 800 12.5px |

All fixed controls respect safe-area insets.

### 7.2 Rules = a 1975 newspaper circular (T) [VISUAL]
User: "printed on a newspaper advertisement flyer from that era. Creases, micro tears".
- Newsprint #E2D8BD with a 320px fibre tile (soft clouds, grain, fibres, dark shives). Torn-edge clip path: seed 1975, points every 2%, 10% chance of a 2-4 px flake, tears (position %, depth px, lean) top 21/4, 50/6; right 33.33/4, 66.67/12; bottom 50/8, 83/5; left 66.67/9; bottom-right corner chipped 7x6 px. Static polygon, precompute.
- Masthead: red band "IN-STORE DEMONSTRATION • HOW TO PLAY • NO CHARGE" (under 480px "HOW TO PLAY • NO CHARGE") dissolving into halftone dots 1.3, .9, .5 px at 4px pitch; title 900 clamp(30px,8vw,42px) with a 1.3px/1px off-register red shadow; tagline "The Game of Unparalleled Intention"; Oxford rule 3px + 1px. Tabs 800 11px .1em, red underline.
- Two creases at 1/3 (valley) and 2/3 (ridge), stains and show-through **scroll with the text**; only the middle fold and browned edges stay fixed (user: creases had stayed while text slid).
- Show-through, mirrored, .05 ink, blur .8px: "SALE / $2.97 / Men's Knit / Shirts / SAVE 30% / Prices good / thru Sat."
- [PERF COST] many stacked gradients + local attachment + blur + clip-path on a scroller. Bake the paper to one image.

### 7.3 The box lid (O:1348-1387)
Shown once per visit before the first game, over a rgba(26,18,11,.62) layer.
- Brown #3B2618 board, max 900px, two columns (photo left; stacked when aspect ≤ 5/6 or width ≤ 620px), inner gold hairline 7px in. Photo `box-art.jpg` (63429 B) in a 3px #D3A13B frame.
- Copy: "For 2 players · Ages 10 to adult"; "EL / CABEZA"; "A Game of Unparalleled Intention"; "Complete with folding hardwood board and ten hand-finished playing pieces. Move a piece, or two. Roll the blocks. Bring your head home."; buttons **"Open the box"**, **"Custom rules"**; "No. 4417 · Made in Argentina · © 1975"; sticker "$7.97" turned 3°.
- Opening: 820 ms (60 with reduced motion): lid moves up 18vh, rotateX 38°, scale 1.04, transform .85s cubic-bezier(.55,0,.3,1), fades .6s after .25s; layer clears. Paper sound; then store sound starts. This is the audio-unlock gesture.
- [NARRATIVE - drop] the "locked lid" that swallowed all other input, "See the pieces" stand-in, resets.
- [OPPORTUNITY] a real 3D lid lifting off the box on the table.

### 7.4 "Try it!" flyer (O:106-359)
Tapping the tent card opens a period circular; its "Let's play!" leads to the setup menu with the begin button lit. Keep as an optional delight; [NARRATIVE/annoyance] drop the forced holds:
- Old rules: for the first **5000 ms** every tap only shakes it (.42 s, ±1.6°); after that "Let's play! ›" appears, circled in red pen, and **only that** dismisses it; taps elsewhere or beside it shake it; Enter, Space, Escape work after the hold. User wanted exactly this in the story ("Ignore taps for the first five seconds"). In a no-story build a 5 s lock is a trap: suggest the circle at once and Escape or outside tap to close; owner to confirm.
- Sheet: min(92vw,400px), turned -1.2°, scaled to fit height, drops in .45 s cubic-bezier(.2,1.4,.4,1), a glint sweeps 1.1 s. `flyer-paper.webp` (10958 B) multiplied, `flyer-ink.webp` (10616 B) screened at .7, fold at 47%, finely serrated top and bottom (2.9 px pitch, 1.15 deep). Photo `flyer-photo.jpg` (177995 B), aspect 1.3. User's paper brief: what "glossy flyer advertisements for during that era would have looked like".
- Copy, in order: "Big Glutts" / "Your savings headquarters"; sticker "3 Days Only! / Thurs., Fri., Sat. / Dec. 11, 12, 13"; band "Toys & Games"; "A. NEW! El Cabeza game set. The Game of Unparalleled Intention. Hardwood board and ten pieces, walnut and ash. For 2 players, ages 10 to adult."; "A demonstration set is free to play in our Games & Hobby Dept., Aisle 9."; "Sale 7 97 / Our Reg. 9.97"; "Prices good thru Sat., Dec. 13, 1975. Quantities limited. Limit rights reserved. No sales to dealers."; "Our advertised merchandise policy: we mean to have every advertised item on our shelves. If one sells out, ask for a Rain Check and buy it at the sale price when it arrives."; "Charge it! Big Glutts Charge • BankAmericorp$ • Disaster Charge"; "Let's play! ›".
- Red pen circle, never the same twice: anticlockwise from about one o'clock, 1.12-1.45 turns, 14-19 px out at the sides, 9-12.5 above and below, wobble, tilt ±.07 rad; stroke #C8281E 2-2.7 px; drawn in .75-1.05 s, held 1.4-2.1 s, faded .38 s, redrawn after .58 s until pressed; one still circle with reduced motion.

### 7.5 The catalog order form = Custom rules (O:1743-2221, OR) [ESSENTIAL]
A mail-order page: #EBDDBC aged paper (yellowed edges, foxing, tide lines, gutter shadow), black #33251B section bars with worn ink, blue pen marks #1F3A6B, red second colour #A33F33. max 760px wide, 100dvh - 24px tall, body scrolls, foot fixed. Controls ≥ 44px. Escape or backdrop = Cancel, unless a sub-window is open.

Header: "Games & Hobby Dept. · Fall & Winter Catalog 1975", "ORDER FORM", "Please print. Mark boxes with an X.", stamp "Store use only" (hidden ≤ 560px).

Order of the form:
1. **All rules** checkbox: "Mark this box for every rule in section 2; clear it for none." When all are on and no pivoting piece is ordered, adds "Cantilever pivot needs a Codo, Hombro, Cruce, Bota, Rayo, Zeta, Zurdo or Diestro: order one in section 1."
2. **1 · Pieces** "quantity for each side — the other side gets the same". One row per piece: photo button (3-D viewer), catalog no., name + note, price, stepper. Then "Pieces per side" total, big-army note over the threshold, fit warning, and:
   - "Shuffled start": "The pieces set out in a random order."
   - "Anywhere in your half": "Each side's pieces start at random anywhere in its own half, up to the middle line, not only in its two home rows."
   - "Place pieces manually": "Place your pieces yourself before the game; the other side mirrors yours." When on: "Pieces in" [Back 3 rows | My half].
3. **2 · Rules** "check each one you want": every law, name + note + "How it works ›" (opens that law's rules card over the form). Sub-settings appear under a law when it is on: Shoving (its two segmented settings and a plain-words summary), Cantilever pivot (board edge, 3 choices). Dependency warnings under the law, with a large pointing hand; tapping the pivot warning flashes the pieces that satisfy it. **The new "Cabeza moves diagonally between pieces that meet at a corner" toggle belongs here**, with its own "How it works" card; the form is data-driven, so it must come from the shared law list.
4. **3 · Board** "any width and length; each side starts in its two home rows" (or "...starts anywhere in its half"): scale diagram (shaded home rows, X and ringed holes), Width "squares across a home row (6–20)", Length "squares from your home row to the far one (6–20)", quick squares 8, 10, 12, 16, 20; "Missing squares": "Pairs of squares cut clean out of the board; nothing can stand on them or pass over them." with Pairs stepper, Where, Select; Singularities with Sets 1 | 2, explanation, "Exit from any other singularity" (2 sets only), Where, Select. "none yet" / "row 3, col 4 (random)".
5. **4 · Who's playing**: "Opponent — a friend at the table, or the store's demonstrator"; "Human" or "The demonstrator plays {side}"; "How well it plays" Easy | Medium | Hard on one line; locked while the computer is thinking.
6. **5 · Carbon copies** "keep this order to use again (this browser only; not the opponent)": save under a name (≤ 40 characters, same name replaces), pink slips #F4D7DC, "No. n", Use, Throw away (then confirm Throw away / Keep). Stored in localStorage `el-cabeza:tienda-orders`; rules only. [OPPORTUNITY] merge with the other worlds' presets into one store, import this key once.

Foot: summary "{n} pieces a side · {n} rules · {board} board · {n} cut pairs · 2 sets of singularities"; "No charge — in-store demonstration" (or red "Won't fit this board — see Pieces ›"); **Cancel**, **Standard** (five pieces, 10x10, no laws), **Place order & play**.

Placing: the stamp "ORDER FILLED / Games & Hobby · Dept. 49" slams down (.22 s from 1.7x, -9°) on its own slip of paper so it reads over dark areas (user), register sound, form leaves at 2.6 s (.5 s), game starts at **3.2 s** (1.4 with reduced motion). User asked for the longer hold. [OPPORTUNITY] let a tap skip it.

**Fit failure**: the button turns grey but still answers: a pop-up opens (and also the moment a change breaks the fit), with "Make it {n} wide", start-anywhere-in-half, place-in-my-half, take some out. Inline red box: "These pieces won't fit in two home rows {cols} squares wide. They need a board at least {need} wide." User: a lit button did nothing when tapped.

Catalog entries (O:1746-1766; numbers and prices are flavour):

| Piece | No. | Price | Note |
|---|---|---|---|
| Cabeza | 49 T 4401 | 45¢ | The head. Steps any way; bring it home to win. |
| Turrito | 4402 | 25¢ | One cube. |
| Flaco | 4403 | 30¢ | Two cubes, end to end. |
| Chato | 4404 | 40¢ | Four cubes, flat. |
| Opa | 4405 | 65¢ | Eight cubes. Heavy. |
| 1×3 Block | 4410 | 35¢ | Three cubes in a row. |
| 2×3 Block | 4411 | 75¢ | Six cubes, a slab. |
| Codo | 4406 | 35¢ | Three cubes in an L. Its overhang can shelter a Cabeza. |
| Arco Chico | 4407 | 55¢ | An arch, 3 wide and 2 tall. A Cabeza in its opening is sheltered. |
| Arco Alto | 4412 | 75¢ | A tall arch, 3 wide and 3 tall. (same shelter line) |
| Arco Ancho | 4413 | 65¢ | A wide arch, 4 wide and 2 tall. (same) |
| Rayo | 4408 | 45¢ | Four cubes, an S. |
| Zeta | 4409 | 55¢ | Five cubes, a Z. |
| Hombro | 4414 | 45¢ | Four cubes: an L with one standing on its corner. |
| Cruce | 4415 | 45¢ | Four cubes, a T. |
| Bota | 4416 | 45¢ | Four cubes, an L. |
| Zurdo | 4417 | 45¢ | Four cubes twisting left. Its twin is the Diestro. |
| Diestro | 4418 | 45¢ | Four cubes twisting right. Its twin is the Zurdo. |

[BUG, tiny] "49 T 4417" (Zurdo) reuses the boxed game's "No. 4417".

Phone: ≤ 560px hides number and price columns; form checkbox X is an SVG, 22px, stroke 2.6 (user: typed X's sat off-centre).

Square picker (OR): the board drawn from the **dark** side; tapping a square marks it and its 180° partner; Random / Cancel / Done; Done fills unplaced pairs randomly; hand-marked vs rolled (dashed) marks; two hole sets have red and blue pencil tabs; forbidden squares hatched. Cell = max(14, floor(min(min(vw-64,560)/cols, max(160,.52·vh)/rows))). Titles "Mark the squares to cut out" / "Place the singularities". Notes: "That square is cut out.", "That square is a singularity.", "All {n} pairs are marked. Unmark one, or order more pairs."
[BUG] It always labels the near edge "Your side · Walnut" though the default human is Ash. Orient and label by who the human is.
[NARRATIVE - drop] `classic` form (locked extras), guided order, "Order it at Big Glutts ›", the wait-for-a-change nudge, special-orders note, PieceCatalog as a stand-in, purchase offers.

### 7.6 Piece viewer (SH) [ESSENTIAL delight]
- Photos on the form: walnut pieces, 176px, FOV 26, azimuth .62, elevation .46, all framed to the Opa's radius so sizes compare truly (user).
- Tap: the piece lifts off the page (its spot becomes a dashed outline), 440 ms cubic-bezier(.2,.8,.2,1), to min(84vw, 54vh, 480px) centred at .42 vh. Spins .32 rad/s; drag .012 rad/px, pitch ±1.2, inertia decay 2.2, settle .8. Buttons "Walnut" / "Olive ash"; caption "DRAG TO TURN · TAP OUTSIDE TO PUT IT BACK"; Escape closes; it flies back to its row's current position. Always opens in walnut.
- [PERF COST] own WebGL context. Render through the main renderer (scissor or render target). Bake the 18 photos.

## 8. Story leftovers and what to salvage

| Old | Verdict |
|---|---|
| Clerk/manager comic scene, "Go home, confused.", special order taken to the store, purchases, cart, countdown, closing notice (O:1494-1741, SP) | [NARRATIVE - drop], with `clerk/` (15 jpgs) and `storyboard/` |
| Idle nudge: after 30 s the dock piece, then the begin button, glow blue and grow over 90 s (O:85-95, 360-383) | [OPPORTUNITY] a mild, dismissible hint for any world; not needed to play |
| PA captions (yellow #F3D85A box, comic lettering) | [OPPORTUNITY] captions for ambience as an accessibility option |
| Closing-time dim (.34-.5 multiply with fluorescent flicker at 0, 90, 260, 330, 520, 620 ms) | [OPPORTUNITY] optional mood after long idle; never gates anything |
| Swipe-to-dismiss notices: 28% of width or 28 px up or .45 px/ms flick; else rubber band 15%; a drag never counts as a tap | reuse for all toasts |
| Four-stripe corner motif round captions | reuse as Tienda's frame ornament |

## 9. Performance

Tiers (Q): 

| | low | mid | high |
|---|---|---|---|
| pixel ratio cap | 1.25 (floor .85) | 1.75 (1) | 2 (1) |
| shadow map | 1024 | 2048 | 4096 |
| board texture | 1024 | 2048 | 2048 |
| texture scale | .5 | .75 | 1 |
| Physical materials | no | yes | yes |
| shelving runs / near goods | 4 / 170 u | 7 / 260 | 7 / 340 |
| TV | 192x144 at 4.5 Hz | 320x240 at 14 Hz | same |

Pick: `?quality=`; low if max texture < 4096, memory ≤ 2 GB, weak or software GPU, or touch with ≤ 4 cores or ≤ 3 GB; mid if touch or short side < 700; else high. A governor then lowers pixel ratio on slow frames.

Cost list, largest first:
1. **Fill rate**: full-screen textured room at up to 2x, plus 322 blended sheen quads. Early depth for the room, lightmapped floor.
2. **Load-time canvas painting**: four 4096-wide walls, 2048 sign atlas, 1024 box atlas, four 1024x512 shelf faces, two 1024 floors, board 2048 + roughness, env map; then **repainted when fonts land**. All main thread. Bake to KTX2/WebP (signs per language at run time only if translated).
3. **Table shadow ray sampling** on the CPU at load and on each board resize.
4. **TV canvas** repaint + upload up to 14 times a second.
5. Physical clearcoat + procedural noise (5 value-noise taps) per piece pixel; shell doubles piece draws.
6. Shadow pass at up to 4096² every frame although nothing moves: render only when a piece moves.
7. Troffer and sheen **instance colours re-uploaded every frame**, even with no flicker (S:776-781). [BUG, perf] Only during a flicker.
8. About 45-55 draw calls (estimate) for store and table; fine, could be under 15.
9. Several throwaway WebGL contexts (swatches, photos, viewer) risk context loss on phones.
10. Up to two decoded reels of PCM in memory; live-synthesised music.

Suggested target: one baked room mesh + atlas + lightmap (1-3 calls), instanced goods, one shader for troffer flicker, static shadow map refreshed on moves; render on demand when nothing on screen animates.

## 10. Assets to reuse (`/home/user/el-cabeza-project/assets/tienda/`)

| File | Bytes | Use |
|---|---|---|
| ad-couple.jpg | 78385 | standee |
| box-art.jpg | 63429 | box lid (2D and 3D) |
| flyer-photo.jpg, flyer-paper.webp, flyer-ink.webp | 177995, 10958, 10616 | flyer |
| fonts/*.woff2 | 20888, 29292 | logo, signs (keep the OFL texts) |
| 6 reels, opus + mp3 | section 6.5 | music |
| ad-housewares.jpg (169522), clerk/, storyboard/, src/ | | narrative or source only; do not ship |

Everything else is procedural.

## 11. Bugs and traps

1. [BUG] Picker's "Your side · Walnut" is wrong for the default Ash player (7.5).
2. [BUG] Aisle 9 mismatch (3.3). [BUG] duplicate No. 4417.
3. [BUG candidate] The "seamless" paper tiles call the random generator inside the nine wrap copies (X:848-853 tide lines, 892-898 newsprint clouds), so those marks differ across edges and a faint seam is possible.
4. [BUG, perf] per-frame instance-colour uploads (section 9).
5. [TRAP] Never lay coplanar decals over the floor or board; share corners; step stacked faces. Nearly every visual bug the user reported here was z-fighting or cracks.
6. [TRAP] Fixed-size boxes round text broke at Android large-text settings; size in `lh`/`em` and let it wrap.
7. [TRAP] A disabled-looking button must say why when tapped.
8. [TRAP] Attract pan, glow and flyer were wired to the story store only; the standalone world never had them. In the rebuild they belong to the world.
9. [TRAP] Anything on the table must stay at its X ends, or it hides squares for one player.
