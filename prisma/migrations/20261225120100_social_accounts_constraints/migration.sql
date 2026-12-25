-- ─────────────────────────────────────────────────────────────────────────────
-- REVIEWED SQL — the networks' own numbers (docs/phase-6/README.md §93).
-- Hand-written; any change needs a second reviewer. Guarded by tests/integration/social-sync.test.ts.
--
-- Review decisions:
--  • only the four networks; tokens are never plaintext (IV 12 + ≥ 2 bytes + tag 16); https links;
--  • a count is never negative;
--  • what was typed by hand before this release becomes history (one follower number a day, the
--    last one typed; the goals), and the typed rows stay where they are.
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE "SocialAccount" ADD CONSTRAINT social_account_shape CHECK (
  network IN ('instagram', 'tiktok', 'youtube', 'twitch')
  AND char_length("accountId") BETWEEN 1 AND 128
  AND char_length(handle) BETWEEN 1 AND 120
  AND url LIKE 'https://%' AND char_length(url) <= 600
  AND (tokens IS NULL OR octet_length(tokens) BETWEEN 30 AND 16384)
  AND (error IS NULL OR char_length(error) <= 200)
);
ALTER TABLE "SocialDay" ADD CONSTRAINT social_day_shape CHECK (
  network IN ('instagram', 'tiktok', 'youtube', 'twitch')
  AND (followers IS NULL OR followers >= 0) AND (views IS NULL OR views >= 0)
  AND "viewerSum" >= 0 AND "viewerSamples" >= 0 AND ("viewerPeak" IS NULL OR "viewerPeak" >= 0)
);
ALTER TABLE "SocialItem" ADD CONSTRAINT social_item_shape CHECK (
  network IN ('instagram', 'tiktok', 'youtube', 'twitch')
  AND char_length(id) BETWEEN 1 AND 128 AND char_length(title) BETWEEN 1 AND 200
  AND url LIKE 'https://%' AND char_length(url) <= 600 AND format ~ '^[a-z]{3,16}$'
  AND (views IS NULL OR views >= 0) AND (likes IS NULL OR likes >= 0)
  AND (comments IS NULL OR comments >= 0) AND (shares IS NULL OR shares >= 0)
);

INSERT INTO "SocialDay" (network, day, followers)
SELECT DISTINCT ON (data->>'network', data->>'day')
  data->>'network', (data->>'day')::date, (data->>'followers')::integer
FROM "PanelRecord"
WHERE kind = 'metric' AND data->>'network' IN ('instagram', 'tiktok', 'youtube', 'twitch')
  AND data->>'day' ~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' AND data->>'followers' ~ '^[0-9]{1,9}$'
ORDER BY data->>'network', data->>'day', "createdAt" DESC;

INSERT INTO "PanelRecord" (id, kind, data, "editedById", "updatedAt")
SELECT DISTINCT ON (data->>'network')
  gen_random_uuid(), 'goal',
  jsonb_build_object('network', data->>'network', 'goal', (data->>'goal')::integer),
  "editedById", "updatedAt"
FROM "PanelRecord"
WHERE kind = 'account' AND data->>'goal' ~ '^[1-9][0-9]{0,8}$'
ORDER BY data->>'network', "createdAt" DESC;
