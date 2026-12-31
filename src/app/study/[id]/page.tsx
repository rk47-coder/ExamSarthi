import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BookOpen, Bookmark, Clock, Download, Globe2, GraduationCap, MessageCircle, Play, Send, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StudyWorkspace } from "@/components/study-workspace";
import { formatDuration } from "@/lib/study-reader";
import { examLabel, languageLabel } from "@/lib/constants";
import { demoStudy } from "@/lib/demo-study";
import { generatedStudySchema } from "@/lib/study-schema";
import { getStudyMaterial } from "@/lib/study-service";
import { getSiteUrl } from "@/lib/site-url";
import { parseYouTubeUrl } from "@/lib/youtube";

export const runtime = "nodejs";

type StudyPageProps = { params: Promise<{ id: string }> };

const readStudy = cache(async (id: string) => {
  if (id === "demo") return demoStudy;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || !process.env.DATABASE_URL) return null;
  return getStudyMaterial(id);
});

function studyUrl(id: string) {
  return new URL(`/study/${encodeURIComponent(id)}`, getSiteUrl()).href;
}

export async function generateMetadata({ params }: StudyPageProps): Promise<Metadata> {
  const { id } = await params;
  const material = await readStudy(id);
  if (!material) return { title: "Study notes unavailable", robots: { index: false } };

  const exam = examLabel(material.examCategory);
  const language = languageLabel(material.language);
  const title = `${material.videoTitle} · ${exam} · ${language}`;
  const description = `Revise ${material.videoTitle.slice(0, 110)} with ${language} short notes, one-liners and practice MCQs for ${exam}.`;
  const url = studyUrl(id);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "ExamSarthi", type: "article" },
    twitter: { card: "summary", title, description },
  };
}

export default async function StudyPage({ params }: StudyPageProps) {
  const { id } = await params;
  const isDemo = id === "demo";
  const material = await readStudy(id);
  if (!material) notFound();

  const content = generatedStudySchema.parse(material);
  const contentLanguage = material.language === "ENGLISH" ? "en" : material.language === "HINDI" ? "hi" : "hi-Latn";
  const source = material.videoUrl ? parseYouTubeUrl(material.videoUrl) : null;
  const exam = examLabel(material.examCategory);
  const language = languageLabel(material.language);
  const shareUrl = studyUrl(id);
  const shareTitle = `${content.videoTitle} · ${exam} · ${language} | ExamSarthi`;
  const whatsappUrl = `https://wa.me/?${new URLSearchParams({ text: `${shareTitle}\n${shareUrl}` })}`;
  const telegramUrl = `https://t.me/share/url?${new URLSearchParams({ url: shareUrl, text: shareTitle })}`;
  const duration = "videoDurationSeconds" in material ? material.videoDurationSeconds : null;
  const readerContent = content.chapters?.length ? { ...content, detailedAnalysis: "" } : content;

  return (
    <section className="study-content mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/saved" className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition-colors hover:text-indigo-600">
          <Bookmark aria-hidden="true" className="size-4" /> My saved notes
        </Link>
        <Button asChild variant="outline" size="sm">
          <Link href="/#generate"><Sparkles aria-hidden="true" /> Create new notes</Link>
        </Button>
      </div>

      {isDemo && (
        <div className="mb-7 flex items-start gap-3 rounded-xl border border-indigo-100 bg-indigo-50/70 p-4 sm:p-5">
          <BookOpen aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-indigo-600" />
          <div>
            <p className="text-sm font-semibold text-indigo-900">A little preview of your study space</p>
            <p className="mt-1 text-sm leading-relaxed text-indigo-800">
              These are original, illustrative notes for exploring the app. They were not generated from a YouTube video and do not use your daily credits.
            </p>
          </div>
        </div>
      )}

      <header className="border-b border-slate-200 pb-8">
        <div className="mb-4 flex flex-wrap gap-2">
          <Badge variant="secondary"><GraduationCap aria-hidden="true" className="mr-1.5 size-3.5" />{examLabel(material.examCategory)}</Badge>
          <Badge variant="outline"><Globe2 aria-hidden="true" className="mr-1.5 size-3.5" />{languageLabel(material.language)}</Badge>
          <Badge variant="outline" className="border-indigo-200 text-indigo-700">
            {isDemo ? "Sample notes" : "Public study notes"}
          </Badge>
        </div>
        <h1 lang={contentLanguage} className="max-w-4xl break-words text-2xl font-bold leading-[1.8] tracking-tight text-slate-950 sm:text-3xl">
          {content.videoTitle}
        </h1>
        <ul aria-label="Study kit contents" className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
          {source && <li className="flex items-center gap-1.5"><Clock className="size-4" aria-hidden="true" />{duration ? formatDuration(duration) : "Duration unavailable"}</li>}
          <li>{content.oneLiners.length} one-liners</li>
          <li>{content.importantQuestions?.length ?? 0} Q&amp;A</li>
          <li>{content.advancedMcqs.length} MCQs</li>
        </ul>
        <div className="mt-5 flex flex-wrap gap-2.5">
          {source && (
            <Button asChild variant="outline">
              <a href={source.videoUrl} target="_blank" rel="noopener noreferrer">
                <Play aria-hidden="true" /> Original video
              </a>
            </Button>
          )}
          <Button asChild variant="outline">
            <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden="true" /> Share on WhatsApp
            </a>
          </Button>
          <Button asChild variant="outline">
            <a href={telegramUrl} target="_blank" rel="noopener noreferrer">
              <Send aria-hidden="true" /> Share on Telegram
            </a>
          </Button>
          <Button variant="outline" asChild><Link href={`/study/${encodeURIComponent(id)}/print`} prefetch={false}><Download aria-hidden="true" /> Plus PDF</Link></Button>
        </div>
      </header>

      <StudyWorkspace content={readerContent} studyId={id} language={contentLanguage} videoUrl={source?.videoUrl} />
    </section>
  );
}
