import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import { z } from "zod";

export class PaymentError extends Error {
  constructor(message: string, public readonly status: number, public readonly code: string) { super(message); }
}

export const orderIdSchema = z.string().regex(/^order_[A-Za-z0-9]{1,64}$/);
export const paymentIdSchema = z.string().regex(/^pay_[A-Za-z0-9]{1,64}$/);
export const refundIdSchema = z.string().regex(/^rfnd_[A-Za-z0-9]{1,64}$/);
export const signatureSchema = z.string().regex(/^[0-9a-f]{64}$/i);
export const providerPaymentSchema = z.object({
  id: paymentIdSchema, order_id: orderIdSchema,
  amount: z.number().int().nonnegative(), currency: z.string(),
  status: z.enum(["created", "authorized", "captured", "refunded", "failed"]),
  captured: z.boolean(),
  amount_refunded: z.number().int().nonnegative().optional(),
});
export type ProviderPayment = z.infer<typeof providerPaymentSchema>;

export function razorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() ?? "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? "";
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? "";
  const mode: "TEST" | "LIVE" | null = /^rzp_test_[A-Za-z0-9]+$/.test(keyId) ? "TEST" : /^rzp_live_[A-Za-z0-9]+$/.test(keyId) ? "LIVE" : null;
  const configured = Boolean(mode && keySecret && webhookSecret);
  return {
    keyId, keySecret, webhookSecret, mode, configured,
    checkoutEnabled: configured && (mode === "TEST" || process.env.RAZORPAY_ENABLE_LIVE === "true"),
  };
}

export function getGateway() {
  const config = razorpayConfig();
  if (!config.configured || !config.mode) throw new PaymentError("Payments are not configured yet.", 503, "PAYMENTS_UNAVAILABLE");
  return { ...config, mode: config.mode, client: new Razorpay({ key_id: config.keyId, key_secret: config.keySecret }) };
}

export function verifyRazorpaySignature(message: Buffer | string, signature: string, secret: string) {
  if (!secret || !signatureSchema.safeParse(signature).success) return false;
  const expected = createHmac("sha256", secret).update(message).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

export async function providerCall<T>(run: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([run(), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("Provider deadline")), 10_000);
    })]);
  } catch {
    // The SDK error may contain sensitive gateway diagnostics. Keep them out of responses and logs.
    throw new PaymentError("Razorpay could not be reached or did not confirm the request. Please check payment status before paying again.", 502, "GATEWAY_UNAVAILABLE");
  } finally {
    clearTimeout(timer);
  }
}
