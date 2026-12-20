CREATE TABLE "PublicLayer" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "internalKey" TEXT NOT NULL,
  "tagId" INTEGER,
  "publicName" TEXT,
  "description" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "PublicLayer_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "Tag" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PublicLayer_internalKey_key" ON "PublicLayer"("internalKey");

INSERT INTO "PublicLayer" ("internalKey", "tagId")
SELECT 'BJ', (SELECT "id" FROM "Tag" WHERE "name" = 'BJ')
UNION ALL SELECT 'Gedolim', (SELECT "id" FROM "Tag" WHERE "name" = 'Gedolim')
UNION ALL SELECT 'NF', (SELECT "id" FROM "Tag" WHERE "name" = 'NF');
