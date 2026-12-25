-- CreateTable
CREATE TABLE "SocialAccount" (
    "network" TEXT NOT NULL,
    "on" BOOLEAN NOT NULL DEFAULT true,
    "accountId" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "tokens" BYTEA,
    "renewBy" TIMESTAMPTZ(3),
    "connectedAt" TIMESTAMPTZ(3) NOT NULL,
    "syncedAt" TIMESTAMPTZ(3),
    "triedAt" TIMESTAMPTZ(3),
    "error" TEXT,

    CONSTRAINT "SocialAccount_pkey" PRIMARY KEY ("network")
);

-- CreateTable
CREATE TABLE "SocialDay" (
    "network" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "followers" INTEGER,
    "views" INTEGER,
    "viewerSum" INTEGER NOT NULL DEFAULT 0,
    "viewerSamples" INTEGER NOT NULL DEFAULT 0,
    "viewerPeak" INTEGER,

    CONSTRAINT "SocialDay_pkey" PRIMARY KEY ("network","day")
);

-- CreateTable
CREATE TABLE "SocialItem" (
    "network" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "publishedAt" TIMESTAMPTZ(3) NOT NULL,
    "views" INTEGER,
    "likes" INTEGER,
    "comments" INTEGER,
    "shares" INTEGER,
    "postId" UUID,
    "readAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "SocialItem_pkey" PRIMARY KEY ("network","id")
);

-- CreateIndex
CREATE INDEX "SocialItem_publishedAt_idx" ON "SocialItem"("publishedAt");

-- CreateIndex
CREATE INDEX "SocialItem_postId_idx" ON "SocialItem"("postId");

-- AddForeignKey
ALTER TABLE "SocialItem" ADD CONSTRAINT "SocialItem_postId_fkey" FOREIGN KEY ("postId") REFERENCES "PanelRecord"("id") ON DELETE SET NULL ON UPDATE CASCADE;
