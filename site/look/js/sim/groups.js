// Copied from the AR game (site/ar) for the look test. The real game gets its own copy in site/test/game/sim.
// Collision groups. Parts of the car never collide with each other
// (wheels pass through the arches; bump stops limit travel instead).
export const G = { GROUND: 0x0001, ROCK: 0x0002, CAR: 0x0004, WHEEL: 0x0008, LOOSE: 0x0010, REAL: 0x0020 };
export const groups = (membership, filter) => (((membership & 0xffff) << 16) | (filter & 0xffff)) >>> 0;

const WORLD = G.GROUND | G.ROCK | G.LOOSE | G.REAL;
export const CAR_PART = groups(G.CAR, WORLD);
export const CAR_WHEEL = groups(G.WHEEL, WORLD);
export const STATIC_WORLD = (m) => groups(m, 0xffff);
export const LOOSE = groups(G.LOOSE, 0xffff);
