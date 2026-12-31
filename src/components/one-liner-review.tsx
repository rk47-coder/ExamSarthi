"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { CopyStudy } from "@/components/copy-study";
import { StudyText } from "@/components/study-text";
import { Button } from "@/components/ui/button";

export function OneLinerReview({ points, language }: { points: string[]; language: string }) {
  const [hidden, setHidden] = useState(false);
  const [revealed, setRevealed] = useState<number[]>([]);

  return (
    <section className="rounded-xl border bg-white">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b p-5 sm:p-6">
        <div>
          <h2 className="font-display text-lg font-bold">Quick revision</h2>
          <p className="mt-1 text-sm text-slate-600">Hide the answers, then reveal each fact as you recall it.</p>
        </div>
        <div className="flex flex-wrap gap-2">
        <CopyStudy text={points.map((point, index) => `${index + 1}. ${point}`).join("\n")} />
        <Button
          variant="outline"
          aria-controls="one-liner-list"
          onClick={() => { setHidden(!hidden); setRevealed([]); }}
        >
          {hidden ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
          {hidden ? "Show answers" : "Hide answers"}
        </Button>
        </div>
      </div>
      <ol id="one-liner-list" className="divide-y px-5 sm:px-6">
        {points.map((point, index) => {
          const visible = !hidden || revealed.includes(index);
          return (
            <li key={index} id={`fact-${index}`} tabIndex={-1} className="scroll-mt-24 flex min-h-16 items-start gap-3 py-4">
              <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-sm font-semibold text-indigo-700">{index + 1}</span>
              {visible ? (
                <span lang={language} className="min-w-0 pt-0.5 text-base leading-[1.8] text-slate-700"><StudyText text={point} /></span>
              ) : (
                <Button variant="ghost" size="sm" aria-label={`Reveal answer ${index + 1}`} onClick={() => setRevealed((current) => [...current, index])}>
                  <Eye aria-hidden="true" /> Reveal answer
                </Button>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
