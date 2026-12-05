CREATE TABLE IF NOT EXISTS scholarship_submissions (
 id TEXT PRIMARY KEY,
 submitter_id TEXT NOT NULL REFERENCES users(id),
 title TEXT NOT NULL,
 sponsor TEXT NOT NULL,
 country TEXT NOT NULL,
 deadline TEXT NOT NULL DEFAULT '',
 url TEXT NOT NULL DEFAULT '',
 details TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 created_at TEXT NOT NULL,
 reviewed_at TEXT,
 reviewed_by TEXT REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS scholarship_submissions_status_idx ON scholarship_submissions(status,created_at);
