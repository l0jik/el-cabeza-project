/**
 * The page's side of the thinking. The opponent and the check alert each have a worker,
 * so neither waits for the other. Cancelling ends the worker there and then and starts
 * a fresh one, which is ready long before it is needed.
 */
import type { Answer, Ask, Danger, DangerRequest } from './worker';
import type { Reply, Request } from './search';

export class Cancelled extends Error { override name = 'Cancelled'; }

class Lane {
  #worker: Worker | null = null;
  #id = 0;
  #waiting: { id: number; resolve(a: never): void; reject(e: Error): void } | null = null;

  constructor() { this.#start(); }

  #start(): void {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<Answer>) => {
      const q = this.#waiting;
      if (!q || q.id !== e.data.id) return;
      this.#waiting = null;
      if (e.data.ok) q.resolve(e.data.a as never); else q.reject(new Error(e.data.error));
    };
    w.onerror = (e) => { const q = this.#waiting; this.#waiting = null; w.terminate(); this.#worker = null; q?.reject(new Error(e.message || 'The computer opponent stopped working.')); };
    this.#worker = w;
  }

  ask<T>(kind: Ask['kind'], q: Ask['q']): Promise<T> {
    this.cancel();
    if (!this.#worker) this.#start();
    const id = ++this.#id;
    return new Promise<T>((resolve, reject) => {
      this.#waiting = { id, resolve, reject };
      this.#worker!.postMessage({ id, kind, q } as Ask);
    });
  }

  cancel(): void {
    const q = this.#waiting;
    if (!q) return;
    this.#waiting = null;
    this.#worker?.terminate();
    this.#start();
    q.reject(new Cancelled());
  }

  dispose(): void { this.#waiting = null; this.#worker?.terminate(); }
}

export class Brains {
  readonly #opponent = new Lane();
  readonly #watch = new Lane();
  think(q: Request): Promise<Reply> { return this.#opponent.ask('think', q); }
  danger(q: DangerRequest): Promise<Danger> { return this.#watch.ask('danger', q); }
  stopThinking(): void { this.#opponent.cancel(); }
  stopWatching(): void { this.#watch.cancel(); }
  dispose(): void { this.#opponent.dispose(); this.#watch.dispose(); }
}
