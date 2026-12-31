## The new version (`singularity/`)

El Cabeza and Cabeza Nova built again from nothing: TypeScript, three.js of
today, Preact, Vite; the same rules, computer player and twenty worlds, no
story. Its own documents are the place to look: singularity/README.md, and
in singularity/docs/ ASSESSMENT.md (what was decided and why), FEATURES.md
(every feature of the old game and how far it's come: 377 rows), WORLDS.md
(how to write a world), TESTING.md, PERFORMANCE.md, AI.md and spec/ (how
the old game behaves). The old game, in the folders above it, is what the
website shows; nothing in either depends on the other but the tests that
compare the two.

### Where it came from, and that it's here now (2026-12-31)

It was begun 2026-12-30 in another of the user's sessions ("Pivot arrows
and movement markers", branch claude/dreamy-darwin-zvtbui), from this
branch's last commit (29076fa), so all that had been asked for here was its
starting point. User, 2026-12-31: "look at all the other code from today.
I'm getting confused here. There's multiple code sessions happening. Look
at all the ones for El Cabeza and make sure that all of the changes that I
accidentally put into other code sessions are all incorporated into the one
we're currently in." That was the only other session with work on the game:
48 commits, all under singularity/, brought in whole (this branch moved
straight on to its last one, 5fe1d70, nothing to resolve). It goes on here.

**It's the game the user plays.** Asked about Futuris's background, I showed
them "today" on the website's version, and they had to say so with a
picture: "The current game that I'm playing does not show them at all."
How to tell the two apart in a picture: the new one has the world's name and
the rules in a line under the title, a loudspeaker, a grid and a menu at the
top right, and at the foot a panel, "Your turn · Choose a piece", with an
End turn button; the old one has the corner badge, the ruleset read-out and
the points' lamps. When they speak of "the game", look here first, and say
which one is meant.

### Working on it

- `cd singularity && npm ci`, `NO_HMR=1 npx vite --port 5199`,
  `npm test` (two minutes), and with the page served
  `node tests/browser/run.mjs [names]`: about twenty minutes in all, in
  three parts side by side (turns moves walks undo setout light; rough
  sheets help alert speaker keyboard; opening ways back plain woods fits).
- CI does all of it after a push that touches the folder
  (.github/workflows/new-version.yml), builds the app from source, and
  drives it and Chrome on two Androids (tests/android.mjs). The older
  game's two workflows leave such a push alone, and one of docs only.
- `?debug` gives the page `window.singularity` { session, stage, settings }.
  `session.configure(options)` deals a moment later, so wait before
  `begin()`; holes may be moved to where the rules allow them, so ask
  `session.match.rules` where they are. `session.failure.value` "fit" is a
  board too full, and then the last deal is played.

### Putting it out

Two things, both by hand, after each change:

- The play page, the user's private page "El Cabeza" on claude.ai (find it
  with the Artifact tool's list; the one with some 196 files under a/).
  `npm run build:link` makes dist-link/: index.html is the page, the rest
  its files, under the same names every time. Building the last commit
  again gives byte for byte what's there, so compare with `diff -rq` and
  send only the files that differ. (A name exported from a shared file,
  scene/kit.ts above all, renames things in two dozen others: what one
  world alone uses stays in its own folder.)
- The Android app, singularity/download/cabeza-singularity.apk ("Cabeza
  Singularity", beside the old game's app). `npm run build:app` needs the
  Android SDK, which this environment's network has no way to; without it
  `python3 singularity/scripts/refill-app.py` puts dist-link/ into the app
  that's there, one version up, signed the same (zipalign and apksigner
  from apt). It refuses if android/ has changed since.

### What was asked for in this session, in the new version

All of it but what FEATURES.md calls partial, missing or dropped: it was
begun from this branch's last commit. Checked one by one 2026-12-31: the
title by the rules (El Cabeza, Cabeza Nova), the Cabeza's corner rule with
its switch, the computer player's levels as last tuned here (Medium's 150 ms
first look and all), presets and a replay to watch. Not there: Parrish's
painted "cabeza nova" (its titles are set in type, WORLD-053), the Lab's
nine read-outs (WORLD-069), playing online, the story. And one that was
missing and wanted, brought over that day:

- **A name being typed clear of the phone's keyboard**
  (singularity/src/ui/keyboard.ts, watchKeyboard, from
  chassis/keyboard-room.js; nova-on-phones.md has how phones behave). The
  same but for two things. A sheet here grows shorter with the page and
  scrolls, so the field is scrolled into the sheet's own view again each
  time it's looked at (bringIn; a hand's own scrolling is told from ours
  by where ours ended). And the app says nothing of its keyboard: in it,
  as in full screen, no word in 700 ms means a guess, and there without
  asking whether a finger is what points: Android 14's emulator (its web
  view 113) wouldn't call it one, and the field stayed covered (CI
  53017198047; Android 16 slid). With Back pressed the sheet waits up there
  till the name's kept or left, since nobody says the keyboard's gone: the
  older app tells its page (MainActivity.java tellKeyboard), and this one
  could, with a build of its shell.

### Futuris's light (2026-12-31)

User, with a picture marked in red and yellow: "I saw these, what looked
like diagonal, like lines running through the grid... Is there a way that
we can dissipate the glow so as to not create that sort of grid effect?"

- The glow was the nearest line's, `max(halos.x, halos.y)`: a crease
  wherever two lines are equally near, which is both diagonals of every
  square. Now every line's light is added up (lattice.ts, `tubes`): that of
  a row of light tubes 0.04 above the glass, which has a closed form, a
  constant over cosh less cos, with no nearest line in it and so no seam
  anywhere; at the line and half a square off it's as bright as before. A
  tube that fails takes its own light out of the sum (`tube`). The squares
  lit round a landing were creased the same way (`plate`).
- Measured across a diagonal: how far the dip has filled a fourth of the way
  out, of what it has all the way out. A smooth dip has filled 1/16
  (0.0625); it was 0.16, it's 0.06 (tests/browser/light.mjs).

And "beams of darkness below the board", as they remembered them:

- The older game draws a black square column under every missing square
  (03d-sphere-menu.md). The new version does too, in worlds with no drawing
  of their own for one; Futuris has one (cuts.ts, `shaft`), and lost it.
  Now `beam`: a volume, the eye's way through it walked in eight steps,
  sharp where it leaves the board, blurred and thin 13 units down. The
  first try, flat black columns as in the older game, stood there like
  table legs, and they'd said "it didn't sit on a pedestal".
- **Under the missing squares only.** I'd put one under every black hole
  as well, for "the black holes or the gaps in the board, or the empty
  spaces"; user, 2026-12-31: "No, on Futurus, there is supposed to be no
  beam going down to the black hole, only the empty square. Black hole is
  just the sphere bending time-space around it on the grid. Nothing
  expands below."
- The pieces' glass isn't to be touched meanwhile (user: "You have kept the
  semi-transparency of the playing pieces in Futurus, right?"): opacity
  0.72 dark, 0.82 light, as the new version has had it.
- The background had gone from #0f151c behind the board to #07080c at the
  foot of the screen, darker below the board than the older game's, and
  black on that isn't seen. haze.ts: a faint light with its middle a third of
  the way up the screen, the top as dark as before, grey on the black and
  white board. In the screen's own space, so it stays put as the board turns.
- What a frame costs, drawn by the processor on a phone-sized page: the
  same on a plain board; a tenth more with six missing squares and four
  black holes seen from low down.
