"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Check, ClipboardPaste, Info, Link2, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { LoginButton } from "@/components/login-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EXAM_CATEGORIES, LANGUAGES, type ExamCategory, type StudyLanguage } from "@/lib/constants";
import { GENERATION_STEPS, GENERATION_STREAM_TYPE, type ChunkProgress, type GenerationStage } from "@/lib/generation-progress";
import { readGenerationResponse } from "@/lib/read-generation-response";
import { FREE_DAILY_LIMIT, getNextUsageReset, USAGE_TIME_ZONE } from "@/lib/usage";
import { generationRequestSchema } from "@/lib/study-schema";

const resetDate = new Intl.DateTimeFormat("en-IN", {
  weekday: "long", day: "numeric", month: "long", timeZone: USAGE_TIME_ZONE,
});

const DRAFT_KEY = "examsarthi:generation-draft";

export function GenerateForm({ offer }: { offer: { priceLabel: string; credits: number; validityDays: number } }) {
  const router = useRouter();
  const { user, configured } = useAuth();
  const [videoUrl, setVideoUrl] = useState("");
  const [examCategory, setExamCategory] = useState<ExamCategory>("SSC");
  const [language, setLanguage] = useState<StudyLanguage>("HINDI");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [loginOpen, setLoginOpen] = useState(false);
  const [chunks, setChunks] = useState<ChunkProgress>();
  const [stage, setStage] = useState<GenerationStage | null>(null);
  const [limitResetAt, setLimitResetAt] = useState<string | null>(null);
  const activeStep = GENERATION_STEPS.findIndex((step) => step.id === stage);

  useEffect(() => {
    // Read browser-only storage after the server-rendered form hydrates.
    const frame = requestAnimationFrame(() => {
      try {
        const raw = sessionStorage.getItem(DRAFT_KEY);
        if (!raw) return;
        const parsed = generationRequestSchema.safeParse(JSON.parse(raw));
        if (parsed.success) {
          setVideoUrl(parsed.data.videoUrl);
          setExamCategory(parsed.data.examCategory);
          setLanguage(parsed.data.language);
        }
      } catch { /* Storage is optional (private browser sessions may disable it). */ }
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setError("");
    const input = generationRequestSchema.safeParse({ videoUrl, examCategory, language });
    if (!input.success) { setError(input.error.issues[0]?.message ?? "Please check your video URL."); return; }
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(input.data)); } catch { /* Optional draft. */ }
    if (!user) { setLoginOpen(true); return; }
    setStage(null);
    setChunks(undefined);
    setPending(true);
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: GENERATION_STREAM_TYPE },
        body: JSON.stringify(input.data),
        signal: AbortSignal.timeout(300_000),
      });
      const result = await readGenerationResponse(response, (next, progress) => {
        setStage(next);
        setChunks(progress);
      });
      if (result.status === 401) { setLoginOpen(true); return; }
      if (result.code === "DAILY_LIMIT_REACHED") {
        setLimitResetAt(result.resetAt ?? getNextUsageReset().toISOString());
        return;
      }
      if (!result.id) {
        setError(result.error ?? "We couldn’t create your notes. Please try again.");
        return;
      }
      try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* Optional draft. */ }
      router.push(`/study/${encodeURIComponent(result.id)}`);
      router.refresh();
    } catch {
      setError("The request was interrupted. Try again to check for saved notes; cached results don’t use another credit.");
    } finally { setPending(false); }
  }

  async function pasteLink() {
    try { setVideoUrl(await navigator.clipboard.readText()); setError(""); }
    catch { setError("Paste your link into the field using your keyboard or touch menu."); }
  }

  return <>
    <form id="generate" onSubmit={handleSubmit} className="space-y-5" aria-busy={pending}>
      <div className="space-y-2.5">
        <Label htmlFor="video-url">YouTube video URL</Label>
        <div className="relative">
          <Link2 className="absolute left-3.5 top-3.5 size-4 text-slate-400" aria-hidden="true" />
          <Input id="video-url" name="videoUrl" type="url" placeholder="https://www.youtube.com/watch?v=…" autoComplete="off" maxLength={2048} required disabled={pending} value={videoUrl} onChange={(event) => { setVideoUrl(event.target.value); setError(""); }} className="h-12 pl-10 pr-11" aria-invalid={Boolean(error)} aria-describedby={error ? "generation-error" : "video-help"} />
          <Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1 text-slate-500" aria-label="Paste YouTube link from clipboard" title="Paste link" onClick={pasteLink} disabled={pending}><ClipboardPaste /></Button>
        </div>
        <p id="video-help" className="text-xs leading-relaxed text-slate-500">Paste a lecture link. We’ll help you focus on what matters.</p>
      </div>
      <div className="space-y-2.5">
        <Label htmlFor="exam-target">Your exam target</Label>
        <Select value={examCategory} onValueChange={(value) => setExamCategory(value as ExamCategory)} disabled={pending} name="examCategory">
          <SelectTrigger id="exam-target" className="h-12"><SelectValue /></SelectTrigger>
          <SelectContent>{EXAM_CATEGORIES.map((exam) => <SelectItem key={exam.value} value={exam.value}>{exam.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <fieldset disabled={pending}>
        <legend className="mb-2.5 text-sm font-medium">Output language</legend>
        <div className="grid grid-cols-3 gap-2">
          {LANGUAGES.map((item) => <label key={item.value} className="cursor-pointer">
            <input type="radio" name="language" value={item.value} checked={language === item.value} onChange={() => setLanguage(item.value)} className="peer sr-only" />
            <span lang={item.value === "HINDI" ? "hi" : "en"} className="flex h-11 items-center justify-center rounded-lg border bg-white text-sm font-medium text-slate-600 transition-colors peer-checked:border-indigo-600 peer-checked:bg-indigo-50 peer-checked:text-indigo-700 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-600 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50">{item.label}</span>
          </label>)}
        </div>
      </fieldset>
      {error && <p id="generation-error" role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm leading-relaxed text-rose-700">{error}</p>}
      <Button type="submit" size="lg" className="h-12 w-full text-sm" disabled={pending}>{pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}{pending ? "Preparing your study kit…" : "Generate Exam Notes"}</Button>
      {pending ? (
        <div className="rounded-xl border bg-slate-50 p-4">
          <p role="status" className="mb-3 text-sm font-semibold text-slate-800">
            {stage ? GENERATION_STEPS[activeStep].label : "Checking for existing notes…"}
            {chunks && <span className="ml-2 font-normal">{chunks.completed}/{chunks.total} transcript sections processed</span>}
          </p>
          <ol className="space-y-2.5">
            {GENERATION_STEPS.map((step, index) => (
              <li key={step.id} aria-current={activeStep === index ? "step" : undefined} className="flex items-center gap-2.5 text-sm text-slate-600">
                {index < activeStep ? <Check className="size-4 text-emerald-700" aria-label="Complete" /> :
                  index === activeStep ? <Loader2 className="size-4 animate-spin text-indigo-600" aria-hidden="true" /> :
                    <Skeleton className="size-4 rounded-full bg-slate-200" />}
                {step.label}
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="space-y-2 text-center text-xs text-slate-500">
          <div className="flex items-center justify-center gap-1.5"><ShieldCheck className="size-3.5 shrink-0 text-emerald-600" aria-hidden="true" /><span>{FREE_DAILY_LIMIT} free credits daily · No credit card needed</span></div>
          <p>Generated notes can be viewed by anyone with the link.</p>
        </div>
      )}
    </form>
    <Dialog open={loginOpen} onOpenChange={setLoginOpen}>
      <DialogContent>
        <span className="mb-5 flex size-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Sparkles className="size-6" /></span>
        <DialogHeader><DialogTitle>Your study journey starts here</DialogTitle><DialogDescription>Sign in with Google to generate notes and keep your study kits together. Your video link and choices will be waiting for you.</DialogDescription></DialogHeader>
        {configured ? <LoginButton callbackUrl="/#generate" /> : <div className="flex gap-3 rounded-lg border border-indigo-100 bg-indigo-50 p-4 text-sm leading-relaxed text-indigo-900"><Info className="mt-0.5 size-5 shrink-0" /><p>Google sign-in is being set up. You can explore the sample study kit in the meantime.</p></div>}
        <Button asChild variant="ghost" className="mt-3 w-full"><Link href="/study/demo">Explore a sample study kit</Link></Button>
        <p className="mt-4 text-center text-xs text-slate-500">Free plan · {FREE_DAILY_LIMIT} credits a day · Saved notes stay yours</p>
      </DialogContent>
    </Dialog>
    <Dialog open={limitResetAt !== null} onOpenChange={(open) => { if (!open) setLimitResetAt(null); }}>
      <DialogContent>
        <span className="mb-5 flex size-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <CalendarClock className="size-6" aria-hidden="true" />
        </span>
        <DialogHeader>
          <DialogTitle>Daily Limit Reached</DialogTitle>
          <DialogDescription>No generation credits are available right now. You can still open saved or cached notes.</DialogDescription>
        </DialogHeader>
        {limitResetAt && (
          <p className="mb-5 rounded-lg border border-indigo-100 bg-indigo-50 p-3 text-sm leading-relaxed text-indigo-950">
            Your free credits reset at <time dateTime={limitResetAt} className="font-semibold">midnight IST on {resetDate.format(new Date(limitResetAt))}</time>.
          </p>
        )}
        <p className="mb-5 text-sm text-slate-700">
          ExamSarthi Plus is {offer.priceLabel} for {offer.validityDays} days and includes {offer.credits} additional credits. It is a one-time purchase.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Button asChild><Link href="/pricing" onClick={() => setLimitResetAt(null)}>Upgrade to ExamSarthi Plus</Link></Button>
          <Button asChild variant="outline"><Link href="/saved" onClick={() => setLimitResetAt(null)}>Open saved notes</Link></Button>
          <Button variant="outline" onClick={() => setLimitResetAt(null)}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
