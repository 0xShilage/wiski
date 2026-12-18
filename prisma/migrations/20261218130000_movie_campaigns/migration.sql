-- Movies are crowdfunded (2026-12-18): a movie's campaign is opened by its first contribution,
-- so it has no opener.
ALTER TABLE "Campaign" ALTER COLUMN "openedById" DROP NOT NULL;
