import { relief, type Cast } from './cast';

self.onmessage = (e: MessageEvent<{ size: number; list: readonly Cast[] }>) => {
  const made = e.data.list.map((c) => relief(e.data.size, c));
  (self as unknown as Worker).postMessage(made, made.flatMap((m) => [m.tone.buffer, m.slope.buffer]));
};
