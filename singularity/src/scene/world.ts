/**
 * What a world is. A world decides how everything looks and sounds; it never decides
 * how anything behaves. It gets the board to dress and is told what happens on it.
 *
 * The scene is static: the camera goes round the board. A world lit like a studio
 * asks for `light: 'viewer'`, and its lights and reflections follow the camera round,
 * as if the board were turning on a stand. A world that is a place asks for `'place'`.
 */
import type { Material, Object3D, Ray, Scene, Texture, WebGLRenderer, WebGLRenderTarget } from 'three';
import type { Piece, Player, Ruleset, Square } from '../core/types';
import type { Step } from '../game/match';
import type { Voice } from '../audio/voice';
import type { Crush } from './crush';
import type { Layout } from './layout';
import type { CameraLimits, Rig } from './rig';
import type { Woods } from './woods';

export type Tier = 'low' | 'mid' | 'high';

/** Colours and type for the interface. Every value ends up as a CSS custom property. */
export interface Skin {
  /** Browser chrome and page behind the canvas. */
  page: string;
  ink: string;
  /** Quieter text; still readable. */
  soft: string;
  /** Panels: a solid colour, and hairlines on it. */
  panel: string;
  line: string;
  accent: string;
  onAccent: string;
  /** Each side's own colour, as it reads on a panel. */
  dark: string;
  light: string;
  /** CSS font stacks. `display` for the title and large headings only. */
  display: string;
  text: string;
  /** Title treatment: weight, tracking in em, uppercase. */
  title?: { weight?: number; tracking?: string; upper?: boolean; italic?: boolean };
  radius: number;
  /** The scene is too busy for words to stand on it: the name and the piece guide get a panel. */
  plate?: boolean;
  scheme: 'dark' | 'light';
}

export interface World {
  id: string;
  name: string;
  /** One line that says what it is, for the chooser. */
  about: string;
  sides: Record<Player, string>;
  /** Not one to choose: it belongs to the plain game. */
  apart?: true;
  /** Its pieces are wooden, and the player may choose the wood. */
  wooden?: true;
  skin: Skin;
  /** Two to four colours for the chooser's swatch until its picture is loaded. */
  swatch: string[];
  light: 'viewer' | 'place';
  exposure?: number;
  /** 'none' for flat graphic looks that want their whites white. Default 'film' (ACES). */
  tone?: 'film' | 'soft' | 'none';
  camera?: Partial<CameraLimits>;
  voice: Voice;
  create(ctx: WorldContext): WorldScene | Promise<WorldScene>;
}

export interface WorldContext {
  renderer: WebGLRenderer;
  scene: Scene;
  /** For lights and backdrops that follow the camera round in a 'viewer' world. Static in a 'place'. */
  rig: Object3D;
  camera: Rig;
  layout: Layout;
  rules: Ruleset;
  tier: Tier;
  shadowSize: number;
  reducedMotion: boolean;
  /** What each side's pieces are cut from, in a world with wooden ones; null for the world's own. Asked afresh for every piece made. */
  woods(): Woods;
  /** Ask for frames for this many seconds more (0 = just one). */
  wake(seconds?: number): void;
  /** Ask for the shadows to be drawn again, after something other than a piece moved. */
  reshade(): void;
}

/** A piece's looks. `mesh` is centred on the piece's bounding box. */
export interface PieceLook {
  mesh: Object3D;
  /** Materials to fade when the piece is being placed or is only a ghost. */
  materials: Material[];
  /** Selected, or merely under the pointer. */
  highlight?(level: 0 | 1 | 2): void;
  dispose(): void;
}

export type MarkKind = 'move' | 'crush';
/** GLSL for a landing marker; see markers.ts for what it is given. */
export interface MarkerSkin {
  /** Body of `vec4 mark(vec2 p, vec2 h, float crush, float hot, float age, float time)`. */
  glsl: string;
  /** Additive light, or paint. */
  glow?: boolean;
  /** Runs all the time while markers are up. */
  animated?: boolean;
  /** Of the outlines and the arrows. */
  tint?: Record<Player, number>;
  /** Of the light on the squares within reach, and of the arrows, where the outlines' own colour is too near the board's or the piece's. */
  light?: Record<Player, number>;
  arrow?: Record<Player, number>;
  /** How many times as wide they are drawn, where a fine line would get lost. */
  weight?: number;
}

export interface WorldScene {
  /** Everything the world owns: board, surroundings. Added to the scene by the table. */
  root: Object3D;
  /** What the scene is drawn on, where that isn't the screen (null) alone: its shaders have to be made ready for each, or they are made again in the middle of play. */
  onto?: readonly (WebGLRenderTarget | null)[];
  /**
   * How pieces are made. 'solid': made once and tumbled about, so its surface moves
   * with it. 'upright': made afresh for each way of standing (buildings), tipped
   * while it moves and swapped as it lands.
   */
  pieces: 'solid' | 'upright';
  piece(p: Piece): PieceLook;
  marker: MarkerSkin;
  /** Height of the ground, where it isn't flat. */
  heightAt?(x: number, z: number): number;
  /** Called when the size of the board or its special squares change. */
  setBoard(layout: Layout, rules: Ruleset): void;
  /** A black hole or a missing square; leave out for the standard ones. */
  hole?(at: Square, index: number): Object3D;
  gap?(at: Square): Object3D;

  /** Every frame that is drawn; true if it wants the next one too. */
  update?(dt: number, time: number): boolean | void;
  /** Picked up by hand, before play; `onPieces` follows when it is put down. */
  onCarry?(id: string): void;
  onLift?(step: Step): void;
  onLand?(step: Step): void;
  onCrush?(step: Step): void;
  /** What a crushed Cabeza sets off on the board. The table starts it, runs it, and ends it at once when the crush is taken back. */
  crush?: Crush;
  onWin?(winner: Player): void;
  /** Whose turn it is, null when nobody's. */
  onTurn?(player: Player | null): void;
  onPieces?(pieces: readonly Piece[]): void;
  /** Dims the room and leaves the board lit. */
  setFocus?(on: boolean): void;
  /**
   * Something in the surroundings that can be touched, where the ray meets it. Asked only
   * when the ray misses the board, every piece and every marker.
   */
  object?(ray: Ray): RoomObject | null;
  /** A named setting of this world alone, e.g. the city's time of day. */
  options?: WorldOption[];
  dispose(): void;
}

export interface WorldOption {
  id: string;
  label: string;
  /** A time of day says when it is, in minutes after midnight, and has a picture: a world whose choices do gets a clock among the buttons at the top. */
  choices: { value: string; label: string; at?: number; icon?: string }[];
  value: string;
  set(value: string): void;
}

/** A thing in a room that does something: its name for the pointer, and what it opens or does. */
export interface RoomObject { id: string; label: string; act: 'rules' | 'worlds' | 'focus' | 'sound' | (() => void) }

export type Disposable = { dispose(): void };
export type { Texture };
