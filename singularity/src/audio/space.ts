/** Noise to make weather from, and the echo of a room: long buffers, filled a little at a time. */
import { clamp, mix, type Rand } from './synth';
import type { Voice } from './voice';

const STEP = 2048;
export type Colour = 'white' | 'brown';

/** Fills `out` with noise that runs seamlessly from its end back to its start. */
export function* noise(out: Float32Array, rate: number, colour: Colour, rand: Rand): Generator<void, void> {
  const n = out.length, lap = Math.min(n >> 1, Math.round(rate * 0.25)), leak = colour === 'brown' ? Math.exp((-2 * Math.PI * 18) / rate) : 0;
  // Brown noise is what is left of white when it forgets slowly; both come out at an RMS of about 0.2.
  const step = colour === 'brown' ? 0.35 * Math.sqrt(1 - leak * leak) : 0.35, head = new Float32Array(lap);
  let y = 0;
  for (let i = -4 * STEP; i < n + lap; i++) {
    y = leak * y + step * (rand() * 2 - 1);
    // What would come after the end is laid over the beginning, as loud together as either alone.
    if (i >= n) { const x = (i - n) / lap, k = i - n; out[k] = head[k]! * Math.sin((x * Math.PI) / 2) + y * Math.cos((x * Math.PI) / 2); }
    else if (i >= 0) { out[i] = y; if (i < lap) head[i] = y; }
    if (i % STEP === 0) yield;
  }
}

export type Room = NonNullable<Voice['room']>;
export const roomSeconds = (r: Room): number => clamp(r.seconds, 0.15, 4.5);

/** One ear's impulse response: a few early reflections, then a tail that darkens as it dies. Its energy is 1. */
export function* echo(out: Float32Array, rate: number, room: Room, rand: Rand): Generator<void, void> {
  const n = out.length, seconds = roomSeconds(room), tone = clamp(room.tone ?? 0.5, 0, 1), wait = Math.round(rate * (0.004 + 0.008 * Math.min(1, seconds / 2)));
  const bright = mix(1800, 11000, tone), dark = mix(350, 2400, tone);
  let y = 0, h = 0, energy = 0, keep = 0;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    if (i % 64 === 0) { keep = Math.exp((-2 * Math.PI * bright * (dark / bright) ** Math.sqrt(x)) / rate); if (i % STEP === 0) yield; }
    // Louder as it darkens, or the tail would seem to end early; without its lowest octaves, or it booms.
    y = keep * y + Math.sqrt(1 - keep * keep) * (rand() * 2 - 1);
    h += 0.016 * (y - h);
    out[i] = i < wait ? 0 : (y - h) * 10 ** (-3 * x) * Math.min(1, (i - wait) / (0.012 * rate) + 0.15) * (1 - x);
  }
  for (let k = 0; k < 5; k++) out[Math.min(n - 1, wait + Math.round(rate * seconds * 0.05 * rand()))]! += (rand() < 0.5 ? -1 : 1) * 1.4 * 0.75 ** k;
  for (let i = 0; i < n; i++) { energy += out[i]! ** 2; if (i % STEP === 0) yield; }
  const g = 1 / Math.sqrt(energy || 1);
  for (let i = 0; i < n; i++) { out[i]! *= g; if (i % STEP === 0) yield; }
}

/** Fast Fourier transform in place, a pass at a time; there and back again multiplies by the length. */
export function* turn(re: Float64Array, im: Float64Array, back: boolean): Generator<void, void> {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) { const r = re[i]!, m = im[i]!; re[i] = re[j]!; im[i] = im[j]!; re[j] = r; im[j] = m; }
  }
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), w = ((back ? 2 : -2) * Math.PI) / n;
  yield;
  for (let k = 0; k < n / 2; k++) { cos[k] = Math.cos(w * k); sin[k] = Math.sin(w * k); if (k % 16384 === 0) yield; }
  for (let half = 1, stride = n / 2; half < n; half *= 2, stride /= 2) {
    for (let k = 0, since = 0; k < half; k++) {
      const c = cos[k * stride]!, d = sin[k * stride]!;
      for (let u = k; u < n; u += 2 * half) {
        const v = u + half, r = re[v]! * c - im[v]! * d, m = re[v]! * d + im[v]! * c;
        re[v] = re[u]! - r; im[v] = im[u]! - m; re[u]! += r; im[u]! += m;
      }
      if ((since += stride) >= 16384) { since = 0; yield; }
    }
  }
}
