/** What a world sounds like. Filled in by worlds, played by the sound engine. */
export type Substance = 'wood' | 'stone' | 'glass' | 'metal' | 'concrete' | 'plastic' | 'paper' | 'dust' | 'digital';

export interface Voice {
  substance: Substance;
  /** Overall pitch, 1 = as is. */
  pitch?: number;
  /** Seconds and level (0..1) of the room's echo. */
  room?: { seconds: number; level: number; tone?: number };
  /** Quiet background; made on the spot from noise and tones. */
  /** A recorded background, imported by the world as a URL; plays instead of the made one. */
  loop?: { url: string; level: number };
  ambience?: 'none' | 'hum' | 'room' | 'rain' | 'city' | 'wind' | 'vacuum' | 'sea' | 'store';
}
