/** Before the first game the camera strolls once along the crossing of the aisles and back, until anyone touches anything. */
import type { Pose, Rig } from '../../scene/rig';

const SWEEP = Math.PI / 3, PACE = 0.05, LONG = (2 * Math.PI) / PACE;
const FROM: Pose = { theta: -0.1, phi: 1.25, radius: 66, x: 2.2, y: -2.87, z: 0 };

export class Stroll {
  #walks = false;
  #t = 0;
  #due = false;
  #over = false;
  readonly #last: Pose = { ...FROM };
  constructor(readonly rig: Rig) {}

  /** Starts with the next frame, unless it has been done with. Every change of the rules lays out the board anew and says so again: a walk under way goes on. */
  ready(): void { this.#due = !this.#over && !this.#walks; }
  /** A game has begun, or there is nothing to wait for. */
  end(): void { this.#over = true; this.#due = false; if (this.#walks) { this.#walks = false; this.rig.away = null; } }

  /** True while it walks. */
  update(dt: number): boolean {
    const { goal } = this.rig;
    if (this.#due) {
      this.#due = false;
      this.#walks = true;
      this.rig.away = { ...goal };
      Object.assign(goal, FROM);
      this.rig.settle();
      // The board is not to be framed again on its account.
      this.rig.touched = true;
      Object.assign(this.#last, goal);
    }
    // Whatever is not asked for as the world opens is not a first visit any more.
    if (!this.#walks) { this.#over = true; return false; }
    const l = this.#last;
    if (Math.abs(goal.theta - l.theta) + Math.abs(goal.phi - l.phi) + Math.abs(goal.radius - l.radius) + Math.abs(goal.x - l.x) + Math.abs(goal.y - l.y) + Math.abs(goal.z - l.z) > 1e-6) { this.end(); return false; }
    this.#t += dt;
    if (this.#t >= LONG) { const home = this.rig.away; this.end(); if (home) this.rig.go(home); this.rig.touched = false; return true; }
    // Sets off gently and turns round gently.
    goal.theta = l.theta = FROM.theta + SWEEP * Math.sin(this.#t * PACE) * Math.min(1, this.#t / 3);
    return true;
  }
}
