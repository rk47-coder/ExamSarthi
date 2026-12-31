BEGIN;
ALTER TABLE "StudyMaterial" ADD COLUMN "videoDurationSeconds" INTEGER;
ALTER TABLE "UserHistory" ADD COLUMN "source" TEXT;
COMMIT;
