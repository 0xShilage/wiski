-- ─────────────────────────────────────────────────────────────────────────────
-- REVIEWED SQL — Oscar guesses (docs/phase-6/README.md §69). Hand-written; any change needs a
-- second reviewer. Guarded by tests/integration/oscar-guesses.test.ts.
--
-- Review decisions:
--  1. The edition is a ceremony number (1…200), like the board's.
--  2. The category is a board key and the nominee an id on the board: the same characters the
--     board's schema accepts (src/server/site/oscars.ts), so nothing else can be stored.
--  3. Whether the nominee is on the board, and whether guessing is still open, is checked by the
--     app in the same request (the board is a JSON setting, not rows the database can reference).
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE "OscarGuess" ADD CONSTRAINT oscar_guess_edition CHECK (edition BETWEEN 1 AND 200);
ALTER TABLE "OscarGuess" ADD CONSTRAINT oscar_guess_category
  CHECK (category ~ '^[a-z0-9-]{2,40}$');
ALTER TABLE "OscarGuess" ADD CONSTRAINT oscar_guess_nominee
  CHECK ("nomineeId" ~ '^[a-z0-9]{1,16}$');
