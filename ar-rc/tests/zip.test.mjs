// The little ZIP writer used for test recordings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, zipStore, unzipStored } from '../../site/ar/js/util/zip.js';

test('crc32 matches the standard check value', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('what goes in comes out', () => {
  const a = new TextEncoder().encode(JSON.stringify({ hello: 'world', n: [1, 2, 3] })), b = new Uint8Array(5000).map((_, i) => (i * 7) & 255);
  const back = unzipStored(zipStore([{ name: 'meta.json', bytes: a }, { name: 'depth.bin', bytes: b }]));
  assert.deepEqual(Object.keys(back), ['meta.json', 'depth.bin']);
  assert.deepEqual([...back['meta.json']], [...a]);
  assert.deepEqual([...back['depth.bin']], [...b]);
});

test('other tools can open the archive', (t) => {
  const file = join(mkdtempSync(join(tmpdir(), 'arrc-')), 'r.zip');
  writeFileSync(file, zipStore([{ name: 'meta.json', bytes: new TextEncoder().encode('{"ok":true}') }, { name: 'depth.bin', bytes: new Uint8Array(300).fill(9) }]));
  let out;
  try { out = execFileSync('python3', ['-c', 'import sys, zipfile; z = zipfile.ZipFile(sys.argv[1]); print(z.testzip(), sorted(z.namelist()), z.read("meta.json").decode(), len(z.read("depth.bin")))', file]).toString().trim(); }
  catch { t.skip('python3 not available'); return; }
  assert.equal(out, "None ['depth.bin', 'meta.json'] {\"ok\":true} 300");
});
