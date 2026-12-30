# Performance

**No figure here is a frame rate anyone will see.** The machine has no graphics card: Chromium draws in software (SwiftShader) on four cores of an Intel Xeon at 2.1 GHz, 1280 x 800, one pixel per CSS pixel. The aims are 60 frames a second at least and 120 to 240 where the screen allows. Whether they are met on a real phone or computer **has not been measured**. Add `?fps` to the address to see the rate on yours.

## Old and new, the board being turned

`node scripts/bench.mjs --old=../dist --new=http://localhost:5299 --worlds=...`, one run each, nothing else running. Milliseconds are medians.

| World | Old, ms a frame | New, ms a frame | Old script ms | New script ms | Old calls | New calls | Old triangles | New triangles | Old fps at rest | New fps at rest |
|---|--:|--:|--:|--:|--:|--:|--:|--:|--:|--:|
| futuris | 50 | 100 | 1 | 1 | 76 | 57 | 27k | 31k | 26.7 | 0 |
| cromo | 100 | 133 | 1.2 | 1 | 54 | 49 | 24k | 67k | 9.7 | 3 |
| luna | 500 | 617 | 6.5 | 1.7 | 657 | 36 | 635k | 248k | 2 | 1.7 |
| noir | 267 | 483 | 4 | 1.2 | 420 | 37 | 142k | 229k | 3.7 | 2.3 |
| ciudad | 300 | 600 | 3.6 | 2.1 | 358 | 58 | 401k | 247k | 2.7 | 1.7 |
| den | 150 | 450 | 2.5 | 2.1 | 131 | 39 | 71k | 164k | 5 | 0.3 |
| swiss | 83 | 83 | 1.2 | 1.1 | 54 | 43 | 25k | 16k | 8.7 | 0 |
| tienda | 150 | 316 | 2.4 | 1.3 | 127 | 32 | 34k | 93k | 5 | 3.3 |
| orinoco | 350 | 183 | 4.1 | 2 | 72 | 25 | 171k | 80k | 2 | 8.3 |
| lluvia | 533 | 200 | 21.1 | 1 | 757 | 44 | 141k | 77k | 1.7 | 4 |
| plano | 133 | 83 | 3.4 | 0.8 | 292 | 48 | 178k | 124k | 7 | 8.7 |

What this says:

- **Work for the main thread is less** in most worlds: far fewer draw calls (Lluvia 757 to 44, Luna 657 to 36), and script time lower or level. That part carries over to real devices.
- **Painting a frame in software costs more** in Futuris, Cromo, Luna, Noir, Ciudad, the den and the store, up to three times in the den, and less in Lluvia, Plano and Orinoco. The new worlds use costlier materials: reflections of their surroundings, softer shadows, sharper textures at a slant. The old game also drops to 72% of the pixels sooner, which flatters its figures. A graphics card does this work in parallel and software does not, so the gap may be small there, or matter on a weak phone. **This is the first thing to measure on real hardware**, with Ciudad, Luna and the den.
- **At rest** the still worlds draw nothing. The old game went on drawing in every world.

Script time leaves out what the graphics driver does. Loading times in the script's output are not comparable between the two and are not quoted.

## What keeps it smooth

- A frame is drawn only when something asks for one; shadows only when something that casts one moved.
- When frames come late the resolution drops, to 60% at worst on very slow machines, and one full-resolution frame is drawn as soon as things are still.
- Solid things are drawn from small to wide, so the floor under a table is not painted (den 540 to 420 ms a frame, Ciudad 690 to 590, both in software).
- Worlds are built in steps of about 12 ms, and the old world is drawn less often meanwhile on a slow machine. Entering the den from Luna went from 21 s to 2.3 s in software, Fusion from 5.5 s to 0.9 s.
- Shaders are compiled before a world is shown. The first frame still took about 3 s in the den and Ciudad in software, spent in the driver.
- The computer player thinks in a worker.

## Memory

- Three rounds of all twenty worlds: geometries and textures the same in the second and third round, everywhere.
- 60 moves in the den and 100 in Futuris on this version: geometries, textures and programs constant, heap level at 87 and 16 MB. 200 moves in Futuris, Cromo and Swiss on an earlier one: the same.
