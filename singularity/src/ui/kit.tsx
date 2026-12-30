/** The few controls everything is made of. */
import type { ComponentChildren, RefObject, TargetedKeyboardEvent, TargetedPointerEvent } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '../i18n';
import { Icon } from './icons';
import { app } from './app-context';

const tick = (on?: boolean) => app().sound.tick(on);

export interface ButtonProps {
  children?: ComponentChildren;
  icon?: string;
  /** Spoken, and shown as a tooltip, where there is no text. */
  label?: string;
  kind?: 'solid' | 'line' | 'bare' | 'danger';
  size?: 'small' | 'large';
  on?: boolean;
  disabled?: boolean;
  shortcut?: string;
  onClick(): void;
  class?: string;
  buttonRef?: RefObject<HTMLButtonElement>;
}

export function Button({ children, icon, label, kind = 'line', size, on, disabled, shortcut, onClick, class: cls = '', buttonRef }: ButtonProps) {
  return (
    <button
      ref={buttonRef} type="button" class={`btn ${kind} ${size ?? ''} ${children ? '' : 'square'} ${cls}`} aria-label={children ? undefined : label}
      data-tip={children ? undefined : [label, shortcut].filter(Boolean).join('  ')} aria-pressed={on} disabled={disabled} onClick={() => { tick(); onClick(); }}
    >
      {icon && <Icon name={icon} />}
      {children && <span>{children}</span>}
    </button>
  );
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly { value: T; label: string; swatch?: string }[]; onChange(v: T): void }) {
  const at = Math.max(0, options.findIndex((o) => o.value === value));
  const move = (e: TargetedKeyboardEvent<HTMLDivElement>) => {
    const by = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const next = (at + by + options.length) % options.length;
    onChange(options[next]!.value);
    (e.currentTarget.children[next + 1] as HTMLElement).focus();
  };
  return (
    <div class="segmented" role="radiogroup" aria-label={label} style={{ '--n': options.length, '--at': at }} onKeyDown={move}>
      <i aria-hidden="true" />
      {options.map((o) => (
        <button type="button" role="radio" aria-checked={o.value === value} tabIndex={o.value === value ? 0 : -1} key={o.value} onClick={() => { if (o.value !== value) { tick(); onChange(o.value); } }}>
          {o.swatch && <b class="dot" style={{ background: o.swatch }} />}{o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ label, text, on, disabled, onChange, children }: { label: string; text?: string; on: boolean; disabled?: boolean; onChange(on: boolean): void; children?: ComponentChildren }) {
  return (
    <div class={`row switch-row ${disabled ? 'off' : ''}`}>
      <label>
        <span class="row-text"><b>{label}</b>{text && <small>{text}</small>}</span>
        <input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => { tick(e.currentTarget.checked); onChange(e.currentTarget.checked); }} />
        <i class="track" aria-hidden="true" />
      </label>
      {on && children && <div class="sub">{children}</div>}
    </div>
  );
}

export function Field({ label, text, children }: { label: string; text?: string | undefined; children: ComponentChildren }) {
  return <div class="field"><span class="row-text"><b>{label}</b>{text && <small>{text}</small>}</span>{children}</div>;
}

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange(n: number): void }) {
  const go = (n: number) => { tick(n > value); onChange(n); };
  return (
    <div class="stepper" role="group" aria-label={label}>
      <button type="button" aria-label={t('Fewer')} disabled={value <= min} onClick={() => go(value - 1)}><Icon name="minus" /></button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={t('More')} disabled={value >= max} onClick={() => go(value + 1)}><Icon name="plus" /></button>
    </div>
  );
}

export function Slider({ label, value, onChange }: { label: string; value: number; onChange(n: number): void }) {
  return (
    <label class="slider"><span>{label}</span>
      <input type="range" min={0} max={100} value={Math.round(value * 100)} style={{ '--v': value }} aria-valuetext={value ? `${Math.round(value * 100)}%` : t('off')} onInput={(e) => onChange(Number(e.currentTarget.value) / 100)} />
      <output>{value ? Math.round(value * 100) : t('off')}</output>
    </label>
  );
}

let opener: HTMLElement | null = null;

/** Keeps the keyboard inside, gives focus back afterwards, and closes on Escape. */
export function useModal(ref: RefObject<HTMLElement | null>, close: () => void): void {
  const last = useRef(close);
  last.current = close;
  useLayoutEffect(() => {
    const now = document.activeElement as HTMLElement | null, el = ref.current!, before = now && now !== document.body && !el.contains(now) ? now : null;
    if (before && !before.closest('[aria-modal]')) opener = before;
    if (!el.contains(document.activeElement)) (el.querySelector<HTMLElement>('[data-first]') ?? el).focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); last.current(); return; }
      if (e.key !== 'Tab') return;
      const all = [...el.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea, a[href], [tabindex="0"]')].filter((x) => x.offsetParent && x.tabIndex >= 0);
      const first = all[0], end = all.at(-1), now = document.activeElement;
      if (!first || !end) return;
      if (e.shiftKey && (now === first || now === el)) { e.preventDefault(); end.focus(); } else if (!e.shiftKey && now === end) { e.preventDefault(); first.focus(); }
    };
    el.addEventListener('keydown', key);
    return () => {
      el.removeEventListener('keydown', key);
      // Once the page behind can take the focus again: to where this was opened from, or where the first of a row of sheets was.
      setTimeout(() => {
        const free = (x: HTMLElement | null) => x?.isConnected && !x.closest('[inert]');
        if (document.activeElement !== document.body && document.activeElement?.isConnected) return;
        const back = free(before) ? before : free(opener) ? opener : null;
        if (back && (back.closest('[aria-modal]') || !document.querySelector('[aria-modal]'))) back.focus({ preventScroll: true });
      });
    };
  }, []);
}

export function Sheet({ title, onClose, children, foot, wide, tools }: { title: string; onClose(): void; children: ComponentChildren; foot?: ComponentChildren; wide?: boolean; tools?: ComponentChildren }) {
  const ref = useRef<HTMLElement>(null), drag = useRef<{ y: number; at: number } | null>(null);
  useModal(ref, onClose);
  // On a phone the sheet can be pulled away by its head.
  const down = (e: TargetedPointerEvent<HTMLElement>) => { if (matchMedia('(max-width: 640px)').matches && !(e.target as HTMLElement).closest('button')) { drag.current = { y: e.clientY, at: e.timeStamp }; e.currentTarget.setPointerCapture(e.pointerId); } };
  const move = (e: TargetedPointerEvent<HTMLElement>) => { if (drag.current) ref.current!.style.transform = `translateY(${Math.max(0, e.clientY - drag.current.y)}px)`; };
  const up = (e: TargetedPointerEvent<HTMLElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const far = e.clientY - d.y;
    if (far > 120 || (far > 30 && far / (e.timeStamp - d.at) > 0.5)) onClose(); else ref.current!.style.transform = '';
  };
  return (
    <div class="scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section class={`sheet ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref} data-panel>
        <header onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <h2>{title}</h2>{tools}<Button icon="close" label={t('Close')} kind="bare" onClick={onClose} />
        </header>
        <div class="sheet-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </section>
    </div>
  );
}

/** A small window in the middle, over everything. */
export function Card({ class: cls = '', role = 'dialog', label, onClose, children }: { class?: string; role?: 'dialog' | 'alertdialog'; label: string; onClose(): void; children: ComponentChildren }) {
  const ref = useRef<HTMLElement>(null);
  useModal(ref, onClose);
  return (
    <div class="scrim centre" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section class={`card ${cls}`} role={role} aria-modal="true" aria-label={label} tabIndex={-1} ref={ref}>{children}</section>
    </div>
  );
}

export function Question({ title, text, yes, no, danger, onYes, onNo }: { title: string; text?: string; yes: string; no: string; danger?: boolean; onYes(): void; onNo(): void }) {
  return (
    <Card class="question" role="alertdialog" label={title} onClose={onNo}>
      <h2>{title}</h2>{text && <p>{text}</p>}
      <div class="actions"><Button onClick={onNo}>{no}</Button><Button kind={danger ? 'danger' : 'solid'} onClick={onYes}>{yes}</Button></div>
    </Card>
  );
}

/** Copies text and says so on the button for a moment. */
export function Copy({ text, children }: { text: () => string; children: ComponentChildren }) {
  const [done, setDone] = useState<boolean | null>(null);
  useEffect(() => { if (done === null) return; const id = setTimeout(() => setDone(null), 2500); return () => clearTimeout(id); }, [done]);
  return (
    <Button icon={done ? 'check' : 'copy'} onClick={() => { navigator.clipboard?.writeText(text()).then(() => setDone(true), () => setDone(false)) ?? setDone(false); }}>
      {done === null ? children : done ? t('Copied') : t("Couldn't copy")}
    </Button>
  );
}
