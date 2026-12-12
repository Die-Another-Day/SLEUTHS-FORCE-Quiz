DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE quizzes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Forensic Science',
  status TEXT NOT NULL DEFAULT 'draft',
  access_code TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 30,
  per_question_seconds INTEGER NOT NULL DEFAULT 0,
  negative_marks INTEGER NOT NULL DEFAULT 0,
  max_violations INTEGER NOT NULL DEFAULT 3,
  shuffle_questions INTEGER NOT NULL DEFAULT 1,
  shuffle_options INTEGER NOT NULL DEFAULT 1,
  opens_at INTEGER,
  closes_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id INTEGER NOT NULL,
  prompt TEXT NOT NULL,
  options_json TEXT NOT NULL,
  correct_index INTEGER NOT NULL,
  points INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quiz_id INTEGER NOT NULL,
  participant_name TEXT NOT NULL,
  id_label TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  score INTEGER,
  total_points INTEGER NOT NULL DEFAULT 0,
  question_order_json TEXT NOT NULL,
  option_orders_json TEXT NOT NULL,
  answers_json TEXT NOT NULL DEFAULT '{}',
  violation_count INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER NOT NULL,
  submitted_at INTEGER
);
--> statement-breakpoint
CREATE TABLE violations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  attempt_id INTEGER NOT NULL,
  quiz_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
