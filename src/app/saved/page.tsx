import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Plus } from "lucide-react";

import { HistoryList } from "@/components/history-list";
import { Button } from "@/components/ui/button";
import { auth } from "@/lib/auth";
import { authConfigured } from "@/lib/auth-config";
import { getUserHistory } from "@/lib/study-service";

export const metadata: Metadata = {
  robots: { index: false },
  title: "My Saved Notes",
  description: "Find and revisit your saved ExamSarthi study kits.",
};

export default async function SavedNotesPage() {
  if (!authConfigured) redirect("/login?callbackUrl=/saved");
  const session = await auth();
  if (!session?.user?.id) redirect("/login?callbackUrl=/saved");
  const history = await getUserHistory(session.user.id);

  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-8 sm:py-12 lg:px-10">
      <div className="mb-9 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.15em] text-indigo-600">
            YOUR REVISION LIBRARY
          </p>
          <h1 className="font-display text-3xl font-bold tracking-[-0.035em] text-slate-900 sm:text-4xl">
            My Saved Notes
          </h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-500">
            Every lecture you turn into notes, kept together for the days that count.
          </p>
        </div>
        <Button asChild className="w-fit shrink-0">
          <Link href="/#generate">
            <Plus className="size-4" aria-hidden="true" />
            Generate notes
          </Link>
        </Button>
      </div>

      <HistoryList items={history} />
    </div>
  );
}
