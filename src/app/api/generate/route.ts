import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { GenerationError } from "@/lib/generation";
import { GENERATION_STREAM_TYPE, type GenerationEvent } from "@/lib/generation-progress";
import { getNextUsageReset } from "@/lib/usage";
import { generationRequestSchema } from "@/lib/study-schema";
import { generateOrGetStudy, StudyServiceError } from "@/lib/study-service";

export const runtime = "nodejs";
export const maxDuration = 300;

function failureDetails(error: unknown) {
  if (error instanceof StudyServiceError || error instanceof GenerationError) {
    return {
      error: error.message,
      code: error.code,
      status: error.status,
      ...(error.code === "DAILY_LIMIT_REACHED" ? { resetAt: getNextUsageReset().toISOString() } : {}),
    };
  }
  return {
    error: "We could not complete your request. Please try again shortly.",
    code: "SERVICE_UNAVAILABLE",
    status: 503,
  };
}

function errorResponse(error: string, code: string, status: number, resetAt?: string) {
  return NextResponse.json({ error, code, ...(resetAt ? { resetAt } : {}) }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function streamGeneration(userId: string, input: Parameters<typeof generateOrGetStudy>[1]) {
  const encoder = new TextEncoder();
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      function send(event: GenerationEvent) {
        if (!cancelled) controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      }

      try {
        const result = await generateOrGetStudy(userId, input, (stage, chunks) => send({ type: "progress", stage, chunks }));
        send({ type: "result", id: result.id });
      } catch (error) {
        send({ type: "error", ...failureDetails(error) });
      } finally {
        if (!cancelled) controller.close();
      }
    },
    cancel() { cancelled = true; },
  });

  return new Response(body, {
    headers: {
      "Content-Type": `${GENERATION_STREAM_TYPE}; charset=utf-8`,
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

async function readRequestBody(request: Request): Promise<string | null> {
  const maxBytes = 8_192;
  if (Number(request.headers.get("content-length")) > maxBytes) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let body = "";
  let bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return body + decoder.decode();
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: Request) {
  // This cookie-authenticated mutation accepts requests only from its own origin.
  const origin = request.headers.get("origin");
  let expectedOrigin: string;
  try {
    expectedOrigin = new URL(process.env.AUTH_URL || request.url).origin;
  } catch {
    return errorResponse("The application URL is not configured correctly.", "AUTH_NOT_CONFIGURED", 503);
  }
  if (origin !== expectedOrigin) {
    return errorResponse("This request is not allowed.", "INVALID_ORIGIN", 403);
  }

  if (!authConfigured) {
    return errorResponse(
      "Google sign-in is not configured yet. Please finish the app setup first.",
      "AUTH_NOT_CONFIGURED",
      503,
    );
  }

  try {
    const session = await auth();
    if (!session?.user?.id) {
      return errorResponse("Sign in with Google before generating notes.", "UNAUTHORIZED", 401);
    }

    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
      return errorResponse("Send a JSON request.", "INVALID_REQUEST", 415);
    }

    const body = await readRequestBody(request);
    if (body === null) {
      return errorResponse("This request is too large.", "INVALID_REQUEST", 413);
    }

    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return errorResponse("This request contains invalid JSON.", "INVALID_REQUEST", 400);
    }

    const parsed = generationRequestSchema.safeParse(json);
    if (!parsed.success) {
      return errorResponse(
        parsed.error.issues[0]?.message ?? "Check the video link and selected options.",
        "INVALID_REQUEST",
        400,
      );
    }

    if (request.headers.get("accept") === GENERATION_STREAM_TYPE) {
      return streamGeneration(session.user.id, parsed.data);
    }

    const result = await generateOrGetStudy(session.user.id, parsed.data);
    return NextResponse.json(result, { status: result.cached ? 200 : 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const failure = failureDetails(error);
    return errorResponse(failure.error, failure.code, failure.status, failure.resetAt);
  }
}
