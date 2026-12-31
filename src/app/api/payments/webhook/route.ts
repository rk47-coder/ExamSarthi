import { paymentApi, paymentJson, readPaymentBody } from "@/lib/payment-http";
import { processRazorpayWebhook } from "@/lib/payment-service";

export const runtime = "nodejs";
export async function POST(request: Request) {
  return paymentApi(async () => {
    const raw = await readPaymentBody(request, 256 * 1024);
    await processRazorpayWebhook(raw, request.headers.get("x-razorpay-signature") ?? "", request.headers.get("x-razorpay-event-id") ?? undefined);
    return paymentJson({ received: true });
  });
}
