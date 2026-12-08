-- Feedback from the in-game Feedback panel (server/feedback.js).
-- Lives in the `tinkeryard` D1 database on Luke's Cloudflare account.
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  kind TEXT NOT NULL,     -- bug, idea or other
  message TEXT NOT NULL,
  contact TEXT,           -- name or email, if they left one
  version TEXT,
  channel TEXT,           -- test or release
  device TEXT,            -- touch or desktop
  quality TEXT,           -- graphics preset in use
  screen TEXT,            -- e.g. 1920x1080
  user_agent TEXT,
  player TEXT,            -- random id kept on their device
  sender TEXT NOT NULL    -- hash of the network address, for the daily limit
);
CREATE INDEX IF NOT EXISTS feedback_sender_time ON feedback (sender, created_at);
