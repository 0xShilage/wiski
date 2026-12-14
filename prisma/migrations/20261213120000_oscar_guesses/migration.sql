-- Oscar guesses (docs/phase-6/README.md §69): one guess per viewer, category and edition.
CREATE TABLE "OscarGuess" (
    "edition" INTEGER NOT NULL,
    "userId" UUID NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "nomineeId" VARCHAR(16) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "OscarGuess_pkey" PRIMARY KEY ("edition","userId","category")
);

CREATE INDEX "OscarGuess_edition_category_nomineeId_idx" ON "OscarGuess"("edition", "category", "nomineeId");

CREATE INDEX "OscarGuess_userId_idx" ON "OscarGuess"("userId");

ALTER TABLE "OscarGuess" ADD CONSTRAINT "OscarGuess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
