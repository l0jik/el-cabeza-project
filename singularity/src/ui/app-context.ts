/** The one session, and which sheet is open. The interface has no other global state. */
import { signal } from '@preact/signals';
import type { Session } from '../app/session';

export type SheetName = 'menu' | 'custom' | 'game' | 'worlds' | 'woods' | 'settings' | 'moves' | 'rules' | 'watch' | 'end' | 'spare';
export const sheet = signal<SheetName | null>(null);
/** Something in the rules to open at: a rule, a piece. */
export const rulesAt = signal<string | null>(null);
export const openRules = (at: string | null = null): void => { rulesAt.value = at; sheet.value = 'rules'; };

let session: Session;
export const provide = (s: Session): void => { session = s; };
export const app = (): Session => session;
