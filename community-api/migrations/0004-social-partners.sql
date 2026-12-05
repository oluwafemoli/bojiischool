CREATE TABLE IF NOT EXISTS user_follows (
 follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 following_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 created_at TEXT NOT NULL,
 PRIMARY KEY(follower_id,following_id),
 CHECK(follower_id <> following_id)
);
CREATE INDEX IF NOT EXISTS user_follows_following_idx ON user_follows(following_id,created_at);
CREATE TABLE IF NOT EXISTS partner_applications (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 organisation TEXT NOT NULL,
 partner_type TEXT NOT NULL,
 location TEXT NOT NULL,
 contact TEXT NOT NULL,
 website TEXT NOT NULL DEFAULT '',
 notes TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 created_at TEXT NOT NULL,
 reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS partner_applications_user_idx ON partner_applications(user_id,created_at);
