/** What a world sounds like. Filled in by worlds, played by the sound engine. */
export type Substance = 'wood' | 'stone' | 'glass' | 'metal' | 'concrete' | 'plastic' | 'paper' | 'dust' | 'digital';

export interface Voice {
  substance: Substance;
  /** Overall pitch, 1 = as is. */
  pitch?: number;
  /** Seconds and level (0..1) of the room's echo; tone 0 is dark, 1 bright. */
  room?: { seconds: number; level: number; tone?: number };
  /** How much is heard of a piece on its way over: 1 = as is, 0 = silent until it lands. Slides are always heard. */
  roll?: number;
  /** The win's own notes in Hz, two to five of them; the substance has its own otherwise. */
  figure?: readonly number[];
  /** A recorded background, imported by the world as a URL; plays instead of the made one. Anything long is streamed. */
  loop?: { url: string; level: number };
  /** Quiet background; made on the spot from noise and tones. */
  ambience?: 'none' | 'hum' | 'room' | 'rain' | 'city' | 'wind' | 'vacuum' | 'sea' | 'store';
}
