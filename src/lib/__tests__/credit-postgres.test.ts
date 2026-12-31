import "dotenv/config";
import { createHmac, randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { Client } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { deleteSavedStudy, getUserHistory } from "@/lib/study-service";
import {
  consumeGeneration, fulfillVerifiedPlusPayment, getCreditAccount, hasPlusEntitlement, releaseGeneration, reserveGeneration,
} from "@/lib/credit-service";

import {
  cancelOwnedPayment, createPlusOrder, getOwnedPayment, listOwnedPayments,
  processRazorpayWebhook, refreshOwnedPayment, verifyOwnedCheckout,
} from "@/lib/payment-service";

const handle = vi.hoisted(() => ({
  client: undefined as PrismaClient | undefined,
  order: vi.fn(), payment: vi.fn(), refund: vi.fn(), attempts: vi.fn(),
}));
vi.mock("razorpay", () => ({ default: class {
  orders = { create: handle.order, fetchPayments: handle.attempts };
  payments = { fetch: handle.payment };
  refunds = { fetch: handle.refund };
} }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({
  get prisma() { return handle.client; },
}));

const DAY = 86_400_000;
const schema = `credit_test_${randomUUID().replaceAll("-", "")}`;
let control: Client;
let db: PrismaClient;
let schemaCreated = false;

describe.runIf(process.env.RUN_CREDIT_DB_TESTS === "1")("credit accounting against isolated PostgreSQL fixtures", () => {
  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error("Credit fixtures require loopback PostgreSQL");
    control = new Client({ connectionString: url.href, connectionTimeoutMillis: 4000 });
    await control.connect();
    await control.query(`CREATE SCHEMA "${schema}"`);
    schemaCreated = true;
    await control.query(`SET search_path TO "${schema}"`);
    const migrations = await readdir("prisma/migrations", { withFileTypes: true });
    for (const folder of migrations.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort()) {
      await control.query(await readFile(`prisma/migrations/${folder}/migration.sql`, "utf8"));
    }
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url.href, options: `-c search_path=${schema}` }, { schema }) });
    handle.client = db;
    vi.stubEnv("PLUS_PRICE_IN_PAISE", "4900");
    vi.stubEnv("PLUS_VALIDITY_DAYS", "30");
    vi.stubEnv("PLUS_CREDITS", "1");
  }, 20_000);

  afterAll(async () => {
    await db?.$disconnect();
    if (schemaCreated) await control.query(`DROP SCHEMA "${schema}" CASCADE`);
    await control?.end();
    vi.unstubAllEnvs();
  });

  const createUser = (dailyUsageCount = 0) => db.user.create({ data: { dailyUsageCount, lastUsageDate: new Date(), plan: "PRO" } });
  const settle = (userId: string, id: string) => db.$transaction((tx) => consumeGeneration(tx, userId, id, `study-${id}`));
  async function purchase(userId: string, daysAgo: number) {
    const payment = await db.plusPayment.create({ data: {
      userId, providerReference: randomUUID(), amountPaise: 4900, verifiedAt: new Date(Date.now() - daysAgo * DAY),
    } });
    return { payment, grant: await fulfillVerifiedPlusPayment(payment.id) };
  }

  it("serializes concurrent free holds, reconciles stale holds and releases failed work", async () => {
    const { id } = await createUser();
    const ids = Array.from({ length: 5 }, () => randomUUID());
    const attempts = await Promise.allSettled(ids.map((hold) => reserveGeneration(id, hold)));
    const held = attempts.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
    expect(held).toHaveLength(2);
    expect(attempts.filter((result) => result.status === "rejected")).toHaveLength(3);
    expect((await getCreditAccount(id)).freeRemaining).toBe(0);
    await releaseGeneration(id, held[0].id);
    await db.creditReservation.update({ where: { id: held[1].id }, data: { expiresAt: new Date(0) } });
    expect((await getCreditAccount(id)).freeRemaining).toBe(2);
    const next = await reserveGeneration(id, randomUUID());
    expect((await db.creditReservation.findUniqueOrThrow({ where: { id: held[1].id } })).status).toBe("EXPIRED");
    await settle(id, next.id);
    await settle(id, next.id);
    expect((await getCreditAccount(id)).history).toHaveLength(1);
    expect((await getCreditAccount(id)).freeRemaining).toBe(1);
  });

  it("spends free first, then the earliest paid grant, with idempotent purchase fulfillment", async () => {
    const { id } = await createUser(1);
    const recent = await purchase(id, 2);
    const earlier = await purchase(id, 10);
    const again = await Promise.all([fulfillVerifiedPlusPayment(earlier.payment.id), fulfillVerifiedPlusPayment(earlier.payment.id)]);
    expect(again.map(({ id }) => id)).toEqual([earlier.grant.id, earlier.grant.id]);
    const free = await reserveGeneration(id, randomUUID());
    expect(free.source).toBe("FREE");
    await settle(id, free.id);
    const paid = await reserveGeneration(id, randomUUID());
    expect(paid.grantId).toBe(earlier.grant.id);
    await settle(id, paid.id);
    const last = await reserveGeneration(id, randomUUID());
    expect(last.grantId).toBe(recent.grant.id);
    await settle(id, last.id);
    expect(await getCreditAccount(id)).toMatchObject({ plusActive: true, paidRemaining: 0 });
    expect(await hasPlusEntitlement(id)).toBe(true);
    expect((await getCreditAccount(id)).history.filter(({ kind }) => kind === "PURCHASE")).toHaveLength(2);
  });

  it("excludes expired credits and expired PDF entitlement while preserving saved notes", async () => {
    const { id } = await createUser(2);
    await purchase(id, 31);
    const study = await db.studyMaterial.create({ data: {
      videoId: "ABCDEFGHijk", videoUrl: "https://youtu.be/ABCDEFGHijk", videoTitle: "Fixture", examCategory: "SSC",
      language: "HINDI", shortNotes: [], detailedAnalysis: "Fixture", oneLiners: [], advancedMcqs: [],
    } });
    await db.userHistory.create({ data: { userId: id, studyMaterialId: study.id } });
    expect(await getCreditAccount(id)).toMatchObject({ plusActive: false, paidRemaining: 0, plusUntil: null });
    expect(await hasPlusEntitlement(id)).toBe(false);
    await expect(reserveGeneration(id, randomUUID())).rejects.toMatchObject({ code: "DAILY_LIMIT_REACHED" });
    expect((await db.userHistory.findMany({ where: { userId: id } }))[0].studyMaterialId).toBe(study.id);
  });

  it("deletes only the caller's saved entry and keeps cached material and credit history", async () => {
    const owner = await createUser(1);
    const other = await createUser();
    const { grant } = await purchase(owner.id, 0);
    const study = await db.studyMaterial.create({ data: {
      videoId: "QWERTYuiop1", videoUrl: "https://youtu.be/QWERTYuiop1",
      videoTitle: "Shared fixture", examCategory: "SSC", language: "ENGLISH",
      shortNotes: [], detailedAnalysis: "Fixture", oneLiners: [], advancedMcqs: [],
    } });
    const saved = await db.userHistory.create({
      data: { userId: owner.id, studyMaterialId: study.id, source: "GENERATED" },
    });
    const shared = await db.userHistory.create({
      data: { userId: other.id, studyMaterialId: study.id, source: "CACHE" },
    });
    const before = await getCreditAccount(owner.id);
    expect(before).toMatchObject({ plusActive: true, paidRemaining: grant.issued, plusUntil: grant.expiresAt });
    expect(await deleteSavedStudy(other.id, saved.id)).toBe(false);
    expect(await getUserHistory(owner.id)).toHaveLength(1);
    expect(await deleteSavedStudy(owner.id, saved.id)).toBe(true);
    expect(await deleteSavedStudy(owner.id, saved.id)).toBe(false);
    expect(await getUserHistory(owner.id)).toHaveLength(0);
    expect(await getUserHistory(other.id)).toMatchObject([{ id: shared.id }]);
    expect(await db.studyMaterial.findUnique({ where: { id: study.id } })).not.toBeNull();
    expect(await getCreditAccount(owner.id)).toMatchObject({
      freeRemaining: before.freeRemaining, paidRemaining: before.paidRemaining, history: before.history,
    });
    expect(await hasPlusEntitlement(owner.id)).toBe(true);
  });

  it("rejects unverified payments, incorrect amounts and attempts to consume someone else's hold", async () => {
    const user = await createUser();
    const other = await createUser();
    const pending = await db.plusPayment.create({ data: { userId: user.id, providerReference: randomUUID(), amountPaise: 4900 } });
    const wrong = await db.plusPayment.create({ data: { userId: user.id, providerReference: randomUUID(), amountPaise: 1, verifiedAt: new Date() } });
    await expect(fulfillVerifiedPlusPayment(pending.id)).rejects.toMatchObject({ code: "PAYMENT_UNVERIFIED" });
    await expect(fulfillVerifiedPlusPayment(wrong.id)).rejects.toMatchObject({ code: "PAYMENT_AMOUNT_MISMATCH" });
    const hold = await reserveGeneration(user.id, randomUUID());
    await expect(settle(other.id, hold.id)).rejects.toMatchObject({ code: "RESERVATION_EXPIRED" });
    expect((await getCreditAccount(other.id)).history).toHaveLength(0);
  });

  it("does not oversell a paid grant or charge a paid hold that expires before settlement", async () => {
    const { id } = await createUser(2);
    const { grant } = await purchase(id, 29);
    const results = await Promise.allSettled([reserveGeneration(id, randomUUID()), reserveGeneration(id, randomUUID())]);
    const held = results.flatMap((entry) => entry.status === "fulfilled" ? [entry.value] : []);
    expect(held).toHaveLength(1);
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date(grant.expiresAt.getTime() + 1));
      await expect(settle(id, held[0].id)).rejects.toMatchObject({ code: "RESERVATION_EXPIRED" });
      expect((await db.paidCreditGrant.findUniqueOrThrow({ where: { id: grant.id } })).remaining).toBe(1);
      expect((await getCreditAccount(id)).history.map(({ kind }) => kind)).toEqual(["PURCHASE"]);
      expect(await hasPlusEntitlement(id)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not use the new day allowance to settle a hold from before midnight IST", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-12-29T18:29:00Z"));
      const { id } = await createUser(1);
      const hold = await reserveGeneration(id, randomUUID());
      vi.setSystemTime(new Date("2026-12-29T18:30:00Z"));
      expect((await getCreditAccount(id)).freeRemaining).toBe(2);
      await settle(id, hold.id);
      expect((await getCreditAccount(id)).freeRemaining).toBe(2);
      expect((await getCreditAccount(id)).history).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
  const webSecret = "fixture-webhook-secret";
  const keySecret = "fixture-key-secret";
  const sign = (body: string | Buffer, key: string) => createHmac("sha256", key).update(body).digest("hex");
  async function checkout() {
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_test_fixture");
    vi.stubEnv("RAZORPAY_KEY_SECRET", keySecret);
    vi.stubEnv("RAZORPAY_WEBHOOK_SECRET", webSecret);
    vi.stubEnv("RAZORPAY_ENABLE_LIVE", "false");
    vi.stubEnv("PLUS_CREDITS", "100");
    const { id: userId } = await createUser();
    const gatewayId = `order_${randomUUID().replaceAll("-", "")}`;
    const payId = `pay_${randomUUID().replaceAll("-", "")}`;
    handle.order.mockImplementation(async (input) => ({ ...input, id: gatewayId }));
    const requestKey = randomUUID();
    const response = await createPlusOrder(userId, requestKey);
    const fields = { razorpay_order_id: gatewayId, razorpay_payment_id: payId, razorpay_signature: sign(gatewayId + "|" + payId, keySecret) };
    const remote = { id: payId, order_id: gatewayId, amount: 4900, currency: "INR", status: "captured", captured: true, amount_refunded: 0 };
    handle.payment.mockResolvedValue(remote);
    const event = (type: string) => Buffer.from(JSON.stringify({
      event: type,
      payload: { payment: { entity: { id: payId, order_id: gatewayId } } },
    }));
    return { userId, gatewayId, payId, id: response.payment.id, requestKey, fields, remote, event };
  }

  it("reuses a ₹49 test order and grants 100 credits exactly once under concurrent verification and duplicate webhooks", async () => {
    const fixture = await checkout();
    const duplicateOrder = await createPlusOrder(fixture.userId, fixture.requestKey);
    expect(duplicateOrder.payment.id).toBe(fixture.id);
    expect(handle.order).toHaveBeenLastCalledWith(expect.objectContaining({ amount: 4900, currency: "INR" }));
    vi.stubEnv("PLUS_CREDITS", "150");
    const body = fixture.event("payment.captured");
    await Promise.all([
      verifyOwnedCheckout(fixture.userId, fixture.id, fixture.fields),
      verifyOwnedCheckout(fixture.userId, fixture.id, fixture.fields),
      processRazorpayWebhook(body, sign(body, webSecret), "evt-one"),
      processRazorpayWebhook(body, sign(body, webSecret), "evt-one"),
    ]);
    const account = await getCreditAccount(fixture.userId);
    expect(account.paidRemaining).toBe(100);
    expect(account.freeRemaining).toBe(2);
    expect(account.history.filter(({kind}) => kind === "PURCHASE")).toHaveLength(1);
    const recorded = await listOwnedPayments(fixture.userId);
    expect(recorded[0].state).toBe("CAPTURED");
    expect(recorded[0].grant!.expiresAt.getTime() - recorded[0].verifiedAt!.getTime()).toBe(30 * DAY);
    expect(await db.paidCreditGrant.count({where:{paymentId:fixture.id}})).toBe(1);
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_fixture");
    expect(await hasPlusEntitlement(fixture.userId)).toBe(false);
    vi.stubEnv("PLUS_CREDITS", "1");
  });

  it("rejects another account, bad signatures, tampered raw bytes, amounts and currencies", async () => {
    const fixture = await checkout();
    const other = await createUser();
    await expect(verifyOwnedCheckout(other.id, fixture.id, fixture.fields)).rejects.toMatchObject({ code: "ORDER_NOT_FOUND" });
    await expect(getOwnedPayment(other.id, fixture.id)).rejects.toMatchObject({ code: "ORDER_NOT_FOUND" });
    await expect(verifyOwnedCheckout(fixture.userId, fixture.id, { ...fixture.fields, razorpay_signature: "0".repeat(64) })).rejects.toMatchObject({ code: "INVALID_SIGNATURE" });
    const body = fixture.event("payment.captured");
    const changed = Buffer.concat([body, Buffer.from(" ")]);
    await expect(processRazorpayWebhook(changed, sign(body, webSecret))).rejects.toMatchObject({ code: "INVALID_SIGNATURE" });
    for (const mismatch of [{ amount: 100 }, { currency: "USD" }, { order_id: "order_WRONG" }]) {
      handle.payment.mockResolvedValue({ ...fixture.remote, ...mismatch });
      await expect(verifyOwnedCheckout(fixture.userId, fixture.id, fixture.fields)).rejects.toMatchObject({ code: "PAYMENT_MISMATCH" });
    }
    expect(await db.paidCreditGrant.count({where:{paymentId:fixture.id}})).toBe(0);
    vi.stubEnv("PLUS_CREDITS", "1");
  });

  it("handles cancellation, failed and authorized attempts, and recovers a capture after a missed callback", async () => {
    const fixture = await checkout();
    expect((await cancelOwnedPayment(fixture.userId, fixture.id)).state).toBe("CANCELLED");
    handle.payment.mockResolvedValue({ ...fixture.remote, status: "failed", captured: false });
    const failed = fixture.event("payment.failed");
    await processRazorpayWebhook(failed, sign(failed, webSecret));
    expect((await getOwnedPayment(fixture.userId, fixture.id)).state).toBe("FAILED");
    handle.payment.mockResolvedValue({ ...fixture.remote, status: "authorized", captured: false });
    expect((await verifyOwnedCheckout(fixture.userId, fixture.id, fixture.fields)).state).toBe("PENDING");
    expect(await hasPlusEntitlement(fixture.userId)).toBe(false);
    handle.payment.mockResolvedValue(fixture.remote);
    handle.attempts.mockResolvedValue({ items: [fixture.remote] });
    expect((await refreshOwnedPayment(fixture.userId, fixture.id)).state).toBe("CAPTURED");
    const late = Buffer.from(JSON.stringify({ event: "payment.failed", payload: { payment: { entity: { id: fixture.payId, order_id: fixture.gatewayId } } }, marker: "late" }));
    handle.payment.mockResolvedValue({ ...fixture.remote, status: "failed", captured: false });
    await processRazorpayWebhook(late, sign(late, webSecret));
    expect((await getOwnedPayment(fixture.userId, fixture.id)).state).toBe("CAPTURED");
    vi.stubEnv("PLUS_CREDITS", "1");
  });

  it("freezes partial refunds and revokes unused credits exactly once after a full refund", async () => {
    const fixture = await checkout();
    await verifyOwnedCheckout(fixture.userId, fixture.id, fixture.fields);
    // Spend one paid credit so the full refund has a real manual-review case.
    await db.user.update({ where: { id: fixture.userId }, data: { dailyUsageCount: 2, lastUsageDate: new Date() } });
    const hold = await reserveGeneration(fixture.userId, randomUUID());
    expect(hold.source).toBe("PAID");
    await settle(fixture.userId, hold.id);
    const refundEvent = (id: string) => Buffer.from(JSON.stringify({
      event: "refund.processed", payload: { refund: { entity: { id, payment_id: fixture.payId } } },
    }));
    handle.payment.mockResolvedValue({ ...fixture.remote, amount_refunded: 1000 });
    handle.refund.mockResolvedValue({ id: "rfnd_PART", payment_id: fixture.payId, status: "processed", amount: 1000 });
    let body = refundEvent("rfnd_PART");
    await processRazorpayWebhook(body, sign(body, webSecret));
    expect((await getOwnedPayment(fixture.userId, fixture.id)).state).toBe("REVIEW");
    expect((await getCreditAccount(fixture.userId)).paidRemaining).toBe(0);
    expect(await hasPlusEntitlement(fixture.userId)).toBe(false);
    handle.payment.mockResolvedValue({ ...fixture.remote, status: "refunded", amount_refunded: 4900 });
    handle.refund.mockResolvedValue({ id: "rfnd_FULL", payment_id: fixture.payId, status: "processed", amount: 3900 });
    body = refundEvent("rfnd_FULL");
    await Promise.all([processRazorpayWebhook(body, sign(body, webSecret)), processRazorpayWebhook(body, sign(body, webSecret))]);
    expect(await getOwnedPayment(fixture.userId, fixture.id)).toMatchObject({ state: "REFUNDED", reviewReason: "CREDITS_USED_BEFORE_REFUND" });
    const refunds = (await getCreditAccount(fixture.userId)).history.filter(({kind}) => kind === "REFUND");
    expect(refunds.map(({delta}) => delta)).toEqual([-99]);
    vi.stubEnv("PLUS_CREDITS", "1");
  });

  it("does not create live orders when the explicit live flag is off", async () => {
    const user = await createUser();
    vi.stubEnv("RAZORPAY_KEY_ID", "rzp_live_fixture");
    vi.stubEnv("RAZORPAY_ENABLE_LIVE", "false");
    await expect(createPlusOrder(user.id, randomUUID())).rejects.toMatchObject({ code: "PAYMENTS_UNAVAILABLE" });
  });

});
