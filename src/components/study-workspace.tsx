"use client";

import { useMemo, useState } from "react";
import { BookOpen, CircleHelp, FileText, Lightbulb, ListChecks, Search } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { CopyStudy } from "@/components/copy-study";
import { McqQuiz } from "@/components/mcq-quiz";
import { OneLinerReview } from "@/components/one-liner-review";
import { StudyChapters } from "@/components/study-chapters";
import { StudyTimestamp } from "@/components/study-timestamp";
import { StudyText } from "@/components/study-text";
import { readerSearchIndex, revisionContent, searchStudy, type StudyTab } from "@/lib/study-reader";
import type { GeneratedStudy } from "@/lib/study-schema";

const tabs = [
  { id: "notes", label: "Detailed notes", icon: BookOpen },
  { id: "facts", label: "Important one-liners", icon: FileText },
  { id: "questions", label: "Questions & answers", icon: CircleHelp },
  { id: "quiz", label: "MCQ practice", icon: ListChecks },
  { id: "revision", label: "Quick revision", icon: Lightbulb },
] as const;

function revealTarget(id: string) {
  requestAnimationFrame(() => {
    const element = document.getElementById(id);
    if (!element) return;
    if (element instanceof HTMLDetailsElement) element.open = true;
    const summary = element.querySelector("summary");
    (summary ?? element).focus({ preventScroll: true });
    element.scrollIntoView({ block: "start" });
  });
}

export function StudyWorkspace({ content, studyId, language, videoUrl }: {
  content: GeneratedStudy;
  studyId: string;
  language: string;
  videoUrl?: string;
}) {
  const [tab, setTab] = useState<StudyTab>("notes");
  const [query, setQuery] = useState("");
  const [jump, setJump] = useState<{ index: number } | null>(null);
  const index = useMemo(() => readerSearchIndex(content), [content]);
  const matches = useMemo(() => searchStudy(index, query), [index, query]);
  const revision = useMemo(() => revisionContent(content), [content]);
  const questions = content.importantQuestions ?? [];

  function openResult(target: StudyTab, id: string) {
    setTab(target);
    setQuery("");
    if (target === "quiz") setJump({ index: Number(id.slice(4)) });
    else revealTarget(id);
  }

  return (
    <div className="mt-6 min-w-0">
      <div className="relative mb-5">
        <Search className="pointer-events-none absolute top-3 left-3 size-4 text-slate-500" aria-hidden="true" />
        <Input type="search" aria-label="Search this study kit" className="bg-white pl-9" placeholder="Search this study kit…" value={query} onChange={(event) => setQuery(event.target.value)} />
      </div>
      {query.trim() && (
        <section className="mb-5 rounded-xl border bg-white p-4" aria-label="Study search results">
          <p role="status" className="text-sm font-medium">{matches.length} {matches.length === 1 ? "match" : "matches"}{matches.length > 12 && " · showing the first 12"}</p>
          {!matches.length && <p className="text-sm text-slate-600">Try another word, date, or formula.</p>}
          <ul className="mt-2 divide-y">
            {matches.slice(0, 12).map((match) => (
              <li key={match.id}>
                <button type="button" className="block w-full rounded px-2 py-2 text-left hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-600" onClick={() => openResult(match.tab, match.id)}>
                  <span className="block text-xs font-semibold text-indigo-700">{tabs.find(({ id }) => id === match.tab)?.label}</span>
                  <span lang={language} className="block line-clamp-1 text-sm font-medium text-slate-950">{match.title}</span>
                  <span lang={language} className="block line-clamp-1 text-sm text-slate-600">{match.text}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Tabs value={tab} onValueChange={(next) => setTab(next as StudyTab)} className="min-w-0">
        <TabsList aria-label="Study sections" className="grid w-full grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:grid-cols-3 xl:grid-cols-5">
          {tabs.map(({ id, label, icon: Icon }) => (
            <TabsTrigger key={id} value={id} className="min-h-11 justify-start gap-1.5 whitespace-normal text-left text-xs sm:text-sm">
              <Icon className="size-4 shrink-0" aria-hidden="true" />{label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="notes">
          {content.chapters?.length ? (
            <StudyChapters chapters={content.chapters} language={language} videoUrl={videoUrl} onJump={revealTarget} />
          ) : (
            <section id="legacy-notes" tabIndex={-1} className="scroll-mt-24 rounded-xl border p-4 sm:p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold">Detailed notes</h2>
                <CopyStudy text={content.detailedAnalysis} />
              </div>
              <div lang={language} className="space-y-4 whitespace-pre-line leading-[1.8]">
                {content.detailedAnalysis.split(/\n\s*\n/).map((paragraph, i) => <p key={i}><StudyText text={paragraph} /></p>)}
              </div>
            </section>
          )}
        </TabsContent>

        <TabsContent value="facts" forceMount className="data-[state=inactive]:hidden">
          <OneLinerReview points={content.oneLiners} language={language} />
        </TabsContent>

        <TabsContent value="questions">
          <section className="space-y-4 rounded-xl border p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold">Important questions &amp; answers</h2>
              {!!questions.length && <CopyStudy text={questions.map(({ question, answer }) => `${question}\n${answer}`).join("\n\n")} />}
            </div>
            {!questions.length ? (
              <p className="text-slate-600">This study kit has no separate Q&amp;A set. Use the detailed notes and MCQ practice to review.</p>
            ) : <ol className="space-y-3">
              {questions.map(({ question, answer, topic, timestampSeconds }, i) => (
                <li key={i} id={`qa-${i}`} tabIndex={-1} className="scroll-mt-24 rounded-xl border p-4">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-indigo-700">
                    <span lang={language}>{topic}</span><StudyTimestamp seconds={timestampSeconds} videoUrl={videoUrl} />
                  </div>
                  <p lang={language} className="mt-2 font-semibold">{i + 1}. {question}</p>
                  <p lang={language} className="mt-1 whitespace-pre-line text-slate-700"><StudyText text={answer} /></p>
                </li>
              ))}
            </ol>}
          </section>
        </TabsContent>

        <TabsContent value="quiz" forceMount className="data-[state=inactive]:hidden">
          <McqQuiz studyId={studyId} questions={content.advancedMcqs} language={language} videoUrl={videoUrl} jump={jump} />
        </TabsContent>

        <TabsContent value="revision">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold">Quick revision</h2>
              <CopyStudy text={[
                ...revision.concepts.map(({ heading, points }) => [heading, ...points].join("\n")),
                ...revision.summaries.map(({ heading, recap }) => `${heading}\n${recap}`),
                ...revision.datesAndFormulas, ...revision.recall,
              ].join("\n\n")} />
            </div>
            {!!revision.datesAndFormulas.length && <section className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4 sm:p-5">
              <h3 className="mb-2 font-semibold">Dates, formulas &amp; facts</h3>
              <ul lang={language} className="list-disc space-y-1 pl-5">{revision.datesAndFormulas.map((point) => <li key={point}><StudyText text={point} /></li>)}</ul>
            </section>}
            <div className="grid gap-4 lg:grid-cols-2">
              {revision.concepts.map(({ heading, points }, i) => (
                <section key={i} lang={language} className="rounded-xl border p-4 sm:p-5">
                  <h3 className="mb-2 font-semibold text-indigo-950">{heading}</h3>
                  <ul className="list-disc space-y-1 pl-5">{points.map((point, j) => <li key={j}><StudyText text={point} /></li>)}</ul>
                </section>
              ))}
            </div>
            <section className="rounded-xl border p-4 sm:p-5">
              <h3 className="mb-2 font-semibold">Exam recall</h3>
              <ul lang={language} className="list-disc space-y-1 pl-5">{revision.recall.map((point) => <li key={point}><StudyText text={point} /></li>)}</ul>
            </section>
            {!!revision.summaries.length && <section className="rounded-xl border p-4 sm:p-5">
              <h3 className="mb-2 font-semibold">Chapter recaps</h3>
              {revision.summaries.map(({ heading, recap }, i) => <div key={i} lang={language} className="border-t py-3"><h4 className="font-semibold">{heading}</h4><p className="whitespace-pre-line"><StudyText text={recap} /></p></div>)}
            </section>}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
