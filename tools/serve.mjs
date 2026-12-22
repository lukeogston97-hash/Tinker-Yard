// Tiny local server for testing: npm run serve, then open
// http://localhost:8080/test/ (release build at http://localhost:8080/).
// Serves the site/ folder, plus /api/feedback with a stand-in database that
// prints messages here instead of saving them.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleFeedback as feedback } from '../server/feedback.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'site');
const port = Number(process.env.PORT || 8080);
/** @type {Record<string, string>} */
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.ico': 'image/x-icon',
};

/** Stands in for the D1 database: nothing is stored, every message is printed. */
const localDb = {
  /** @param {string} sql */
  prepare(sql) {
    /** @type {unknown[]} */
    let values = [];
    const statement = {
      /** @param {...unknown} v */
      bind: (...v) => { values = v; return statement; },
      first: async () => ({ n: 0 }),
      run: async () => {
        if (sql.startsWith('INSERT')) console.log(`Feedback (${values[0]}): ${values[1]}${values[2] ? ` [${values[2]}]` : ''}`);
        return {};
      },
    };
    return statement;
  },
};

/** @param {import('node:http').IncomingMessage} req @param {URL} url */
async function api(req, url) {
  if (url.pathname !== '/api/feedback' || req.method !== 'POST') return new Response('not found', { status: 404 });
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  /** @type {Record<string, string>} */
  const headers = {};
  for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') headers[key] = value;
  const request = new Request(url, { method: 'POST', headers, body: Buffer.concat(chunks) });
  return feedback({ request, env: { DB: localDb } });
}

createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) {
      const response = await api(req, url);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    let path = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!path.startsWith(root)) throw new Error('outside root');
    if ((await stat(path)).isDirectory()) path = join(path, 'index.html');
    const body = await readFile(path);
    res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  }
}).listen(port, () => console.log(`Tinkeryard dev server: http://localhost:${port}/test/`));
