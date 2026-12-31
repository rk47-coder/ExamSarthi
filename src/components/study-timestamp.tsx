export function StudyTimestamp({ seconds, videoUrl }: { seconds?: number | null; videoUrl?: string }) {
  if (seconds == null) return null;
  const label = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  if (!videoUrl) return <span className="text-sm text-slate-600">{label}</span>;
  const url = new URL(videoUrl);
  url.searchParams.set("t", String(seconds));
  return <a href={url.href} target="_blank" rel="noopener noreferrer" className="rounded bg-indigo-50 px-2 py-1 text-sm font-medium text-indigo-700 hover:underline" aria-label={`Watch from ${label}`}>{label}</a>;
}
