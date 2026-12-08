// How each ground surface feels under the tyres. grip scales the tyre's
// forward grip, side scales how hard it resists sliding sideways.

/** @typedef {{ label: string, grip: number, side: number }} Surface */

/** @type {Record<string, Surface>} */
export const SURFACES = {
  grass: { label: 'Grass', grip: 1.0, side: 0.9 },
  dirt: { label: 'Dirt', grip: 0.88, side: 0.72 },
  concrete: { label: 'Concrete', grip: 1.25, side: 1.0 },
  timber: { label: 'Timber', grip: 1.1, side: 0.95 },
  steel: { label: 'Steel', grip: 0.85, side: 0.8 },
  rubber: { label: 'Rubber', grip: 1.3, side: 1.1 },
  plastic: { label: 'Plastic', grip: 0.9, side: 0.85 },
};

export const DEFAULT_SURFACE = 'grass';
