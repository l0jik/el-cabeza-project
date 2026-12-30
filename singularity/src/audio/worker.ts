import { Bench, type Order, type Reply } from './bench';

const scope = self as unknown as DedicatedWorkerGlobalScope, bench = new Bench();
const parts = (r: Reply): Transferable[] => ('note' in r ? [r.note.buffer] : 'ears' in r ? r.ears.map((e) => e.buffer) : 'noise' in r ? [r.noise.buffer] : []);

scope.onmessage = ({ data: [id, order] }: MessageEvent<[number, Order]>) => bench.make(order, (r) => scope.postMessage([id, r], parts(r)));
