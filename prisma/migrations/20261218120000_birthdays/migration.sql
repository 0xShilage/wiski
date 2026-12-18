-- Birthdays (docs/phase-6/README.md §71): day and month per viewer, set by the team.
CREATE TABLE "Birthday" (
    "userId" UUID NOT NULL,
    "month" INTEGER NOT NULL,
    "day" INTEGER NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Birthday_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX "Birthday_month_day_idx" ON "Birthday"("month", "day");

ALTER TABLE "Birthday" ADD CONSTRAINT "Birthday_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
