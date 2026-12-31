import { ApiError } from "@google/genai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStudyGenerator } from "@/lib/aiGenerator";

const { createClient, generateContent } = vi.hoisted(() => ({
  createClient: vi.fn(),
  generateContent: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@google/genai", async (importOriginal) => ({
  ...await importOriginal<typeof import("@google/genai")>(),
  GoogleGenAI: class {
    models = { generateContent };
    constructor(options: unknown) { createClient(options); }
  },
}));

const notes = {
  chapters: [{ heading: "Topic", sections: [{ heading: "Definition", text: "Text" }], recap: "Recap", timestampSeconds: 0, tables: [] }],
  shortNotes: [{ heading: "Topic", points: ["Point"] }],
  oneLiners: ["Fact"],
  importantQuestions: [{ question: "Why?", answer: "Because", topic: "Topic", timestampSeconds: 0 }],
  advancedMcqs: [{ question: "Q?", options: ["A", "B", "C", "D"], correctAnswer: 0, explanation: "A", difficulty: "Easy", topic: "Topic", timestampSeconds: 0 }],
};
const generate = async (transcript = "An example caption.", language: "HINDI" | "ENGLISH" = "HINDI", attempts = 1) =>
  createStudyGenerator().generate(
    { captions: [{ text: transcript, offset: 0 }], estimatedTokens: 20 },
    { videoUrl: "https://youtu.be/ABCDEFGHijk", examCategory: "SSC", language }, "Constitution",
    { mcqs: [1, 3], questions: [1, 3], facts: [1, 3] }, new AbortController().signal, attempts,
  );

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  vi.stubEnv("GEMINI_MODEL", "");
});

afterEach(() => { vi.unstubAllEnvs(); });

describe("Gemini notes generation", () => {
  it("fails before constructing the SDK client when the key is absent", async () => {
    vi.stubEnv("GEMINI_API_KEY", " ");
    await expect(generate()).rejects.toMatchObject({ code: "GENERATOR_NOT_CONFIGURED", status: 503 });
    expect(createClient).not.toHaveBeenCalled();
  });

  it("requests structured Hindi notes with the default model and keeps the key out of the prompt", async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify(notes), candidates: [{ finishReason: "STOP" }] });
    await expect(generate()).resolves.toEqual(notes);
    expect(createClient).toHaveBeenCalledWith({ apiKey: "test-key", vertexai: false });
    expect(generateContent).toHaveBeenCalledOnce();
    const request = generateContent.mock.calls[0][0];
    expect(request.model).toBe("gemini-3.5-flash-lite");
    expect(request.config).toMatchObject({
      responseMimeType: "application/json",
      responseJsonSchema: { required: ["chapters", "shortNotes", "oneLiners", "importantQuestions", "advancedMcqs"] },
      maxOutputTokens: 12_000,
      httpOptions: { retryOptions: { attempts: 1 } },
    });
    expect(JSON.parse(request.contents)).toMatchObject({ outputLanguage: "natural Hindi in Devanagari, with important English technical terms where useful", examTarget: "SSC" });
    expect(request.contents).not.toContain("test-key");
  });

  it("uses the model override and passes every supplied caption and its timestamp", async () => {
    vi.stubEnv("GEMINI_MODEL", " gemini-3.8-flash ");
    generateContent.mockResolvedValue({ text: JSON.stringify(notes) });
    await generate("अध्याय ".repeat(10_000), "ENGLISH");
    const request = generateContent.mock.calls[0][0];
    const payload = JSON.parse(request.contents);
    expect(request.model).toBe("gemini-3.8-flash");
    expect(payload.outputLanguage).toBe("clear English");
    expect(payload.captions).toEqual([{ text: "अध्याय ".repeat(10_000), offset: 0 }]);
  });

  it.each([
    ["not JSON", "STOP"],
    [JSON.stringify({ ...notes, advancedMcqs: [{ ...notes.advancedMcqs[0], correctAnswer: 4 }] }), "STOP"],
    [JSON.stringify(notes), "MAX_TOKENS"],
    [JSON.stringify({ ...notes, advancedMcqs: [{ ...notes.advancedMcqs[0], options: ["A", "a", "C", "D"] }] }), "STOP"],
  ])("rejects invalid or incomplete output", async (text, finishReason) => {
    generateContent.mockResolvedValue({ text, candidates: [{ finishReason }] });
    await expect(generate()).rejects.toMatchObject({ code: "INVALID_GENERATOR_RESPONSE", status: 502 });
  });

  it("retries malformed structured output, then accepts valid JSON", async () => {
    generateContent.mockResolvedValueOnce({ text: "not json" })
      .mockResolvedValueOnce({ text: JSON.stringify(notes) });
    await expect(generate("A caption", "ENGLISH", 2)).resolves.toEqual(notes);
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("handles a blocked response", async () => {
    generateContent.mockResolvedValue({ promptFeedback: { blockReason: "SAFETY" } });
    await expect(generate()).rejects.toMatchObject({ code: "GENERATOR_CONTENT_BLOCKED", status: 422 });
  });

  it.each([
    [429, "GENERATOR_RATE_LIMITED", 429],
    [403, "GENERATOR_CONFIGURATION_ERROR", 503],
    [503, "GENERATOR_UNAVAILABLE", 502],
  ])("handles HTTP %s without disclosing provider diagnostics", async (providerStatus, code, status) => {
    generateContent.mockRejectedValue(new ApiError({ status: providerStatus, message: "private provider details" }));
    await expect(generate()).rejects.toMatchObject({ code, status, message: expect.not.stringContaining("private provider details") });
    expect(generateContent).toHaveBeenCalledOnce();
  });

  it("returns a timeout error when the SDK aborts", async () => {
    generateContent.mockRejectedValue(new DOMException("deadline", "TimeoutError"));
    await expect(generate()).rejects.toMatchObject({ code: "GENERATOR_TIMEOUT", status: 504 });
  });
});
