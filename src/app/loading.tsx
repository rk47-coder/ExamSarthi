import { Skeleton } from "@/components/ui/skeleton";
export default function Loading() {
  return <div className="mx-auto grid max-w-7xl gap-12 px-5 py-16 sm:px-8 lg:grid-cols-2 lg:px-10" role="status" aria-label="Loading your study space"><div className="space-y-5 py-6"><Skeleton className="h-8 w-48" /><Skeleton className="h-16 w-4/5" /><Skeleton className="h-16 w-3/4" /><Skeleton className="mt-8 h-5 w-full" /><Skeleton className="h-5 w-4/5" /></div><div className="space-y-6 rounded-2xl border p-8"><Skeleton className="h-12 w-3/4" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-11 w-full" /><Skeleton className="h-12 w-full" /></div><span className="sr-only">Loading your study space…</span></div>;
}
