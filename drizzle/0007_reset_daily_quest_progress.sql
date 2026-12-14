DROP TABLE supervisor_quest_check;
--> statement-breakpoint
CREATE TABLE supervisor_quest_check (
  user_id TEXT NOT NULL,
  quest_date TEXT NOT NULL,
  task TEXT NOT NULL CHECK (task IN ('issued','performance','huddle')),
  checked_at TEXT NOT NULL,
  PRIMARY KEY (user_id,quest_date,task)
);
--> statement-breakpoint
DROP TABLE department_quest_check;
--> statement-breakpoint
CREATE TABLE department_quest_check (
  department TEXT NOT NULL CHECK (department IN ('resale','revisits')),
  user_id TEXT NOT NULL,
  quest_date TEXT NOT NULL,
  task TEXT NOT NULL CHECK (task IN ('issued','performance','huddle')),
  checked_at TEXT NOT NULL,
  PRIMARY KEY (department,user_id,quest_date,task)
);
