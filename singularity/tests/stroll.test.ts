/** The walk through Big Glutts goes on while the rules are being changed. */
import { describe, expect, it } from 'vitest';
import { Layout } from '../src/scene/layout';
import { Rig } from '../src/scene/rig';
import { Stroll } from '../src/worlds/tienda/stroll';

const DT = 1 / 60;
const start = () => {
  const rig = new Rig(new Layout(10, 10)), stroll = new Stroll(rig);
  rig.resize(800, 600); rig.limits = { ...rig.limits, free: { reach: 40, low: -13, high: 30, zoomMax: 78 } };
  rig.show('player', 'light', 'cut'); stroll.ready();
  const run = (seconds: number, each?: () => void) => { let most = 0; for (let t = 0; t < seconds; t += DT) { const was = rig.pose.theta; rig.update(DT); stroll.update(DT); each?.(); if (t) most = Math.max(most, Math.abs(rig.pose.theta - was)); } return most; };
  return { rig, stroll, run };
};

describe('the stroll', () => {
  it('does not jump when the board is dealt again, or changes size, or sides are changed', () => {
    const { rig, stroll, run } = start();
    const calm = run(12);
    let n = 0;
    const busy = run(8, () => { if (++n % 40 === 0) { rig.frame('player', n % 80 ? 'dark' : 'light', n % 120 ? 'ease' : 'glide'); stroll.ready(); } });
    expect(busy).toBeLessThan(calm * 1.05 + 1e-6);
    expect(rig.away).not.toBeNull();
  });
  it('ends at the board as it is by then', () => {
    const { rig, run } = start();
    run(5);
    rig.layout = new Layout(14, 14); rig.frame('player', 'light', 'ease');
    const want = rig.viewPose('player', 'light').radius;
    run(130);
    expect(rig.away).toBeNull(); expect(rig.pose.radius).toBeCloseTo(want, 3); expect(rig.pose.theta).toBeCloseTo(0, 3);
  });
  it('ends at a view fitted to the screen as it is by then', () => {
    const { rig, run } = start();
    run(5); rig.resize(390, 844, { top: 0, right: 0, bottom: 200, left: 0 }); rig.frame('player', 'light');
    const want = rig.viewPose('player', 'light'); run(130);
    expect(rig.pose.radius).toBeCloseTo(want.radius, 3); expect(rig.pose.phi).toBeCloseTo(want.phi, 3);
  });
  it('gives way to a hand, and to a view that was asked for', () => {
    const a = start(); a.run(3); a.rig.turn(50, 0); a.run(0.1); expect(a.rig.away).toBeNull();
    const b = start(); b.run(3); b.rig.show('top', 'light'); b.run(3); expect(b.rig.pose.phi).toBeLessThan(0.05); b.stroll.ready(); b.run(1); expect(b.rig.pose.phi).toBeLessThan(0.05);
  });
});
