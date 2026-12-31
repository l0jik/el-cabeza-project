/**
 * What goes wrong by itself, now and then. Each kind keeps its own time, by a timer and not a loop,
 * so nothing is drawn between two of them. The world says what happens on the board; the page is
 * touched only through two attributes, which faults.css answers.
 */
import './faults.css';

export type Level = 'off' | 'subtle' | 'full';
/** Seconds until the first of a kind, and from one to the next: [least, most] each. */
export const TIMES = {
  /** Between two pieces. */
  arc: [[7, 18], [13, 38]],
  /** A tube of the lattice, or a row that slips. */
  tube: [[14, 34], [26, 70]],
  /** Points of light over the whole floor. Seldom and faint: the owner found it too much. */
  sweep: [[70, 160], [170, 340]],
  /** The crawling charge under the floor. */
  crawl: [[20, 45], [70, 150]],
  /** From piece to piece, through the glass. */
  inside: [[12, 32], [38, 85]],
  title: [[5, 14], [9, 26]],
  screen: [[40, 90], [75, 170]],
} as const satisfies Record<string, readonly (readonly [number, number])[]>;
export type Kind = keyof typeof TIMES;
/** What `full` does to those times. */
const SOONER = 0.4;

const TITLE = ['dip', 'flutter', 'tear', 'word', 'letter', 'slice', 'hold', 'spark', 'turn'] as const;
/** An open panel; the picture itself when none is open. */
const PANEL = ['jitter', 'roll', 'bands', 'ghost', 'degauss', 'trail'] as const, PICTURE = ['track', 'slip'] as const;
const one = <T>(of: readonly T[]): T => of[Math.floor(Math.random() * of.length)]!;
/** The page belongs to whichever visit came last. */
let holder: Faults | null = null;

export class Faults {
  #level: Level = 'off';
  readonly #timers = new Map<Kind | 'calm' | 'still', number>();
  constructor(readonly allowed: boolean, readonly happen: (kind: Exclude<Kind, 'title' | 'screen'>) => void) {}

  get level(): Level { return this.#level; }
  set level(l: Level) {
    this.#level = l;
    holder = this;
    if (l === 'off') { delete page.tube; delete page.tubeFault; delete page.tubeScreen; } else page.tube = l;
    for (const k of Object.keys(TIMES) as Kind[]) this.#plan(k, true);
  }

  #plan(kind: Kind, first = false): void {
    clearTimeout(this.#timers.get(kind));
    const l = this.#level;
    if (l === 'off' || !this.allowed) return;
    const [least, most] = TIMES[kind][first ? 0 : 1];
    this.#timers.set(kind, window.setTimeout(() => {
      if (!document.hidden) this.cause(kind);
      this.#plan(kind);
    }, (least + (most - least) * Math.random()) * 1000 * (l === 'full' ? SOONER : 1)));
  }

  cause(kind: Kind): void {
    if (kind === 'title') this.#page('tubeFault', one(TITLE), 'calm', 1000);
    else if (kind === 'screen') this.#page('tubeScreen', one(document.querySelector('.sheet') ? PANEL : PICTURE), 'still', 1300);
    else this.happen(kind);
  }

  #page(key: 'tubeFault' | 'tubeScreen', name: string, slot: 'calm' | 'still', ms: number): void {
    page[key] = name;
    // Where along the name a letter fails, or a spark comes off.
    document.documentElement.style.setProperty('--tube-at', `${Math.round(8 + 80 * Math.random())}%`);
    clearTimeout(this.#timers.get(slot));
    this.#timers.set(slot, window.setTimeout(() => { if (holder === this) delete page[key]; }, ms));
  }

  dispose(): void {
    for (const t of this.#timers.values()) clearTimeout(t);
    if (holder !== this) return;
    holder = null;
    delete page.tube; delete page.tubeFault; delete page.tubeScreen;
    document.documentElement.style.removeProperty('--tube-at');
  }
}
/** The tests read worlds without a page. */
const page: DOMStringMap = typeof document === 'undefined' ? {} : document.documentElement.dataset;
