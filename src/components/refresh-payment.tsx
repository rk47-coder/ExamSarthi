"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function RefreshPayment({ id }: { id: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function refresh() {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(`/api/payments/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: '{"action":"refresh"}', signal: AbortSignal.timeout(15_000),
      });
      const payment = await response.json();
      if (!response.ok) throw new Error(payment.error);
      setMessage(payment.state === "PENDING" ? "Razorpay has not confirmed capture yet." : "Status checked.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not check Razorpay. Please try again.");
    } finally { setPending(false); }
  }
  return <div className="mt-3 flex flex-wrap items-center gap-2">
    <Button variant="outline" size="sm" disabled={pending} onClick={refresh}>{pending ? "Checking…" : "Check Razorpay status"}</Button>
    <span role="status" className="text-sm text-slate-600">{message}</span>
  </div>;
}
