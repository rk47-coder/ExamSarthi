import type { Metadata } from "next";
import Link from "next/link";
import { Check, Sparkles } from "lucide-react";
import { auth } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { razorpayConfig } from "@/lib/razorpay";
import { PlusCheckout } from "@/components/plus-checkout";
import { Button } from "@/components/ui/button";
import { getPlusOffer } from "@/lib/plus-pricing";
import { FREE_DAILY_LIMIT } from "@/lib/usage";

export const metadata: Metadata = { title: "Pricing", description: "Compare ExamSarthi Free and Plus generation credits, PDF exports, and access." };
const studyFeatures = ["Detailed notes in Hindi and English", "One-liners, Q&A and quick revision", "MCQ practice and saved study history", "Access to eligible cached notes without spending credits"];

export default async function PricingPage() {
  const session = authConfigured ? await auth() : null;
  const { mode, checkoutEnabled } = razorpayConfig();
  const offer = getPlusOffer();
  const plans = [
    { title: "Free Plan", price: "₹0", term: "Lifetime access", plus: false, items: studyFeatures },
    { title: "ExamSarthi Plus", price: offer.priceLabel, term: `One-time purchase · ${offer.validityDays} days`, plus: true, items: [
      `${offer.credits} additional generation credits`, ...studyFeatures, "PDF exports while your purchase is active",
    ] },
  ];
  return (
    <section className="mx-auto max-w-5xl px-5 py-10 sm:py-16">
      <header className="mb-8 max-w-xl space-y-3">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Plans and credits</h1>
        <p className="leading-relaxed text-slate-600">Both plans get the same study material and {FREE_DAILY_LIMIT} free generations each day. Plus adds paid credits and PDF exports.</p>
      </header>
      <div className="grid items-stretch gap-5 md:grid-cols-2">
        {plans.map((plan) => (
          <article key={plan.title} className={`flex flex-col gap-5 rounded-2xl border p-5 sm:p-7 ${plan.plus ? "border-indigo-300 bg-indigo-50/40" : "bg-white"}`}>
            <h2 className="flex items-center gap-2 font-display text-xl font-bold">{plan.plus && <Sparkles className="size-5 text-indigo-600" aria-hidden="true" />}{plan.title}</h2>
            <div><p className="font-display text-4xl font-bold">{plan.price}</p><p className="mt-1 text-sm text-slate-600">{plan.term}</p></div>
            <ul className="space-y-3 border-t pt-5 text-sm text-slate-700">
              {[`${FREE_DAILY_LIMIT} free generations daily, reset at midnight IST`, ...plan.items].map((item) => <li key={item} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-emerald-700" aria-hidden="true" />{item}</li>)}
            </ul>
            <div className="mt-auto pt-3">
              {plan.plus ? <PlusCheckout price={offer.priceLabel} validityDays={offer.validityDays} mode={mode} enabled={checkoutEnabled} signedIn={Boolean(session?.user?.id)} />
                : <Button variant="outline" asChild><Link href="/#generate">Start studying</Link></Button>}
            </div>
          </article>
        ))}
      </div>
      <p className="mt-6 text-sm leading-relaxed text-slate-600">Daily free credits are used first and do not roll over. Paid credits expire {offer.validityDays} days after each verified purchase. Plus purchases do not auto-renew. You can still open your saved notes after expiry.</p>
    </section>
  );
}
