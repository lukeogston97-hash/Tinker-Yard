// Saves a message from the Feedback panel. Served at POST /api/feedback by the
// Cloudflare Pages Function in functions/api/feedback.js, and by the local dev
// server. Messages go to the `feedback` table of the `tinkeryard` D1 database
// (bound as DB in wrangler.toml; table in db/feedback.sql). Read them in the
// Cloudflare dashboard under Storage & databases, D1, tinkeryard.

/**
 * The small part of Cloudflare's D1 binding used here.
 * @typedef {{
 *   bind: (...values: unknown[]) => D1Statement,
 *   first: () => Promise<Record<string, unknown> | null>,
 *   run: () => Promise<unknown>,
 * }} D1Statement
 * @typedef {{ prepare: (sql: string) => D1Statement }} D1Database
 * @typedef {{ DB?: D1Database }} Env
 */

export const LIMITS = {
  /** characters */
  message: 2000,
  contact: 120,
  /** messages from one sender in 24 hours */
  perDay: 12,
  /** bytes */
  body: 16384,
};

export const KINDS = ['bug', 'idea', 'other'];

/** @param {{ request: Request, env: Env }} context */
export async function handleFeedback({ request, env }) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return reply(403, 'Send feedback from inside the game');
  if (Number(request.headers.get('content-length') ?? 0) > LIMITS.body) return reply(413, 'That message is too long');
  if (!env.DB) return reply(503, 'Feedback is not switched on yet');

  /** @type {any} */
  let body;
  try {
    body = await request.json();
  } catch {
    return reply(400, 'That did not look like feedback');
  }
  if (!body || typeof body !== 'object') return reply(400, 'That did not look like feedback');
  // People never see this field; bots fill in everything. Pretend it worked.
  if (clean(body.website, 200)) return reply(200, 'Thanks');

  const message = clean(body.message, LIMITS.message);
  if (message.length < 3) return reply(400, 'Write a little more first');
  const kind = KINDS.includes(body.kind) ? body.kind : 'other';
  const info = body.info && typeof body.info === 'object' ? body.info : {};
  const sender = await senderId(request.headers.get('cf-connecting-ip') ?? 'local');

  try {
    const recent = await env.DB
      .prepare("SELECT COUNT(*) AS n FROM feedback WHERE sender = ? AND created_at > strftime('%Y-%m-%dT%H:%M:%SZ', 'now', '-1 day')")
      .bind(sender)
      .first();
    if (Number(recent?.n ?? 0) >= LIMITS.perDay) return reply(429, 'That is plenty for today. Thanks!');

    await env.DB
      .prepare('INSERT INTO feedback (kind, message, contact, version, channel, device, quality, screen, user_agent, player, sender) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(
        kind, message, clean(body.contact, LIMITS.contact) || null,
        clean(info.version, 20) || null, clean(info.channel, 12) || null, clean(info.device, 12) || null,
        clean(info.quality, 12) || null, clean(info.screen, 24) || null,
        clean(request.headers.get('user-agent'), 240) || null, clean(info.player, 48) || null, sender,
      )
      .run();
  } catch (error) {
    console.error('feedback not saved', error);
    return reply(503, 'Feedback is having a rest. Try again soon.');
  }
  return reply(200, 'Thanks');
}

/** @param {number} status @param {string} message */
function reply(status, message) {
  return Response.json({ ok: status < 300, message }, { status, headers: { 'cache-control': 'no-store' } });
}

/** Trimmed text without control characters, or '' for anything that isn't text. @param {unknown} value @param {number} max */
export function clean(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max);
}

/** A one-way id per network, so the daily limit works without storing addresses. @param {string} ip */
async function senderId(ip) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`tinkeryard:${ip}`));
  return [...new Uint8Array(digest).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
