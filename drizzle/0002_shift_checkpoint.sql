CREATE TABLE shift_report_revision (
  report_date TEXT PRIMARY KEY NOT NULL,
  revision INTEGER NOT NULL,
  published_at TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE shift_checkpoint_review (
  user_id TEXT NOT NULL,
  report_date TEXT NOT NULL,
  revision INTEGER NOT NULL,
  reviewed_at TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('no_action','follow_up')),
  PRIMARY KEY (user_id, report_date, revision)
);
--> statement-breakpoint
CREATE TRIGGER shift_report_insert AFTER INSERT ON shared_reporting
WHEN NEW.rep <> '(team total)' AND json_type(NEW.payload,'$.issued') IN ('integer','real')
BEGIN
  INSERT INTO shift_report_revision VALUES (NEW.date,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  ON CONFLICT(report_date) DO UPDATE SET revision=revision+1, published_at=excluded.published_at;
END;
--> statement-breakpoint
CREATE TRIGGER shift_report_update AFTER UPDATE OF payload ON shared_reporting
WHEN NEW.rep <> '(team total)' AND json_extract(OLD.payload,'$.issued') IS NOT json_extract(NEW.payload,'$.issued')
BEGIN
  INSERT INTO shift_report_revision VALUES (NEW.date,1,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  ON CONFLICT(report_date) DO UPDATE SET revision=revision+1, published_at=excluded.published_at;
END;
