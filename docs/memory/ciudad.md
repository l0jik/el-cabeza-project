# Ciudad: the City round the board

The board is a block in the middle of a city of the 1960s and 70s: the
pieces are buildings (ciudad-models.js), the Cabeza a domed hall
(ciudad-rotundas.js, or one of ciudad-cabezas.js with ?cabeza=), the
blocks round it parks, plazas and lots with cranes (ciudad-lots.js), the
city out to the horizon one backdrop (ciudad-city.js), traffic and people
(ciudad-life.js), at the hour picked on the clock sign (ciudad-time.js,
kept in localStorage `elcabeza.ciudad.time`). tests/e2e-ciudad.mjs,
e2e-ciudad-sound.mjs, e2e-ciudad-cabezas.mjs, e2e-nova-city.mjs.

## The windows by night (ciudad-models.js PLAN_GLSL)

Lit by plan in the facade shader (planMaterial, every building, the
pieces' and the backdrop's): offices by the floor (a whole floor or a run
at one end, a desk or two on a dark one), homes by the flat (two or three
windows, a room or two lit, now and then a television's blue), a stair up
one side, one building in eight dark, a few floors and flats switching
now and then (user, earlier: "too random ... like black and white Rubik's
cubes"; "cut the total lights on in the buildings by 20%, and occasionally
change which lights are on"). The facades' textures carry the day; a
second canvas, the windows' shapes in white, is the emissive map the plan
multiplies. The lights fade with distance (farDim, "dimmer the farther
from the user's perspective").

### Steady as the board turns; a quarter fewer lit (2026-11-29)

User, a video of 10 PM turning the board: "when you rotate the board, the
lights in the windows flicker. Need to address that issue. And there's a
little bit too many lights on".

- The flicker: a building's seed (aSeed, 1..997), its face and its count
  of windows are whole numbers, the same at every corner, but reach each
  pixel blended from the corners, 900 as 900.0001 or 899.9999 by where the
  pixel is and how the view stands. The plan's hash magnifies that, so
  windows near their lit share's line came out lit at one pixel and dark
  at the next, a different set each frame as the view turned (a third of
  a pixel's turn: 1.4% of the picture blinking, a jump one way then
  straight back). cityPlan now rounds them back (floor(x + 0.5)). After:
  0.06%, the same as a still board's own life (cars, cranes, the odd
  switching flat).
- And where a pixel spans a window or more (fwidth of vWin: windows across
  and floors up per pixel), lit or dark read at the pixel's middle changed
  with the view too: cityPlanSteady blends to the building's whole
  (cityPlanMean: the share the plan lights, at its usual strength and
  colour) from a third of a window a pixel to fully at four fifths.
  planMaterial asks for derivatives (WebGL 1).
- Fewer lit: cityOcc, the share of offices or flats lit, a quarter down:
  offices 0.30 to 0.22 on average, homes 0.87 to 0.65 (0.5 to 0.8).
- tests/e2e-ciudad.mjs "The windows steady as the board turns, at 10 PM":
  the board turned 0.0003 a frame, blinking under 0.4% of the picture (the
  old shader: 0.68% there; the fix: about 0.07%).
