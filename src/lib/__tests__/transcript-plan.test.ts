import { expect, it } from "vitest";
import { cueTimestamp, generationRange, mapInOrder, splitTranscript } from "@/lib/transcript-plan";

it("retains the first and last cue and all content of a long bilingual transcript", () => {
  const captions = Array.from({ length: 1_000 }, (_, i) => ({
    offset: i * 10, duration: 5, text: `Topic ${i}: पाठ के सभी तथ्य और उदाहरण`,
  }));
  const chunks = splitTranscript(captions, { chunkTokens: 4_000, maxTokens: 100_000, maxChunks: 35 });
  expect(chunks.length).toBeGreaterThan(3);
  expect(chunks.flatMap((chunk) => chunk.captions)).toEqual(captions);
  expect(chunks.every((chunk) => chunk.estimatedTokens <= 4_000)).toBe(true);
  expect(generationRange(8_000).mcqs).toEqual([80, 150]);
});

it("splits an oversized cue without dropping text and rejects excessive total work", () => {
  const cue = { text: "परिभाषा ".repeat(1_000).trim(), offset: 100, duration: 5 };
  const chunks = splitTranscript([cue], { chunkTokens: 1_000, maxTokens: 30_000, maxChunks: 30 });
  expect(chunks.flatMap((chunk) => chunk.captions.map((caption) => caption.text)).join("")).toBe(cue.text);
  expect(() => splitTranscript([cue], { chunkTokens: 1_000, maxTokens: 3_000, maxChunks: 30 }))
    .toThrow(/processing limit/);
  expect(cueTimestamp(102, chunks[0].captions)).toBe(102);
  expect(cueTimestamp(555, chunks[0].captions)).toBeNull();
});

it("bounds worker concurrency and maintains source order across completion order", async () => {
  let inFlight = 0;
  let peak = 0;
  const ordered = await mapInOrder([3, 1, 2, 1], 2, async (duration, index) => {
    peak = Math.max(peak, ++inFlight);
    await new Promise((resolve) => setTimeout(resolve, duration * 4));
    inFlight--;
    return index;
  });
  expect(peak).toBe(2);
  expect(ordered).toEqual([0, 1, 2, 3]);
});
