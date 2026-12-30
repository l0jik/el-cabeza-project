/** Long work in short steps: a builder yields wherever it may be put down for a moment. */
export type Steps<T> = Generator<undefined, T, undefined>;

const channel = new MessageChannel(), waiting: (() => void)[] = [];
channel.port1.onmessage = () => { waiting.shift()?.(); };
/** Lets the page handle a touch. A timer would do, but browsers hold those back once a few have been set in a row. */
export const breathe = (): Promise<void> => new Promise((r) => { waiting.push(r); channel.port2.postMessage(0); });

/** Works for a dozen milliseconds at a time. Null if it was called off half way. */
export async function gently<T>(steps: Steps<T>, wanted: () => boolean = () => true): Promise<T | null> {
  let since = performance.now();
  for (;;) {
    const s = steps.next();
    if (s.done) return s.value;
    if (performance.now() - since < 12) continue;
    await breathe();
    if (!wanted()) return null;
    since = performance.now();
  }
}
