"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";

type Callback = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type Payment = {
  id: string; razorpayOrderId: string | null; razorpayPaymentId: string | null;
  amountPaise: number; currency: string; state: string;
};
type CheckoutResponse = { payment: Payment; keyId: string };
type RazorpayCheckout = { open(): void; on(event: "payment.failed", callback: () => void): void };
type CheckoutOptions = {
  key: string; order_id: string; amount: number; currency: string;
  name: string; description: string;
  handler: (result: Callback) => void; modal: { ondismiss: () => void };
  theme: { color: string };
};
type Phase = "idle" | "opening" | "open" | "verifying" | "pending" | "success" | "failed" | "cancelled" | "review" | "refunded";

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init, credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(15_000),
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Could not check this payment. Please try again.");
  return body as T;
}

function phaseFor(payment: Payment): Phase {
  switch (payment.state) {
    case "CAPTURED": return "success";
    case "FAILED": return "failed";
    case "CANCELLED": return "cancelled";
    case "REVIEW": return "review";
    case "REFUNDED": return "refunded";
    default: return "pending";
  }
}

const phaseMessage: Record<Phase, string> = {
  idle: "", opening: "Creating your secure order…", open: "Complete payment in Razorpay Checkout.",
  verifying: "Checking payment with Razorpay…", pending: "Payment confirmation is pending. Check your history before attempting another payment.",
  success: "Payment captured. Your Plus credits and PDF access are active.",
  failed: "Payment did not complete. You can retry Checkout.",
  cancelled: "Checkout was closed. You can reopen the same order.",
  review: "This payment needs review. Do not pay again for this order.",
  refunded: "Razorpay confirmed a refund for this payment.",
};

export function PlusCheckout({ price, validityDays, mode, enabled, signedIn }: {
  price: string; validityDays: number; mode: "TEST" | "LIVE" | null; enabled: boolean; signedIn: boolean;
}) {
  const router = useRouter();
  const [scriptReady, setScriptReady] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const [payment, setPayment] = useState<Payment>();
  const order = useRef<CheckoutResponse | null>(null);
  const opening = useRef(false);
  const requestKey = useRef<string | null>(null);
  const [callback, setCallback] = useState<Callback | null>(null);

  function accept(next: Payment) {
    setPayment(next);
    setPhase(phaseFor(next));
    if (next.state === "CAPTURED" || next.state === "REFUNDED" || next.state === "REVIEW") router.refresh();
  }

  useEffect(() => {
    if (phase !== "pending" || !payment?.id) return;
    let cancelled = false;
    let polls = 0;
    let timer: ReturnType<typeof setTimeout>;
    const id = payment.id;
    async function poll() {
      if (cancelled || ++polls > 12) return;
      try {
        const result = await getJson<Payment>(`/api/payments/${id}`);
        if (cancelled) return;
        const state = phaseFor(result);
        if (state !== "pending") {
          setPayment(result);
          setPhase(state);
          setMessage("");
          router.refresh();
          return;
        }
      } catch { /* A transient polling error does not mean the payment failed. */ }
      if (!cancelled) timer = setTimeout(poll, 3000);
    }
    timer = setTimeout(poll, 2500);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [payment?.id, phase, router]);

  async function confirm(id: string, result: Callback) {
    setCallback(result);
    opening.current = false;
    setPhase("verifying");
    setMessage("");
    try {
      accept(await getJson<Payment>(`/api/payments/${id}/verify`, { method: "POST", body: JSON.stringify(result) }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "");
      setPhase("pending");
    }
  }

  async function start() {
    if (opening.current) return;
    opening.current = true;
    setMessage("");
    setPhase("opening");
    let modalOpen = false;
    try {
      const Checkout = (window as typeof window & { Razorpay?: new (options: CheckoutOptions) => RazorpayCheckout }).Razorpay;
      if (!Checkout) throw new Error("Checkout could not load. Refresh the page and try again.");
      requestKey.current ??= crypto.randomUUID();
      const existing = order.current;
      const checkout = existing ?? await getJson<CheckoutResponse>("/api/payments/orders", {
        method: "POST", body: JSON.stringify({ requestKey: requestKey.current }),
      });
      const current = checkout.payment;
      setPayment(current);
      if (!current.razorpayOrderId) {
        if (current.state === "FAILED") {
          requestKey.current = null;
          setPhase("failed");
        } else {
          setPhase("pending");
        }
        return;
      }
      if (["CAPTURED", "REFUNDED", "REVIEW"].includes(current.state)) { accept(current); return; }
      order.current = checkout;
      let callbackSeen = false;
      let checkoutFailed = false;
      const instance = new Checkout({
        key: checkout.keyId, order_id: current.razorpayOrderId, amount: current.amountPaise, currency: current.currency,
        name: "ExamSarthi", description: `ExamSarthi Plus · ${validityDays} days`,
        theme: { color: "#4f46e5" },
        handler(result) { callbackSeen = true; void confirm(current.id, result); },
        modal: { ondismiss() {
          opening.current = false;
          if (callbackSeen) return;
          setPhase(checkoutFailed ? "failed" : "cancelled");
          if (!checkoutFailed) {
            void getJson<Payment>(`/api/payments/${current.id}`, { method: "PATCH", body: '{"action":"cancel"}' })
              .then((next) => {
                if (!opening.current && !callbackSeen && ["CAPTURED", "REVIEW", "REFUNDED"].includes(next.state)) accept(next);
              }).catch(() => {});
          }
        } },
      });
      instance.on("payment.failed", () => {
        checkoutFailed = true;
        if (!callbackSeen) setMessage("Razorpay reported that this attempt failed. Retry in Checkout or close it to try later.");
      });
      setPhase("open");
      instance.open();
      modalOpen = true;
      return;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "");
      setPhase("failed");
    } finally {
      // Keep the guard until the modal closes or Checkout calls its completion handler.
      if (!modalOpen) opening.current = false;
    }
  }

  if (!enabled) return <p className="rounded-lg bg-indigo-100 p-3 text-sm text-indigo-950">Checkout is currently unavailable. Existing Plus purchases remain active until expiry.</p>;
  if (!signedIn) return <Button asChild><Link href="/login?callbackUrl=/pricing">Sign in to get Plus</Link></Button>;

  return (
    <div className="space-y-3">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" onReady={() => setScriptReady(true)} onError={() => setMessage("Razorpay Checkout could not load. Refresh the page to try again.")} />
      {mode === "TEST" && <p className="text-xs font-semibold text-indigo-800">Test Mode · simulated payments only</p>}
      <p className="text-sm text-slate-600">Razorpay shows supported payment methods, including UPI apps or dynamic QR where available.</p>
      {["idle", "failed", "cancelled", "opening", "open"].includes(phase) && (
        <Button type="button" onClick={start} disabled={!scriptReady || phase === "opening" || phase === "open"}><LockKeyhole aria-hidden="true" />{phase === "failed" || phase === "cancelled" ? "Retry secure checkout" : `Secure checkout · ${price}`}</Button>
      )}
      {phase !== "idle" && <p role="status" className={`rounded-lg border px-3 py-2 text-sm ${phase === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-950" : "border-slate-200 bg-white text-slate-700"}`}>{phaseMessage[phase]}</p>}
      {message && <p role="alert" className="text-sm text-rose-800">{message}</p>}
      {payment?.razorpayPaymentId && <p className="break-all text-xs text-slate-600">Reference {payment.razorpayPaymentId}</p>}
      <div className="flex flex-wrap gap-3 text-sm">
        {phase === "pending" && payment && callback &&
          <Button type="button" variant="outline" onClick={() => { void confirm(payment.id, callback); }}>Retry verification</Button>}
        <Link href="/dashboard/payments" className="self-center font-semibold text-indigo-700 hover:underline">Payment history</Link>
        {phase === "success" && <Link href="/dashboard" className="self-center font-semibold text-indigo-700 hover:underline">View credits</Link>}
      </div>
    </div>
  );
}
