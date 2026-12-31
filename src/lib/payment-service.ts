import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma, PlusPayment } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { issueVerifiedPlusGrant, lockCreditUser } from "@/lib/credit-service";
import { getPlusOffer } from "@/lib/plus-pricing";
import {
  getGateway, orderIdSchema, paymentIdSchema, PaymentError, providerCall, providerPaymentSchema,
  refundIdSchema, verifyRazorpaySignature, type ProviderPayment,
} from "@/lib/razorpay";

const summaryFields = {
  id: true, razorpayOrderId: true, razorpayPaymentId: true, mode: true, state: true,
  amountPaise: true, currency: true, creditQuantity: true, validityDays: true,
  createdAt: true, verifiedAt: true, refundedPaise: true, reviewReason: true,
  grant: { select: { expiresAt: true } },
} satisfies Prisma.PlusPaymentSelect;

function summary(payment: Prisma.PlusPaymentGetPayload<{ select: typeof summaryFields }>) {
  return { ...payment, state: payment.mode === null && payment.verifiedAt ? "CAPTURED" : payment.state };
}

export async function getOwnedPayment(userId: string, id: string) {
  const payment = await prisma.plusPayment.findFirst({ where: { userId, id }, select: summaryFields });
  if (!payment) throw new PaymentError("Payment order not found.", 404, "ORDER_NOT_FOUND");
  return summary(payment);
}

export async function listOwnedPayments(userId: string) {
  const payments = await prisma.plusPayment.findMany({
    where: { userId }, select: summaryFields, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 50,
  });
  return payments.map(summary);
}

export async function createPlusOrder(userId: string, requestKey: string) {
  const gateway = getGateway();
  if (!gateway.checkoutEnabled) throw new PaymentError("Checkout is disabled in this payment environment.", 503, "PAYMENTS_UNAVAILABLE");
  const offer = getPlusOffer();
  if (offer.pricePaise !== 4900) throw new PaymentError("Checkout requires the configured ₹49 Plus price.", 503, "INVALID_OFFER");
  const contents = await prisma.$transaction(async (tx) => {
    await lockCreditUser(tx, userId);
    const where = { userId_requestKey: { userId, requestKey } };
    const existing = await tx.plusPayment.findUnique({ where });
    if (existing) return { payment: existing, createRemote: false };
    const recent = await tx.plusPayment.count({ where: { userId, mode: gateway.mode, createdAt: { gte: new Date(Date.now() - 600_000) } } });
    if (recent >= 8) throw new PaymentError("Too many checkout attempts. Wait a few minutes and try again.", 429, "ORDER_RATE_LIMIT");
    const payment = await tx.plusPayment.create({
      data: {
        userId, requestKey, providerReference: `es_${randomUUID().replaceAll("-", "")}`,
        mode: gateway.mode, state: "CREATING", amountPaise: offer.pricePaise, currency: "INR",
        creditQuantity: offer.credits, validityDays: offer.validityDays,
      },
    });
    return { payment, createRemote: true };
  });
  let payment = contents.payment;
  if (contents.createRemote) {
    try {
      const order = await providerCall(() => gateway.client.orders.create({
        amount: payment.amountPaise, currency: payment.currency, receipt: payment.providerReference,
      }));
      if (!orderIdSchema.safeParse(order.id).success || order.amount !== payment.amountPaise ||
          order.currency !== payment.currency || order.receipt !== payment.providerReference) {
        throw new PaymentError("Razorpay returned inconsistent order details.", 502, "ORDER_MISMATCH");
      }
      payment = await prisma.plusPayment.update({ where: { id: payment.id }, data: { razorpayOrderId: order.id, state: "PENDING" } });
    } catch (error) {
      // An undisclosed remote order can be safely left unpaid. Never retry creation for the same receipt.
      await prisma.plusPayment.updateMany({
        where: { id: payment.id, state: "CREATING" }, data: { state: "FAILED", reviewReason: "ORDER_CREATION_NOT_CONFIRMED" },
      }).catch(() => {});
      throw error;
    }
  }
  return { payment: await getOwnedPayment(userId, payment.id), keyId: gateway.keyId, mode: gateway.mode };
}

export async function cancelOwnedPayment(userId: string, id: string) {
  await prisma.plusPayment.updateMany({
    where: { id, userId, state: { in: ["PENDING", "FAILED"] }, verifiedAt: null },
    data: { state: "CANCELLED" },
  });
  return getOwnedPayment(userId, id);
}

function matchesOrder(order: PlusPayment, remote: ProviderPayment) {
  return order.razorpayOrderId === remote.order_id &&
    order.amountPaise === remote.amount && order.currency === remote.currency;
}

async function applyPayment(
  tx: Prisma.TransactionClient,
  order: PlusPayment,
  remote: ProviderPayment,
  confirmedRefundPaise = 0,
) {
  if (!matchesOrder(order, remote)) throw new PaymentError("Payment amount, currency, or order does not match.", 422, "PAYMENT_MISMATCH");
  if (order.razorpayPaymentId && order.razorpayPaymentId !== remote.id) {
    // Failed or authorized attempts can arrive after a different attempt was captured.
    if (remote.status === "captured" || remote.status === "refunded" || confirmedRefundPaise > 0) {
      await tx.plusPayment.update({ where: { id: order.id }, data: { reviewReason: "MULTIPLE_PAYMENT_REFERENCES" } });
    }
    return;
  }
  const reportedRefund = Math.max(order.refundedPaise, remote.amount_refunded ?? 0, confirmedRefundPaise);
  const fullRefund = remote.status === "refunded" || confirmedRefundPaise === order.amountPaise;

  if (fullRefund || reportedRefund > 0) {
    if (order.state === "REFUNDED" && !fullRefund) return;
    const grant = await tx.paidCreditGrant.findUnique({ where: { paymentId: order.id } });
    const used = grant ? await tx.creditTransaction.count({ where: { grantId: grant.id, kind: "GENERATION" } }) : 0;
    if (grant) {
      await tx.paidCreditGrant.update({
        where: { id: grant.id }, data: { revokedAt: grant.revokedAt ?? new Date(), ...(fullRefund ? { remaining: 0 } : {}) },
      });
      if (fullRefund && grant.remaining > 0) {
        await tx.creditTransaction.create({ data: { userId: order.userId, kind: "REFUND", source: "PAID", delta: -grant.remaining, grantId: grant.id } });
      }
    }
    await tx.plusPayment.update({
      where: { id: order.id },
      data: {
        razorpayPaymentId: remote.id,
        refundedPaise: fullRefund ? order.amountPaise : Math.min(reportedRefund, order.amountPaise),
        state: fullRefund ? "REFUNDED" : "REVIEW",
        reviewReason: fullRefund ? (used ? "CREDITS_USED_BEFORE_REFUND" : null) : "PARTIAL_OR_UNCONFIRMED_REFUND",
      },
    });
    return;
  }
  if (["CAPTURED", "REFUNDED", "REVIEW"].includes(order.state)) return;
  if (remote.status === "captured" && remote.captured) {
    const verified = await tx.plusPayment.update({
      where: { id: order.id },
      data: { state: "CAPTURED", verifiedAt: new Date(), razorpayPaymentId: remote.id, reviewReason: null },
    });
    await issueVerifiedPlusGrant(tx, verified);
    return;
  }
  await tx.plusPayment.update({
    where: { id: order.id },
    data: { state: remote.status === "failed" ? "FAILED" : "PENDING" },
  });
}

type Gateway = ReturnType<typeof getGateway>;

async function fetchPayment(gateway: Gateway, paymentId: string) {
  const result = providerPaymentSchema.safeParse(await providerCall(() => gateway.client.payments.fetch(paymentId)));
  if (!result.success || result.data.id !== paymentId) throw new PaymentError("Razorpay did not return valid payment details.", 502, "GATEWAY_INVALID_RESPONSE");
  return result.data;
}

async function reconcile(order: PlusPayment, remote: ProviderPayment, refund: number, event?: { id: string; providerId?: string; eventType: string }) {
  await prisma.$transaction(async (tx) => {
    await lockCreditUser(tx, order.userId);
    if (event) {
      const recorded = await tx.razorpayWebhookEvent.createMany({ data: [event], skipDuplicates: true });
      if (!recorded.count) return;
    }
    const current = await tx.plusPayment.findUniqueOrThrow({ where: { id: order.id } });
    await applyPayment(tx, current, remote, refund);
  });
}

export async function verifyOwnedCheckout(userId: string, id: string, data: {
  razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string;
}) {
  const order = await prisma.plusPayment.findFirst({ where: { id, userId } });
  if (!order?.razorpayOrderId || !order.mode) throw new PaymentError("Payment order not found.", 404, "ORDER_NOT_FOUND");
  const gateway = getGateway();
  if (order.mode !== gateway.mode) throw new PaymentError("Payment mode does not match this environment.", 409, "PAYMENT_MODE_MISMATCH");
  if (data.razorpay_order_id !== order.razorpayOrderId ||
      !verifyRazorpaySignature(`${order.razorpayOrderId}|${data.razorpay_payment_id}`, data.razorpay_signature, gateway.keySecret)) {
    throw new PaymentError("Checkout signature could not be verified.", 400, "INVALID_SIGNATURE");
  }
  const payment = await fetchPayment(gateway, data.razorpay_payment_id);
  await reconcile(order, payment, 0);
  return getOwnedPayment(userId, id);
}

const webhookSchema = z.object({
  event: z.string(),
  payload: z.object({
    payment: z.object({ entity: z.object({ id: paymentIdSchema, order_id: orderIdSchema.nullish() }) }).optional(),
    refund: z.object({ entity: z.object({ id: refundIdSchema, payment_id: paymentIdSchema }) }).optional(),
  }),
});
const relevantEvents = new Set(["payment.authorized", "payment.captured", "payment.failed", "order.paid", "refund.processed"]);

export async function processRazorpayWebhook(raw: Buffer, signature: string, providerEventId?: string) {
  const gateway = getGateway();
  if (!verifyRazorpaySignature(raw, signature, gateway.webhookSecret)) {
    throw new PaymentError("Webhook signature could not be verified.", 400, "INVALID_SIGNATURE");
  }
  let json: unknown;
  try { json = JSON.parse(raw.toString("utf8")); } catch { throw new PaymentError("Invalid webhook JSON.", 400, "INVALID_WEBHOOK"); }
  const parsed = webhookSchema.safeParse(json);
  if (!parsed.success) throw new PaymentError("Invalid webhook payload.", 400, "INVALID_WEBHOOK");
  const { event, payload } = parsed.data;
  if (!relevantEvents.has(event)) return;
  const eventId = createHash("sha256").update(raw).digest("hex");
  if (await prisma.razorpayWebhookEvent.findUnique({ where: { id: eventId }, select: { id: true } })) return;

  const paymentId = event === "refund.processed" ? payload.refund?.entity.payment_id : payload.payment?.entity.id;
  if (!paymentId) return;
  // Filter unknown payment orders before calling Razorpay when the signed payload includes the order.
  const signedOrderId = payload.payment?.entity.order_id;
  if (signedOrderId && !await prisma.plusPayment.findFirst({ where: { razorpayOrderId: signedOrderId, mode: gateway.mode }, select: { id: true } })) return;
  const remote = await fetchPayment(gateway, paymentId);
  const order = await prisma.plusPayment.findFirst({ where: { razorpayOrderId: remote.order_id, mode: gateway.mode } });
  if (!order) return;

  let refund = 0;
  if (event === "refund.processed" && payload.refund) {
    const info = await providerCall(() => gateway.client.refunds.fetch(payload.refund!.entity.id, { payment_id: remote.id }));
    if (info.payment_id !== remote.id || info.id !== payload.refund.entity.id || info.status !== "processed" ||
        typeof info.amount !== "number" || !Number.isSafeInteger(info.amount) || info.amount <= 0 || info.amount > order.amountPaise) {
      throw new PaymentError("Refund confirmation is pending or inconsistent.", 503, "REFUND_UNCONFIRMED");
    }
    refund = info.amount;
  }
  await reconcile(order, remote, refund, { id: eventId, providerId: providerEventId?.slice(0, 120), eventType: event });
}

/** Signed-in recovery when a browser callback or webhook was missed. It never accepts a payment ID. */
export async function refreshOwnedPayment(userId: string, id: string) {
  const order = await prisma.plusPayment.findFirst({ where: { id, userId } });
  if (!order) throw new PaymentError("Payment order not found.", 404, "ORDER_NOT_FOUND");
  if (!order.razorpayOrderId || !order.mode) return getOwnedPayment(userId, id);
  const gateway = getGateway();
  if (order.mode !== gateway.mode) throw new PaymentError("Payment mode does not match this environment.", 409, "PAYMENT_MODE_MISMATCH");

  const now = new Date();
  const updated = await prisma.plusPayment.updateMany({
    where: { id, userId, OR: [{ lastCheckedAt: null }, { lastCheckedAt: { lt: new Date(now.getTime() - 5_000) } }] },
    data: { lastCheckedAt: now },
  });
  if (!updated.count) return getOwnedPayment(userId, id);
  if (order.razorpayPaymentId) {
    await reconcile(order, await fetchPayment(gateway, order.razorpayPaymentId), 0);
  } else {
    const response = await providerCall(() => gateway.client.orders.fetchPayments(order.razorpayOrderId!));
    const attempts = response.items.flatMap((item) => {
      const parsed = providerPaymentSchema.safeParse(item);
      return parsed.success && matchesOrder(order, parsed.data) ? [parsed.data] : [];
    });
    const definitive = attempts.filter(({ status }) => status === "captured" || status === "refunded");
    if (definitive.length > 1) {
      await prisma.plusPayment.updateMany({ where: { id, verifiedAt: null, state: { not: "REFUNDED" } }, data: { state: "REVIEW", reviewReason: "MULTIPLE_PAYMENT_REFERENCES" } });
    } else {
      const latest = definitive[0] ?? attempts.find(({ status }) => status === "authorized") ?? attempts.find(({ status }) => status === "failed");
      if (latest) await reconcile(order, await fetchPayment(gateway, latest.id), 0);
    }
  }
  return getOwnedPayment(userId, id);
}
