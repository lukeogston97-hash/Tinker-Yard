// What everything in the yard is made of, and how that feels and sounds.
// grip scales the tyre's forward grip, side how hard it resists sliding
// sideways. sound picks the knock and tyre noise. dust is what tyres kick up
// (colour 0xRRGGBB, amount 0..1); surfaces without it stay clean.

/**
 * @typedef {'soft' | 'wood' | 'metal' | 'plastic' | 'rubber' | 'hard'} SurfaceSound
 * @typedef {{ label: string, grip: number, side: number, sound: SurfaceSound, dust?: { color: number, amount: number } }} Surface
 */

/** @type {Record<string, Surface>} */
export const SURFACES = {
  grass: { label: 'Grass', grip: 1.0, side: 0.9, sound: 'soft', dust: { color: 0x6f7a45, amount: 0.22 } },
  dirt: { label: 'Dirt', grip: 0.88, side: 0.72, sound: 'soft', dust: { color: 0x96785a, amount: 1 } },
  sand: { label: 'Sand', grip: 0.7, side: 0.55, sound: 'soft', dust: { color: 0xd6c39c, amount: 0.85 } },
  concrete: { label: 'Concrete', grip: 1.25, side: 1.0, sound: 'hard' },
  timber: { label: 'Timber', grip: 1.1, side: 0.95, sound: 'wood' },
  steel: { label: 'Steel', grip: 0.85, side: 0.8, sound: 'metal' },
  rubber: { label: 'Rubber', grip: 1.3, side: 1.1, sound: 'rubber' },
  plastic: { label: 'Plastic', grip: 0.9, side: 0.85, sound: 'plastic' },
};

export const DEFAULT_SURFACE = 'grass';
