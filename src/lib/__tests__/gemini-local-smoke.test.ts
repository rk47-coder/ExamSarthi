import "dotenv/config";
import { expect, it, vi } from "vitest";
import { createStudyGenerator } from "@/lib/aiGenerator";
vi.mock("server-only", () => ({}));

it.skipIf(process.env.EXAMSARTHI_GEMINI_SMOKE !== "1")("accepts the structured schema in the configured Gemini model", async () => {
  const generator = createStudyGenerator();
  const result = await generator.generate(
    { captions: [{ offset: 0, duration: 12, text: "The Constitution of India was adopted on 26 November 1949 and came into force on 26 January 1950. The Preamble includes justice, liberty, equality and fraternity." }], estimatedTokens: 65 },
    { videoUrl: "https://youtu.be/ABCDEFGHijk", examCategory: "SSC", language: "ENGLISH" },
    "Indian Polity synthetic test",
    { facts: [2, 3], questions: [1, 2], mcqs: [1, 2] },
    AbortSignal.timeout(30_000), 1,
  );
  expect(result.chapters.length).toBeGreaterThan(0);
  expect(result.advancedMcqs.length).toBeGreaterThan(0);
}, 35_000);
