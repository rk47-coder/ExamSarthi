import { beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/generate/route";
import { GENERATION_STREAM_TYPE } from "@/lib/generation-progress";
import { readGenerationResponse } from "@/lib/read-generation-response";

const { auth, generate, StudyServiceError } = vi.hoisted(() => ({
  auth: vi.fn(),
  generate: vi.fn(),
  StudyServiceError: class extends Error {
    constructor(message: string, readonly code: string, readonly status: number) {
      super(message);
    }
  },
}));

vi.mock("@/lib/auth", () => ({ auth }));
vi.mock("@/lib/auth-config", () => ({ authConfigured: true }));
vi.mock("@/lib/generation", () => ({ GenerationError: class extends Error {} }));
vi.mock("@/lib/study-service", () => ({ generateOrGetStudy: generate, StudyServiceError }));

function request(accept: string) {
  const origin = process.env.AUTH_URL || "http://localhost:3000";
  return new Request(new URL("/api/generate", origin), {
    method: "POST",
    headers: { origin: new URL(origin).origin, accept, "content-type": "application/json" },
    body: JSON.stringify({ videoUrl: "https://youtu.be/ABCDEFGHijk", examCategory: "SSC", language: "HINDI" }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  auth.mockResolvedValue({ user: { id: "user-1" } });
});

it("streams a progress event before generation has finished", async () => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => { finish = resolve; });
  generate.mockImplementation(async (_id, _input, report) => {
    report("transcript");
    await pending;
    report("analysis");
    report("mcqs");
    return { id: "study-1", cached: false };
  });

  const response = await POST(request(GENERATION_STREAM_TYPE));
  const stages: string[] = [];
  const result = await readGenerationResponse(response, (stage) => {
    stages.push(stage);
    if (stage === "transcript") finish();
  });
  expect(stages).toEqual(["transcript", "analysis", "mcqs"]);
  expect(result.id).toBe("study-1");
});

it("returns an IST midnight reset only for exhausted account credits", async () => {
  generate.mockRejectedValue(new StudyServiceError("Daily limit reached", "DAILY_LIMIT_REACHED", 429));
  const result = await readGenerationResponse(await POST(request(GENERATION_STREAM_TYPE)), vi.fn());
  expect(result).toMatchObject({ status: 429, code: "DAILY_LIMIT_REACHED", resetAt: expect.stringMatching(/T18:30:00\.000Z$/) });
});

it("keeps the original JSON contract for callers that do not opt into progress", async () => {
  const result = { id: "study-1", cached: true, studyMaterial: { id: "study-1" } };
  generate.mockResolvedValue(result);
  const response = await POST(request("application/json"));
  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual(result);
});

it("returns 401 before opening a progress stream when the session is absent", async () => {
  auth.mockResolvedValue(null);
  const response = await POST(request(GENERATION_STREAM_TYPE));
  expect(response.status).toBe(401);
  expect(generate).not.toHaveBeenCalled();
});

it("rejects client-supplied grants, amounts and balances before generation", async () => {
  const origin = new URL(process.env.AUTH_URL || "http://localhost:3000").origin;
  const response = await POST(new Request(origin + "/api/generate", {
    method: "POST", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({
      videoUrl: "https://youtu.be/ABCDEFGHijk", examCategory: "SSC", language: "HINDI",
      amountPaise: 1, credits: 1000, userId: "victim", plan: "PRO",
    }),
  }));
  expect(response.status).toBe(400);
  expect(generate).not.toHaveBeenCalled();
});
