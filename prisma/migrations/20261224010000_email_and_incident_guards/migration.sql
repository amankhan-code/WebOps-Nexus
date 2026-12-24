ALTER TABLE "User" ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "emailDigest" TEXT,
  ADD COLUMN "emailExpires" TIMESTAMP(3);
CREATE UNIQUE INDEX "Incident_active_kind" ON "Incident" ("siteId","kind") WHERE "ended" IS NULL;
