CREATE TABLE bonus_mission_submission (
  id TEXT PRIMARY KEY NOT NULL,
  department TEXT NOT NULL CHECK (department IN ('cancel','resale','revisits')),
  report_month TEXT NOT NULL,
  user_id TEXT NOT NULL,
  submitter TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('missing','up','down','flat')),
  filename TEXT NOT NULL,
  file_base64 TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','returned')),
  review_note TEXT,
  UNIQUE (department, report_month, user_id)
);
--> statement-breakpoint
CREATE INDEX bonus_mission_review ON bonus_mission_submission (department, status, submitted_at);
