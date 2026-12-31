import "server-only";

import type { z } from "zod";
import { createStudyGenerator } from "@/lib/aiGenerator";
import { fetchYouTubeSource } from "@/lib/youtube-source";
import { generationConfig, GENERATION_DEADLINE_MS } from "@/lib/generation-config";
import { GenerationError } from "@/lib/generation-error";
import type { ReportGenerationStage } from "@/lib/generation-progress";
import { generatedStudySchema, normalizeStudyText, type chunkStudySchema, type GenerationRequest } from "@/lib/study-schema";
import { cueTimestamp, generationRange, mapInOrder, splitTranscript } from "@/lib/transcript-plan";

export { GenerationError } from "@/lib/generation-error";

type ChunkStudy = z.infer<typeof chunkStudySchema>;

function unique<T>(items: T[], key: (item: T) => string) {
  const seen = new Set<string>();
  return items.filter((item) => {
    const normalized = normalizeStudyText(key(item));
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

// Keep source order while allocating the final cap evenly across chronological chunks.
function mergePractice<T>(groups: T[][], key: (item: T) => string, max: number) {
  const flat = unique(groups.flatMap((group, index) => group.map((item) => ({ item, index }))), ({ item }) => key(item));
  if (flat.length <= max) return flat.map(({ item }) => item);
  const byGroup = groups.map(() => [] as T[]);
  for (const { item, index } of flat) byGroup[index].push(item);
  const limits = groups.map(() => 0);
  let selected = 0;
  for (let round = 0; selected < max; round++) {
    for (let group = 0; group < groups.length && selected < max; group++) {
      if (round < byGroup[group].length) { limits[group]++; selected++; }
    }
  }
  return byGroup.flatMap((group, index) => group.slice(0, limits[index]));
}

export function mergeStudyChunks(videoTitle: string, parts: ChunkStudy[], reportStage?: ReportGenerationStage) {
  reportStage?.("notes");
  const chapters = unique(parts.flatMap((part) => part.chapters),
    (chapter) => chapter.sections.map(({ heading, text }) => heading + " " + text).join(" "));
  const seenPoints = new Set<string>();
  const shortNotes = parts.flatMap((part) => part.shortNotes).flatMap(({ heading, points }) => {
    const distinct = points.filter((point) => {
      const key = normalizeStudyText(point);
      if (seenPoints.has(key)) return false;
      seenPoints.add(key);
      return true;
    });
    return distinct.length ? [{ heading, points: distinct }] : [];
  });
  const detailedAnalysis = chapters.map(({ heading, sections, recap }) =>
    [`# ${heading}`, ...sections.map(({ heading, text }) => `## ${heading}\n${text}`), recap].join("\n\n"),
  ).join("\n\n");

  reportStage?.("one-liners");
  const oneLiners = mergePractice(parts.map((part) => part.oneLiners), (fact) => fact, 200);
  reportStage?.("questions");
  const importantQuestions = mergePractice(parts.map((part) => part.importantQuestions), (qa) => qa.question, 60);
  reportStage?.("mcqs");
  const advancedMcqs = mergePractice(parts.map((part) => part.advancedMcqs), (mcq) => mcq.question, 150);

  reportStage?.("validation");
  const result = generatedStudySchema.safeParse({ videoTitle, chapters, shortNotes, detailedAnalysis, oneLiners, importantQuestions, advancedMcqs });
  if (!result.success || !chapters.length) {
    throw new GenerationError("The lecture did not produce enough valid study material, or exceeded the output limit. Try another lecture. No credits were used.", "INVALID_GENERATOR_RESPONSE", 422);
  }
  return { ...result.data, chapters, importantQuestions };
}

export async function generateStudyContent(
  request: GenerationRequest & { videoId: string },
  reportStage?: ReportGenerationStage,
) {
  const generator = createStudyGenerator();
  let outcome = "failed";
  try {
    const signal = AbortSignal.timeout(GENERATION_DEADLINE_MS);
    reportStage?.("transcript");
    const { segments, videoTitle, durationSeconds } = await fetchYouTubeSource(request.videoId, request.language);
    const config = generationConfig();
    const chunks = splitTranscript(segments, config);
    const captionDuration = segments.reduce((end, cue) => Math.max(end, (cue.offset || 0) + (cue.duration || 0)), 0);
    const ranges = generationRange(Math.max(durationSeconds || 0, captionDuration));
    const total = chunks.reduce((sum, chunk) => sum + chunk.estimatedTokens, 0);

    let completed = 0;
    reportStage?.("analysis", { completed, total: chunks.length });
    const parts = await mapInOrder(chunks, config.concurrency, async (chunk) => {
      const scale = (range: number[], cap: number) => range.map((count) =>
        Math.min(cap, Math.max(1, Math.round(count * chunk.estimatedTokens / total))));
      const part = await generator.generate(chunk, request, videoTitle, {
        mcqs: scale(ranges.mcqs, 30), facts: scale(ranges.facts, 35), questions: scale(ranges.questions, 20),
      }, signal, config.attempts);
      reportStage?.("analysis", { completed: ++completed, total: chunks.length });
      const ground = <T extends { timestampSeconds: number | null }>(item: T) => ({
        ...item, timestampSeconds: cueTimestamp(item.timestampSeconds, chunk.captions),
      });
      return { ...part, chapters: part.chapters.map(ground), importantQuestions: part.importantQuestions.map(ground), advancedMcqs: part.advancedMcqs.map(ground) };
    });

    const content = mergeStudyChunks(videoTitle, parts, reportStage);
    outcome = "validated";
    return {
      ...content,
      videoDurationSeconds: Number.isSafeInteger(durationSeconds) && durationSeconds > 0 && durationSeconds <= 2_147_483_647 ? durationSeconds : null,
      generationMetrics: generator.metrics(),
    };
  } catch (error) {
    outcome = error instanceof GenerationError ? error.code : "internal_error";
    throw error;
  } finally {
    // Aggregate usage only. Do not log account IDs, titles, prompts, transcripts or provider errors.
    console.info(JSON.stringify({ event: "gemini_generation", outcome, ...generator.metrics() }));
  }
}
