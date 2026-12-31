import "server-only";

import { randomUUID } from "node:crypto";
import { STUDY_GENERATION_VERSION } from "@/lib/generation-config";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/db";
import { generateStudyContent } from "@/lib/generation";
import type { ReportGenerationStage } from "@/lib/generation-progress";
import {
  generationRequestSchema,
  type GenerationRequest,
} from "@/lib/study-schema";
import { consumeGeneration, releaseGeneration, reserveGeneration } from "@/lib/credit-service";
import { CreditError as StudyServiceError } from "@/lib/credit-error";
export { CreditError as StudyServiceError } from "@/lib/credit-error";
import { parseYouTubeUrl } from "@/lib/youtube";

function requireDatabase() {
  if (!process.env.DATABASE_URL) {
    throw new StudyServiceError(
      "The database is not connected yet. Please finish the app setup to save your notes.",
      "DATABASE_NOT_CONFIGURED",
      503,
    );
  }
}

/** Cache only shared study content. Sessions and per-user access stay outside this cache. */
export const getStudyMaterial = unstable_cache(
  async (id: string) => {
    requireDatabase();
    return prisma.studyMaterial.findUnique({ where: { id } });
  },
  ["study-material-v1"],
  { revalidate: 3_600, tags: ["study-materials"] },
);

export async function getUserHistory(userId: string) {
  requireDatabase();
  return prisma.userHistory.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      createdAt: true,
      source: true,
      studyMaterial: {
        select: {
          id: true,
          videoId: true,
          videoUrl: true,
          videoTitle: true,
          examCategory: true,
          language: true,
          createdAt: true,
        },
      },
    },
  });
}

export async function deleteSavedStudy(userId: string, historyId: string) {
  requireDatabase();
  const { count } = await prisma.userHistory.deleteMany({
    where: { id: historyId, userId },
  });
  return count === 1;
}

export async function generateOrGetStudy(
  userId: string,
  input: GenerationRequest,
  reportStage?: ReportGenerationStage,
) {
  requireDatabase();
  const request = generationRequestSchema.parse(input);
  const video = parseYouTubeUrl(request.videoUrl)!;
  const cacheKey = {
    videoId: video.videoId,
    examCategory: request.examCategory,
    language: request.language,
    generationVersion: STUDY_GENERATION_VERSION,
  };

  const where = { videoId_examCategory_language_generationVersion: cacheKey };
  const findCached = () => prisma.studyMaterial.findUnique({ where });
  async function linkCached(material: NonNullable<Awaited<ReturnType<typeof findCached>>>) {
    await prisma.userHistory.upsert({
      where: { userId_studyMaterialId: { userId, studyMaterialId: material.id } },
      create: { userId, studyMaterialId: material.id, source: "CACHE" },
      update: {},
    });
    return { id: material.id, cached: true, studyMaterial: material };
  }

  const cached = await findCached();
  if (cached) return linkCached(cached);

  const leaseKey = JSON.stringify(cacheKey);
  const owner = randomUUID();
  const lease = await prisma.$queryRaw<{ key: string }[]>`
    INSERT INTO "StudyGenerationLease" ("key", "owner", "expiresAt")
    VALUES (${leaseKey}, ${owner}, CURRENT_TIMESTAMP + INTERVAL '330 seconds')
    ON CONFLICT ("key") DO UPDATE
      SET "owner" = EXCLUDED."owner", "expiresAt" = EXCLUDED."expiresAt"
      WHERE "StudyGenerationLease"."expiresAt" <= CURRENT_TIMESTAMP
    RETURNING "key"
  `;
  if (!lease.length) {
    const ready = await findCached();
    if (ready) return linkCached(ready);
    throw new StudyServiceError("These notes are already being generated. Try again shortly to open the cached result.", "GENERATION_IN_PROGRESS", 409);
  }

  try {
    const ready = await findCached();
    if (ready) return await linkCached(ready);
    await reserveGeneration(userId, owner);
    const generated = await generateStudyContent({ ...request, ...video }, reportStage);
    reportStage?.("saving");

    return await prisma.$transaction(
      async (tx) => {
        let material = await tx.studyMaterial.findUnique({
          where: { videoId_examCategory_language_generationVersion: cacheKey },
        });
        let created = false;

        if (!material) {
          // ON CONFLICT DO NOTHING handles users generating the same video concurrently.
          // Only the transaction that creates the shared cache entry consumes a credit.
          const result = await tx.studyMaterial.createMany({
            data: [{ ...cacheKey, videoUrl: video.videoUrl, ...generated }],
            skipDuplicates: true,
          });
          created = result.count === 1;
          material = await tx.studyMaterial.findUnique({
            where: { videoId_examCategory_language_generationVersion: cacheKey },
          });
        }

        if (!material) throw new Error("Study cache insert did not return a material");
        if (created) await consumeGeneration(tx, userId, owner, material.id);

        await tx.userHistory.upsert({
          where: {
            userId_studyMaterialId: { userId, studyMaterialId: material.id },
          },
          create: { userId, studyMaterialId: material.id, source: created ? "GENERATED" : "CACHE" },
          update: {},
        });
        return { id: material.id, cached: !created, studyMaterial: material };
      },
      { maxWait: 5_000, timeout: 10_000, isolationLevel: "ReadCommitted" },
    );
  } finally {
    // Expiry recovers abandoned leases. Never let a cleanup failure mask a committed result.
    await Promise.allSettled([
      releaseGeneration(userId, owner),
      prisma.studyGenerationLease.deleteMany({ where: { key: leaseKey, owner } }),
    ]);
  }
}
