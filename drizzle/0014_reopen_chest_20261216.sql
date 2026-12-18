ALTER TABLE ren_daily_chest RENAME TO ren_daily_chest_before_reopen_20261216;
--> statement-breakpoint
CREATE TABLE ren_daily_chest (
 user_id TEXT NOT NULL,
 day TEXT NOT NULL,
 item TEXT NOT NULL,
 PRIMARY KEY (user_id, day)
);
