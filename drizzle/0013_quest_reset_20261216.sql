ALTER TABLE supervisor_quest_check RENAME TO supervisor_quest_check_before_reset_20261216;
--> statement-breakpoint
CREATE TABLE supervisor_quest_check (
  user_id TEXT NOT NULL,
  quest_date TEXT NOT NULL,
  task TEXT NOT NULL CHECK (task IN ('issued','performance','huddle')),
  checked_at TEXT NOT NULL,
  PRIMARY KEY (user_id,quest_date,task)
);
--> statement-breakpoint
ALTER TABLE department_quest_check RENAME TO department_quest_check_before_reset_20261216;
--> statement-breakpoint
CREATE TABLE department_quest_check (
  department TEXT NOT NULL CHECK (department IN ('resale','revisits')),
  user_id TEXT NOT NULL,
  quest_date TEXT NOT NULL,
  task TEXT NOT NULL CHECK (task IN ('issued','performance','huddle')),
  checked_at TEXT NOT NULL,
  PRIMARY KEY (department,user_id,quest_date,task)
);

--> statement-breakpoint
ALTER TABLE ren_daily_chest RENAME TO ren_daily_chest_before_reset_20261216;
--> statement-breakpoint
CREATE TABLE ren_daily_chest (
 user_id TEXT NOT NULL,
 day TEXT NOT NULL,
 item TEXT NOT NULL,
 PRIMARY KEY (user_id, day)
);
