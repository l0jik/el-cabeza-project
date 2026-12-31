/** What the four printed worlds have in common: a page, a board on it, blocks, and answers in ink. Each world is a Direction. */
import { CircleGeometry, Group, Mesh, Vector2, Vector3, type IUniform, type Material, type Object3D } from 'three';
import type { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { goalRow, type Piece, type PieceType, type Player, type Ruleset } from '../../core/types';
import type { Step } from '../../game/match';
import type { Crush } from '../../scene/crush';
import { Bin, disposeTree, lamps, type Lighting } from '../../scene/kit';
import { Q, SLAB, type Layout } from '../../scene/layout';
import type { MarkerSkin, RoomObject, Tier, WorldContext, WorldScene } from '../../scene/world';
import { Effects, type Event } from './effects';
import { hole, opening, slab, type SlabParts } from './ink';
import { Pieces, type PieceStyle } from './pieces';
import { Sheet, type Compose, type Reader } from './sheet';
import { Glyphs, loadType } from './type';

export interface Direction {
  /** Fonts for small type, as `weight family`. */
  fonts: readonly string[];
  lighting: Lighting;
  /** Materials of the page and the board; `size` holds the board's columns and rows for the ink. */
  stock(size: { value: Vector2 }, bin: Bin): { page: Material } & SlabParts;
  compose: Compose;
  pieces(bin: Bin, glyphs: Glyphs): PieceStyle;
  /** 'upright' where the tops carry print. */
  standing: WorldScene['pieces'];
  marker: MarkerSkin;
  hole: string;
  gap(): LineMaterial;
  effects?: string;
  /** What a crushed Cabeza sets off; `aside` is the way shadows fall. */
  crush(still: boolean, tier: Tier, glyphs: Glyphs, aside: IUniform<Vector2>): Crush;
  /** A working instrument on the page. */
  fixture?(bin: Bin): { object: Object3D; turn(p: Player | null, won: boolean): void; update(dt: number): boolean };
}

/** Seconds a win waits when a crush made it. */
const AFTER = 0.95;
const CLASSIC: readonly PieceType[] = ['cabeza', 'turrito', 'opa', 'flaco', 'chato'];
const plain = (r: Ruleset): boolean =>
  r.rows === 10 && r.cols === 10 && !r.missing.length && !r.blackHoles.length && !Object.entries(r.laws).some(([k, on]) => on && k !== 'shoveOnRolls' && k !== 'shoveOwn');

export async function build(ctx: WorldContext, d: Direction): Promise<WorldScene> {
  await loadType(d.fonts);
  const bin = new Bin(), root = new Group(), board = new Group(), size = { value: new Vector2(ctx.layout.cols, ctx.layout.rows) };
  let { layout, rules } = ctx, army = true;
  const glyphs = new Glyphs(), cross = bin.add(d.gap()), stock = d.stock(size, bin), fixture = d.fixture?.(bin);
  bin.add(glyphs.texture);
  bin.add(stock.top); bin.add(stock.side); bin.add(stock.page);
  if (stock.edge) bin.add(stock.edge);

  const page = new Mesh(new CircleGeometry(60, 48).rotateX(-Math.PI / 2), stock.page);
  page.position.y = -SLAB;
  page.receiveShadow = true;
  page.renderOrder = -10;
  const light = lamps(d.lighting, layout, ctx.shadowSize);
  bin.add(light.key);
  ctx.rig.add(light);

  const sheet = new Sheet(glyphs, d.compose, layout, ctx.camera, ctx.reducedMotion, bin, fixture?.object);
  const pieces = new Pieces(d.pieces(bin, glyphs), bin, ctx.reducedMotion);
  const effects = d.effects ? new Effects(d.effects) : null;
  root.add(page, board, sheet.root);
  if (effects) root.add(effects.root);
  sheet.onTurn = (q) => pieces.face(q);
  pieces.face(sheet.quarter);

  const name = (): Reader['name'] => (army && plain(rules) ? 'El Cabeza' : 'Cabeza Nova');
  const setBoard = (l: Layout, r: Ruleset) => {
    layout = l; rules = r;
    size.value.set(l.cols, l.rows);
    board.traverse((o) => (o as Mesh).geometry?.dispose());
    board.clear();
    board.add(slab(l, r, stock));
    sheet.name = name();
    sheet.reset(l);
  };
  setBoard(layout, rules);

  const show = (event: Event, p: Pick<Piece, 'row' | 'col' | 'w' | 'h'>) => {
    if (!effects || ctx.reducedMotion) return;
    effects.show(event, layout.x(p.col + p.w / 2), layout.z(p.row + p.h / 2), p.w * Q, p.h * Q);
    ctx.wake(0.1);
  };
  let won: Player | null = null;
  const goal = () => { if (won) show('win', { row: goalRow(rules, won), col: 0, w: layout.cols, h: 1 }); won = null; };
  // The name on the page is the name of the rules in play, so it opens them.
  const aside = { value: new Vector2() }, lamp = new Vector3(), crush = d.crush(ctx.reducedMotion, ctx.tier, glyphs, aside);
  let fell = 0;
  const heading: RoomObject = { id: 'heading', label: 'Rules', act: 'rules' };
  return {
    root, pieces: d.standing, marker: d.marker, setBoard, crush,
    piece: (p) => pieces.make(p),
    hole: (_at, i) => hole(d.hole, i > 1),
    gap: () => opening(cross),
    object: (ray) => (sheet.onTitle(ray) ? heading : null),
    onPieces(all) {
      const classic = all.length <= 10 && all.every((p) => CLASSIC.includes(p.type));
      if (classic === army) return;
      army = classic;
      if (sheet.name !== name()) { sheet.name = name(); ctx.wake(); }
    },
    onLand(step: Step) { if (!step.crushes) show('land', step.to); },
    onLift() { fell = 0; won = null; },
    onCrush() { fell = AFTER; },
    onWin(winner) {
      // After a crush, once that has been seen.
      won = winner;
      if (!fell) goal();
      fixture?.turn(winner, true);
      ctx.wake(0.1);
    },
    onTurn(player) { fixture?.turn(player, false); ctx.wake(0.1); },
    setFocus(on) { sheet.dim(on); ctx.wake(0.1); },
    update(dt) {
      // The lamp goes round with whoever looks.
      light.key.getWorldPosition(lamp); aside.value.set(-lamp.x / lamp.y, -lamp.z / lamp.y);
      if (fell > 0 && (fell = Math.max(0, fell - dt)) === 0) goal();
      const a = sheet.update(dt), b = pieces.update(dt), c = effects?.update(dt) ?? false, e = fixture?.update(dt) ?? false;
      return a || b || c || e || fell > 0;
    },
    dispose() { disposeTree(root); pieces.dispose(); bin.dispose(); },
  };
}
