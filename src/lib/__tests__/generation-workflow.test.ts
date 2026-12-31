import { afterEach, expect, it, vi } from "vitest";
import { generateStudyContent } from "@/lib/generation";

const { makeChunk, fetchSource } = vi.hoisted(() => ({ makeChunk: vi.fn(), fetchSource: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/aiGenerator", () => ({
  createStudyGenerator: () => ({ generate: makeChunk, metrics: () => ({ requests: 2 }) }),
}));
vi.mock("@/lib/youtube-source", () => ({ fetchYouTubeSource: fetchSource }));

afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); });

it("processes later chapters, removes repeated practice, and grounds timestamps before yielding a result", async () => {
  fetchSource.mockResolvedValue({
    videoTitle: "Lecture",
    durationSeconds: 1_000,
    segments: [{ text: "First half", offset: 0, duration: 10 }, { text: "Last half", offset: 900, duration: 10 }],
  });
  makeChunk.mockImplementation(async (chunk) => {
    const { text, offset } = chunk.captions[0];
    return {
      chapters: [{ heading: text, sections: [{ heading: "Overview", text }], timestampSeconds: offset, recap: text, tables: [] }],
      shortNotes: [{ heading: text, points: ["Repeated fact.", text] }],
      oneLiners: ["Repeated fact.", text],
      importantQuestions: [{ question: "What is the concept?", answer: "An answer", topic: text, timestampSeconds: offset }],
      advancedMcqs: [{ question: `What is ${text}?`, options: ["A", "B", "C", "D"], correctAnswer: 1, explanation: "B", difficulty: "Easy", topic: text, timestampSeconds: 500 }],
    };
  });
  const report = vi.fn();
  const result = await generateStudyContent({
    videoId: "ABCDEFGHijk", videoUrl: "https://youtu.be/ABCDEFGHijk", examCategory: "UPSC", language: "HINDI",
  }, report);
  expect(makeChunk).toHaveBeenCalledTimes(2);
  expect(result.chapters.map((chapter) => chapter.timestampSeconds)).toEqual([0, 900]);
  expect(result.oneLiners).toEqual(["Repeated fact.", "First half", "Last half"]);
  expect(result.importantQuestions).toHaveLength(1);
  expect(result.advancedMcqs.map((mcq) => mcq.timestampSeconds)).toEqual([null, null]);
  expect(result.detailedAnalysis).toContain("Last half");
  expect(report).toHaveBeenCalledWith("analysis", { completed: 2, total: 2 });
  expect(report).toHaveBeenLastCalledWith("validation");
});
