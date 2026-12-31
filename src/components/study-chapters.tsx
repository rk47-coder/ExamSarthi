import { ChevronDown } from "lucide-react";
import type { GeneratedStudy } from "@/lib/study-schema";
import { StudyTimestamp } from "@/components/study-timestamp";
import { CopyStudy } from "@/components/copy-study";
import { StudyText } from "@/components/study-text";

type Chapter = NonNullable<GeneratedStudy["chapters"]>[number];

export function ChapterTable({ table }: { table: Chapter["tables"][number] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-left text-sm sm:text-base">
        <caption className="bg-indigo-50 px-3 py-2 text-left font-semibold text-indigo-900">{table.heading}</caption>
        <thead><tr>{table.columns.map((column, index) => <th scope="col" key={index} className="border-b px-3 py-2">{column}</th>)}</tr></thead>
        <tbody>{table.rows.map((row, index) => <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex} className="border-b px-3 py-2 align-top">{cell}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function chapterText(chapter: Chapter) {
  return [
    chapter.heading,
    ...chapter.sections.map(({ heading, text }) => `${heading}\n${text}`),
    ...chapter.tables.map(({ heading, columns, rows }) => [heading, columns.join(" | "), ...rows.map((row) => row.join(" | "))].join("\n")),
    chapter.recap,
  ].join("\n\n");
}

export function StudyChapters({ chapters, language, videoUrl, onJump }: {
  chapters: Chapter[];
  language: string;
  videoUrl?: string;
  onJump: (id: string) => void;
}) {
  return (
    <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-24">
        <nav aria-label="Chapter table of contents" className="rounded-xl border bg-slate-50/70 p-4">
          <p className="mb-2 text-sm font-semibold text-slate-950">Chapters</p>
          <ol className="max-h-44 space-y-1 overflow-auto lg:max-h-[68vh]">
            {chapters.map(({ heading }, index) => (
              <li key={index}>
                <a href={`#chapter-${index}`} lang={language} className="block rounded px-2 py-1.5 text-sm text-indigo-800 hover:bg-indigo-50 focus-visible:outline-2"
                  onClick={(event) => { event.preventDefault(); onJump(`chapter-${index}`); }}>
                  {index + 1}. {heading}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      </aside>
      <div className="min-w-0 space-y-4 text-slate-700">
        {chapters.map((chapter, index) => (
          <details key={index} id={`chapter-${index}`} open={index === 0} className="group scroll-mt-24 rounded-xl border bg-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl p-4 focus-visible:outline-2 focus-visible:outline-indigo-600 sm:p-5 [&::-webkit-details-marker]:hidden">
              <h3 lang={language} className="font-display text-lg font-bold leading-[1.8] text-indigo-950">{chapter.heading}</h3>
              <ChevronDown className="size-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="space-y-4 border-t px-4 pb-5 pt-4 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StudyTimestamp seconds={chapter.timestampSeconds} videoUrl={videoUrl} />
                <CopyStudy text={chapterText(chapter)} label="Copy chapter" />
              </div>
              {chapter.sections.map((section, i) => (
                <details key={i} open className="rounded-lg border p-3" lang={language}>
                  <summary className="cursor-pointer font-semibold text-slate-950">{section.heading}</summary>
                  <p className="mt-2 whitespace-pre-line"><StudyText text={section.text} /></p>
                </details>
              ))}
              <div lang={language} className="space-y-4">
                {chapter.tables.map((table, i) => <ChapterTable key={i} table={table} />)}
                <p className="rounded-lg bg-indigo-50 p-3 whitespace-pre-line text-indigo-950"><StudyText text={chapter.recap} /></p>
              </div>
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
