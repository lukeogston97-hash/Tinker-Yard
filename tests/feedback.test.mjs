// The feedback API (functions/api/feedback.js and server/feedback.js), with a stand-in database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost } from '../functions/api/feedback.js';
import { LIMITS, clean } from '../server/feedback.js';

const URL_ = 'https://tinker-yard.pages.dev/api/feedback';

/** A fake D1 database that records statements. @param {number} [recent] messages already sent today */
function fakeDb(recent = 0) {
  /** @type {{ sql: string, values: unknown[] }[]} */
  const inserts = [];
  const db = {
    /** @param {string} sql */
    prepare(sql) {
      /** @type {unknown[]} */
      let values = [];
      const statement = {
        /** @param {...unknown} v */
        bind: (...v) => { values = v; return statement; },
        first: async () => ({ n: recent }),
        run: async () => { inserts.push({ sql, values }); return {}; },
      };
      return statement;
    },
  };
  return { db, inserts };
}

/** @param {unknown} body @param {Record<string, string>} [headers] */
function post(body, headers = {}) {
  return new Request(URL_, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: 'https://tinker-yard.pages.dev', 'cf-connecting-ip': '203.0.113.7', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

test('feedback is saved with its details', async () => {
  const { db, inserts } = fakeDb();
  const res = await onRequestPost({
    request: post({ kind: 'bug', message: '  The red buggy flips too easily \u0007 ', contact: 'Luke', info: { version: '0.0.2', channel: 'test', device: 'touch' } }),
    env: { DB: db },
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, message: 'Thanks' });
  assert.equal(inserts.length, 1);
  const [kind, message, contact, version, channel, device] = inserts[0].values;
  assert.deepEqual([kind, message, contact, version, channel, device], ['bug', 'The red buggy flips too easily', 'Luke', '0.0.2', 'test', 'touch']);
  const sender = inserts[0].values.at(-1);
  assert.match(String(sender), /^[0-9a-f]{24}$/, 'only a hash of the address is stored');
});

test('unknown kinds are filed as other, and long text is cut', async () => {
  const { db, inserts } = fakeDb();
  await onRequestPost({ request: post({ kind: 'rant', message: 'x'.repeat(5000) }), env: { DB: db } });
  assert.equal(inserts[0].values[0], 'other');
  assert.equal(String(inserts[0].values[1]).length, LIMITS.message);
});

test('bots that fill the hidden field are thanked and ignored', async () => {
  const { db, inserts } = fakeDb();
  const res = await onRequestPost({ request: post({ message: 'Buy cheap things', website: 'http://spam.example' }), env: { DB: db } });
  assert.equal(res.status, 200);
  assert.equal(inserts.length, 0);
});

test('empty, broken and cross-site messages are turned away', async () => {
  const { db, inserts } = fakeDb();
  assert.equal((await onRequestPost({ request: post({ message: ' hi' }), env: { DB: db } })).status, 400);
  assert.equal((await onRequestPost({ request: post('{not json'), env: { DB: db } })).status, 400);
  assert.equal((await onRequestPost({ request: post({ message: 'hello there' }, { origin: 'https://elsewhere.example' }), env: { DB: db } })).status, 403);
  assert.equal(inserts.length, 0);
});

test('one sender gets a daily limit', async () => {
  const { db, inserts } = fakeDb(LIMITS.perDay);
  const res = await onRequestPost({ request: post({ message: 'One more idea' }), env: { DB: db } });
  assert.equal(res.status, 429);
  assert.equal(inserts.length, 0);
});

test('without a database the game is told feedback is off', async () => {
  const res = await onRequestPost({ request: post({ message: 'Hello yard' }), env: {} });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).ok, false);
});

test('clean() keeps text and drops everything else', () => {
  assert.equal(clean('  a\u0000b  ', 10), 'ab');
  assert.equal(clean(42, 10), '');
  assert.equal(clean('abcdef', 3), 'abc');
});
