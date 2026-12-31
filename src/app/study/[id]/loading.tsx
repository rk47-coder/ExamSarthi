import { Skeleton } from "@/components/ui/skeleton";

export default function StudyLoading() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8" aria-busy="true" aria-label="Loading your study notes">
      <span className="sr-only">Loading study notes…</span>
      <div className="mb-8 flex justify-between gap-4"><Skeleton className="h-5 w-32" /><Skeleton className="h-9 w-36" /></div>
      <div className="flex gap-2"><Skeleton className="h-6 w-24" /><Skeleton className="h-6 w-20" /></div>
      <Skeleton className="mt-5 h-10 w-5/6 max-w-2xl" />
      <Skeleton className="mt-4 h-5 w-2/3 max-w-md" />
      <div className="mt-5 flex flex-wrap gap-2.5">
        {[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-10 w-32 sm:w-36" />)}
      </div>
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_240px]">
        <div>
          <Skeleton className="h-24 w-full sm:h-12" />
          {[0, 1, 2].map((index) => (
            <div key={index} className="mt-6 rounded-xl border border-slate-200 p-6">
              <Skeleton className="mb-6 h-6 w-1/2" />
              <div className="space-y-4"><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-11/12" /><Skeleton className="h-4 w-4/5" /></div>
            </div>
          ))}
        </div>
        <div className="hidden space-y-5 lg:block"><Skeleton className="h-48 w-full" /><Skeleton className="h-40 w-full" /></div>
      </div>
    </section>
  );
}
