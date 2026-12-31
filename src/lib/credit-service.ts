import "server-only";

import { cache } from "react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { CreditError } from "@/lib/credit-error";
import { generationAdmissionConfig } from "@/lib/generation-config";
import { getPlusOffer } from "@/lib/plus-pricing";
import { getNextUsageReset, getUsage, getUsageDayStart } from "@/lib/usage";

const RESERVATION_MS = 320_000;
const DAY_MS = 86_400_000;
type Tx = Prisma.TransactionClient;
type LockedUser = { id: string; dailyUsageCount: number; lastUsageDate: Date };

export async function lockCreditUser(tx: Tx, userId: string) {
  const [user] = await tx.$queryRaw<LockedUser[]>`
    SELECT "id", "dailyUsageCount", "lastUsageDate" FROM "User" WHERE "id" = ${userId} FOR UPDATE
  `;
  if (!user) throw new CreditError("Please sign in again to continue.", "UNAUTHORIZED", 401);
  return user;
}

function activeGrants(userId: string, now: Date): Prisma.PaidCreditGrantWhereInput {
  const allowTest = /^rzp_test_/.test(process.env.RAZORPAY_KEY_ID?.trim() ?? "");
  return {
    userId, revokedAt: null, purchasedAt: { lte: now }, expiresAt: { gt: now },
    payment: {
      verifiedAt: { lte: now },
      OR: [{ mode: null }, { mode: "LIVE" }, ...(allowTest ? [{ mode: "TEST" as const }] : [])],
    },
  };
}

async function availability(tx: Tx, user: LockedUser, now: Date) {
  const freeDay = getUsageDayStart(now);
  const [grants, holds] = await Promise.all([
    tx.paidCreditGrant.findMany({
      where: activeGrants(user.id, now),
      orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
      select: { id: true, remaining: true, expiresAt: true },
    }),
    tx.creditReservation.findMany({
      where: { userId: user.id, status: "RESERVED", expiresAt: { gt: now } },
      select: { source: true, freeDay: true, grantId: true },
    }),
  ]);
  const freeHeld = holds.filter((hold) => hold.source === "FREE" && hold.freeDay?.getTime() === freeDay.getTime()).length;
  const free = getUsage(user, now);
  const paid = grants.map((grant) => ({
    ...grant, available: Math.max(0, grant.remaining - holds.filter((hold) => hold.grantId === grant.id).length),
  }));
  return { freeDay, free, freeRemaining: Math.max(0, free.remaining - freeHeld), paid };
}

export const getCreditBalance = cache(async (userId: string) => {
  return prisma.$transaction(async (tx) => {
    const user = await lockCreditUser(tx, userId);
    const now = new Date();
    const balance = await availability(tx, user, now);
    return {
      ...balance,
      plusActive: balance.paid.length > 0,
      plusUntil: balance.paid.at(-1)?.expiresAt ?? null,
      paidRemaining: balance.paid.reduce((total, grant) => total + grant.available, 0),
      nextPaidExpiry: balance.paid.find((grant) => grant.available > 0)?.expiresAt ?? null,
      resetAt: getNextUsageReset(now),
    };
  });
});

export async function getCreditAccount(userId: string) {
  const [balance, history] = await Promise.all([
    getCreditBalance(userId),
    prisma.creditTransaction.findMany({
      where: { userId }, take: 25, orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true, kind: true, source: true, delta: true, createdAt: true, studyId: true },
    }),
  ]);
  return { ...balance, history };
}

export async function hasPlusEntitlement(userId: string, now = new Date()) {
  return Boolean(await prisma.paidCreditGrant.findFirst({ where: activeGrants(userId, now), select: { id: true } }));
}

export async function reserveGeneration(userId: string, id: string) {
  return prisma.$transaction(async (tx) => {
    const user = await lockCreditUser(tx, userId);
    const now = new Date();
    await tx.creditReservation.updateMany({
      where: { userId, status: "RESERVED", expiresAt: { lte: now } }, data: { status: "EXPIRED" },
    });
    const balance = await availability(tx, user, now);
    const grant = balance.paid.find(({ available }) => available > 0);
    if (!balance.freeRemaining && !grant) throw new CreditError(
      "No generation credits are available. Free credits reset at midnight IST. Saved and cached notes remain available.",
      "DAILY_LIMIT_REACHED", 429,
    );
    const limits = generationAdmissionConfig();
    const userAttempts = await tx.creditReservation.count({
      where: { userId, createdAt: { gt: new Date(now.getTime() - 3_600_000) } },
    });
    if (userAttempts >= limits.userAttemptsPerHour) {
      throw new CreditError("Too many generation attempts. Try again later. You can still open cached notes.", "GENERATION_RATE_LIMIT", 429);
    }

    // Serialize admissions across instances, without holding a database lock during upstream work.
    await tx.$queryRaw`SELECT 1::int AS acquired FROM pg_advisory_xact_lock(279431, 190014)`;
    const [busy, admittedToday] = await Promise.all([
      tx.creditReservation.count({ where: { status: "RESERVED", expiresAt: { gt: now } } }),
      tx.creditReservation.count({ where: { createdAt: { gte: balance.freeDay } } }),
    ]);
    if (busy >= limits.globalActiveJobs || admittedToday >= limits.globalJobsPerDay) {
      throw new CreditError("Generation is at its capacity limit. Try again later. No credit was used.", "GENERATION_CAPACITY", 429);
    }
    const expiresAt = new Date(now.getTime() + RESERVATION_MS);

    if (balance.freeRemaining > 0) {
      return tx.creditReservation.create({
        data: { id, userId, source: "FREE", freeDay: balance.freeDay, expiresAt },
      });
    }
    return tx.creditReservation.create({
      data: { id, userId, source: "PAID", grantId: grant!.id, expiresAt: new Date(Math.min(expiresAt.getTime(), grant!.expiresAt.getTime())) },
    });
  });
}

export async function releaseGeneration(userId: string, id: string) {
  await prisma.creditReservation.updateMany({
    where: { id, userId, status: "RESERVED" }, data: { status: "RELEASED" },
  });
}

/** Call in the same transaction that creates the study material and history link. */
export async function consumeGeneration(tx: Tx, userId: string, id: string, studyId: string) {
  const user = await lockCreditUser(tx, userId);
  const now = new Date();
  const reservation = await tx.creditReservation.findFirst({ where: { id, userId } });
  if (reservation?.status === "CONSUMED") {
    const already = await tx.creditTransaction.findUnique({ where: { reservationId: id } });
    if (already?.studyId === studyId) return;
  }
  const changed = await tx.creditReservation.updateMany({
    where: { id, userId, status: "RESERVED", expiresAt: { gt: now } }, data: { status: "CONSUMED" },
  });
  if (!reservation || !changed.count) {
    throw new CreditError("Your reservation expired before the notes were ready. No credit was used. Please try again.", "RESERVATION_EXPIRED", 409);
  }

  if (reservation.source === "PAID") {
    const debit = await tx.paidCreditGrant.updateMany({
      where: { ...activeGrants(userId, now), id: reservation.grantId!, remaining: { gt: 0 } },
      data: { remaining: { decrement: 1 } },
    });
    if (!debit.count) throw new CreditError("That paid credit has expired. No credit was used.", "RESERVATION_EXPIRED", 409);
  } else if (reservation.freeDay?.getTime() === getUsageDayStart(now).getTime()) {
    await tx.user.update({
      where: { id: userId },
      data: { dailyUsageCount: getUsage(user, now).used + 1, lastUsageDate: now },
    });
  }
  // Free holds from before midnight settle against that prior day, never against today's allowance.
  await tx.creditTransaction.create({
    data: { userId, kind: "GENERATION", source: reservation.source, delta: -1, grantId: reservation.grantId, reservationId: id, studyId },
  });
}

/** Caller holds the account lock and has written the verified payment in this transaction. */
export async function issueVerifiedPlusGrant(tx: Tx, payment: {
  id: string; userId: string; amountPaise: number; currency: string; verifiedAt: Date | null;
  creditQuantity: number | null; validityDays: number | null;
}) {
  if (!payment.verifiedAt || payment.verifiedAt > new Date() || payment.currency !== "INR") {
    throw new CreditError("A verified INR payment is required.", "PAYMENT_UNVERIFIED", 409);
  }
  const fulfilled = await tx.paidCreditGrant.findUnique({ where: { paymentId: payment.id } });
  if (fulfilled) return fulfilled;

  let credits = payment.creditQuantity;
  let days = payment.validityDays;
  if (credits === null || days === null) {
    const offer = getPlusOffer();
    if (payment.amountPaise !== offer.pricePaise) {
      throw new CreditError("Verified amount does not match the configured Plus price.", "PAYMENT_AMOUNT_MISMATCH", 409);
    }
    credits = offer.credits;
    days = offer.validityDays;
  }
  const grant = await tx.paidCreditGrant.create({
    data: {
      userId: payment.userId, paymentId: payment.id, issued: credits, remaining: credits,
      purchasedAt: payment.verifiedAt,
      expiresAt: new Date(payment.verifiedAt.getTime() + days * DAY_MS),
    },
  });
  await tx.creditTransaction.create({
    data: { userId: payment.userId, kind: "PURCHASE", source: "PAID", delta: credits, grantId: grant.id },
  });
  return grant;
}

/** Legacy/internal fixture path. Razorpay orders are fulfilled only by provider reconciliation. */
export async function fulfillVerifiedPlusPayment(paymentId: string) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.plusPayment.findUnique({ where: { id: paymentId } });
    if (!payment || payment.mode) throw new CreditError("A verified payment is required.", "PAYMENT_UNVERIFIED", 409);
    await lockCreditUser(tx, payment.userId);
    return issueVerifiedPlusGrant(tx, payment);
  });
}
