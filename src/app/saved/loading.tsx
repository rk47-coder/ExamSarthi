import { Skeleton } from "@/components/ui/skeleton";

export default function SavedNotesLoading() {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-10 sm:px-8 sm:py-12 lg:px-10" role="status" aria-label="Loading saved notes">
      <span className="sr-only">Loading your saved notes…</span>
      <div aria-hidden="true">
        <Skeleton className="mb-3 h-3 w-36" />
        <Skeleton className="h-10 w-72 max-w-full" />
        <Skeleton className="mt-4 h-5 w-[28rem] max-w-full" />
        <Skeleton className="mt-9 h-11 w-full max-w-md" />
        <div className="mt-4 flex gap-2">
          {[0, 1, 2].map((item) => <Skeleton key={item} className="h-8 w-24 rounded-full" />)}
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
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
