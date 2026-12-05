CREATE TABLE IF NOT EXISTS exam_results (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 exam_type TEXT NOT NULL DEFAULT 'CBT',
 subject TEXT NOT NULL,
 score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 100),
 total INTEGER NOT NULL CHECK(total > 0),
 created_at TEXT NOT NULL,
 client_ref TEXT UNIQUE
);
CREATE INDEX IF NOT EXISTS exam_results_feed_idx ON exam_results(exam_type,created_at,score);
CREATE INDEX IF NOT EXISTS exam_results_user_idx ON exam_results(user_id,created_at);
