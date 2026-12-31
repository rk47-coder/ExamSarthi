import "server-only";

import { auth } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { PaymentError } from "@/lib/razorpay";
import type { z } from "zod";

export function paymentJson(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function paymentApi(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof PaymentError) return paymentJson({ error: error.message, code: error.code }, error.status);
    return paymentJson({ error: "Payment processing is temporarily unavailable.", code: "PAYMENT_UNAVAILABLE" }, 503);
  }
}

export async function paymentUser(request?: Request) {
  if (request) {
    const expectedOrigin = new URL(process.env.AUTH_URL || request.url).origin;
    if (request.headers.get("origin") !== expectedOrigin) {
      throw new PaymentError("Request origin is not allowed.", 403, "INVALID_ORIGIN");
    }
  }
  const session = authConfigured ? await auth() : null;
  if (!session?.user?.id) throw new PaymentError("Sign in to continue.", 401, "UNAUTHORIZED");
  return session.user.id;
}

export async function readPaymentBody(request: Request, maxBytes: number) {
  if (Number(request.headers.get("content-length")) > maxBytes) throw new PaymentError("Request body is too large.", 413, "BODY_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, total);
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new PaymentError("Request body is too large.", 413, "BODY_TOO_LARGE");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

export async function readPaymentJson<T>(request: Request, schema: z.ZodType<T>) {
  if (request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() !== "application/json") {
    throw new PaymentError("Send an application/json body.", 415, "UNSUPPORTED_CONTENT_TYPE");
  }
  const raw = await readPaymentBody(request, 4096);
  let data: unknown;
  try { data = JSON.parse(raw.toString("utf8")); } catch { throw new PaymentError("Invalid JSON body.", 400, "INVALID_BODY"); }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new PaymentError("Invalid payment request.", 400, "INVALID_BODY");
  return parsed.data;
}
