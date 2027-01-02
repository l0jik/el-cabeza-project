# What was checked, and how

Everything ran on Linux in headless Chromium with software drawing, but for the checks on GitHub's Androids and Macs.

| Check | Command | Covers |
|---|---|---|
| Unit tests | `npm test` | 234 tests, about two minutes. Rules move for move against the old engine (1,289,210 moves in 400 games), scores and turns of the computer player against the old one, corners, replay codes, saves, options, sound, translations, one-tap walks, the diagrams' movements, views that fill a screen and lose nothing |
| Types | `npm run typecheck` | |
| Browser play | `npm run dev -- --port 5199`, then `node tests/browser/run.mjs [turns moves walks undo setout rough sheets help swipes alert opening ways back plain woods fits speaker clock light rounding solid planes keyboard crush]` | A real pointer, touch and keyboard. `WORLD=den`, `SIZE=desktop`, `phone`, `small`, `side` or `fold` (a folding phone lying open) |
| Real Android | `node tests/android.mjs` on CI's emulators | The app starts; a name being typed above the on-screen keyboard, in Chrome in a tab and in full screen, and in the app |
| A Mac | `node tests/mac.mjs safari`, `chrome` or `firefox` on CI's two Macs; `webkit` for Safari's engine on Linux, `here` for Chromium | The finished game as somebody has it who was sent the link: from its title to the board, a piece moved, the computer's answer, Ciudad's clock, all twenty worlds, and the same inside another site's page |
| Memory | `node tests/browser/memory.mjs [world] [moves]` | Leaks over a long game |
| Sound in the page | `node scripts/listen.mjs --page` | Levels and order of sounds, not whether they are pleasant |
| Speed | `node scripts/bench.mjs` | See PERFORMANCE.md |
| Strength of the computer player | `scripts/ai-match.ts`, `scripts/ai-bench.ts` | See AI.md |

The tests against the old engine read it from the folder above this one.

The browser play waits by the page's own time, not the wall's (`wait` in `run.mjs`: a frame counts for a tenth of a second at most), and draws the picture at a
third of its size wherever no test reads it: a machine that takes a second to a picture would otherwise be asked before it had got round to anything.

After every push that touches this folder, `.github/workflows/new-version.yml` runs the unit tests, the browser play in nine parts, builds the app from
source, does the Android check on two Androids, and goes through the finished game in Safari, Chrome and Firefox on two Macs. A commit with `[mac look]` in its message has the
Macs alone at work, and first shows what the browser there can paint and put on the screen at all.

## Seen working

- Browser play, all parts: Swiss on desktop and phone. Moves and setting out by hand: the den on desktop; setting out in Futuris on both, moves there on phone.
- All twenty worlds and the plain game's table: what a crushed Cabeza sets off (`crush`): the picture with it and without it, the count of shaders before and during, taking it back, its end. `WORLDS=cromo,luna` for some.
- All twenty worlds: a hand-made position on a 9 x 13 board with two pairs of singularities and missing squares; a piece sent through, undo, crush, undo of the win. All photographed at desktop and phone size.
- Two fingers up and down on six screens (`swipes`), an open fold among them: the board from edge to edge, no piece out of sight, with the controls and without them. All twenty worlds photographed that way on the open fold.
- All twenty worlds as a phone's graphics chip draws them (`rounding`): every value blended across a triangle shaken in its last digits, another way at each pixel, and the picture stays the same. Noir, Lluvia, Luna and Ciudad each time, `WORLDS=` for others.
- All twenty worlds for hollow places and for two surfaces in one (`solid`): every scene with its insides drawn too, and with the depth of every pixel shaken by a few of its smallest steps, on a board of 10 x 10 and one of 18 x 18; then every piece alone in all 82 ways it can stand. Where that shows no more than single dots, the place is drawn again twenty times as large, and may not grow into a patch there. Ciudad, Noir, Luna, Lluvia, Monolith, Plano, the Den, Big Glutts and De Stijl each time, `WORLDS=` for others; `SHOTS=dir` keeps the pictures with what was found marked in them.
- The same without a picture (`planes`): every triangle of each world, and of every piece in every way it can stand, held against the others of its plane. Where two overlap, face the same way, look different and can be seen from somewhere, it fails. All twenty worlds on two boards, and the plain game's table, in some minutes; `SIZES=8,13,19x12` for other boards. It proves itself in every world on two sheets put in one plane. What a shader puts in its place itself isn't in it, and `solid` sees that.
- Ciudad's clock among the buttons (`clock`): every hour picked and kept, the hands forwards, on a phone upright and on its side, a small one, an open fold and a desk.
- Closed corners, on and off: tapped, refused with a reason, shown in the rules, obeyed by the computer player, kept in replays and saves.
- Offline after one visit, in a production build.

## Not checked

- Any real phone, tablet, Mac or graphics card: the Androids (14 and 16) and the Macs on CI are virtual. In Safari those can't paint on a canvas at all, whoever's it is (`tests/mac.mjs safari look` shows it with a plain
  square), so how the boards look there was seen in Safari's engine on Linux.
- iPhones and iPads; screen readers.
- **Whether the sound is any good.** It has only been measured.
- Large unusual armies against the computer player's old strength.

Row by row: FEATURES.md.
