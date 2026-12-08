// POST /api/feedback (Cloudflare Pages Function). The work is in server/feedback.js.
import { handleFeedback } from '../../server/feedback.js';

/** @param {{ request: Request, env: import('../../server/feedback.js').Env }} context */
export function onRequestPost(context) {
  return handleFeedback(context);
}
