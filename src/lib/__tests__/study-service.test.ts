import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMaterial: vi.fn(),
  reserve: vi.fn(),
  consume: vi.fn(),
  releaseCredit: vi.fn(),
  saveHistory: vi.fn(),
  transaction: vi.fn(),
  generate: vi.fn(),
  claim: vi.fn(),
  release: vi.fn(),
  tx: {
    studyMaterial: { findUnique: vi.fn(), createMany: vi.fn() },
    userHistory: { upsert: vi.fn() },
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db", () => ({
  prisma: {
    studyMaterial: { findUnique: mocks.findMaterial },
    userHistory: { upsert: mocks.saveHistory },
    $transaction: mocks.transaction,
    $queryRaw: mocks.claim,
    studyGenerationLease: { deleteMany: mocks.release },
  },
}));
vi.mock("@/lib/generation", () => ({ generateStudyContent: mocks.generate }));

import { CreditError } from "@/lib/credit-error";
vi.mock("@/lib/credit-service", () => ({ reserveGeneration: mocks.reserve, consumeGeneration: mocks.consume, releaseGeneration: mocks.releaseCredit }));
import { generateOrGetStudy } from "@/lib/study-service";

const input = {
  videoUrl: "https://youtu.be/ABCDEFGHijk",
  examCategory: "SSC" as const,
  language: "HINDI" as const,
};
const generated = {
  videoTitle: "A lesson",
  shortNotes: [{ heading: "Topic", points: ["Point"] }],
  detailedAnalysis: "Analysis",
  oneLiners: ["Fact"],
  advancedMcqs: [{ question: "Q?", options: ["A", "B", "C", "D"], correctAnswer: 0, explanation: "A" }],
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
  mocks.findMaterial.mockResolvedValue(null);
  mocks.claim.mockResolvedValue([{ key: "lease" }]);
  mocks.release.mockResolvedValue({ count: 1 });
  mocks.generate.mockResolvedValue(generated);
  mocks.transaction.mockImplementation((fn: (tx: typeof mocks.tx) => unknown) => fn(mocks.tx));
  mocks.tx.studyMaterial.findUnique.mockResolvedValueOnce(null).mockResolvedValue({ id: "study-1" });
  mocks.tx.studyMaterial.createMany.mockResolvedValue({ count: 1 });
});

describe("Study generation and credits", () => {
  it("saves cached content without calling the generator or charging a credit", async () => {
    mocks.findMaterial.mockResolvedValue({ id: "cached-1" });
    expect(await generateOrGetStudy("user-1", input)).toEqual({ id: "cached-1", cached: true, studyMaterial: { id: "cached-1" } });
    expect(mocks.saveHistory).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ source: "CACHE" }) }));
    expect(mocks.findMaterial.mock.calls[0][0].where.videoId_examCategory_language_generationVersion.generationVersion).toBe(2);
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("does not call Gemini or debit a credit when another worker holds the lease", async () => {
    mocks.claim.mockResolvedValue([]);
    await expect(generateOrGetStudy("user-1", input)).rejects.toMatchObject({ code: "GENERATION_IN_PROGRESS", status: 409 });
    expect(mocks.generate).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("charges one credit only after creating valid content", async () => {
    expect(await generateOrGetStudy("user-1", input)).toEqual({ id: "study-1", cached: false, studyMaterial: { id: "study-1" } });
    expect(mocks.consume).toHaveBeenCalledWith(mocks.tx, "user-1", expect.any(String), "study-1");
    expect(mocks.tx.userHistory.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ source: "GENERATED" }) }));
  });

  it("blocks an exhausted account before paid API work", async () => {
    mocks.reserve.mockRejectedValue(new CreditError("No credits", "DAILY_LIMIT_REACHED", 429));
    await expect(generateOrGetStudy("user-1", input)).rejects.toMatchObject({ code: "DAILY_LIMIT_REACHED", status: 429 });
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it("does not charge for a duplicate cache entry created by another request", async () => {
    mocks.tx.studyMaterial.createMany.mockResolvedValue({ count: 0 });
    expect(await generateOrGetStudy("user-1", input)).toEqual({ id: "study-1", cached: true, studyMaterial: { id: "study-1" } });
    expect(mocks.consume).not.toHaveBeenCalled();
  });

  it("does not start a transaction or charge when generation fails", async () => {
    mocks.generate.mockRejectedValue(new Error("Generator unavailable"));
    await expect(generateOrGetStudy("user-1", input)).rejects.toThrow("Generator unavailable");
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.consume).not.toHaveBeenCalled();
    expect(mocks.releaseCredit).toHaveBeenCalledWith("user-1", expect.any(String));
  });
});
