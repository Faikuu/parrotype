-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Season" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'time',
    "mode2" TEXT NOT NULL DEFAULT '60',
    "language" TEXT NOT NULL DEFAULT 'en',
    "startsAt" DATETIME NOT NULL,
    "endsAt" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "createdBy" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "new_Season" ("createdAt", "createdBy", "endsAt", "id", "name", "slug", "startsAt", "status") SELECT "createdAt", "createdBy", "endsAt", "id", "name", "slug", "startsAt", "status" FROM "Season";
DROP TABLE "Season";
ALTER TABLE "new_Season" RENAME TO "Season";
CREATE UNIQUE INDEX "Season_slug_key" ON "Season"("slug");
CREATE INDEX "Season_status_startsAt_idx" ON "Season"("status", "startsAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

