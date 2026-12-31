import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BookOpen, CalendarClock, Plus, Sparkles } from "lucide-react";

import { HistoryList } from "@/components/history-list";
import { DeleteStudyButton } from "@/components/saved-study-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { getUserHistory } from "@/lib/study-service";
import { USAGE_TIME_ZONE } from "@/lib/usage";
import { getCreditAccount } from "@/lib/credit-service";
import { getPlusOffer } from "@/lib/plus-pricing";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false },
  description: "Your ExamSarthi revision space, daily credits, and recent study notes.",
};

export default async function DashboardPage() {
  if (!authConfigured) redirect("/login?callbackUrl=/dashboard");
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/dashboard");

  const [history, account] = await Promise.all([getUserHistory(session.user.id), getCreditAccount(session.user.id)]);
  const { resetAt, nextPaidExpiry, plusUntil, paidRemaining, freeRemaining } = account;
  const resetDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: USAGE_TIME_ZONE }).format(resetAt);
  const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: USAGE_TIME_ZONE });
  const offer = getPlusOffer();
  const lectureCount = new Set(history.map(({ studyMaterial }) => studyMaterial.videoId)).size;
  const firstName = session.user.name?.trim().split(/\s+/)[0] || "there";

  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-8 sm:py-12 lg:px-10">
      <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-indigo-600">
            YOUR STUDY SPACE
          </p>
          <h1 className="font-display text-3xl font-bold tracking-[-0.035em] text-slate-900 sm:text-4xl">
            Welcome back, {firstName}.
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-500">
            Pick up where you left off. A little revision goes a long way.
          </p>
        </div>
        <Button asChild className="w-fit shrink-0">
          <Link href="/#generate">
            <Plus className="size-4" aria-hidden="true" />
            Generate notes
          </Link>
        </Button>
      </div>

      <div className="mt-9 grid gap-5 sm:grid-cols-2">
        <section aria-labelledby="saved-count-title" className="rounded-2xl border border-slate-200 bg-white p-6">
          <div className="flex items-start justify-between">
            <div>
              <h2 id="saved-count-title" className="text-sm font-medium text-slate-500">
                Saved study kits
              </h2>
              <p aria-live="polite" className="mt-2 font-display text-4xl font-bold tracking-tight text-slate-900">
                {history.length}
              </p>
            </div>
            <span className="flex size-11 items-center justify-center rounded-xl bg-slate-50 text-slate-500">
              <BookOpen className="size-5" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-5 text-sm text-slate-500">
            From {lectureCount} {lectureCount === 1 ? "lecture" : "lectures"}.
          </p>
        </section>

        <section aria-labelledby="credits-title" className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="credits-title" className="font-display text-lg font-bold text-indigo-950">Generation credits</h2>
            <Badge className="border border-indigo-200 bg-white font-semibold text-indigo-700"><Sparkles className="size-3" aria-hidden="true" />{account.plusActive ? "ExamSarthi Plus" : "Free plan"}</Badge>
          </div>
          <dl className="mt-4 flex flex-wrap items-baseline gap-x-8 gap-y-4 text-sm text-indigo-900">
            {account.plusActive && <div><dt>Paid credits remaining</dt><dd className="text-3xl font-bold">{paidRemaining}</dd></div>}
            <div><dt>Daily free remaining</dt><dd className={account.plusActive ? "text-xl font-bold" : "text-3xl font-bold"}>{freeRemaining}<span className="ml-1 text-base font-medium">/ {account.free.limit}</span></dd></div>
          </dl>
          <p className="mt-4 flex items-start gap-2 text-sm text-indigo-800">
            <CalendarClock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>Free reset <time dateTime={resetAt.toISOString()} className="font-semibold">{resetDate} at 12:00 AM IST</time>.</span>
          </p>
          {nextPaidExpiry && <p className="mt-2 text-sm text-indigo-800">Next paid credit expiry <time dateTime={nextPaidExpiry.toISOString()}>{dateTime.format(nextPaidExpiry)} IST</time>.</p>}
          {plusUntil && <p className="mt-2 text-sm text-indigo-800">Plus and PDF access expire <time dateTime={plusUntil.toISOString()}>{dateTime.format(plusUntil)} IST</time>.</p>}
          {freeRemaining + paidRemaining === 0 && <p className="mt-3 text-sm font-medium text-indigo-950">No credits available right now. Saved and cached notes still open for free.</p>}
          <Button asChild variant="outline" className="mt-4"><Link href="/pricing">{account.plusActive ? "Buy more credits" : `Upgrade to ExamSarthi Plus · ${offer.priceLabel}`}</Link></Button>
          <Button asChild variant="ghost" className="mt-4"><Link href="/dashboard/payments">Payment history</Link></Button>
        </section>
      </div>

      <section aria-labelledby="credit-history-title" className="mt-8 rounded-2xl border p-5">
        <h2 id="credit-history-title" className="font-display text-xl font-bold">Credit usage history</h2>
        {account.history.length ? (
          <ul className="mt-3 divide-y text-sm">
            {account.history.map(({ id, kind, source, delta, createdAt, studyId }) => (
              <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
                <span>{kind === "PURCHASE" ? "Plus credits added" : kind === "REFUND" ? "Unused credits removed after refund" : source === "FREE" ? "Free generation" : "Paid generation"}
                  {studyId && <> · <Link className="text-indigo-700 underline" href={`/study/${studyId}`}>Open notes</Link></>}
                </span>
                <span className="text-slate-600"><time dateTime={createdAt.toISOString()}>{dateTime.format(createdAt)} IST</time> · <strong>{delta > 0 ? "+" : ""}{delta}</strong></span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-slate-600">New credit activity will appear here. Opening saved notes does not use credits.</p>}
      </section>

      {history.length > 0 && (
        <section aria-labelledby="recent-notes-title" className="mt-10">
          <h2 id="recent-notes-title" className="mb-4 font-display text-xl font-bold">Recent study notes</h2>
          <ul className="grid gap-3 sm:grid-cols-3">
            {history.slice(0, 3).map(({ id, studyMaterial }) => (
              <li key={id} className="flex min-w-0 items-start rounded-xl border bg-white hover:border-indigo-300">
                <Link href={`/study/${studyMaterial.id}`} className="flex min-w-0 flex-1 gap-3 rounded-xl p-4 text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-600">
                  <BookOpen aria-hidden="true" className="mt-1 size-4 shrink-0 text-indigo-600" />
                  <span lang={studyMaterial.language === "HINDI" ? "hi" : studyMaterial.language === "HINGLISH" ? "hi-Latn" : "en"} className="line-clamp-2 min-w-0 text-sm font-semibold leading-[1.8]">{studyMaterial.videoTitle}</span>
                </Link>
                <DeleteStudyButton id={id} title={studyMaterial.videoTitle} className="m-2 shrink-0" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="study-history-title" className="mt-12">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="study-history-title" className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Study &amp; generation history
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">Search your library by title, exam, language, or activity.</p>
          </div>
          {history.length > 0 && (
            <Button asChild variant="outline">
              <Link href="/saved">View all saved notes</Link>
            </Button>
          )}
        </div>
        <HistoryList items={history} showActivity />
      </section>
    </div>
  );
}
