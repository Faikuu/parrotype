-- CreateTable
CREATE TABLE "Challenge" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "slug" TEXT NOT NULL,
    "creatorId" INTEGER,
    "language" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "mode2" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "scoreToBeat" REAL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "Challenge_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChallengeTake" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "challengeId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "resultId" INTEGER NOT NULL,
    "wpm" REAL NOT NULL,
    "accuracy" REAL NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ChallengeTake_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "Challenge" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChallengeTake_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ChallengeTake_resultId_fkey" FOREIGN KEY ("resultId") REFERENCES "Result" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WarmupDay" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "day" TEXT NOT NULL,
    CONSTRAINT "WarmupDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Season" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "SeasonResult" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "seasonId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "rank" INTEGER NOT NULL,
    "wpm" REAL NOT NULL,
    "tier" TEXT NOT NULL,
    CONSTRAINT "SeasonResult_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "Season" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SeasonResult_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SystemSetting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "updatedBy" INTEGER
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Result" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "mode2" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "wpm" REAL NOT NULL,
    "rawWpm" REAL NOT NULL,
    "accuracy" REAL NOT NULL,
    "consistency" REAL NOT NULL,
    "durationMs" INTEGER NOT NULL,
    "correctChars" INTEGER NOT NULL,
    "incorrectChars" INTEGER NOT NULL,
    "extraChars" INTEGER NOT NULL,
    "missedChars" INTEGER NOT NULL,
    "punctuation" BOOLEAN NOT NULL,
    "numbers" BOOLEAN NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "eventId" INTEGER,
    "challengeId" INTEGER,
    CONSTRAINT "Result_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Result_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Result_challengeId_fkey" FOREIGN KEY ("challengeId") REFERENCES "Challenge" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Result" ("accuracy", "consistency", "correctChars", "createdAt", "durationMs", "eventId", "extraChars", "id", "incorrectChars", "language", "missedChars", "mode", "mode2", "numbers", "punctuation", "rawWpm", "userId", "verified", "wpm") SELECT "accuracy", "consistency", "correctChars", "createdAt", "durationMs", "eventId", "extraChars", "id", "incorrectChars", "language", "missedChars", "mode", "mode2", "numbers", "punctuation", "rawWpm", "userId", "verified", "wpm" FROM "Result";
DROP TABLE "Result";
ALTER TABLE "new_Result" RENAME TO "Result";
CREATE INDEX "Result_userId_createdAt_idx" ON "Result"("userId", "createdAt");
CREATE INDEX "Result_mode_mode2_language_wpm_idx" ON "Result"("mode", "mode2", "language", "wpm");
CREATE INDEX "Result_userId_mode_mode2_language_wpm_idx" ON "Result"("userId", "mode", "mode2", "language", "wpm");
CREATE INDEX "Result_eventId_wpm_idx" ON "Result"("eventId", "wpm");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Challenge_slug_key" ON "Challenge"("slug");

-- CreateIndex
CREATE INDEX "Challenge_creatorId_idx" ON "Challenge"("creatorId");

-- CreateIndex
CREATE INDEX "Challenge_expiresAt_idx" ON "Challenge"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChallengeTake_resultId_key" ON "ChallengeTake"("resultId");

-- CreateIndex
CREATE INDEX "ChallengeTake_challengeId_wpm_idx" ON "ChallengeTake"("challengeId", "wpm");

-- CreateIndex
CREATE UNIQUE INDEX "ChallengeTake_challengeId_userId_key" ON "ChallengeTake"("challengeId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "WarmupDay_userId_day_key" ON "WarmupDay"("userId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "Season_slug_key" ON "Season"("slug");

-- CreateIndex
CREATE INDEX "Season_status_startsAt_idx" ON "Season"("status", "startsAt");

-- CreateIndex
CREATE INDEX "SeasonResult_userId_idx" ON "SeasonResult"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SeasonResult_seasonId_userId_key" ON "SeasonResult"("seasonId", "userId");


-- Data: Administrators gets the three 2.6 permissions (Moderators gets none of them).
INSERT INTO "GroupPermission" ("groupId", "permission")
SELECT "g"."id", "k"."permission"
FROM "PermissionGroup" AS "g"
CROSS JOIN (
  SELECT 'seasons.manage' AS "permission"
  UNION ALL SELECT 'challenges.manage' AS "permission"
  UNION ALL SELECT 'settings.manage' AS "permission"
) AS "k"
WHERE "g"."name" = 'Administrators';
