import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BookOpen, Check, Info } from "lucide-react";
import { auth } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { FREE_DAILY_LIMIT } from "@/lib/usage";
import { LoginButton } from "@/components/login-button";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Welcome back", robots: { index: false } };

function safeReturnPath(value: string | string[] | undefined) {
  if (typeof value !== "string" || !value.startsWith("/")) return "/dashboard";
  const base = "https://examsarthi.invalid";
  try {
    const url = new URL(value, base);
    if (url.origin !== base || url.pathname.startsWith("//") || url.pathname === "/login") {
      return "/dashboard";
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/dashboard";
  }
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; error?: string }> }) {
  const params = await searchParams;
  const callbackUrl = safeReturnPath(params.callbackUrl);
  const session = authConfigured ? await auth() : null;
  if (session?.user) redirect(callbackUrl);
  return <section className="flex min-h-[70vh] items-center justify-center bg-slate-50/50 px-5 py-16">
    <div className="w-full max-w-md rounded-2xl border bg-white p-7 shadow-[0_12px_50px_-25px_rgba(49,46,129,0.2)] sm:p-9">
      <span className="mb-7 flex size-12 items-center justify-center rounded-xl bg-indigo-600 text-white"><BookOpen className="size-6" /></span>
      <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-indigo-600">Your preparation, together</p>
      <h1 className="font-display text-3xl font-bold tracking-tight">A fresh start.<br />A focused you.</h1>
      <p className="mt-4 text-base leading-relaxed text-slate-500">Sign in to turn your next lecture into a study kit you can come back to.</p>
      <ul className="my-7 space-y-3 text-sm text-slate-600">{[`${FREE_DAILY_LIMIT} free credits every day`, "Notes in Hindi, English & Hinglish", "All your revision, saved in one place"].map((text) => <li key={text} className="flex items-center gap-2.5"><Check className="size-4 text-emerald-600" />{text}</li>)}</ul>
      {params.error && <p role="alert" className="mb-5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm leading-relaxed text-rose-700">{params.error === "OAuthAccountNotLinked" ? "This email is already linked to another sign-in method. Please use the original provider." : "We couldn’t complete Google sign-in. Please try again."}</p>}
      {authConfigured ? <LoginButton callbackUrl={callbackUrl} /> : <div className="flex gap-2.5 rounded-lg border border-indigo-100 bg-indigo-50 p-4 text-sm leading-relaxed text-indigo-900"><Info className="mt-0.5 size-5 shrink-0" /><p>Google sign-in is being set up. Explore the sample study kit while we get things ready.</p></div>}
      <Button asChild variant="ghost" className="mt-3 w-full"><Link href="/study/demo">Explore a sample first</Link></Button>
      <p className="mt-6 border-t pt-5 text-center text-xs leading-relaxed text-slate-500">Your Google account is used only to sign you in.<br />We never ask for your password.</p>
    </div>
  </section>;
}
