import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { auth } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { getCreditBalance } from "@/lib/credit-service";
import { AuthProvider } from "@/components/auth-provider";
import { Navbar } from "@/components/navbar";
import { SavedStudyActions } from "@/components/saved-study-actions";
import "./globals.css";

// Session-aware navigation must never be served from a shared HTML cache.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "ExamSarthi — Your lecture. Your study kit.", template: "%s | ExamSarthi" },
  description: "Turn YouTube lectures into focused notes, one-liners and practice MCQs for SSC, Railway, Banking and Bihar Teacher exams. Study in Hindi, English or Hinglish.",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = authConfigured ? await auth() : null;
  const balance = session?.user?.id ? await getCreditBalance(session.user.id) : null;
  const credits = balance && {
    freeRemaining: balance.freeRemaining,
    paidRemaining: balance.paidRemaining,
    plusActive: balance.plusActive,
    refreshAt: Math.min(
      balance.resetAt.getTime(),
      balance.nextPaidExpiry?.getTime() ?? Infinity,
      balance.plusUntil?.getTime() ?? Infinity,
    ),
  };
  return <html lang="en"><body className="min-h-dvh">
    <a href="#main-content" className="sr-only z-50 rounded-lg bg-white p-3 text-indigo-700 focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>
    <AuthProvider user={session?.user ?? null} configured={authConfigured} credits={credits}>
      <Navbar />
      <SavedStudyActions>
        <main id="main-content" tabIndex={-1} className="min-h-[calc(100dvh-185px)]">{children}</main>
      </SavedStudyActions>
    </AuthProvider>
    <footer className="border-t bg-white"><div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-7 text-sm text-slate-500 sm:flex-row sm:px-8 lg:px-10"><Link href="/" className="inline-flex items-center gap-2 font-display font-bold text-slate-700"><BookOpen className="size-4 text-indigo-600" />ExamSarthi<span className="font-sans font-normal text-slate-400">· A little direction. A lot of progress.</span></Link><span>Made for India’s exam aspirants.</span></div></footer>
  </body></html>;
}
