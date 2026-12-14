CREATE TABLE supervisor_quest_check (
  user_id TEXT NOT NULL,
  quest_date TEXT NOT NULL,
  task TEXT NOT NULL CHECK (task IN ('issued','performance','huddle')),
  checked_at TEXT NOT NULL,
  PRIMARY KEY (user_id,quest_date,task)
);
