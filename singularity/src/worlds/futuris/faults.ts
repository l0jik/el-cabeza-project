/**
 * Tube faults: now and then something in the light fails and comes back. A timer, not a loop,
 * so nothing is drawn between two of them. The world says what fails on the board; the name on
 * the page is touched only through one attribute, which faults.css answers.
 */
import './faults.css';

export type Level = 'off' | 'subtle' | 'full';
/** Seconds between two faults. */
const PAUSE = { subtle: [24, 60], full: [7, 19] } as const;
const NAMES = ['dip', 'tear', 'word'] as const;
/** The page belongs to whichever visit came last. */
let holder: Faults | null = null;

export class Faults {
  #level: Level = 'off';
  #timer = 0;
  #calm = 0;
  constructor(readonly allowed: boolean, readonly happen: (level: 'subtle' | 'full') => void) {}

  get level(): Level { return this.#level; }
  set level(l: Level) {
    this.#level = l;
    holder = this;
    if (l === 'off') delete page.tube; else page.tube = l;
    this.#plan(0.5);
  }

  #plan(sooner = 1): void {
    clearTimeout(this.#timer);
    const l = this.#level;
    if (l === 'off' || !this.allowed) return;
    const [least, most] = PAUSE[l];
    this.#timer = window.setTimeout(() => {
      if (!document.hidden) {
        this.happen(l);
        if (Math.random() < 0.6) this.#title(NAMES[Math.floor(Math.random() * NAMES.length)]!);
      }
      this.#plan();
    }, (least + (most - least) * Math.random()) * 1000 * sooner);
  }

  #title(name: string): void {
    page.tubeFault = name;
    clearTimeout(this.#calm);
    this.#calm = window.setTimeout(() => { if (holder === this) delete page.tubeFault; }, 900);
  }

  dispose(): void {
    clearTimeout(this.#timer); clearTimeout(this.#calm);
    if (holder !== this) return;
    holder = null;
    delete page.tube; delete page.tubeFault;
  }
}
/** The tests read worlds without a page. */
const page: DOMStringMap = typeof document === 'undefined' ? {} : document.documentElement.dataset;
