// Publishes the test build to the main link: copies test/index.html and
// test/game/ to the repo root. Run only after Luke has tested and said yes.
//   npm run release
import { cpSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

rmSync(join(root, 'game'), { recursive: true, force: true });
cpSync(join(root, 'test', 'game'), join(root, 'game'), { recursive: true });
const html = readFileSync(join(root, 'test', 'index.html'), 'utf8');
writeFileSync(join(root, 'index.html'), html);
console.log('Released test build to the main link. Commit and push to publish.');
