/** Long computations in small pieces, one job after another, so that no frame waits for a sound. */
export const BUDGET = 3;
let last: Promise<unknown> = Promise.resolve();
const breathe = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** Runs the generator a few steps at a time; its steps should be well under a millisecond. False if it was called off. */
export function sliced(work: () => Generator<void, void>, wanted: () => boolean = () => true): Promise<boolean> {
  const job = last.then(async () => {
    const steps = work();
    for (;;) {
      if (!wanted()) return false;
      const until = performance.now() + BUDGET;
      do if (steps.next().done) return true; while (performance.now() < until);
      await breathe();
    }
  });
  last = job.then(breathe, breathe);
  return job;
}
