import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { listOwnedPayments } from "@/lib/payment-service";
import { RefreshPayment } from "@/components/refresh-payment";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Payment history", robots: { index: false } };
export const dynamic = "force-dynamic";

const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const price = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 });

export default async function PaymentsPage() {
  const session = authConfigured ? await auth() : null;
  if (!session?.user?.id) redirect("/login?callbackUrl=/dashboard/payments");
  const payments = await listOwnedPayments(session.user.id);
  return (
    <section className="mx-auto max-w-4xl px-5 py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-bold">Payment history</h1>
        <Button asChild variant="outline"><Link href="/dashboard">Back to dashboard</Link></Button>
      </div>
      {!payments.length ? <p className="rounded-xl border p-5 text-slate-600">No Plus purchases or payment attempts yet.</p> : (
        <ul className="space-y-3">
          {payments.map((payment) => (
            <li key={payment.id} className="rounded-xl border bg-white p-4">
              <div className="flex flex-wrap justify-between gap-2">
                <p className="font-semibold">ExamSarthi Plus · {price.format(payment.amountPaise / 100)}</p>
                <span className="rounded-md bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-800">{payment.state === "REVIEW" ? "Needs review" : payment.state.replaceAll("_", " ").toLowerCase()} {payment.mode === "TEST" ? "· Test" : ""}</span>
              </div>
              <dl className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                <div><dt className="font-medium">Reference</dt><dd className="break-all">{payment.razorpayPaymentId ?? payment.razorpayOrderId ?? payment.id}</dd></div>
                <div><dt className="font-medium">{payment.verifiedAt ? "Purchased" : "Order created"}</dt><dd>{date.format(payment.verifiedAt ?? payment.createdAt)} IST</dd></div>
                {!!payment.grant && <div><dt className="font-medium">Original credit expiry</dt><dd>{date.format(payment.grant.expiresAt)} IST</dd></div>}
                {payment.refundedPaise > 0 && <div><dt className="font-medium">Refund recorded</dt><dd>{price.format(payment.refundedPaise / 100)}</dd></div>}
              </dl>
              {payment.razorpayOrderId && ["PENDING", "FAILED", "CANCELLED"].includes(payment.state) && <RefreshPayment id={payment.id} />}
              {payment.reviewReason && payment.reviewReason !== "ORDER_CREATION_NOT_CONFIRMED" && <p className="mt-2 text-sm text-amber-900">This payment needs reconciliation. Keep the reference when contacting support.</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
