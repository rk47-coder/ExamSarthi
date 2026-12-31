import { beforeEach, expect, it, vi } from "vitest";
import { POST as createOrder } from "@/app/api/payments/orders/route";
import { GET as readOrder } from "@/app/api/payments/[id]/route";
import { POST as verifyOrder } from "@/app/api/payments/[id]/verify/route";
import { POST as webhook } from "@/app/api/payments/webhook/route";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), create: vi.fn(), read: vi.fn(), verify: vi.fn(), webhook: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/auth", () => ({ auth: mocks.auth }));
vi.mock("@/lib/auth-config", () => ({ authConfigured: true }));
vi.mock("@/lib/payment-service", () => ({
  createPlusOrder: mocks.create, getOwnedPayment: mocks.read, verifyOwnedCheckout: mocks.verify, processRazorpayWebhook: mocks.webhook,
}));

const context = { params: Promise.resolve({ id: "local-order" }) };
const requestKey = "290f1d50-9a77-4670-81ef-eeff01122334";
function submit(data: unknown, origin = "http://localhost:3000") {
  return new Request("http://localhost:3000/api/payments/orders", {
    method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.auth.mockResolvedValue({ user: { id: "session-owner" } });
});

it("authenticates order creation and ignores no client-supplied prices or credit quantities", async () => {
  expect((await createOrder(submit({ requestKey, amount: 1, credits: 10_000, userId: "victim" }))).status).toBe(400);
  expect(mocks.create).not.toHaveBeenCalled();
  mocks.create.mockResolvedValue({ payment: { amountPaise: 4900 } });
  expect((await createOrder(submit({ requestKey }))).status).toBe(200);
  expect(mocks.create).toHaveBeenCalledWith("session-owner", requestKey);
});

it("rejects foreign origins and signed-out status access", async () => {
  expect((await verifyOrder(submit({}, "https://foreign.example"), context)).status).toBe(403);
  mocks.auth.mockResolvedValue(null);
  const response = await readOrder(new Request("http://localhost:3000/api/payments/local-order"), context);
  expect(response.status).toBe(401);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(mocks.read).not.toHaveBeenCalled();
});

it("passes webhook bytes unchanged to the signature verifier", async () => {
  const source = '{ "event": "payment.captured" }\n';
  const response = await webhook(new Request("http://localhost:3000/api/payments/webhook", {
    method: "POST", headers: { "x-razorpay-signature": "signature", "x-razorpay-event-id": "event" }, body: source,
  }));
  expect(response.status).toBe(200);
  expect(mocks.webhook).toHaveBeenCalledWith(Buffer.from(source), "signature", "event");
});
