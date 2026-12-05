CREATE TABLE IF NOT EXISTS exam_questions (
 id TEXT PRIMARY KEY,
 exam_type TEXT NOT NULL,
 subject TEXT NOT NULL,
 question_text TEXT NOT NULL,
 option_a TEXT NOT NULL,
 option_b TEXT NOT NULL,
 option_c TEXT NOT NULL,
 option_d TEXT NOT NULL,
 correct_option INTEGER NOT NULL CHECK(correct_option BETWEEN 0 AND 3),
 explanation TEXT NOT NULL DEFAULT '',
 source_year TEXT NOT NULL DEFAULT '',
 is_published INTEGER NOT NULL DEFAULT 0 CHECK(is_published IN (0,1)),
 created_by TEXT NOT NULL REFERENCES users(id),
 created_at TEXT NOT NULL,
 updated_at TEXT
);
CREATE INDEX IF NOT EXISTS exam_questions_lookup_idx ON exam_questions(exam_type,subject,is_published,created_at);
