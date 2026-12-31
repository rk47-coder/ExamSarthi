"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, Bookmark, LayoutDashboard, LogOut, Menu, Sparkles, X, Zap } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FREE_DAILY_LIMIT } from "@/lib/usage";
import { cn } from "@/lib/utils";
import { signOutUser } from "@/app/actions/auth";

const links = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/saved", label: "My Saved Notes", icon: Bookmark },
  { href: "/pricing", label: "Pricing", icon: Sparkles },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, credits } = useAuth();
  const [open, setOpen] = useState(false);
  const refreshAt = credits?.refreshAt;
  useEffect(() => {
    if (refreshAt === undefined) return;
    const timer = window.setTimeout(() => router.refresh(), Math.max(0, refreshAt - Date.now()) + 100);
    return () => window.clearTimeout(timer);
  }, [refreshAt, router]);

  const creditDisplay = credits && (
    <div className="flex items-center gap-2">
      {credits.plusActive && <Badge className="whitespace-nowrap border-indigo-200 bg-white text-indigo-700"><Sparkles className="size-3" aria-hidden="true" />ExamSarthi Plus</Badge>}
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700">
        <Zap className="size-3.5" aria-hidden="true" />
        {credits.plusActive
          ? `${credits.paidRemaining} ${credits.paidRemaining === 1 ? "credit" : "credits"}`
          : `${credits.freeRemaining}/${FREE_DAILY_LIMIT} free credits`}
      </span>
    </div>
  );
  const initials = user?.name?.split(" ").map((part) => part[0]).slice(0, 2).join("") || "U";
  return <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur-md">
    <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
      <Link href="/" aria-label="ExamSarthi home" className="flex shrink-0 items-center gap-2.5" onClick={() => setOpen(false)}>
        <span className="flex size-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm"><BookOpen className="size-[22px]" strokeWidth={2.1} aria-hidden="true" /></span>
        <span className="font-display text-xl font-extrabold tracking-[-0.05em]">Exam<span className="text-indigo-600">Sarthi</span><span className="ml-1 text-emerald-500">.</span></span>
      </Link>
      <nav aria-label="Main navigation" className="hidden items-center gap-2 lg:flex">
        {links.map(({ href, label }) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={cn("rounded-lg px-3 py-2.5 text-sm font-medium transition-colors hover:bg-slate-50 hover:text-indigo-600", pathname === href ? "bg-indigo-50 text-indigo-700" : "text-slate-600")}>{label}</Link>)}
      </nav>
      <div className="flex items-center gap-3">
        {user ? <>
          <div className="hidden sm:block">{creditDisplay}</div>
          <Avatar><AvatarImage src={user.image ?? undefined} alt={user.name ?? "Your avatar"} referrerPolicy="no-referrer" /><AvatarFallback>{initials}</AvatarFallback></Avatar>
          <form action={signOutUser} className="hidden lg:block"><Button type="submit" variant="ghost" size="icon" aria-label="Log out" title="Log out"><LogOut /></Button></form>
        </> : <Button asChild className="hidden sm:inline-flex"><Link href="/login?callbackUrl=%2F%23generate"><span aria-hidden="true" className="font-bold">G</span>Login with Google</Link></Button>}
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label={open ? "Close navigation" : "Open navigation"} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</Button>
      </div>
    </div>
    {creditDisplay && <div className="px-5 pb-3 sm:hidden">{creditDisplay}</div>}
    {open && <nav id="mobile-navigation" aria-label="Mobile navigation" className="space-y-1 border-t px-5 py-4 lg:hidden">
      {links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={pathname === href ? "page" : undefined} className={cn("flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium", pathname === href ? "bg-indigo-50 text-indigo-700" : "text-slate-600")}><Icon className="size-4" />{label}</Link>)}
      {user ? <form action={signOutUser} className="border-t pt-3"><Button type="submit" variant="ghost"><LogOut />Log out</Button></form> : <Button asChild className="mt-3 w-full"><Link href="/login?callbackUrl=%2F%23generate" onClick={() => setOpen(false)}>Login with Google</Link></Button>}
    </nav>}
  </header>;
}
