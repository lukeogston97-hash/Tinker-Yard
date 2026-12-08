// Publishes the test build to the main link: copies site/test/index.html and
// site/test/game/ to the site root. Run only after Luke has tested and said yes.
//   npm run release
import { cpSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = join(dirname(fileURLToPath(import.meta.url)), '..', 'site');

rmSync(join(site, 'game'), { recursive: true, force: true });
cpSync(join(site, 'test', 'game'), join(site, 'game'), { recursive: true });
writeFileSync(join(site, 'index.html'), readFileSync(join(site, 'test', 'index.html'), 'utf8'));
console.log('Released the test build to the main link. Commit and push to publish.');
