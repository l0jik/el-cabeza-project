/**
 * Fingers, mouse and wheel, sorted into intentions. One owner at a time: a piece, the
 * camera with one finger, or the camera with two. Bound once; it always asks the game
 * what is under the finger now, so nothing goes stale between moves.
 */
import type { Rig, View } from '../scene/rig';
import { clamp } from '../scene/ease';

/** What a press on a piece may turn into. */
export interface Grip {
  /** The finger has travelled over the threshold; dx, dy from the press. Returns true once the gesture is over (already acted). */
  drag(dx: number, dy: number, x: number, y: number): boolean | void;
  drop(): void;
  cancel(): void;
}

export interface Hands {
  /** Something to drag at this point, or null to turn the board. */
  grip(x: number, y: number, touch: boolean): Grip | null;
  tap(x: number, y: number, touch: boolean): void;
  /** Milliseconds to hold here to end the turn; null if holding means nothing. */
  holdTime(x: number, y: number): number | null;
  /** 0..1 while the ring closes, null when it goes away. */
  holding(progress: number | null, x: number, y: number, touch: boolean): void;
  heldToEnd(): void;
  hover(x: number, y: number): 'grab' | 'pointer' | null;
  /** A finger rests here, and has not said yet what it wants. */
  press(x: number, y: number): void;
  leave(): void;
  look(v: View): void;
  toggleFullscreen(): void;
  toggleControls(): void;
  moved(): void;
  /** Remembers the view as it is now; what it returns puts it back. */
  keep(): () => void;
}

const SLOP = 10;
/** Four fingers are down and up again within this time, and never land all at once. */
const TAP = 800;
/** So long two fingers wait for others to land, unless they mean business: ms, and pixels travelled. */
const LANDING = 120, MEANT = 24;

interface Finger { id: number; x: number; y: number; x0: number; y0: number; t0: number }

export class Gestures {
  #fingers = new Map<number, Finger>();
  #mode: 'none' | 'wait' | 'piece' | 'turn' | 'pan' | 'pinch' | 'dead' = 'none';
  #grip: Grip | null = null;
  #side = 1;
  #hold: { ms: number; t0: number; raf: number } | null = null;
  #pinch: { span: number; radius: number; mid: { x: number; y: number }; anchor: { x: number; z: number } | null; angle: number; theta: number; twist: boolean; t0: number; most: number; told: boolean; /** Sideways, and how much the fingers came apart: a pinch or a pull is no stroke. */ across: number; spread: number; now: number; raf: number; trail: [at: number, y: number][] } | null = null;
  #lastTwoTap = 0;
  /** The view from before the first finger, which may have been moved while the others were landing. */
  #before: { t: number; back: () => void } | null = null;
  #four: { t: number; ok: boolean } | null = null;
  #off = new AbortController();
  #rect = { left: 0, top: 0 };
  /** A mouse may prefer the tilt the other way up. */
  invertTilt = false;

  constructor(readonly el: HTMLElement, readonly rig: Rig, readonly hands: Hands, readonly wake: () => void) {
    const on = <K extends keyof HTMLElementEventMap>(k: K, f: (e: HTMLElementEventMap[K]) => void) => el.addEventListener(k, f, { signal: this.#off.signal, passive: false });
    on('pointerdown', this.#down); on('pointermove', this.#move); on('pointerup', this.#up);
    on('pointercancel', this.#cancel); on('pointerleave', (e) => { if (e.pointerType === 'mouse' && !this.#fingers.size) hands.leave(); });
    on('wheel', this.#wheel); on('contextmenu', this.#menu);
    el.style.touchAction = 'none';
  }

  dispose(): void { this.#off.abort(); this.#stopHold(); }

  get active(): boolean { return this.#fingers.size > 0; }

  #at(e: PointerEvent | WheelEvent): { x: number; y: number } { return { x: e.clientX - this.#rect.left, y: e.clientY - this.#rect.top }; }

  #down = (e: PointerEvent): void => {
    // Whatever the browser takes it for: a screen with fingers on it is one in the hand.
    if (e.pointerType === 'touch') this.rig.handheld = true;
    if (e.isPrimary) { this.#drop(); this.#fingers.clear(); this.#endless(); this.#mode = 'none'; this.#four = null; }
    const r = this.el.getBoundingClientRect();
    this.#rect = { left: r.left, top: r.top };
    try { this.el.setPointerCapture(e.pointerId); } catch { /* gone already */ }
    const { x, y } = this.#at(e);
    this.#fingers.set(e.pointerId, { id: e.pointerId, x, y, x0: x, y0: y, t0: e.timeStamp });
    if (this.#fingers.size === 1) {
      this.#before = { t: e.timeStamp, back: this.hands.keep() };
      if (e.button === 2 || e.button === 1 || e.altKey) { this.#mode = 'pan'; return; }
      this.#mode = 'wait';
      this.#grip = this.hands.grip(x, y, e.pointerType !== 'mouse');
      if (e.pointerType !== 'mouse' && !this.#grip) this.hands.press(x, y);
      const ms = this.hands.holdTime(x, y);
      if (ms) this.#startHold(ms, x, y, e.pointerType !== 'mouse');
    } else {
      this.#drop();
      if (this.#fingers.size === 2) this.#startPinch(e.timeStamp);
      else {
        // The first two were no pinch, only the first of several to land.
        if (this.#before && e.timeStamp - this.#before.t < TAP) { this.#before.back(); this.wake(); }
        this.#before = null; this.#lastTwoTap = 0;
        this.#endless();
        this.#mode = 'dead';
      }
      if (this.#fingers.size === 4) this.#four = { t: Math.min(...[...this.#fingers.values()].map((f) => f.t0)), ok: true };
      if (this.#fingers.size > 4) this.#four = null;
    }
  };

  #move = (e: PointerEvent): void => {
    const f = this.#fingers.get(e.pointerId);
    if (!f) {
      if (e.pointerType === 'mouse') { const r = this.el.getBoundingClientRect(); this.#rect = { left: r.left, top: r.top }; const { x, y } = this.#at(e); this.el.style.cursor = this.hands.hover(x, y) ?? 'grab'; }
      return;
    }
    const { x, y } = this.#at(e), dx = x - f.x, dy = y - f.y;
    f.x = x; f.y = y;
    if (this.#four && Math.hypot(x - f.x0, y - f.y0) > 28) this.#four.ok = false;
    switch (this.#mode) {
      case 'wait':
        // Straight-line distance, so a long trembling press is still a press.
        if (Math.hypot(x - f.x0, y - f.y0) <= SLOP) return;
        this.#stopHold();
        if (e.pointerType !== 'mouse' && !this.#grip) this.hands.leave();
        if (this.#grip) { this.#mode = 'piece'; this.#pull(f); return; }
        this.#mode = 'turn';
        this.#side = this.#half(y, true);
        this.el.style.cursor = 'grabbing';
        this.hands.moved();
        return;
      case 'piece': this.#pull(f); return;
      case 'turn': {
        this.#side = this.#half(y, false);
        const tilt = e.pointerType === 'mouse' && this.invertTilt ? -1 : 1;
        this.rig.turn(dx * this.#side, dy * tilt);
        this.wake();
        return;
      }
      case 'pan': this.rig.pan(dx, dy); this.wake(); return;
      // Each finger reports by itself: read between the two, a quick pull looks like a twist. So once a frame, when both have.
      case 'pinch': { const p = this.#pinch; if (p) { p.now = e.timeStamp; p.raf ||= requestAnimationFrame(() => { if (p === this.#pinch) this.#pinching(p.now); }); } return; }
      default:
    }
  };

  #pull(f: Finger): void {
    if (this.#grip?.drag(f.x - f.x0, f.y - f.y0, f.x, f.y)) { this.#grip = null; this.#mode = 'dead'; }
  }

  /** The side of the board under the finger follows the finger: its far half turns the other way. */
  #half(y: number, fresh: boolean): number {
    const c = this.rig.toScreen(0, 0, 0);
    if (!c) return 1;
    const past = Math.max(24, this.el.clientHeight * 0.07), now = y < c.y ? 1 : -1;
    return fresh || Math.abs(y - c.y) > past ? now : this.#side;
  }

  #up = (e: PointerEvent): void => {
    const f = this.#fingers.get(e.pointerId);
    if (!f) return;
    const { x, y } = this.#at(e);
    if (this.#pinch?.raf) { cancelAnimationFrame(this.#pinch.raf); this.#pinching(this.#pinch.now); }
    this.#fingers.delete(e.pointerId);
    this.#stopHold();
    const mode = this.#mode;
    if (mode === 'pinch') { this.#endPinch(e.timeStamp); this.#mode = this.#fingers.size ? 'dead' : 'none'; return; }
    if (this.#fingers.size) return;
    this.#mode = 'none';
    if (this.#four) { const { t, ok } = this.#four; this.#four = null; if (ok && e.timeStamp - t < TAP) this.hands.toggleControls(); return; }
    this.el.style.cursor = 'grab';
    const grip = this.#grip;
    this.#grip = null;
    if (mode === 'piece') grip?.drop();
    else if (mode === 'wait') { grip?.cancel(); if (e.pointerType !== 'mouse') this.hands.leave(); this.hands.tap(x, y, e.pointerType !== 'mouse'); }
    this.wake();
  };

  #cancel = (e: PointerEvent): void => {
    this.#fingers.delete(e.pointerId);
    this.#drop();
    this.#endless();
    this.#four = null;
    this.#mode = this.#fingers.size ? 'dead' : 'none';
  };

  #drop(): void { if (this.#mode === 'wait' && !this.#grip) this.hands.leave(); this.#stopHold(); this.#grip?.cancel(); this.#grip = null; }

  // ----------------------------------------------------------------- holding

  #startHold(ms: number, x: number, y: number, touch: boolean): void {
    const t0 = performance.now();
    const tick = () => {
      const h = this.#hold;
      if (!h) return;
      const t = performance.now() - t0;
      if (t >= ms) {
        this.hands.holding(1, x, y, touch);
        this.#hold = null;
        this.#grip?.cancel();
        this.#grip = null;
        this.#mode = 'dead';
        this.hands.heldToEnd();
        setTimeout(() => this.hands.holding(null, x, y, touch), 160);
        return;
      }
      if (t > 90) this.hands.holding(t / ms, x, y, touch);
      h.raf = requestAnimationFrame(tick);
    };
    this.#hold = { ms, t0, raf: requestAnimationFrame(tick) };
  }

  #stopHold(): void {
    if (!this.#hold) return;
    cancelAnimationFrame(this.#hold.raf);
    this.#hold = null;
    this.hands.holding(null, 0, 0, false);
  }

  // ------------------------------------------------------------- two fingers

  #two(): { mid: { x: number; y: number }; span: number; angle: number } {
    const [a, b] = [...this.#fingers.values()] as [Finger, Finger];
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, span: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), angle: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  #startPinch(t: number): void {
    const { mid, span, angle } = this.#two();
    this.#mode = 'pinch';
    this.#pinch = { span, radius: this.rig.goal.radius, mid, anchor: this.rig.ground(mid.x, mid.y, this.rig.goal), angle, theta: this.rig.goal.theta, twist: false, t0: t, most: 0, told: false, across: 0, spread: 0, now: t, raf: 0, trail: [[t, mid.y]] };
  }

  #pinching(t: number): void {
    const p = this.#pinch;
    if (!p || this.#fingers.size !== 2) return;
    p.raf = 0;
    const { mid, span, angle } = this.#two(), ratio = p.span / span, rig = this.rig;
    p.most = Math.max(p.most, Math.hypot(mid.x - p.mid.x, mid.y - p.mid.y), Math.abs(span - p.span), (Math.abs(Math.atan2(Math.sin(angle - p.angle), Math.cos(angle - p.angle))) * span) / 2);
    p.across = Math.abs(mid.x - p.mid.x); p.spread = Math.max(p.spread, Math.abs(span - p.span));
    p.trail.push([t, mid.y]);
    if (p.trail.length > 20) p.trail.shift();
    if (p.most < 4 || (t - p.t0 < LANDING && p.most < MEANT)) return;
    if (!p.told) { p.told = true; this.hands.moved(); }
    rig.touched = true;
    // Measured from where the pinch began, not step by step, or jitter would ratchet.
    rig.goal.radius = clamp(p.radius * (ratio > 1 ? ratio ** 1.8 : ratio), rig.limits.zoomMin, rig.zoomMax);
    const turned = Math.atan2(Math.sin(angle - p.angle), Math.cos(angle - p.angle));
    if (!p.twist && Math.abs(turned) > 0.22) { p.twist = true; p.angle += Math.sign(turned) * 0.22; }
    if (p.twist) rig.goal.theta = p.theta + Math.atan2(Math.sin(angle - p.angle), Math.cos(angle - p.angle));
    if (p.anchor) rig.hold(p.anchor, mid);
    this.wake();
  }

  /** Lets go of a pinch without asking what it was. */
  #endless(): void { if (this.#pinch?.raf) cancelAnimationFrame(this.#pinch.raf); this.#pinch = null; }

  #endPinch(t: number): void {
    const p = this.#pinch;
    this.#pinch = null;
    if (!p) return;
    const took = t - p.t0;
    if (took < 300 && p.most < 12) {
      if (t - this.#lastTwoTap < 400) { this.#lastTwoTap = 0; this.hands.toggleFullscreen(); } else this.#lastTwoTap = t;
      return;
    }
    // A quick stroke of two fingers together: up for the player's view, down for the view from above.
    const last = p.trail.at(-1)!, early = p.trail.find(([at]) => last[0] - at <= 100) ?? p.trail[0]!;
    const dy = last[1] - p.trail[0]![1], speed = Math.abs(last[1] - early[1]) / Math.max(1, last[0] - early[0]);
    if (took < 350 && Math.abs(dy) > 70 && speed > 0.7 && Math.abs(dy) > 1.5 * p.across && p.spread < Math.max(40, p.span / 4)) this.hands.look(dy < 0 ? 'player' : 'top');
  }

  /** Two fingers tapped twice on a trackpad, or a double right-click, do what two fingers do on a screen. */
  #menu = (e: MouseEvent): void => {
    e.preventDefault();
    if ((e as PointerEvent).pointerType === 'touch') return;
    const again = e.timeStamp - this.#lastMenu < 400;
    this.#lastMenu = again ? -1e9 : e.timeStamp;
    if (again) this.hands.toggleFullscreen();
  };
  #lastMenu = -1e9;

  #wheel = (e: WheelEvent): void => {
    e.preventDefault();
    const r = this.el.getBoundingClientRect();
    this.#rect = { left: r.left, top: r.top };
    const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 800 : 1), k = (e.ctrlKey ? 0.01 : 0.0009) * (dy > 0 ? 1.8 : 1);
    this.rig.zoom(Math.exp(clamp(dy, -400, 400) * k), this.#at(e));
    this.hands.moved();
    this.wake();
  };
}
