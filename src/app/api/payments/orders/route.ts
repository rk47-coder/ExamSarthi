import { z } from "zod";
import { paymentApi, paymentJson, paymentUser, readPaymentJson } from "@/lib/payment-http";
import { createPlusOrder } from "@/lib/payment-service";

export const runtime = "nodejs";
const orderInput = z.object({ requestKey: z.uuid() }).strict();

export async function POST(request: Request) {
  return paymentApi(async () => {
    const userId = await paymentUser(request);
    const input = await readPaymentJson(request, orderInput);
    return paymentJson(await createPlusOrder(userId, input.requestKey), 200);
  });
}
