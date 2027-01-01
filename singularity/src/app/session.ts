/**
 * One player's sitting: the game on the board, whoever plays the other side, what is
 * selected, and what the interface should say. The rules live in Match, the picture in
 * Stage; this decides who may do what, when.
 */
import { sidesOf } from './woods';
import { batch, computed, signal } from '@preact/signals';
import { LEVELS, type Level } from '../ai/levels';
import { Brains, Cancelled } from '../ai/client';
import type { Danger } from '../ai/worker';
import { inverseKey, isPivot, isSlide, plainKey, PIVOT_CW, PIVOT_HALF, SLIDE } from '../core/directions';
import { parseVox } from '../core/poses';
import type { Piece, Player, Ruleset } from '../core/types';
import { CLASSIC_RULES, opponentOf, piecesPerTurn } from '../core/types';
import { applyMove, Match, type Move, type Played, type Status, type Step } from '../game/match';
import { adjust, asDealt, CLASSIC_OPTIONS, isClassic, normalise, resolve, rulesKey, type GameOptions, type Start } from '../game/options';
import { decodeReplay, encodeMatch, loadMatch, replayMatch, saveMatch } from '../game/record';
import * as SO from '../game/setout';
import { isWalk, walksOf, type Walk } from '../game/walks';
import { whyNoMove, whyNotCorner, whyNotSlide, type Reason } from '../game/whynot';
import type { Sounds } from '../audio/sounds';
import type { Grip, Hands } from '../interaction/gestures';
import { AMBER, Cues, RED } from '../scene/cues';
import { CUBE, Q } from '../scene/layout';
import { moveOn, pick, pieceAt, squareAt } from '../scene/picker';
import { durationOf } from '../scene/motion';
import type { Box, Pose, View } from '../scene/rig';
import type { Stage } from '../scene/stage';
import { plain, set, settings, store } from './settings';
import { oldLastGame } from './heirlooms';
import type { RoomObject, World, WorldOption } from '../scene/world';

export type Phase = 'setup' | 'setout' | 'play' | 'over' | 'replay';
export interface TurnInfo { player: Player; left: number; budget: number; steps: number; turn: number }
export type Note =
  | { kind: 'whynot'; id: string; reason: Reason; crush: boolean; at: { x: number; y: number; z: number } }
  | { kind: 'hold'; left: number }
  | { kind: 'unused'; left: number }
  | { kind: 'text'; text: string };
export interface Ring { t: number; x: number; y: number; touch: boolean }
export interface Playback { step: number; total: number; playing: boolean; speed: number; turn: number; turns: number }

const MIX = 'singularity:mix', SAVE = 'singularity:game', SAVED_BY = 'singularity:game-options', PLAIN_SAVE = 'singularity:plain', PLAIN_LAST = 'singularity:plain-last', LAST = 'singularity:last';
/** The computer's pieces should be seen to be chosen, not just jump. */
const AI_PAUSE = 500;
const LEARN_MS = 1500, HOLD_MS = 650;
export const SPEEDS = [0.5, 1, 1.5, 2, 4] as const;

/** Has it any law the plain game hasn't? (The two about shoving mean nothing by themselves.) */
const nova = (r: Ruleset): boolean => Object.entries(r.laws).some(([law, on]) => on && law !== 'shoveOnRolls' && law !== 'shoveOwn');
const cubesOf = (p: Piece): number => (p.vox ? parseVox(p.vox).length : p.w * p.h * p.z);
const rest = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class Session implements Hands {
  readonly phase = signal<Phase>('setup');
  readonly status = signal<Status>({ kind: 'playing' });
  readonly turn = signal<TurnInfo>({ player: 'light', left: 2, budget: 2, steps: 0, turn: 0 });
  readonly selected = signal<Piece | null>(null);
  readonly thinking = signal(false);
  readonly note = signal<Note | null>(null);
  readonly danger = signal<Danger | null>(null);
  /** The player has seen the alert and put it away; a badge brings it back. */
  readonly quieted = signal(false);
  /** The turn is over but would leave the Cabeza to be crushed: it waits for a yes. */
  readonly held = signal(false);
  readonly ring = signal<Ring | null>(null);
  readonly canUndo = signal(false);
  readonly canRedo = signal(false);
  readonly moving = signal(false);
  /** The attack the alert speaks of is being acted out. */
  readonly showing = signal(false);
  readonly rules = signal<Ruleset>(CLASSIC_RULES);
  readonly pieces = signal<readonly Piece[]>([]);
  readonly world = signal<World | null>(null);
  readonly loading = signal(false);
  readonly setOut = signal<SO.SetOut | null>(null);
  readonly setOutPick = signal<string | null>(null);
  readonly setOutTrouble = signal<Extract<SO.Readiness, { ok: false }> | null>(null);
  readonly playback = signal<Playback | null>(null);
  readonly controlsHidden = signal(false);
  /** What in the room is under the pointer. */
  readonly object = signal<RoomObject | null>(null);
  /** Opens what a thing in the room stands for; the interface sets this. */
  opens: (what: 'rules' | 'worlds' | 'sound') => void = () => {};
  readonly focus = signal(false);
  readonly view = signal<View | null>('player');
  readonly failure = signal<string | null>(null);
  readonly custom = computed(() => !isClassic(settings.value.options));
  /** Two people share the board, or it is this side against the computer. */
  readonly you = computed<Player | null>(() => (settings.value.computer ? opponentOf(settings.value.computer) : null));

  match: Match;
  readonly brains = new Brains();
  #cues = new Cues();
  /** Rises whenever whatever was going on no longer matters. */
  #epoch = 0;
  /** The alert that was put away: of this game and turn, about these attackers. Any other is news. */
  #putAway: { match: Match; key: string } | null = null;
  #queued: { kind: 'move'; key: number } | { kind: 'end' } | null = null;
  #landed = 0;
  /** A piece is on its way over several squares, asked for by one tap. */
  #walking = false;
  #hover: string | null = null;
  #setOutUndo: SO.SetOut[] = [];
  #replaySteps: { step: Step; turn: number }[] = [];
  #replaying = 0;
  #noteTimer = 0;
  /** What stands on the board before a game. */
  #deal: Start;

  constructor(readonly stage: Stage, readonly sound: Sounds) {
    // Rules kept from last time may be ones whose pieces never fitted.
    try { this.#deal = resolve(settings.value.options, Math.random); } catch { set({ options: CLASSIC_OPTIONS }); this.#deal = resolve(CLASSIC_OPTIONS, Math.random); }
    this.#noteSquares();
    this.match = new Match({ ...this.#deal, first: settings.value.first });
    stage.rig.standing = () => this.#standing();
    this.#sync();
  }

  // --------------------------------------------------------------- the world

  /** A setting of this world alone, changed and kept. */
  setOfWorld(o: WorldOption, value: string): void {
    o.set(value);
    set({ worldOptions: { ...settings.value.worldOptions, [`${this.world.value!.id}.${o.id}`]: value } });
    this.stage.shade(); this.stage.wake(1);
  }

  async enter(world: World): Promise<void> {
    const turn = ++this.#entering, rules = this.match.rules;
    this.loading.value = true;
    try {
      if (!(await this.stage.enter(world, rules))) return;
      this.#board = rules;
      this.#cues.dispose();
      this.#cues = new Cues();
      this.#cues.heightAt = this.stage.worldScene?.heightAt?.bind(this.stage.worldScene);
      this.stage.scene.add(this.#cues.root);
      const first = !this.world.value;
      this.world.value = world;
      if (!world.apart) set({ world: world.id });
      this.sound.setVoice(world.voice);
      for (const o of this.stage.worldScene?.options ?? []) { const v = settings.value.worldOptions[`${world.id}.${o.id}`]; if (v !== undefined) o.set(v); }
      // Another board may have been chosen while this one was being built.
      if (this.match.rules !== rules) this.#fitBoard();
      this.#redraw();
      const { rig, layout } = this.stage, inRoom = this.view.value === 'room';
      if (first || this.phase.value === 'setup') rig.show('player', this.#viewer, first ? 'cut' : 'ease');
      // Whoever was looking at the old room, not at the board, would find nothing there.
      else if (inRoom || Math.hypot(rig.goal.x, rig.goal.z) > layout.span / 2) this.look(inRoom && world.camera?.room ? 'room' : 'player');
      // A view nobody has touched becomes the new world's own.
      else if (this.view.value && !rig.touched && this.phase.value !== 'setout') rig.show(this.view.value, this.you.value ? this.#viewer : this.#seat, 'ease');
      // After a game, or in a replay, nobody waits for a first turn.
      if (this.phase.value === 'play' || this.phase.value === 'setup') this.stage.worldScene?.onTurn?.(this.phase.value === 'play' ? this.match.player : null);
      this.stage.worldScene?.setFocus?.(this.focus.value);
      void this.stage.warm();
    } catch (e) {
      console.error(e);
      this.failure.value = 'world';
    } finally { if (turn === this.#entering) this.loading.value = false; }
  }
  #entering = 0;

  #redraw(): void {
    this.stage.table?.setPieces(this.#shown());
    this.#marks();
    this.stage.wake();
  }

  #shown(): readonly Piece[] {
    const so = this.setOut.value;
    return this.phase.value === 'setout' && so ? [...so.pieces, ...this.#benched(so)] : this.pieces.value;
  }

  /** The room all of it takes up. While pieces are set out, the row in front of the player's edge belongs to it, empty or not. */
  #standing(): Box[] {
    const { layout } = this.stage, shown = this.#shown(), boxes: Box[] = shown.map((p) => layout.box(p)), so = this.phase.value === 'setout' ? this.setOut.value : null;
    if (so) {
      const deep = Math.max(...shown.filter((p) => p.owner === so.side).map((p) => p.h)), X = layout.slabX / 2, a = so.side === 'light' ? layout.rows + 0.95 : -0.95 - deep;
      boxes.push([-X, 0, layout.z(a), X, CUBE, layout.z(a + deep)]);
    }
    return boxes;
  }

  get #viewer(): Player {
    return this.you.value ?? (this.phase.value === 'setup' ? settings.value.first : this.phase.value === 'replay' ? this.match.first : this.match.player);
  }

  // ------------------------------------------------------------ before a game

  /** What stands on the board, for whoever changes the options. */
  get start(): Start { return this.#deal; }

  /** Applies a change of rules. Only between games. Whatever can stay where it stands on the board does. */
  configure(options: GameOptions): void {
    const { opening, openingDepth } = settings.value.options;
    // Another way of setting the pieces out sets them out anew.
    if (options.opening !== opening || options.openingDepth !== openingDepth) this.#anew = true;
    set({ options });
    // Dealing a crowded board can take a moment, so a run of changes is dealt once.
    clearTimeout(this.#dealing);
    if (this.phase.value === 'setup') this.#dealing = window.setTimeout(() => { if (this.phase.value === 'setup') this.deal(this.#anew); }, 180);
  }
  #dealing = 0;
  #anew = false;

  setLevel(level: Level): void { set({ level }); if (this.thinking.value) this.#next(); }

  /** Lays out a fresh board for the options as they are, or brings the one there is up to them. */
  deal(anew = true): void {
    this.#stop();
    clearTimeout(this.#dealing);
    this.#dealing = 0;
    const { options } = settings.value;
    try { this.#deal = anew ? resolve(options, Math.random) : adjust(options, this.#deal, Math.random); } catch { this.failure.value = 'fit'; return; }
    this.#anew = false;
    this.#noteSquares();
    this.failure.value = null;
    this.match = new Match({ ...this.#deal, first: settings.value.first });
    batch(() => { this.phase.value = 'setup'; this.setOut.value = null; this.playback.value = null; this.controlsHidden.value = false; this.#sync(); });
    this.#fitBoard();
    this.#redraw();
    this.stage.worldScene?.onTurn?.(null);
  }

  /** The options say where the rolled squares are: where they ended up. */
  #noteSquares(): void {
    const { options } = settings.value, dealt = asDealt(options, this.#deal.rules);
    if (dealt !== options) set({ options: dealt });
  }

  #fitBoard(): void {
    const r = this.match.rules, key = (b: Ruleset) => JSON.stringify([b.rows, b.cols, b.blackHoles, b.missing]);
    if (!this.stage.table || !this.#board) return;
    if (key(this.#board) !== key(r)) {
      this.stage.setBoard(r);
      this.stage.rig.frame(this.view.value ?? 'player', this.#viewer, 'ease');
    }
    // Some boards have the name of the game printed on them, and it goes by the laws as well.
    else if (nova(this.#board) !== nova(r)) this.stage.setBoard(r);
    this.#board = r;
  }
  /** The board the world was last built or changed for. */
  #board: Ruleset | null = null;

  /** The plain game, ready to start. */
  playClassic(): void { this.#propose(CLASSIC_OPTIONS); }
  /** Cabeza Nova by the rules proposed, ready to start. */
  playNova(options: GameOptions): void { this.#propose(options); store.set(MIX, rulesKey(options)); }
  /** Rules of the player's own making, not only proposed, are kept among the recent ones. */
  #propose(next: GameOptions): void {
    const { options, recent } = settings.value, key = rulesKey(options);
    if (!isClassic(options) && key !== store.get(MIX)) set({ recent: [options, ...recent.filter((o) => rulesKey(o) !== key)].slice(0, 6) });
    set({ options: next });
    this.deal();
  }

  setFirst(first: Player): void {
    set({ first });
    if (this.phase.value === 'setup') { this.deal(this.#anew); this.stage.rig.frame('player', this.#viewer, 'glide'); this.stage.wake(); }
  }

  setComputer(computer: Player | null): void {
    set({ computer });
    if (this.phase.value === 'setup') { this.deal(this.#anew); this.stage.rig.frame('player', this.#viewer, 'glide'); this.stage.wake(); } else if (this.phase.value === 'play') { this.#stop(); this.#sync(); this.#redraw(); this.#next(); }
  }

  begin(): void {
    if (this.phase.value !== 'setup') return;
    if (this.#dealing) { this.deal(this.#anew); if (this.failure.value) return; }
    const o = settings.value.options;
    if (o.opening === 'byHand') { this.#startSetOut(); return; }
    this.#beginWith(this.#deal);
  }

  #beginWith(deal: { rules: Ruleset; pieces: readonly Piece[] }): void {
    this.sound.unlock();
    const { options, recent, first } = settings.value;
    if (!isClassic(options)) set({ recent: [options, ...recent.filter((o) => rulesKey(o) !== rulesKey(options))].slice(0, 6) });
    this.match = new Match({ ...deal, first });
    batch(() => { this.phase.value = 'play'; this.setOut.value = null; this.#sync(); });
    this.#redraw();
    this.look(plain.value ? 'player' : 'top');
    this.#next();
  }

  /** The plain game, begun at once, or gone on with. */
  playPlain(resume = false): void {
    plain.value = true;
    if (resume && this.resume()) return;
    this.deal();
    this.begin();
  }
  /** Ends it where it stands, and with it all that was different. */
  leavePlain(): void {
    store.set(PLAIN_SAVE, null);
    this.#stop();
    plain.value = false;
    this.deal();
  }

  /** Back to choosing, with the same rules. */
  newGame(): void {
    store.set(SAVE, null);
    this.deal();
    this.look('player');
  }

  /** The same again, from a fresh start. */
  playAgain(): void { this.deal(); this.begin(); }

  // --------------------------------------------------------- placing by hand

  #startSetOut(): void {
    const { rules, pieces } = this.#deal, { options } = settings.value;
    const side = this.you.value ?? settings.value.first, so = SO.startSetOut(rules, pieces, side, options.openingDepth === 'half');
    this.#setOutUndo = [];
    batch(() => { this.phase.value = 'setout'; this.setOut.value = so; this.setOutPick.value = null; this.setOutTrouble.value = null; });
    this.#redraw();
    this.view.value = null;
    this.#viewSetOut('glide');
  }
  /** Half from above, with the row in front of the player's edge. */
  #viewSetOut(how: 'glide' | 'ease'): void {
    const { rig } = this.stage, { side } = this.setOut.value!, theta = side === 'dark' ? Math.PI : 0;
    rig.go(rig.handheld ? rig.fill(theta, 0.5) : { ...rig.viewPose('player', side), phi: 0.5, radius: rig.fit(theta, 0.5, 0.86) * 1.12 }, how);
    rig.touched = false;
    this.stage.wake();
  }

  get canRestoreSetOut(): boolean { const so = this.setOut.value; return !!so && SO.canRestore(this.#deal.rules, so, settings.value.lastSetOut); }
  get canUndoSetOut(): boolean { return this.#setOutUndo.length > 0; }

  editSetOut(act: 'undo' | 'standard' | 'last' | 'turn' | 'half' | 'home' | 'putBack'): void {
    const so = this.setOut.value, r = this.#deal.rules, id = this.setOutPick.value;
    if (!so) return;
    if (act === 'undo') { const last = this.#setOutUndo.pop(); if (last) this.#setSetOut(last, false); return; }
    const next = act === 'standard' ? SO.startSetOut(r, this.#deal.pieces, so.side, so.half)
      : act === 'last' ? SO.restore(r, so, settings.value.lastSetOut)
        : act === 'half' || act === 'home' ? SO.setHalf(r, so, act === 'half')
          : id && act === 'turn' ? SO.turn(r, so, id) : id && act === 'putBack' ? SO.putBack(r, so, id) : null;
    if (next) this.#setSetOut(next); else this.sound.refuse();
  }

  #setSetOut(so: SO.SetOut, remember = true): void {
    if (remember && this.setOut.value) this.#setOutUndo.push(this.setOut.value);
    batch(() => { this.setOut.value = so; this.setOutTrouble.value = null; });
    this.#redraw();
    this.#keepInSight();
  }

  /** Pieces waiting beside the board stand in a row in front of the player's edge. */
  #benched(so: SO.SetOut): Piece[] {
    const { rows, cols } = this.#deal.rules;
    let along = 0;
    const wide = so.bench.reduce((n, p) => n + p.w + 0.45, -0.45), start = (cols - wide) / 2;
    return so.bench.map((p) => {
      const at = start + along;
      along += p.w + 0.45;
      return so.side === 'light' ? { ...p, col: at, row: rows + 0.95 } : { ...p, col: cols - at - p.w, row: -0.95 - p.h };
    });
  }

  finishSetOut(): boolean {
    const so = this.setOut.value;
    if (!so) return false;
    const ready = SO.readiness(this.#deal.rules, so);
    if (!ready.ok) { this.setOutTrouble.value = ready; this.sound.refuse(); this.#marks(); this.stage.wake(); return false; }
    set({ lastSetOut: SO.keep(this.#deal.rules, so) });
    this.#cues.clear('zone');
    this.#beginWith({ rules: this.#deal.rules, pieces: so.pieces });
    return true;
  }

  leaveSetOut(): void { this.deal(false); this.look('player'); }

  // ------------------------------------------------------------- the turn

  /** Is it a person's turn, with nothing in the way? */
  get #mine(): boolean { return this.phase.value === 'play' && this.match.playing && this.match.player !== settings.value.computer && !this.held.value; }
  get #free(): boolean { return this.#mine && !this.moving.value; }

  /** Is there a move of a person's to go back to? */
  get #undoable(): boolean {
    const m = this.match, foe = settings.value.computer;
    return m.canUndo && (!foe || (m.steps.length > 0 && m.player !== foe) || m.turns.some((t) => t.player !== foe && t.steps.length > 0));
  }

  /** Copies what the interface shows out of the match. */
  #sync(): void {
    const m = this.match;
    batch(() => {
      this.rules.value = m.rules;
      this.pieces.value = m.pieces;
      this.status.value = m.status;
      this.turn.value = { player: m.player, left: m.left, budget: m.budget, steps: m.steps.length, turn: m.turns.length };
      this.canUndo.value = this.#undoable;
      this.canRedo.value = m.canRedo;
      const s = this.selected.value;
      if (s) this.selected.value = m.piece(s.id) ?? null;
    });
    this.#makeRoom();
    this.#keepInSight();
  }

  /** Where a view fills the screen, nothing that stands on the board gets out of it, unless the player has a view of their own. */
  #keepInSight(): void {
    const v = this.view.value, { rig } = this.stage;
    if (v) { if (rig.keepInSight(v, this.#side)) this.stage.wake(); }
    // Pieces taken off the board to be set out may stand in a row that is wider than it.
    else if (this.setOut.value && rig.handheld && !rig.touched && rig.covered()) this.#viewSetOut('ease');
  }

  /** Steps back while an arm hangs out past the edge, unless the player has a view of their own. */
  #makeRoom(): void {
    const { rows, cols } = this.match.rules, { rig } = this.stage, v = this.view.value;
    const over = this.match.pieces.reduce((n, p) => Math.max(n, -p.row, -p.col, p.row + p.h - rows, p.col + p.w - cols), 0) * Q;
    if (over === rig.over) return;
    rig.over = over;
    if (v && !rig.touched && !rig.handheld && this.phase.value === 'play') { rig.show(v, this.you.value ?? this.#seat, 'ease'); this.stage.wake(); }
  }

  /** Forgets the move the keyboard was on: nothing may play it later unasked. */
  #unaim(): void {
    const a = this.aimed.peek();
    if (!a) return;
    if (plain.value) this.stage.table?.lean(a.move.id, null);
    this.aimed.value = null;
  }

  select(id: string | null): void {
    this.#unaim();
    const p = id ? this.match.piece(id) ?? null : null;
    if (p?.id !== this.selected.value?.id) this.selected.value = p;
    this.#say(null);
    if (p && this.#mine && settings.value.whyNot && !this.match.canMove(p.id) && this.match.mayUse(p.id)) this.#explain(p, whyNoMove(this.match.position, p.id, this.match.left, this.match.turns.length));
    this.#marks();
  }

  #walksFor: { id: string; pieces: readonly Piece[]; steps: number; walks: Walk[] } | null = null;
  /** Everywhere the chosen piece can get to this turn in several steps. Worked out once for each board. */
  #walks(id: string): Walk[] {
    const m = this.match, was = this.#walksFor;
    if (was && was.id === id && was.pieces === m.pieces && was.steps === m.steps.length) return was.walks;
    const walks = walksOf(m, id);
    this.#walksFor = { id, pieces: m.pieces, steps: m.steps.length, walks };
    return walks;
  }

  /** The moves on offer as markers: rolls, steps and turns. Slides are drags, unless no roll lands there. */
  #offered(id: string): Move[] {
    const moves = this.match.moves(id), spots = new Set(moves.filter((m) => !isSlide(m.key)).map((m) => `${m.to.row},${m.to.col},${m.to.w},${m.to.h}`));
    return moves.filter((m) => !isSlide(m.key) || (!spots.has(`${m.to.row},${m.to.col},${m.to.w},${m.to.h}`)));
  }

  #marks(): void {
    const { table, layout } = this.stage;
    if (!table) return;
    const id = this.selected.value?.id ?? (this.match.steps.length ? null : this.#hover);
    if (this.phase.value === 'setout') { this.#zone(); return; }
    this.#cues.clear('zone');
    table.markers.shown = settings.value.marks;
    // Only once a piece is chosen: resting the pointer on one shows just its next step.
    table.markers.show(id && this.#free ? [...this.#offered(id), ...(this.selected.value ? this.#walks(id) : [])] : [], layout, this.selected.value !== null);
    // In the plain game only the piece in the player's own hand is told apart, and barely.
    table.highlight((x) => (plain.value ? (x === this.selected.value?.id && this.#mine ? 1 : 0) : x === this.selected.value?.id ? 2 : x === this.#hover && this.#free ? 1 : 0));
    const d = this.danger.value;
    if (d && d.threats.length && (this.#mine || this.held.value) && !this.quieted.value) {
      const cabezas = this.match.pieces.filter((p) => d.threats.some((t) => t.cabeza === p.id));
      this.#cues.danger(d.lines, cabezas, Object.values(d.escapes).flat(), layout);
    } else this.#cues.clear('danger');
    this.stage.wake();
  }

  setMarks(marks: 'all' | 'next' | 'none'): void { set({ marks }); this.#marks(); }

  #zone(): void {
    const so = this.setOut.value, { layout, table } = this.stage;
    if (!so || !table) return;
    const id = this.setOutPick.value, bad = this.setOutTrouble.value;
    table.markers.show([], layout);
    table.highlight((x) => (x === id ? 2 : bad?.ids.includes(x) ? 1 : 0));
    const [from, to] = SO.zoneRows(so.side, so.half, layout.rows), list = [];
    const dots = new Set((id ? SO.targets(this.#deal.rules, so, id) : []).map((s) => `${s.row},${s.col}`));
    for (let row = from; row < to; row++) for (let col = 0; col < layout.cols; col++) list.push({ at: { row, col }, color: AMBER, alpha: dots.has(`${row},${col}`) ? 0.4 : 0.1 });
    for (const p of so.pieces) if (bad?.ids.includes(p.id)) for (let r = 0; r < p.h; r++) for (let c = 0; c < p.w; c++) list.push({ at: { row: p.row + r, col: p.col + c }, color: RED, alpha: 0.5 });
    this.#cues.squares('zone', list, layout);
    this.stage.wake();
  }

  /** Plays a move for whoever is to move, and shows it. */
  async #play(id: string, key: number, epoch: number, refund = true): Promise<Played | null> {
    const played = this.match.play(id, key, { refund });
    if (!played) return null;
    const { step } = played, { table, layout } = this.stage;
    batch(() => { this.aimed.value = null; this.moving.value = true; this.danger.value = null; this.canUndo.value = this.#undoable; });
    this.brains.stopWatching();
    this.#say(null);
    this.#landed = 0;
    table?.markers.show([], layout);
    for (const c of ['refusal', 'danger'] as const) this.#cues.clear(c);
    const cubes = cubesOf(step.from), ms = durationOf(key) / (table?.rate || 1);
    this.sound.lift(cubes, ms, isSlide(key) || step.from.type === 'cabeza');
    for (const p of step.pushes) if (!p.through) this.sound.shove(cubesOf(step.before.find((q) => q.id === p.id)!), ms);
    this.stage.wake();
    await table?.play(step);
    if (epoch !== this.#epoch) return null;
    // The world was changed on the way: the new one has yet to hear of this move.
    if (table !== this.stage.table) { this.#sync(); this.#redraw(); }
    this.#landed = performance.now();
    if (step.crushes) this.sound.crush();
    if (step.teleports || step.pushes.some((p) => p.through)) this.sound.through();
    this.sound.land(cubes, step.to.w * step.to.h, !isSlide(key) && !isPivot(key) && step.from.type !== 'cabeza');
    this.#sync();
    this.moving.value = false;
    this.#save();
    return played;
  }

  /** A person's move, and all that follows from it. */
  act(id: string, key: number): Promise<void> { return this.#take(id, [key]); }

  /** One step after another without waiting to be asked, each a move of its own to undo. */
  async #take(id: string, keys: readonly number[]): Promise<void> {
    if (!this.#free) return;
    const epoch = this.#epoch;
    let played: Played | null = null;
    this.#walking = keys.length > 1;
    for (const key of keys) {
      const next = await this.#play(id, key, epoch);
      // Undone, or left for another game, on the way: that has taken over.
      if (epoch !== this.#epoch) return;
      if (!next) break;
      played = next;
      if (played.turnOver) break;
    }
    this.#walking = false;
    if (!played) return;
    if (this.match.status.kind === 'won') { this.#finish(); return; }
    this.selected.value = this.match.piece(id) ?? null;
    if (!played.turnOver) {
      const q = this.#queued;
      this.#queued = null;
      if (q?.kind === 'move' && this.match.find(id, q.key)) { void this.act(id, q.key); return; }
      if (q?.kind === 'end') { this.endTurn(); return; }
      this.#marks();
      this.#watch();
      return;
    }
    this.#queued = null;
    await this.#settle(epoch, played.unused);
  }

  /** Would the computer be able to crush a Cabeza if the turn ended here? */
  async #exposed(epoch: number): Promise<boolean> {
    if (!settings.value.computer || !settings.value.checkAlert || this.match.player === settings.value.computer) return false;
    const m = this.match;
    try {
      const d = await Promise.race([this.brains.danger({ rules: m.rules, pieces: m.pieces, owner: m.player, points: 0, movable: [] }), rest(900).then(() => null)]);
      if (epoch !== this.#epoch || !d?.threats.length) return false;
      batch(() => { this.quieted.value = false; this.danger.value = d; });
      return true;
    } catch { return false; }
  }

  endTurn(): void {
    if (this.phase.value !== 'play' || this.moving.value || !this.match.steps.length || this.match.player === settings.value.computer) return;
    this.#handOver('chosen', 0);
  }

  #handOver(how: 'spent' | 'chosen', unused: number): void {
    if (!this.match.endTurn(how)) return;
    this.#unaim();
    this.#putAway = null;
    batch(() => { this.held.value = false; this.danger.value = null; this.selected.value = null; this.#sync(); });
    this.#hover = null;
    this.#save();
    if (unused > 0) this.#say({ kind: 'unused', left: unused }, 3600);
    this.#next();
  }

  /** Whoever is to move: lets them. */
  #next(): void {
    const epoch = ++this.#epoch, m = this.match, { worldScene } = this.stage;
    this.thinking.value = false;
    this.#queued = null;
    this.brains.stopThinking();
    if (!m.playing) { this.#finish(); return; }
    worldScene?.onTurn?.(m.player);
    this.#marks();
    // Put back to where a turn had run out, by redo or from a saved game.
    if (m.steps.length && !m.canContinue) { void this.#settle(epoch); return; }
    if (m.player === settings.value.computer) void this.#computer(epoch);
    else { if (m.turns.length) this.sound.turn(); this.#watch(); }
  }

  /** Ends a turn that has run out, unless that would give the Cabeza away. */
  async #settle(epoch: number, unused = 0): Promise<void> {
    if (await this.#exposed(epoch)) { this.held.value = true; this.#marks(); this.sound.danger(); return; }
    if (epoch === this.#epoch) this.#handOver('spent', unused);
  }

  async #computer(epoch: number): Promise<void> {
    const m = this.match, player = m.player, began = performance.now();
    // Stopped in the middle of its turn, by a reload say: it plans whole turns, so it starts this one again.
    if (m.steps.length) { m.undoTurn(); this.#sync(); this.#redraw(); }
    this.thinking.value = true;
    try {
      const reply = await this.brains.think({
        rules: m.rules, pieces: m.pieces, player, config: LEVELS[settings.value.level], gameTurn: m.turns.length, ...m.habits(player),
      });
      if (epoch !== this.#epoch) return;
      if (!reply.steps?.length) throw new Error('no reply');
      await rest(Math.max(0, AI_PAUSE - (performance.now() - began)));
      for (const [i, s] of (reply.steps ?? []).entries()) {
        if (i) await rest(AI_PAUSE - 250);
        if (epoch !== this.#epoch) return;
        this.thinking.value = false;
        this.selected.value = m.piece(s.id) ?? null;
        if (!plain.value) this.stage.table?.highlight((x) => (x === s.id ? 2 : 0));
        const played = await this.#play(s.id, s.key, epoch, false);
        if (!played) { if (epoch === this.#epoch) throw new Error('a move the rules refuse'); return; }
        if (!m.playing) { this.#finish(); return; }
        if (played.turnOver) break;
      }
      this.#handOver('spent', 0);
    } catch (e) {
      if (e instanceof Cancelled || epoch !== this.#epoch) return;
      console.error(e);
      this.thinking.value = false;
      this.failure.value = 'computer';
    }
  }

  retryComputer(): void { this.failure.value = null; this.#next(); }

  /** Works out, in the background, what the computer could crush next. */
  #watch(): void {
    const m = this.match, epoch = this.#epoch;
    if (!settings.value.computer || !settings.value.checkAlert || !this.#mine) { this.danger.value = null; return; }
    const movable = m.pieces.filter((p) => p.owner === m.player && p.type === 'cabeza' && m.mayUse(p.id)).map((p) => p.id), at = m.pieces;
    this.brains.danger({ rules: m.rules, pieces: at, owner: m.player, points: m.left, movable }).then((d) => {
      if (epoch !== this.#epoch || at !== this.match.pieces) return;
      const some = d.threats.length > 0;
      // Once it is past, the same danger would be news again.
      if (!some) this.#putAway = null;
      batch(() => { this.quieted.value = some && this.#putAway?.match === m && this.#putAway.key === this.#alertKey(d); this.danger.value = some ? d : null; });
      if (some && !this.quieted.value) this.sound.danger();
      this.#marks();
    }, () => {});
  }

  #alertKey(d: Danger): string { return `${this.match.turns.length}|${d.threats.map((x) => `${x.attacker}>${x.cabeza}`).sort().join()}`; }

  /** Seen: the alert and its signs go, for this turn and these attackers. Not while the turn waits for an answer. */
  quietDanger(d = this.danger.value): boolean {
    if (!d || this.quieted.value || this.held.value || !this.#mine) return false;
    this.#putAway = { match: this.match, key: this.#alertKey(d) };
    // The same tap may have made a move: then the signs are gone already, and the alert is not to come back after it.
    if (d !== this.danger.value) return true;
    this.quieted.value = true;
    this.#endShow();
    this.#marks();
    return true;
  }

  recallDanger(): void { this.#putAway = null; this.quieted.value = false; this.#marks(); }

  /** Acts out what the alert is about, seen from the side, and puts everything back. */
  async showDanger(): Promise<void> {
    const lines = this.danger.value?.lines.filter((l) => l.length).slice(0, 3), { rig } = this.stage;
    if (!lines?.length || !(this.#mine || this.held.value) || this.moving.value) return;
    const run = ++this.#demo, was: Pose = { ...rig.goal }, own = rig.touched, { framed } = rig, view = this.view.value, going = () => run === this.#demo;
    batch(() => { this.moving.value = this.showing.value = true; });
    this.#backToView = () => { this.#backToView = null; if (view === this.view.value) { rig.go(was); rig.touched = own; rig.framed = framed; } };
    this.stage.table?.markers.show([], this.stage.layout);
    rig.go(this.#aside(lines[0]!));
    this.stage.wake();
    await rest(rig.reducedMotion ? 300 : 900);
    for (const line of lines) {
      let pieces = this.match.pieces;
      for (const move of line) {
        if (!going()) return;
        const before = pieces;
        pieces = applyMove(before, move);
        await this.#playShown({ ...move, before, after: pieces }, going);
        if (going()) await rest(move === line.at(-1) ? 900 : 200);
      }
      if (!going()) return;
      this.stage.table?.setPieces(this.pieces.value);
    }
    this.#endShow();
  }
  /** Rises with every attack acted out, and when one is cut short. */
  #demo = 0;
  /** Over, or enough of it: everything is back at once, and the board listens again. */
  #endShow(): void {
    if (!this.showing.value) return;
    this.#demo++;
    batch(() => { this.showing.value = this.moving.value = false; });
    this.stage.table?.setPieces(this.pieces.value);
    this.#backToView?.();
    this.#redraw();
  }
  /** While an attack is acted out: puts the view back, unless another was asked for meanwhile. */
  #backToView: (() => void) | null = null;

  /** A view across the line of attack, from whichever side is the nearer turn. */
  #aside(line: readonly Move[]): Pose {
    const { layout, rig } = this.stage, [ax, , az] = layout.rest(line[0]!.from), [bx, , bz] = layout.rest(line.at(-1)!.to);
    const across = Math.atan2(az - bz, bx - ax), turn = Math.cos(across - rig.goal.theta) < 0 ? across + Math.PI : across;
    const x = (ax + bx) / 2, z = (az + bz) / 2, s = Math.sin(turn), c = Math.cos(turn), phi = Math.min(rig.limits.maxPitch, Math.max(rig.playerPitch, 1));
    return { theta: turn, phi, radius: Math.max(rig.limits.zoomMin, 0.62 * rig.fit(turn, phi, 0.9)), x: x * c - z * s, y: 0, z: x * s + z * c };
  }

  setCheckAlert(on: boolean): void {
    set({ checkAlert: on });
    this.#putAway = null;
    if (on) this.#watch();
    else { this.danger.value = null; if (this.held.value) this.#handOver('spent', 0); }
    this.#marks();
  }

  #finish(): void {
    this.#epoch++;
    const s = this.match.status;
    batch(() => { this.thinking.value = this.moving.value = this.held.value = false; this.danger.value = null; this.selected.value = null; this.phase.value = 'over'; this.#sync(); });
    this.#marks();
    store.set(this.#slot, null);
    if (s.kind === 'won') { store.set(LAST, this.code); if (!plain.value) set({ taught: true }); }
    this.stage.worldScene?.onTurn?.(null);
    if (s.kind === 'won') { this.stage.worldScene?.onWin?.(s.winner); this.sound.win(!settings.value.computer || s.winner !== settings.value.computer); this.stage.wake(1); }
  }

  /** Stops the game where it stands. */
  endGame(): void {
    if (this.phase.value !== 'play') return;
    this.#stop();
    this.match.abandon();
    this.#finish();
    this.#redraw();
  }

  #stop(turning = false): void {
    this.sound.hush();
    this.#unaim();
    this.#rewinding = null;
    this.#epoch++;
    this.brains.stopThinking();
    this.brains.stopWatching();
    this.#queued = null;
    this.#walking = false;
    this.#replaying++;
    this.#demo++;
    batch(() => { this.thinking.value = this.moving.value = this.held.value = this.showing.value = false; this.danger.value = null; this.selected.value = null; this.ring.value = null; });
    this.#hover = null;
    this.#say(null);
    this.#backToView?.();
    if (!turning) this.stage.table?.cancel();
  }

  // ------------------------------------------------------------- taking back

  /** One step back; between turns, back to your own last step. */
  undo(): void { this.#undo(false); }
  /** The turn so far, or else the last one of yours. */
  undoTurn(): void { this.#undo(true); }

  #undo(whole: boolean): void {
    if (!['play', 'over'].includes(this.phase.value) || !this.#undoable) return;
    const you = this.you.value;
    const m = this.match, undone: Step[] = [], going = this.#rewinding, { table, layout } = this.stage;
    // Asked again while one is being taken back: that one finishes, and the next follows on.
    // A step that ended the turn, or the game, is already with the turns while it still rolls.
    const last = m.steps.at(-1) ?? m.turns.at(-1)?.steps.at(-1);
    if (!going) this.#stop(!!last && !!table?.under(last));
    if (whole) undone.push(...m.undoTurn(you ?? undefined));
    else {
      // Past the computer's reply in one go, finished or not.
      if (you && m.steps.length && m.player !== you) undone.push(...m.undoTurn());
      while (!m.steps.length && you && m.turns.at(-1) && m.turns.at(-1)!.player !== you) undone.push(...m.undoTurn());
      const s = m.undoStep();
      if (s) undone.push(s);
    }
    batch(() => { this.phase.value = 'play'; this.moving.value = !!going || undone.length > 0; this.canUndo.value = this.#undoable; this.selected.value = this.#lastMoved(); });
    if (going) { going.push(...undone); return; }
    table?.markers.show([], layout);
    for (const c of ['refusal', 'danger'] as const) this.#cues.clear(c);
    void this.#rewind(this.#rewinding = undone, this.#epoch);
  }

  /** Steps being taken back, newest first. */
  #rewinding: Step[] | null = null;
  #lastMoved(): Piece | null { const last = this.match.steps.at(-1); return last ? this.match.piece(last.id) ?? null : null; }

  async #rewind(steps: Step[], epoch: number): Promise<void> {
    const { table } = this.stage;
    if (table && steps.length) {
      for (let s = steps[0]; s; s = steps[0]) {
        // At the pace it was played, unless there is a long way to go.
        table.rate = steps.length > 3 ? 1.5 : 1;
        this.stage.wake();
        const cubes = cubesOf(s.from), slid = isSlide(s.key) || s.from.type === 'cabeza';
        this.sound.lift(cubes, durationOf(s.key) / table.rate, slid);
        await table.back(s);
        if (epoch !== this.#epoch) { table.rate = 1; return; }
        this.sound.land(cubes, s.from.w * s.from.h, !slid && !isPivot(s.key));
        steps.shift();
      }
      table.rate = 1;
    }
    this.#rewinding = null;
    this.moving.value = false;
    this.#sync();
    this.selected.value = this.#lastMoved();
    this.#redraw();
    this.#save();
    this.#next();
  }

  redo(): void {
    if (this.phase.value !== 'play' || !this.match.canRedo || this.moving.value) return;
    this.#stop();
    const epoch = this.#epoch;
    let steps = this.match.redo();
    // The computer's reply that was taken back comes again too.
    while (settings.value.computer && this.match.playing && this.match.player === settings.value.computer && this.match.canRedo) steps = [...steps, ...this.match.redo()];
    this.moving.value = true;
    void (async () => {
      for (const s of steps) { this.stage.wake(); await this.stage.table?.play(s); if (epoch !== this.#epoch) return; }
      this.moving.value = false;
      this.#sync();
      this.#redraw();
      this.#save();
      this.#next();
    })();
  }

  // ----------------------------------------------------------------- the hand

  #hit(x: number, y: number) {
    const { table, rig, layout } = this.stage;
    return table ? pick(rig.ray(x, y), this.match.pieces, layout, table.markers, this.selected.value?.id ?? null) : null;
  }

  /** A thing in the room, where the pointer meets neither board nor piece. */
  #objectAt(x: number, y: number): RoomObject | null {
    const { rig, worldScene } = this.stage;
    if (!worldScene?.object || this.#hit(x, y) || (this.phase.value === 'setout' && this.#setOutAt(x, y))) return null;
    return worldScene.object(rig.ray(x, y));
  }

  #use(o: RoomObject): void {
    this.sound.tick();
    if (typeof o.act === 'function') {
      const { world } = this, options = this.stage.worldScene?.options ?? [], was = options.map((x) => x.value);
      o.act();
      // A choice made on the thing itself is kept like one made in the menu.
      options.forEach((x, i) => { if (x.value !== was[i]) set({ worldOptions: { ...settings.value.worldOptions, [`${world.value!.id}.${x.id}`]: x.value } }); });
    } else if (o.act === 'focus') this.setFocus(!this.focus.value);
    else this.opens(o.act);
    this.stage.wake();
  }

  tap(x: number, y: number, _touch: boolean): void {
    this.sound.unlock();
    const thing = this.#objectAt(x, y);
    if (thing) { this.#use(thing); return; }
    if (this.phase.value === 'setout') { this.#tapSetOut(x, y); return; }
    if (this.showing.value) { this.#endShow(); return; }
    if (!this.#mine) return;
    const { rig, layout } = this.stage, m = this.match;
    if (this.moving.value) { this.#tapAhead(x, y); return; }
    this.#cues.clear('refusal');
    const hit = this.#hit(x, y), sel = this.selected.value;
    if (hit?.kind === 'move' && (sel || !m.steps.length)) { void this.#take(hit.move.id, isWalk(hit.move) ? hit.move.by.map((s) => s.key) : [hit.move.key]); return; }
    if (hit?.kind === 'piece' && hit.piece.owner === m.player) {
      if (hit.piece.id === sel?.id) {
        if (!m.steps.length) { this.sound.drop(cubesOf(sel)); this.select(null); }
        else if (performance.now() - this.#landed > 400) this.#say({ kind: 'hold', left: m.left }, 4000);
        return;
      }
      if (!m.steps.length || m.mayUse(hit.piece.id)) { this.sound.select(cubesOf(hit.piece)); this.select(hit.piece.id); } else this.sound.refuse();
      return;
    }
    // A Cabeza's closed diagonal has no marker, but the tap deserves an answer.
    const at = squareAt(rig.ray(x, y), layout);
    if (sel?.type === 'cabeza' && at) {
      const dr = Math.floor(at.row) - sel.row, dc = Math.floor(at.col) - sel.col;
      if (Math.abs(dr) === 1 && Math.abs(dc) === 1) {
        const why = whyNotCorner(m.position, sel.id, dr < 0 ? (dc > 0 ? 1 : 7) : dc > 0 ? 3 : 5, m.left);
        if (why) { this.sound.refuse(); if (settings.value.whyNot) this.#explain(sel, why); return; }
      }
    }
    if (hit?.kind === 'square' && sel && m.rules.missing.some((s) => s.row === hit.row && s.col === hit.col)) { this.sound.refuse(); return; }
    if (!m.steps.length || piecesPerTurn(m.rules.laws) > 1) this.select(null);
  }

  /** A tap while the last step is still landing is kept and played when it has. */
  #tapAhead(x: number, y: number): void {
    const last = this.match.steps.at(-1);
    if (!last || !this.match.playing || this.#walking) return;
    const at = squareAt(this.stage.rig.ray(x, y), this.stage.layout), to = last.to;
    if (!at || (at.row >= to.row && at.row <= to.row + to.h && at.col >= to.col && at.col <= to.col + to.w)) return;
    const m = moveOn(this.match.moves(last.id).filter((n) => !isSlide(n.key) && n.key !== inverseKey(last.key)), at.row, at.col);
    if (m) this.#queued = { kind: 'move', key: m.key };
  }

  hover(x: number, y: number): 'grab' | 'pointer' | null {
    const { table, rig, layout } = this.stage;
    if (!table) return null;
    const thing = this.#objectAt(x, y);
    if (thing?.id !== this.object.peek()?.id) this.object.value = thing;
    if (thing) return 'pointer';
    if (this.phase.value === 'setout') return this.#setOutAt(x, y) ? 'pointer' : 'grab';
    if (!this.#free) return 'grab';
    const hit = this.#hit(x, y), sel = this.selected.value, id = hit?.kind === 'piece' && hit.piece.owner === this.match.player && this.match.mayUse(hit.piece.id) ? hit.piece.id : null;
    const key = hit?.kind === 'move' && sel ? hit.move.key : null;
    table.markers.hover(key);
    // Markers shown only by hovering stay while the pointer is on them.
    const near = !sel && this.#hover && !id ? pieceAt(rig.ray(x, y), this.match.pieces, layout)?.piece.id ?? (hit?.kind === 'move' ? this.#hover : null) : id;
    if (near !== this.#hover) { this.#hover = near; this.#marks(); }
    this.stage.wake();
    // The pointer must not give away what nothing else shows.
    if (plain.value) return id ? 'pointer' : 'grab';
    return key !== null || id || hit?.kind === 'move' ? 'pointer' : 'grab';
  }

  /** Shows the whole place a finger is on, so it can be seen before it is let go. */
  press(x: number, y: number): void {
    const { table } = this.stage, hit = table && this.#free && this.selected.value ? this.#hit(x, y) : null;
    if (hit?.kind === 'move') { table!.markers.hover(hit.move.key); this.stage.wake(); }
  }

  leave(): void { this.object.value = null; if (this.#hover) { this.#hover = null; this.#marks(); } this.stage.table?.markers.hover(null); this.stage.wake(); }

  holdTime(x: number, y: number): number | null {
    if (!this.#mine || this.showing.value || !this.match.steps.length) return null;
    const last = this.match.steps.at(-1)!.to, ray = this.stage.rig.ray(x, y), hit = pieceAt(ray, this.match.pieces, this.stage.layout);
    return hit?.piece.id === last.id ? (settings.value.holdLearned || this.#heldOnce ? HOLD_MS : LEARN_MS) : null;
  }
  holding(t: number | null, x: number, y: number, touch: boolean): void { this.ring.value = t === null ? null : { t, x, y, touch }; }
  /** Learned in the plain game, which leaves the settings alone. */
  #heldOnce = false;
  heldToEnd(): void {
    if (plain.value) this.#heldOnce = true; else set({ holdLearned: true });
    navigator.vibrate?.(12);
    if (this.moving.value) this.#queued = { kind: 'end' }; else this.endTurn();
  }

  grip(x: number, y: number): Grip | null {
    if (this.phase.value === 'setout') return this.#gripSetOut(x, y);
    if (!this.#free) return null;
    const { rig, layout, table } = this.stage, m = this.match, hit = pieceAt(rig.ray(x, y), m.pieces, layout);
    if (!hit || !table || !m.mayUse(hit.piece.id)) return null;
    const p = hit.piece, moves = m.moves(p.id), selected = this.selected.value?.id === p.id;
    const pivots = moves.filter((n) => isPivot(n.key));
    // Dragging a piece nobody has chosen turns the board, as anywhere else.
    if (!selected) return null;
    const middle = layout.rest(p), o = rig.toScreen(...middle);
    if (!o) return null;
    const ways = Array.from({ length: 8 }, (_, d) => {
      const s = rig.toScreen(middle[0] + [0, 1, 1, 1, 0, -1, -1, -1][d]! * Q, middle[1], middle[2] + [-1, -1, 0, 1, 1, 1, 0, -1][d]! * Q) ?? o, l = Math.hypot(s.x - o.x, s.y - o.y) || 1;
      const slide = moves.find((n) => plainKey(n.key) === SLIDE + d), roll = moves.find((n) => plainKey(n.key) === d);
      return { d, x: (s.x - o.x) / l, y: (s.y - o.y) / l, l, slide, move: slide ?? roll };
    });
    const began = m.steps.length ? m.turnStart.find((q) => q.id === p.id) : undefined, home = began && layout.rest(began), h = home && rig.toScreen(...home);
    const back = h && Math.hypot(h.x - o.x, h.y - o.y) > 1 ? { x: (h.x - o.x) / Math.hypot(h.x - o.x, h.y - o.y), y: (h.y - o.y) / Math.hypot(h.x - o.x, h.y - o.y) } : null;
    const lever = pivots.length && p.vox ? this.#lever(p, hit.cube) : null;
    let chosen: Move | null = null, refused: number | null = null;
    const whyNot = (d: number): Reason | null => (p.type === 'cabeza' && d % 2 ? whyNotCorner(m.position, p.id, d, m.left) : null)
      ?? (m.rules.laws.slide || m.rules.laws.diagonalSlide || p.type === 'cabeza' ? whyNotSlide(m.position, p.id, d, m.left, m.turns.length) : null);
    /** A way that is closed shows its X while the finger still points at it, so that it can be thought better of. */
    const refuse = (d: number | null) => {
      if (d === refused) return;
      refused = d;
      const why = d === null ? null : whyNot(d);
      this.#say(null);
      if (why && settings.value.whyNot) this.#cues.refuse(why.cells, why.top, layout);
    };
    const aim = (move: Move | null, amount: number) => {
      if (move !== chosen) {
        chosen = move;
      }
      table.markers.hover(move ? move.key : null);
      table.lean(p.id, move?.to ?? null, move?.key, amount);
      this.stage.wake();
    };
    return {
      drag: (dx, dy) => {
        const len = Math.hypot(dx, dy);
        if (len < 10) { refuse(null); aim(null, 0); return; }
        const ux = dx / len, uy = dy / len;
        if (lever) {
          const s = lever.x * uy - lever.y * ux, want = s > 0.55 ? PIVOT_CW : s < -0.55 ? PIVOT_CW + 1 : -1;
          const turn = want < 0 ? undefined : pivots.find((n) => plainKey(n.key) === want) ?? pivots.find((n) => plainKey(n.key) === want + PIVOT_HALF);
          if (turn) { refuse(null); aim(turn, Math.min(0.3, len / 320)); return; }
        }
        let best: (typeof ways)[number] | null = null, most = 0.5;
        for (const w of ways) { const dot = w.x * ux + w.y * uy + (w.slide ? 0.03 : w.move ? 0.02 : 0); if (dot > most) { most = dot; best = w; } }
        if (back && back.x * ux + back.y * uy > 0.55 && !best?.slide) { aim(null, 0); this.undoTurn(); return true; }
        refuse(best && !best.move ? best.d : null);
        aim(best?.move ?? null, best ? Math.min(0.3, (len / best.l) * 0.3) : 0);
        return;
      },
      drop: () => {
        const move = chosen as Move | null, d = refused as number | null;
        if (move) { void this.act(p.id, move.key); return; }
        table.lean(p.id, null);
        this.stage.wake();
        if (d === null) return;
        const why = whyNot(d);
        this.sound.refuse();
        if (why && settings.value.whyNot) this.#explain(p, why); else this.#cues.clear('refusal');
      },
      cancel: () => { if (refused !== null) this.#cues.clear('refusal'); table.lean(p.id, null); table.markers.hover(null); this.stage.wake(); },
    };
  }

  /** From the cube a piece stands on to the arm under the finger, on the screen. */
  #lever(p: Piece, cube: readonly [number, number, number]): { x: number; y: number } | null {
    const cells = parseVox(p.vox!), foot = cells.find((c) => c[2] === 0)!, arms = cells.filter((c) => c[0] !== foot[0] || c[1] !== foot[1]);
    const grab = cube[0] !== foot[0] || cube[1] !== foot[1] ? cube : null;
    if (!grab && (this.match.rules.laws.slide || this.match.rules.laws.diagonalSlide)) return null;
    const arm = grab ?? [arms.reduce((n, c) => n + c[0], 0) / arms.length, arms.reduce((n, c) => n + c[1], 0) / arms.length, 0];
    const [x, , z] = this.stage.layout.rest(p), y = (p.z - 0.5) * CUBE, at = (a: number, b: number) => this.stage.rig.toScreen(x + (a + 0.5 - p.w / 2) * CUBE, y, z + (b + 0.5 - p.h / 2) * CUBE);
    const a = at(foot[0], foot[1]), b = at(arm[0]!, arm[1]!);
    if (!a || !b) return null;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    return l > 1 ? { x: (b.x - a.x) / l, y: (b.y - a.y) / l } : null;
  }

  // -------------------------------------------------------------- the keyboard

  /** Spoken to screen readers: the move under the keyboard's hand. */
  readonly aimed = signal<{ move: Move; index: number; of: number } | null>(null);

  /** Goes through the pieces that can move. */
  aimPiece(by: number): void {
    if (!this.#free) return;
    const able = this.match.pieces.filter((p) => this.match.canMove(p.id));
    if (!able.length) return;
    const at = able.findIndex((p) => p.id === this.selected.value?.id);
    this.sound.select();
    this.select(able[at < 0 ? 0 : (at + by + able.length) % able.length]!.id);
  }

  /** Goes round the chosen piece's moves, clockwise as seen on the screen. */
  aimMove(by: number): void {
    const p = this.selected.value, { rig, layout, table } = this.stage;
    if (!this.#free || !table) return;
    if (!p) { this.aimPiece(1); return; }
    const o = rig.toScreen(...layout.rest(p)) ?? { x: 0, y: 0 };
    const moves = this.match.moves(p.id).map((m) => { const s = rig.toScreen(...layout.rest(m.to)) ?? o; return { m, a: (Math.atan2(s.x - o.x, o.y - s.y) + 2 * Math.PI) % (2 * Math.PI) }; }).sort((a, b) => a.a - b.a || a.m.key - b.m.key).map((x) => x.m);
    if (!moves.length) return;
    const now = this.aimed.value, at = now ? moves.findIndex((m) => m.key === now.move.key) : -1, index = at < 0 ? (by > 0 ? 0 : moves.length - 1) : (at + by + moves.length) % moves.length, move = moves[index]!;
    this.aimed.value = { move, index, of: moves.length };
    // With nothing drawn in the plain game, the piece itself leans the way it would go.
    if (plain.value) table.lean(p.id, move.to, move.key, 0.22); else table.markers.hover(move.key, true);
    this.stage.wake();
  }

  playAimed(): boolean {
    const a = this.aimed.value;
    if (!a || !this.#free) return false;
    this.aimed.value = null;
    void this.act(a.move.id, a.move.key);
    return true;
  }

  // ------------------------------------------------------ the hand, before play

  #setOutAt(x: number, y: number): Piece | null {
    const so = this.setOut.value;
    if (!so) return null;
    const mine = [...so.pieces.filter((p) => p.owner === so.side), ...this.#benched(so)];
    return pieceAt(this.stage.rig.ray(x, y), mine, this.stage.layout)?.piece ?? null;
  }

  #nearestTarget(id: string, x: number, y: number, reach: number): { row: number; col: number } | null {
    const so = this.setOut.value!, at = squareAt(this.stage.rig.ray(x, y), this.stage.layout), p = [...so.pieces, ...so.bench].find((q) => q.id === id);
    if (!at || !p) return null;
    let best = null, least = reach;
    for (const s of SO.targets(this.#deal.rules, so, id)) { const d = Math.hypot(s.row + p.h / 2 - at.row, s.col + p.w / 2 - at.col); if (d < least) { least = d; best = s; } }
    return best;
  }

  #tapSetOut(x: number, y: number): void {
    const so = this.setOut.value!, p = this.#setOutAt(x, y), id = this.setOutPick.value;
    if (p && p.id === id) { this.editSetOut('turn'); return; }
    if (!p && id) {
      const s = this.#nearestTarget(id, x, y, 1.2), next = s && SO.place(this.#deal.rules, so, id, s.row, s.col);
      this.setOutPick.value = null;
      if (next) { this.sound.land(1, 1, false); this.#setSetOut(next); return; }
    } else { this.setOutPick.value = p?.id ?? null; if (p) this.sound.select(); }
    this.#marks();
  }

  #gripSetOut(x: number, y: number): Grip | null {
    const p = this.#setOutAt(x, y), { table, rig } = this.stage;
    if (!p || !table) return null;
    let aim: { row: number; col: number } | null = null;
    return {
      drag: (_dx, _dy, px, py) => {
        const g = rig.ground(px, py);
        if (!g) return;
        if (this.setOutPick.value !== p.id) { this.setOutPick.value = p.id; this.#marks(); }
        table.carry(p.id, g.x, g.z, 0.35);
        aim = this.#nearestTarget(p.id, px, py, 1.6);
        if (aim) this.#cues.squares('focus', Array.from({ length: p.w * p.h }, (_, i) => ({ at: { row: aim!.row + Math.floor(i / p.w), col: aim!.col + (i % p.w) }, color: AMBER, alpha: 0.6 })), this.stage.layout);
        else this.#cues.clear('focus');
        this.stage.wake();
      },
      drop: () => {
        this.#cues.clear('focus');
        const next = aim && SO.place(this.#deal.rules, this.setOut.value!, p.id, aim.row, aim.col);
        this.setOutPick.value = null;
        if (next) { this.sound.land(1, 1, false); this.#setSetOut(next); }
        this.#redraw();
        this.stage.table?.setPieces([]);
        this.#redraw();
      },
      cancel: () => { this.#cues.clear('focus'); },
    };
  }

  // -------------------------------------------------------------------- views

  /** Tells the camera how much of the screen the bars take up this very moment; the interface sets this. */
  measure: () => void = () => {};
  look(v: View): void {
    this.measure();
    this.view.value = v;
    this.stage.rig.show(v, this.#seat = this.#viewer);
    this.stage.wake();
  }
  /** The free part of the screen changed: a view nobody has touched is fitted to it again. */
  reframe(): void {
    const v = this.view.value, { rig } = this.stage;
    // A world is leading the camera about: only the view it comes back to is fitted.
    if (rig.away) rig.frame(v ?? 'player', this.#viewer);
    else if (v && !rig.touched && (this.phase.value !== 'setout' || rig.handheld)) { rig.show(v, this.#side, this.#framed ? 'ease' : 'cut'); this.#framed = true; }
    else if (!v && !rig.touched && rig.handheld && this.setOut.value) this.#viewSetOut('ease');
    this.stage.wake();
  }
  #framed = false;
  /** Whose side the view was last asked for from: with two at one board it doesn't swing round by itself. */
  #seat: Player = 'light';
  get #side(): Player { return this.phase.value === 'setup' || this.you.value ? this.#viewer : this.#seat; }
  moved(): void { this.view.value = null; this.controlsStir(); }
  keep(): () => void {
    const { rig } = this.stage, goal = { ...rig.goal }, { touched } = rig, view = this.view.value;
    return () => { Object.assign(rig.goal, goal); rig.touched = touched; this.view.value = view; };
  }
  controlsStir: () => void = () => {};

  toggleFullscreen(): void {
    if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {});
  }
  /** The plain game has nothing to hide, and its one way out must not get lost. */
  toggleControls(): void { if (this.phase.value !== 'setup' && !plain.value) this.controlsHidden.value = !this.controlsHidden.value; }

  setFocus(on: boolean): void { this.focus.value = on; this.stage.worldScene?.setFocus?.(on); this.stage.shade(); this.stage.wake(1); }

  // -------------------------------------------------------------------- notes

  #say(n: Note | null, ms = 0): void {
    clearTimeout(this.#noteTimer);
    if (plain.value) n = null;
    this.note.value = n;
    if (!n) this.#cues.clear('refusal');
    if (n && ms) this.#noteTimer = window.setTimeout(() => { this.note.value = null; }, ms);
  }
  say(text: string, ms = 3600): void { this.#say({ kind: 'text', text }, ms); }
  dismiss(): void { this.#say(null); this.stage.wake(); }

  #explain(p: Piece, reason: Reason | null): void {
    if (!reason) return;
    const { layout } = this.stage, [x, , z] = layout.rest(p), cells = reason.cells;
    const at = cells.length ? { x: layout.x(cells.reduce((n, c) => n + c.col + 0.5, 0) / cells.length), y: reason.top * CUBE, z: layout.z(cells.reduce((n, c) => n + c.row + 0.5, 0) / cells.length) } : { x, y: p.z * CUBE, z };
    this.#say({ kind: 'whynot', id: p.id, reason, crush: this.match.moves(p.id).some((m) => !!m.crushes), at });
    this.#cues.refuse(cells, reason.top, layout);
    this.stage.wake();
  }

  /** Called with every drawn frame, for the signs on the board. */
  frame(dt: number): boolean { return this.#cues.update(dt); }

  // ----------------------------------------------------------- saves, replays

  /** The plain game is kept by itself, so that it never costs anybody the other one. */
  get #slot(): string { return plain.value ? PLAIN_SAVE : SAVE; }
  #save(): void {
    if (this.phase.value !== 'play') return;
    store.set(this.#slot, saveMatch(this.match)); store.set(PLAIN_LAST, plain.value ? '1' : null);
    if (!plain.value) store.set(SAVED_BY, JSON.stringify(settings.value.options));
  }
  get saved(): boolean { return store.get(SAVE) !== null; }

  /** Was a game left that can be gone on with? */
  get unfinished(): boolean { return this.#kept(SAVE) || this.#kept(PLAIN_SAVE); }
  /** Is it a plain one? With one of each it is the one played last; the other's turn comes after it. */
  get unfinishedPlain(): boolean { return this.#kept(PLAIN_SAVE) && (store.get(PLAIN_LAST) !== null || !this.#kept(SAVE)); }
  #kept(slot: string): boolean { return !!loadMatch(store.get(slot))?.playing; }

  /** Picks up an unfinished game of the kind being played, if there is one. */
  resume(): boolean {
    const m = loadMatch(store.get(this.#slot));
    if (!m || !m.playing) { store.set(this.#slot, null); return false; }
    this.#stop();
    this.match = m;
    // Other rules may have been looked at since; what comes after this game goes by its own.
    const by = store.get(SAVED_BY);
    if (by && !plain.value) set({ options: normalise(JSON.parse(by)).options });
    batch(() => { this.phase.value = 'play'; this.playback.value = null; this.#sync(); });
    this.#fitBoard();
    this.#redraw();
    this.look('player');
    this.#next();
    return true;
  }

  get code(): string { return encodeMatch(this.match, { ...(this.you.value && { you: this.you.value }), at: Date.now() }); }

  /** The last game that was won or lost, as a code to watch, or null. */
  get last(): string | null { return (store.get(LAST) ?? oldLastGame(store.get)); }

  /** How many turns of the text last watched hold up, where not all of them do. */
  cut: number | null = null;

  /** Opens a game from its code or log for watching. Returns what is wrong with it, or null. */
  watch(text?: string): string | null {
    let m = this.match;
    this.cut = null;
    if (text !== undefined) {
      const w = this.world.value, r = decodeReplay(text, w ? [sidesOf(w), w.sides] : []);
      if ('error' in r && !('turns' in r)) return r.error;
      const game = r as Exclude<typeof r, { error: unknown }>;
      if (game.turns.length < game.total) this.cut = game.turns.length;
      m = replayMatch(game);
    }
    const steps = [...m.turns.flatMap((t, turn) => t.steps.map((step) => ({ step, turn }))), ...m.steps.map((step) => ({ step, turn: m.turns.length }))];
    if (!steps.length) return 'no-moves';
    this.#stop();
    this.match = m;
    this.#replaySteps = steps;
    batch(() => { this.phase.value = 'replay'; this.#sync(); this.pieces.value = m.opening; });
    this.#fitBoard();
    this.#show(0);
    this.look('player');
    this.playReplay(true);
    return null;
  }

  #show(step: number): void {
    const list = this.#replaySteps, at = Math.max(0, Math.min(list.length, step));
    this.pieces.value = at ? list[at - 1]!.step.after : this.match.opening;
    this.playback.value = {
      step: at, total: list.length, playing: this.playback.value?.playing ?? false, speed: this.playback.value?.speed ?? 1,
      turn: at ? list[at - 1]!.turn + 1 : 0, turns: list.at(-1)!.turn + 1,
    };
    this.stage.table?.setPieces(this.pieces.value);
    this.#keepInSight();
    this.stage.wake();
  }

  seek(step: number): void { this.#replaying++; if (this.playback.value) this.playback.value = { ...this.playback.value, playing: false }; this.#show(step); }
  setSpeed(speed: number): void { if (this.playback.value) this.playback.value = { ...this.playback.value, speed }; if (this.stage.table) this.stage.table.rate = speed; }

  playReplay(on: boolean): void {
    const run = ++this.#replaying, p = this.playback.value;
    if (!p) return;
    this.playback.value = { ...p, playing: on };
    if (!on) return;
    if (p.step >= p.total) this.#show(0);
    void (async () => {
      let last = -1;
      while (run === this.#replaying) {
        const now = this.playback.value!, next = this.#replaySteps[now.step];
        if (!next) { this.playback.value = { ...now, playing: false }; break; }
        await rest((next.turn !== last ? 650 : 320) / now.speed);
        if (run !== this.#replaying) break;
        last = next.turn;
        await this.#playShown(next.step);
        if (run === this.#replaying) this.#show(now.step + 1);
      }
    })();
  }

  async #playShown(step: Step, going = (): boolean => true): Promise<void> {
    const { table } = this.stage;
    if (!table) return;
    table.rate = this.playback.value?.speed ?? 1;
    this.sound.lift(step.to.w * step.to.h * step.to.z, durationOf(step.key) / table.rate, isSlide(step.key));
    this.stage.wake();
    await table.play(step);
    if (!going()) return;
    if (step.crushes) this.sound.crush();
    this.sound.land(step.to.w * step.to.h * step.to.z, step.to.w * step.to.h, !isSlide(step.key));
  }

  async stepReplay(by: 1 | -1): Promise<void> {
    const p = this.playback.value;
    if (!p) return;
    const run = ++this.#replaying;
    this.playback.value = { ...p, playing: false };
    this.#show(p.step);
    const s = this.#replaySteps[by > 0 ? p.step : p.step - 1];
    if (!s) return;
    if (by > 0) await this.#playShown(s.step); else { this.stage.wake(); await this.stage.table?.back(s.step); }
    if (run === this.#replaying) this.#show(p.step + by);
  }

  /** From the point on show, plays on as a real game. */
  leaveReplay(): void {
    this.#replaying++;
    if (this.stage.table) this.stage.table.rate = 1;
    this.playback.value = null;
    this.#stop();
    this.phase.value = this.match.playing ? 'play' : 'over';
    this.#sync();
    this.#fitBoard();
    this.#redraw();
    if (this.match.playing) { this.#save(); this.#next(); }
  }

}
