BEGIN;
ALTER TABLE "StudyMaterial"
  ADD COLUMN "generationVersion" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "chapters" JSONB,
  ADD COLUMN "importantQuestions" JSONB,
  ADD COLUMN "generationMetrics" JSONB;

CREATE UNIQUE INDEX "StudyMaterial_generation_key"
  ON "StudyMaterial" ("videoId", "examCategory", "language", "generationVersion");
DROP INDEX "StudyMaterial_videoId_examCategory_language_key";

CREATE TABLE "StudyGenerationLease" (
  "key" TEXT NOT NULL PRIMARY KEY,
  "owner" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
COMMIT;
