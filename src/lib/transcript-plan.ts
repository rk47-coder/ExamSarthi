import { GenerationError } from "@/lib/generation-error";

export type Caption = { text: string; offset?: number; duration?: number };
export type TranscriptChunk = { captions: Caption[]; estimatedTokens: number };

export function tokenEstimate(text: string) {
  // A conservative estimate for mixed English / Devanagari, with framing overhead.
  let units = 0;
  for (const char of text) units += char.codePointAt(0)! < 128 ? 0.35 : 1.5;
  return Math.ceil(units) + 20;
}

export function generationRange(durationSeconds: number) {
  const minutes = durationSeconds / 60;
  if (minutes < 5) return { mcqs: [1, 8], facts: [1, 12], questions: [1, 6] };
  if (minutes <= 15) return { mcqs: [10, 15], facts: [10, 20], questions: [5, 10] };
  if (minutes <= 30) return { mcqs: [15, 25], facts: [20, 35], questions: [10, 15] };
  if (minutes <= 60) return { mcqs: [25, 50], facts: [35, 60], questions: [15, 25] };
  if (minutes <= 120) return { mcqs: [50, 80], facts: [60, 100], questions: [25, 40] };
  return { mcqs: [80, 150], facts: [100, 200], questions: [40, 60] };
}

export function splitTranscript(
  captions: Caption[],
  { chunkTokens, maxTokens, maxChunks }: { chunkTokens: number; maxTokens: number; maxChunks: number },
): TranscriptChunk[] {
  const chunks: TranscriptChunk[] = [];
  let current: TranscriptChunk = { captions: [], estimatedTokens: 0 };
  let total = 0;
  function flush() {
    if (!current.captions.length) return;
    chunks.push(current);
    current = { captions: [], estimatedTokens: 0 };
    if (chunks.length > maxChunks) limit();
  }
  function limit(): never {
    throw new GenerationError("This lecture exceeds the transcript processing limit. Try a shorter video. No credits were used.", "TRANSCRIPT_PROCESSING_LIMIT", 422);
  }
  for (const caption of captions) {
    const text = caption.text.trim();
    if (!text) continue;
    // Normal captions stay intact. Split an anomalously large cue without losing text.
    const pieces = tokenEstimate(text) <= chunkTokens ? [text] : splitCue(text, chunkTokens);
    for (const piece of pieces) {
      const tokens = tokenEstimate(piece);
      total += tokens;
      if (total > maxTokens) limit();
      const start = current.captions[0]?.offset;
      if (current.estimatedTokens + tokens > chunkTokens ||
          (start != null && caption.offset != null && caption.offset - start >= 720)) flush();
      current.captions.push({ ...caption, text: piece });
      current.estimatedTokens += tokens;
    }
  }
  flush();
  if (!chunks.length) throw new GenerationError("This video has no readable captions.", "TRANSCRIPT_UNAVAILABLE", 422);
  return chunks;
}

function splitCue(text: string, budget: number) {
  const result: string[] = [];
  let part = "";
  let units = 0;
  for (const char of text) {
    const weight = char.codePointAt(0)! < 128 ? 0.35 : 1.5;
    if (Math.ceil(units + weight) + 20 > budget) {
      result.push(part);
      part = "";
      units = 0;
    }
    part += char;
    units += weight;
  }
  if (part) result.push(part);
  return result;
}

export function cueTimestamp(seconds: number | null, captions: Caption[]) {
  if (seconds === null) return null;
  for (const cue of captions) {
    if (cue.offset == null || !Number.isFinite(cue.offset) || cue.offset < 0) continue;
    const start = Math.floor(cue.offset);
    const end = Math.ceil(cue.offset + Math.max(0, cue.duration || 0));
    if (seconds >= start && seconds <= end) return seconds;
  }
  return null;
}

export async function mapInOrder<T, U>(items: T[], concurrency: number, run: (item: T, index: number) => Promise<U>) {
  const results: U[] = [];
  let cursor = 0;
  let failed = false;
  let failure: unknown;
  await Promise.all(Array.from({ length: Math.min(items.length, concurrency) }, async () => {
    while (!failed && cursor < items.length) {
      const index = cursor++;
      try {
        results[index] = await run(items[index], index);
      } catch (error) {
        failed = true;
        failure ??= error;
      }
    }
  }));
  if (failed) throw failure;
  return results;
}
