import { z } from "zod";
import { paymentApi, paymentJson, paymentUser, readPaymentJson } from "@/lib/payment-http";
import { verifyOwnedCheckout } from "@/lib/payment-service";
import { orderIdSchema, paymentIdSchema, signatureSchema } from "@/lib/razorpay";

export const runtime = "nodejs";
const checkoutInput = z.object({
  razorpay_order_id: orderIdSchema,
  razorpay_payment_id: paymentIdSchema,
  razorpay_signature: signatureSchema,
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return paymentApi(async () => {
    const userId = await paymentUser(request);
    const input = await readPaymentJson(request, checkoutInput);
    return paymentJson(await verifyOwnedCheckout(userId, (await params).id, input));
  });
}
