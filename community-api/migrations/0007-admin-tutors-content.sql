-- Admin publishing, separate tutor community and tutor performance.
CREATE TABLE IF NOT EXISTS content_posts (
 id TEXT PRIMARY KEY,
 post_type TEXT NOT NULL CHECK(post_type IN ('blog','education-news','store','announcement','tutor-community')),
 title TEXT NOT NULL,
 body TEXT NOT NULL,
 price REAL NOT NULL DEFAULT 0,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','published','rejected','removed')),
 author_id TEXT NOT NULL REFERENCES users(id),
 reviewed_by TEXT REFERENCES users(id),
 created_at TEXT NOT NULL,
 reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS content_posts_feed_idx ON content_posts(post_type,status,created_at);
CREATE TABLE IF NOT EXISTS tutor_students (
 tutor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL,
 PRIMARY KEY(tutor_id,student_id)
);
CREATE TABLE IF NOT EXISTS tutor_reviews (
 id TEXT PRIMARY KEY,
 tutor_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 student_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
 review TEXT NOT NULL DEFAULT '',
 created_at TEXT NOT NULL,
 UNIQUE(tutor_id,student_id)
);
CREATE INDEX IF NOT EXISTS tutor_reviews_tutor_idx ON tutor_reviews(tutor_id,created_at);
