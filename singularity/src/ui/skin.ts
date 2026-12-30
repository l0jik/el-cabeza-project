/** Dresses the interface in a world's colours and type. */
import type { World } from '../scene/world';

export function wear({ skin: s }: World): void {
  const { style } = document.documentElement, put = (k: string, v: string) => style.setProperty(`--${k}`, v);
  for (const k of ['page', 'ink', 'soft', 'panel', 'line', 'accent', 'dark', 'light', 'display', 'text'] as const) put(k, s[k]);
  put('on-accent', s.onAccent);
  put('radius', `${s.radius}px`);
  put('title-weight', String(s.title?.weight ?? 600));
  put('title-track', s.title?.tracking ?? '-0.02em');
  put('title-case', s.title?.upper ? 'uppercase' : 'none');
  put('title-style', s.title?.italic ? 'italic' : 'normal');
  document.documentElement.classList.toggle('plated', !!s.plate);
  put('warn', s.scheme === 'dark' ? '#ff8364' : '#c2321b');
  style.colorScheme = s.scheme;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', s.page);
}
