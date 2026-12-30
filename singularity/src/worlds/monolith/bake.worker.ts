import { JOBS, type Jobs } from './bake';

/** Every buffer in an answer, so that it is handed over rather than copied. */
function buffers(o: unknown, out = new Set<ArrayBuffer>()): Set<ArrayBuffer> {
  if (ArrayBuffer.isView(o)) out.add(o.buffer as ArrayBuffer);
  else if (o && typeof o === 'object') for (const v of Object.values(o)) buffers(v, out);
  return out;
}

self.onmessage = (e: MessageEvent<{ kind: keyof Jobs; q: never }>) => {
  const a = JOBS[e.data.kind](e.data.q);
  (self as unknown as Worker).postMessage(a, [...buffers(a)]);
};
