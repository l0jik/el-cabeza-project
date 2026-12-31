/** On a phone, an open fold or a tablet the view from above and the player's own fill the screen, and nothing that stands on the board is lost. */
import { describe, expect, it } from 'vitest';
import { CUBE, Layout, SLAB } from '../src/scene/layout';
import { type Box, DEFAULT_LIMITS, FLAT, type Insets, Rig } from '../src/scene/rig';

const NONE: Insets = { top: 0, right: 0, bottom: 0, left: 0 }, PLAY: Insets = { top: 66, right: 0, bottom: 78, left: 0 };
const SCREENS: [string, number, number, Insets][] = [
  ['an open fold', 852, 883, PLAY], ['an open fold, its controls hidden', 852, 883, NONE], ['an open fold after a game', 852, 883, { ...PLAY, bottom: 272 }], ['an open fold the other way round', 883, 852, PLAY],
  ['its cover', 411, 923, { ...PLAY, top: 200, bottom: 110 }], ['a phone', 390, 844, { ...PLAY, bottom: 110 }], ['a small phone', 360, 640, { ...PLAY, bottom: 110 }], ['a phone on its side', 740, 360, { top: 36, right: 224, bottom: 0, left: 0 }],
  ['a tablet', 1280, 800, PLAY], ['a tablet upright', 800, 1280, PLAY], ['a tablet beside the first panel', 1024, 768, { ...NONE, left: 366 }],
];
const start = (w: number, h: number, i: Insets, rows = 13, cols = 12) => {
  const layout = new Layout(rows, cols), rig = new Rig(layout);
  rig.handheld = true; rig.resize(w, h, i);
  const at = (row: number, col: number, w: number, h: number, z: number): Box => layout.box({ type: 'turrito', row, col, w, h, z });
  /** Where the board and all that stands on it are on the screen, once the camera has come to rest. */
  const seen = () => {
    rig.settle();
    const X = layout.slabX / 2, Z = layout.slabZ / 2, xs: number[] = [], ys: number[] = [];
    for (const b of [[-X, -SLAB, -Z, X, 0, Z] as Box, ...rig.standing()]) for (const x of [b[0], b[3]]) for (const y of [b[1], b[4]]) for (const z of [b[2], b[5]]) { const s = rig.toScreen(x, y, z)!; xs.push(s.x); ys.push(s.y); }
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  };
  return { layout, rig, at, seen };
};

describe('a view on a screen in the hand', () => {
  for (const [name, w, h, i] of SCREENS) it(`fills ${name}, with everything in it`, () => {
    for (const [rows, cols] of [[13, 12], [10, 10], [6, 6], [19, 19], [8, 14], [14, 8]] as const) {
      const { rig, at, seen } = start(w, h, i, rows, cols), last = rows - 1;
      const armies: Box[][] = [
        [],
        [at(0, 0, 2, 2, 2), at(0, cols - 1, 1, 1, 3), at(last, 0, 1, 1, 3), at(last - 1, cols - 2, 2, 2, 2)],
        // One tower, so that the picture is all on one side; and one that hangs out past the edge.
        [at(0, cols - 1, 1, 1, 4)], [at(last, 0, 1, 1, 4)], [at(3, -2, 3, 1, 1)], [at(rows - 1, 2, 1, 3, 2)],
      ];
      for (const army of armies) for (const side of ['light', 'dark'] as const) for (const view of ['top', 'player'] as const) for (const pitch of view === 'top' ? [FLAT] : [0.86, 1.1, 1.35]) {
        rig.standing = () => army; rig.limits = { ...DEFAULT_LIMITS, pitch, tallPitch: pitch, maxPitch: 1.45, zoomMin: 1 };
        rig.show(view, side, 'cut');
        const e = seen(), fw = w - i.left - i.right, fh = h - i.top - i.bottom, rim = Math.max(4, 0.01 * Math.min(fw, fh)), what = `${rows}x${cols} ${view} ${side} ${pitch} ${armies.indexOf(army)}: ${JSON.stringify(e)}`;
        // In the free part of the screen, in its middle, and no larger picture would fit.
        expect(Math.min(e.left - i.left, w - i.right - e.right, e.top - i.top, h - i.bottom - e.bottom), what).toBeGreaterThan(rim - 1);
        expect(Math.abs((e.left - i.left) - (w - i.right - e.right)), what).toBeLessThan(2); expect(Math.abs((e.top - i.top) - (h - i.bottom - e.bottom)), what).toBeLessThan(2);
        expect(Math.max((e.right - e.left) / (fw - 2 * rim), (e.bottom - e.top) / (fh - 2 * rim)), what).toBeGreaterThan(0.995);
      }
    }
  });

  it('looks at an open fold as at a phone, and at a tablet as at a desk', () => {
    const { rig } = start(852, 883, PLAY);
    rig.limits = { ...DEFAULT_LIMITS, pitch: 1.35, tallPitch: 1 };
    expect(rig.playerPitch).toBe(1);
    rig.handheld = false; expect(rig.playerPitch).toBe(1.35);
    rig.handheld = true; rig.resize(1280, 800, PLAY); expect(rig.playerPitch).toBe(1.35);
  });

  it('holds still while all is in sight, steps back for towers at the edge, and comes back once they are gone', () => {
    const { rig, at, seen } = start(852, 883, PLAY);
    let army = [at(5, 5, 2, 1, 1), at(8, 3, 1, 1, 1)];
    rig.standing = () => army; rig.show('top', 'light', 'cut');
    const was = { ...rig.goal };
    army = [at(6, 5, 2, 1, 1), at(8, 4, 1, 1, 3)];
    expect(rig.keepInSight('top', 'light')).toBe(false); expect(rig.goal).toEqual(was);
    army = [at(6, 5, 2, 1, 1), at(12, 0, 1, 1, 4)];
    expect(rig.keepInSight('top', 'light')).toBe(true); expect(rig.goal.radius).toBeGreaterThan(was.radius);
    // One of them gone again is a hair's breadth, not worth a second movement.
    const one = { ...rig.goal }; army = [at(6, 5, 2, 1, 1)];
    expect(rig.keepInSight('top', 'light')).toBe(false); expect(rig.goal).toEqual(one);
    army = [at(12, 0, 1, 1, 4), at(0, 11, 1, 1, 4)];
    expect(rig.keepInSight('top', 'light')).toBe(true); expect(rig.goal.radius).toBeGreaterThan(one.radius);
    const e = seen(); expect(e.bottom).toBeLessThan(883 - 78); expect(e.left).toBeGreaterThan(0);
    const back = { ...rig.goal };
    expect(rig.keepInSight('top', 'light')).toBe(false); expect(rig.goal).toEqual(back);
    army = [at(6, 5, 2, 1, 1), at(11, 1, 1, 1, 1)];
    expect(rig.keepInSight('top', 'light')).toBe(true); expect(rig.goal.radius).toBeCloseTo(was.radius, 2);
  });

  it("leaves the player's own view alone, and one that something else has led the camera to", () => {
    const { rig, at } = start(852, 883, PLAY);
    rig.show('top', 'light', 'cut'); rig.zoom(0.4);
    rig.standing = () => [at(12, 0, 1, 1, 4)];
    expect(rig.covered()).toBe(true); expect(rig.keepInSight('top', 'light')).toBe(false);
    rig.show('top', 'light', 'cut'); rig.go({ ...rig.goal, radius: 5 });
    expect(rig.keepInSight('top', 'light')).toBe(false);
    rig.show('top', 'light', 'cut'); expect(rig.framed).toBe(true); expect(rig.covered()).toBe(false);
  });

  it('tells whether a taller bar would lie on the board', () => {
    const { rig } = start(852, 883, PLAY);
    rig.show('top', 'light', 'cut'); expect(rig.covered({ ...PLAY, bottom: 80 })).toBe(false); expect(rig.covered({ ...PLAY, bottom: 110 })).toBe(true);
    // From the player's side there is air above and below.
    rig.show('player', 'light', 'cut'); expect(rig.covered({ ...PLAY, bottom: 110 })).toBe(false);
  });

  it('slides the picture over when a bar comes or goes, and is there at once on another screen', () => {
    const { rig } = start(852, 883, PLAY), middle = () => rig.toScreen(rig.goal.x, 0, rig.goal.z)!.y;
    rig.show('top', 'light', 'cut'); rig.update(1 / 60);
    const was = middle();
    rig.resize(852, 883, { ...PLAY, bottom: 272 });
    rig.update(1 / 60); const first = was - middle();
    expect(first).toBeGreaterThan(5); expect(first).toBeLessThan(35);
    let n = 0; while (rig.update(1 / 60) && n < 200) n++;
    expect(n).toBeLessThan(120); expect(was - middle()).toBeCloseTo(97, 0);
    rig.resize(390, 844, NONE); expect(middle()).toBeCloseTo(422, 0);
  });
});

describe('a view on a desk', () => {
  it('keeps its air, and a place its sky', () => {
    const { rig, at, layout } = start(1280, 800, PLAY);
    rig.handheld = false; rig.limits = { ...DEFAULT_LIMITS, pitch: 1.2, aim: 2 };
    const top = rig.viewPose('top', 'light'), mine = rig.viewPose('player', 'light');
    expect(top).toEqual({ theta: 0, phi: FLAT, radius: rig.fit(0, FLAT, 0.84), x: 0, y: 0, z: 0 });
    expect(mine).toEqual({ theta: 0, phi: 1.2, radius: rig.fit(0, 1.2, 0.86, 2 * CUBE, 2), x: 0, y: 2, z: 0 });
    rig.standing = () => [at(12, 0, 1, 1, 4)]; rig.show('top', 'light', 'cut');
    expect(rig.viewPose('top', 'light')).toEqual(top); expect(rig.keepInSight('top', 'light')).toBe(false); void layout;
  });
});
