import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-8 sm:py-12 lg:px-10" role="status" aria-label="Loading your dashboard">
      <span className="sr-only">Loading your dashboard…</span>
      <div aria-hidden="true">
        <Skeleton className="mb-3 h-3 w-32" />
        <Skeleton className="h-10 w-72 max-w-full" />
        <Skeleton className="mt-4 h-5 w-[28rem] max-w-full" />
        <div className="mt-9 grid gap-5 sm:grid-cols-2">
          {[0, 1].map((item) => (
            <div key={item} className="rounded-2xl border border-slate-200 p-6">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="mt-4 h-10 w-20" />
              <Skeleton className="mt-5 h-4 w-4/5" />
            </div>
          ))}
        </div>
        <Skeleton className="mt-12 h-8 w-48" />
        <Skeleton className="mt-3 h-4 w-64 max-w-full" />
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="rounded-xl border border-slate-200 p-5">
              <Skeleton className="size-10 rounded-xl" />
              <Skeleton className="mt-5 h-5 w-full" />
              <Skeleton className="mt-2 h-5 w-3/4" />
              <Skeleton className="mt-6 h-4 w-1/2" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
