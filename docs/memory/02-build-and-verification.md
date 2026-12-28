## 2. Build & verification model

- **Testing policy (user, standing): small tweaks skip the full test
  suites** unless the user says otherwise. Colours, sizes, wording, CSS,
  a cushion or a texture: build, look at a screenshot, commit, push. The
  full e2e suites (e2e-tienda ~10-12 min, e2e-den ~8 min on the software
  renderer) are for real behaviour changes, or when asked. Never rebuild
  `dist/` while a test run is using it.
- **Pace (user, standing, 2026-10-08): push first, sweep after.** After
  a round's changes: build, run only the tests directly about the
  change, commit and push (that's the deploy), and report to the user
  then: what was done and is live, and, said plainly, that a wider
  sweep (the other browser tests the change could touch) is starting
  now, roughly how long it will take, and that it may turn up something
  unexpected, which would come as a follow-up fix and push. Then run the
  sweep in the background, one test at a time, and when it ends follow
  up: all passed, or what failed, what was fixed, pushed. (User asked
  "Why is this taking so long?" after a round of 2 h 20 min, most of it
  a 72-minute sweep of 31 browser tests before anything was pushed.
  Single tests here take 1-11 min each on the software renderer.) While
  a sweep is running, a new request's build waits for it or stops it
  (kill by PID): never rebuild `dist/` under it.
- **Commits: the machine's own identity** (Claude <noreply@anthropic.com>,
  SSH-signed by its git config), no `-c user.name/-c user.email`
  overrides. A commit under any other committer email shows on GitHub as
  Unverified, and the stop hook (stop-hook-git-check.sh) flags it while
  it's unpushed (2026-10-21; the session's commits had been made under
  the user's name since 2026-10-15; pushed history left as it is).
- `npm run build` → `build/build.js`: one esbuild pass for every page's
  entry (ES modules, splitting on: each page's own `el-cabeza-<name>-app.js`
  and the chunks the pages share, `el-cabeza-chunk-*.js`, preloaded by
  each page's `<link rel="modulepreload">`; since 2026-10-16, user: "shrink
  the iOS download size") plus one pass for `engine/ai-worker.js`, embedded as
  **inert script text** (`type="application/x-ai-worker"`, not a JS
  mimetype) inside each HTML file and turned into a real `Worker` via a
  Blob URL at runtime. This is deliberate: the worker needs no file of
  its own (nothing for a file:// page to be refused, no second request
  before the computer can think) while still running the AI search off
  the main thread. Don't ship the worker as a separate file. (Until
  2026-10-16 every page but Nova's was one self-contained HTML file; see
  13-hard-invariants.md for why that changed.)
- `define: { "process.env.NODE_ENV": '"production"' }` on every esbuild
  call — **do not remove**. Without it, react/react-dom silently ship
  their development build (real per-render `Object.freeze`, prop-type
  validation, warning machinery), costing ~34-37% extra bundle size and
  real per-render CPU, not just a dev-only warning.
- `npm test` = `npm run test:engine` (Node-only smoke tests, no browser:
  `engine.smoke.mjs`, `theme-{standard,futuris}.smoke.mjs` — import theme
  modules directly, which is why they must stay plain ES modules with no
  JSX syntax) + `npm run test:e2e` (builds fresh, then drives the real
  built HTML in headless Chromium via Playwright: `e2e-smoke`,
  `e2e-gameplay`, `e2e-ambient`, `e2e-singularity`, each ×2 themes where
  applicable). e2e rebuilds from source every run, so it also catches
  build-time regressions. Piped through `tee`, this reports `tee`'s exit
  code, not npm's — use `set -o pipefail` or check `$PIPESTATUS`, a real
  gap that once let a failure read as success.
- **The move hooks read the board at call time** (2026-10-23).
  `__EC_TEST_MOVE__` and `__EC_TEST_SPLIT_TO__` are made in an effect,
  but take the board, the points spent and the selection from
  `testBoardRef`, set beside `beginMoveRef` at every render (ElCabeza3D),
  not from the effect's closure. React can run an effect a frame after it
  draws, so a test that reads the screen (the counter) and moves at once
  could send a piece from where it stood before its last move. Most
  likely why CI shard 3 on 22a65bb dropped e2e-points' roll back after a
  roll (from the old square it runs off the board); not reproduced here
  (Chromium 141 ran the effect before the next task every time, even
  with the CPU slowed 4x; CI runs Chrome for Testing 153). Keep any new
  hook that acts on game state reading it the same way.
- **The store's PA card has 10 s, and a slow machine eats them**
  (2026-11-11). e2e-store-nudge's swipe check waits for the in-stock card
  to be up 3.3 s, then swipes it; CI run 324 (61f4c13, a Why-not change)
  shard 2 read it gone with data-going "true", left by its own timer.
  Reproduced with the CPU slowed 4x and 6x: the checks before the swipe
  took the card to 7.8 to 8.7 s up, and sending the swipe (six touch
  events) 2.2 to 2.4 s more, past its 10 s. That section now holds the
  cards up a minute (`__EC_TEST_PA_UP_MS__`, read where the card's timers
  are set, themes/tienda-shopping.js); nothing there waits for a card to
  leave by itself. Passes at 4x; at 6x here the closing card is then
  slower than the test's 20 s wait, which CI's runner isn't.
- **A move lands when its animation ends, not when it's asked for**
  (2026-11-10). `__EC_TEST_MOVE__` only starts the roll (it returns true
  whenever the piece exists, even if beginMove refuses it); the board,
  the counter and the turn change at the commit, when the roll's
  animation ends, and a move asked for while one is under way is refused
  without a word. On a slow machine that's seconds after the call: CI run
  319 (cd5c10f, a Monolith-only change), shard 4, e2e-points [standard]
  "a roll spends one" read 2 with the Turrito still standing at 1,1 a
  fixed 1.4 s after the call. Reproduced here with the CPU slowed 10x
  (`Emulation.setCPUThrottlingRate` through a CDP session): the same
  reading, then the refund and the turn's end failing after it; at 6x
  the roll landed 2.1 s after the call in Standard (the den's heavy
  frames), 1.3 s in Futuris. e2e-points now waits for the piece to land
  (`move`: its square or footprint changes, then a beat) and polls for
  each state it checks (`until`); it passes at 10x. A test that moves and
  then reads should wait for the landing the same way, never a fixed
  sleep.
- Playwright launches via a pinned local Chromium path
  (`/opt/pw-browsers/chromium-1194/chrome-linux/chrome` as of this
  session) — don't `playwright install`.
- **The two test browsers differ on codecs** (2026-10-25). The local one
  (Chromium 141, an open-source build) has no AAC or H.264: an .m4a fails
  both `decodeAudioData` (EncodingError) and an `<audio>` (error 4,
  DEMUXER_ERROR_NO_SUPPORTED_STREAMS). CI's (`npx playwright install
  chromium` with Playwright 1.63: Google Chrome for Testing
  153.0.8010.12, symlinked to the same path by e2e.yml) plays MP3, AAC,
  Opus and H.264. To run CI's exact browser here, take its version from
  `node_modules/playwright-core/browsers.json` and fetch
  `https://storage.googleapis.com/chrome-for-testing-public/<version>/linux64/chrome-linux64.zip`
  into the scratchpad (cdn.playwright.dev, Playwright's own mirror, is
  refused by the proxy); unzip it (chmod +x chrome, chrome_crashpad_handler)
  and pass it as `executablePath`. That leaves the pinned browser alone.
- **CI's browser tests in ten even parts** (2026-11-21). e2e.yml runs
  `run-e2e.mjs --shard i/10`, each part on its own machine, 60 minutes
  at most. The parts are made even by each test's time on GitHub's
  machines (run-e2e.mjs SECS, from the parts' logs: "e2e-lab … pass
  (419 s)"; a test not there counts as 90 s): the longest first, each to
  the part with least so far. About 25 minutes each. (By turns, every
  8th, one part held the store, the setup by hand, the tooltips, the Lab
  and the replays, 48 minutes of them: it reached 53.7 minutes on
  e1e3bb4 and was stopped at 60 on b522f06, all its tests passing, while
  another took 18.) `node tests/run-e2e.mjs --shard 1/10 --plan` prints
  the parts and their times; when a part runs long, bring SECS up to date
  from its log.

- **The Android app** (2026-11-19): `node tools/app_www.mjs` (after the
  build) makes app-www/, `npx cap sync android` puts it in android/, and
  `./gradlew assembleRelease` in android/ builds the APK, which needs the
  Android SDK: not on this machine (dl.google.com is shut to it), so the
  deploy workflow builds it (job android) and runs it on an emulator (job
  android-check). Its fonts are its own copy of Google's
  (assets/fonts/app/): when a page asks for a new one, app_www.mjs stops;
  `node tools/app_fonts.mjs` (after the build; it needs the internet)
  fetches the copy again. Details: docs/memory/android-app.md.

## The Browser tests' machines pinned to Ubuntu 24.04 (2026-12-10)

.github/workflows/e2e.yml runs on `ubuntu-24.04`, not `ubuntu-latest`. As
GitHub moved ubuntu-latest to 26.04, some of its machines came up with no
Ubuntu archive in apt (only packages.microsoft.com), so `npx playwright
install --with-deps chromium` couldn't find its fonts (fonts-unifont,
xfonts-cyrillic, ...) and the shard died before any test ran: run
48589506060, shards 6 and 10, image ubuntu26/20261207.23, while shard 1 on
the same image fetched azure.archive.ubuntu.com through
/etc/apt/apt-mirrors.txt and passed. Job logs are readable with
`gh api repos/l0jik/el-cabeza-project/actions/jobs/<id>/logs` (the redirect
to blob storage went through that day). The Pages deploy still runs on
ubuntu-latest (no apt in it).

The same run's shard 8 failed e2e-hall-sound's "the preverb near silent as
it starts" with no readings at all from the preverb's first quarter second:
it begins with the eruption, whose first frames can hold the page up longer
than the meter looks back (an AnalyserNode of 32768 samples, about 0.7 s).
The check now takes the earliest readings of its first half second.

## The app's emulator check, and e2e-device-fit's slow phone (2026-12-11)

The Pages deploy's android-check (continue-on-error) hung on 463bec9: on an
Ubuntu 26.04 runner the emulator quit, without a word, within the 45 s the
app is given after it opens, and every `adb` after that waited for a device
until the job's 30 minutes ran out (run 48855798621, shown "cancelled"; the
site and the app had deployed). It now checks `adb get-state` after the 45 s
and, the emulator gone, says "EMULATOR GONE" with the runner's kernel log
(an out-of-memory kill would show there) and ends. The next run's emulator
stayed up and the check passed.

e2e-device-fit (Futuris) failed on e66466e, settled at x1.05 and not the
floor, x0.85. Its slow phone was the page's script throttled 4 times
(CDP), but that's 2 ms of a frame there: the rest is the software
renderer's drawing, at the machine's own speed, so a faster runner drew
at 36.9 ms a frame, just under the governor's 37 ms mark for "held to 30
and still missing it" (PACED_SLOW, 1000/27), and the governor rightly
stayed (this machine: stuck at x1.25, 37.0 ms). The test now adds 40 ms of
the page's own work to every frame (a rAF loop, gone with the reload that
checks what was kept), over the mark on any machine; it passes unthrottled
too. Not the governor's to change: its marks are for real devices.

On 7bc9f9f the Browser tests' shard 2 died installing, before any test:
Microsoft's apt server (packages.microsoft.com, on GitHub's machines'
list, not used by these tests) answered that machine 403 Forbidden, "no
longer signed", apt stopped, and Playwright's --with-deps with it (run
48871918127; the other nine shards fetched it at the same moment).
.github/workflows/e2e.yml now leaves out of apt, before the install, any
source file that names packages.microsoft.com and not Ubuntu's archive
(ubuntu.com or the mirror list); Ubuntu's own sources stay. e2e-device-fit
passed on its shard of that run (109 s) with its 40 ms a frame.

On e4de3cf (the apt step worked: "apt: left out
/etc/apt/sources.list.d/microsoft-prod.list") shard 3 failed
e2e-corner-menu, the City by touch: five taps on the raised Rules tab in
35 s, each only raising it again (run 48878780816, on a runner where the
whole test took 1008 s, not 706). A tap opens the tab only within 5 s of
the raise (RAISE_MS, raise-on-tap.js); between taps the test found the
button again (up to 2 s a time on that page, measured here) and waited 2 s
for the card, so every next tap came after the raise. tapOpens now finds
the button once and counts each tap's click as the page handles it
(a capture listener), reading the outcome then and tapping again at once
after a tap that only raised: with the raise let lapse and the page's CPU
throttled 10 times, the second tap opened it, 1.4 s on.

The same run's android-check: the emulator gone again within the 45 s
(two of four runs that day, none of nine before, same image 20261129.15.1
and emulator 37.3.10, the same app content passing and not; no
out-of-memory kill). The phone's log is now kept from the app's start
(logcat.txt, uploaded beside the screenshot) and, when the emulator's
gone, its last lines and the kernel's are printed, for the cause.
(Again 2026-12-27, run 52046325473, the same emulator: the phone's log
stops in the middle of Android's own chatter, 40 s in, with nothing of the
app's in its last sixty lines, and no out-of-memory kill in the kernel's;
the emulator's own process went. Passed the run before and the run after.)

And Chrome itself, inside the phone: on Android 14 (run 52044968366,
android-keyboard) it had quit as the Lab opened in full screen, and the
check waited two minutes at the home screen without a word why. It says at
once now, with Android's reasons for the last processes to go, its crash
log and the end of the phone's log (whyGone). Not seen again in the
thirty-odd full-screen rounds run after it to find out.

And Android itself (run 52355706744, Android 17, the same image that had
passed some forty rounds): "no page to drive", twice, with Chrome not yet
past the blank page it's opened on. Its system process had died both times
as Chrome's was started, `AssertionError: Unable to create process group
for com.android.chrome:sandboxed_process0` (errno -13), and every program
with it. The
check says ANDROID ITSELF WENT DOWN now, with its own words for why
(systemDown); a fresh machine is the answer (`gh api -X POST
repos/.../actions/jobs/<id>/rerun`, that job alone).
