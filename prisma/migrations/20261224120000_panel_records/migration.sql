-- CreateTable
CREATE TABLE "PersonalRecord" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PersonalRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PanelRecord" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "editedById" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "PanelRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedCache" (
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "fetchedAt" TIMESTAMPTZ(3) NOT NULL,
    "error" TEXT,
    "triedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "FeedCache_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "PersonalRecord_userId_kind_idx" ON "PersonalRecord"("userId", "kind");

-- CreateIndex
CREATE INDEX "PanelRecord_kind_updatedAt_idx" ON "PanelRecord"("kind", "updatedAt");

-- CreateIndex
CREATE INDEX "PanelRecord_editedById_idx" ON "PanelRecord"("editedById");

-- AddForeignKey
ALTER TABLE "PersonalRecord" ADD CONSTRAINT "PersonalRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PanelRecord" ADD CONSTRAINT "PanelRecord_editedById_fkey" FOREIGN KEY ("editedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
