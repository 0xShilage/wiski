-- ─────────────────────────────────────────────────────────────────────────────
-- REVIEWED SQL — Birthdays (docs/phase-6/README.md §71). Hand-written; any change needs a second
-- reviewer. Guarded by tests/integration/birthdays.test.ts.
--
-- Review decision: a real day of a real month, 29 February included (shown on the 28th in other
-- years). There is no year column on purpose: the site never knows anyone's age.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE "Birthday" ADD CONSTRAINT birthday_date CHECK (
  month BETWEEN 1 AND 12
  AND day BETWEEN 1 AND (CASE month WHEN 2 THEN 29 WHEN 4 THEN 30 WHEN 6 THEN 30 WHEN 9 THEN 30 WHEN 11 THEN 30 ELSE 31 END)
);
