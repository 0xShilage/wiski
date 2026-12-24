-- ─────────────────────────────────────────────────────────────────────────────
-- REVIEWED SQL — the panel's personal and social records (docs/phase-6/README.md §90).
-- Hand-written; any change needs a second reviewer. Guarded by tests/integration/personal.test.ts
-- and tests/integration/social.test.ts.
--
-- Review decisions:
--  • a personal row is never plaintext: IV (12) + at least 2 bytes + tag (16), at most 32 KB;
--  • kinds are short slugs (the application holds the lists); JSON is an object, at most 64 KB.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE "PersonalRecord" ADD CONSTRAINT personal_record_shape CHECK (
  kind ~ '^[a-z]{3,16}$' AND version >= 1 AND octet_length(data) BETWEEN 30 AND 32768
);
ALTER TABLE "PanelRecord" ADD CONSTRAINT panel_record_shape CHECK (
  kind ~ '^[a-z]{3,16}$' AND version >= 1
  AND jsonb_typeof(data) = 'object' AND octet_length(data::text) <= 65536
);
ALTER TABLE "FeedCache" ADD CONSTRAINT feed_cache_shape CHECK (
  key ~ '^[a-z]{2,12}(:[A-Za-z]{2,8})?$' AND (error IS NULL OR char_length(error) <= 200)
);
