import { paymentApi, paymentJson, paymentUser } from "@/lib/payment-http";
import { listOwnedPayments } from "@/lib/payment-service";

export const runtime = "nodejs";
export async function GET() {
  return paymentApi(async () => paymentJson({ payments: await listOwnedPayments(await paymentUser()) }));
}
