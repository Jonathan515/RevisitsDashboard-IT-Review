-- One-time Cancel Save reset. Later replays and other departments are unaffected.
DELETE FROM supervisor_quest_check
WHERE quest_date = '2026-12-15' AND (
  (task = 'issued' AND checked_at = '2026-12-15T17:59:01.416Z') OR
  (task = 'performance' AND checked_at = '2026-12-15T17:59:08.007Z') OR
  (task = 'huddle' AND checked_at = '2026-12-15T17:59:17.123Z')
);
