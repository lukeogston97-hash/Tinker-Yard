// Copies the third-party files the game needs from node_modules into
// site/test/game/vendor, so the site runs with no build step and no CDN.
// Run after changing a library version: npm run vendor
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const out = join(root, 'site', 'test', 'game', 'vendor');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

/** @param {string} from @param {string} to */
function copy(from, to) {
  mkdirSync(dirname(join(out, to)), { recursive: true });
  cpSync(join(nm, from), join(out, to), { recursive: true });
}

// Three.js core and the addon folders we import from
copy('three/build/three.module.min.js', 'three/three.module.min.js');
for (const dir of ['postprocessing', 'shaders', 'math', 'geometries', 'lights', 'utils']) {
  copy(`three/examples/jsm/${dir}`, `three/addons/${dir}`);
}

// Model loader (models are made in Blender and exported as .glb)
copy('three/examples/jsm/loaders/GLTFLoader.js', 'three/addons/loaders/GLTFLoader.js');

// Rapier physics (compat build: WebAssembly inlined, no extra fetch)
copy('@dimforge/rapier3d-compat/dist/rapier.mjs', 'rapier/rapier.mjs');

// Fonts (latin subset only)
const fonts = [
  ['@fontsource/big-shoulders-stencil/files/big-shoulders-stencil-latin-800-normal.woff2', 'big-shoulders-stencil-800.woff2'],
  ['@fontsource/big-shoulders/files/big-shoulders-latin-700-normal.woff2', 'big-shoulders-700.woff2'],
  ['@fontsource/big-shoulders/files/big-shoulders-latin-800-normal.woff2', 'big-shoulders-800.woff2'],
  ['@fontsource/barlow/files/barlow-latin-400-normal.woff2', 'barlow-400.woff2'],
  ['@fontsource/barlow/files/barlow-latin-500-normal.woff2', 'barlow-500.woff2'],
  ['@fontsource/barlow/files/barlow-latin-600-normal.woff2', 'barlow-600.woff2'],
];
for (const [from, to] of fonts) copy(from, `fonts/${to}`);

const pkg = (name) => JSON.parse(readFileSync(join(nm, name, 'package.json'), 'utf8'));
writeFileSync(join(out, 'LICENSES.md'), `# Third-party files

Copied by tools/vendor.mjs. Do not edit by hand.

- Three.js ${pkg('three').version} (MIT), https://threejs.org
- Rapier ${pkg('@dimforge/rapier3d-compat').version} (Apache-2.0), https://rapier.rs
- Big Shoulders and Big Shoulders Stencil (SIL Open Font License 1.1), via Fontsource
- Barlow (SIL Open Font License 1.1), via Fontsource
`);
console.log('vendored into', out);
