import { z } from "zod";
import { paymentApi, paymentJson, paymentUser, readPaymentJson } from "@/lib/payment-http";
import { cancelOwnedPayment, getOwnedPayment, refreshOwnedPayment } from "@/lib/payment-service";

const cancelInput = z.object({ action: z.enum(["cancel", "refresh"]) }).strict();
type Context = { params: Promise<{ id: string }> };
export const runtime = "nodejs";

export async function GET(_request: Request, { params }: Context) {
  return paymentApi(async () => paymentJson(await getOwnedPayment(await paymentUser(), (await params).id)));
}

export async function PATCH(request: Request, { params }: Context) {
  return paymentApi(async () => {
    const userId = await paymentUser(request);
    const { action } = await readPaymentJson(request, cancelInput);
    const { id } = await params;
    return paymentJson(await (action === "cancel" ? cancelOwnedPayment(userId, id) : refreshOwnedPayment(userId, id)));
  });
}
