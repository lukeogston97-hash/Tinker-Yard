// Copies the libraries the game needs out of ar-rc/node_modules into site/ar/vendor,
// so the published site has no build step and no CDN dependency.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const out = join(root, '..', 'site', 'ar', 'vendor');

const copy = (from, to) => { mkdirSync(dirname(join(out, to)), { recursive: true }); cpSync(join(nm, from), join(out, to)); };

// three.js core (the module build is split in two files that reference each other)
copy('three/build/three.module.js', 'three/three.module.js');
copy('three/build/three.core.js', 'three/three.core.js');
copy('three/LICENSE', 'three/LICENSE');
// three.js add-ons we use (they import "three" through the import map in index.html)
for (const f of [
  'geometries/RoundedBoxGeometry.js',
  'geometries/ConvexGeometry.js',
  'math/ConvexHull.js',
  'environments/RoomEnvironment.js',
  'utils/BufferGeometryUtils.js',
]) copy(`three/examples/jsm/${f}`, `three/addons/${f}`);

// Rapier physics (compat build: the WebAssembly is embedded in the .mjs)
copy('@dimforge/rapier3d-compat/dist/rapier.mjs', 'rapier/rapier.mjs');
copy('@dimforge/rapier3d-compat/LICENSE', 'rapier/LICENSE');

// UI fonts (Barlow, SIL Open Font License)
for (const w of [600, 700]) copy(`@fontsource/barlow-condensed/files/barlow-condensed-latin-${w}-normal.woff2`, `fonts/barlow-condensed-${w}.woff2`);
for (const w of [400, 500, 600]) copy(`@fontsource/barlow/files/barlow-latin-${w}-normal.woff2`, `fonts/barlow-${w}.woff2`);
copy('@fontsource/barlow/LICENSE', 'fonts/LICENSE');

const ver = (p) => JSON.parse(readFileSync(join(nm, p, 'package.json'))).version;
writeFileSync(join(out, 'VERSIONS.txt'), `three ${ver('three')}\n@dimforge/rapier3d-compat ${ver('@dimforge/rapier3d-compat')}\n`);
console.log('vendored:', readFileSync(join(out, 'VERSIONS.txt'), 'utf8').trim().replace(/\n/g, ', '));
