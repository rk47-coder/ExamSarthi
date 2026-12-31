"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from "lucide-react";
import { CopyStudy } from "@/components/copy-study";
import { StudyTimestamp } from "@/components/study-timestamp";
import { Button } from "@/components/ui/button";
import { getQuizScore, readQuizAnswers, type QuizAnswers } from "@/lib/quiz-progress";
import type { AdvancedMcq } from "@/lib/study-schema";
import { cn } from "@/lib/utils";

export function McqQuiz({ questions, studyId, language, videoUrl, jump }: {
  questions: AdvancedMcq[];
  studyId: string;
  language: string;
  videoUrl?: string;
  jump: { index: number } | null;
}) {
  const storageKey = `examsarthi:quiz:v1:${studyId}`;
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [ready, setReady] = useState(false);
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [retryIds, setRetryIds] = useState<number[] | null>(null);
  const [position, setPosition] = useState(0);
  const [summary, setSummary] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const topics = useMemo(() => [...new Set(questions.flatMap((question) => question.topic ? [question.topic] : []))], [questions]);
  const hasDifficulty = questions.some((question) => question.difficulty);
  const ids = retryIds ?? questions.flatMap((question, index) =>
    (!topic || question.topic === topic) && (!difficulty || question.difficulty === difficulty) ? [index] : [],
  );
  const score = getQuizScore(questions, ids, answers);
  const currentId = ids[position];
  const question = questions[currentId];
  const selected = answers[currentId];

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      try {
        setAnswers(readQuizAnswers(localStorage.getItem(storageKey), questions.length));
      } catch { /* Practice still works in memory. */ }
      setReady(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [storageKey, questions.length]);

  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(storageKey, JSON.stringify(answers)); } catch { /* Storage is optional. */ }
  }, [answers, ready, storageKey]);

  useEffect(() => {
    if (!jump) return;
    const frame = requestAnimationFrame(() => {
      setTopic("");
      setDifficulty("");
      setRetryIds(null);
      setPosition(jump.index);
      setSummary(false);
      document.getElementById("mcq-practice")?.scrollIntoView({ block: "start" });
      requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    });
    return () => cancelAnimationFrame(frame);
  }, [jump]);

  function go(index: number) {
    setSummary(false);
    setPosition(index);
    requestAnimationFrame(() => heading.current?.focus());
  }

  function restart() {
    setAnswers({});
    setTopic("");
    setDifficulty("");
    setRetryIds(null);
    go(0);
  }

  function retryIncorrect() {
    const incorrect = ids.filter((id) => answers[id] !== undefined && answers[id] !== questions[id].correctAnswer);
    setRetryIds(incorrect);
    setAnswers((previous) => Object.fromEntries(Object.entries(previous).filter(([id]) => !incorrect.includes(Number(id)))));
    go(0);
  }

  const selectClass = "h-11 min-w-0 rounded-lg border bg-white px-3 text-sm text-slate-700 focus-visible:outline-2 focus-visible:outline-indigo-600";

  return (
    <div id="mcq-practice" className="space-y-4 scroll-mt-24">
      <section className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-4 sm:p-6" aria-label="Quiz progress">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold">MCQ practice</h2>
            <p className="text-sm text-slate-600">{retryIds ? "Retrying missed questions" : "Work through the questions at your own pace."}</p>
          </div>
          <Button type="button" variant="outline" onClick={restart} disabled={!ready}>
            <RotateCcw aria-hidden="true" /> Restart quiz
          </Button>
        </div>
        <div className="my-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4" aria-live="polite">
          <span><strong>{score.correct}</strong> correct</span>
          <span><strong>{score.incorrect}</strong> incorrect</span>
          <span><strong>{score.unanswered}</strong> unanswered</span>
          <span><strong>{score.accuracy}%</strong> accuracy</span>
        </div>
        <progress max={ids.length || 1} value={score.answered} className="block h-2 w-full accent-indigo-600" aria-label={`${score.answered} of ${ids.length} questions answered`} />
      </section>

      {(topics.length > 0 || hasDifficulty) && !retryIds && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {topics.length > 0 && <select aria-label="Filter practice by topic" className={selectClass} value={topic} onChange={(event) => { setTopic(event.target.value); setPosition(0); setSummary(false); }}>
            <option value="">All topics</option>
            {topics.map((value) => <option key={value}>{value}</option>)}
          </select>}
          {hasDifficulty && <select aria-label="Filter practice by difficulty" className={selectClass} value={difficulty} onChange={(event) => { setDifficulty(event.target.value); setPosition(0); setSummary(false); }}>
            <option value="">All difficulties</option>
            {["Easy", "Medium", "Hard"].map((value) => <option key={value}>{value}</option>)}
          </select>}
        </div>
      )}
      {retryIds && <Button variant="ghost" onClick={() => { setRetryIds(null); go(0); }}>Back to all questions</Button>}

      {!question ? (
        <p className="rounded-xl border p-6 text-slate-600">No questions match these filters. Choose a different topic or difficulty.</p>
      ) : summary ? (
        <section className="rounded-2xl border bg-white p-5 sm:p-7">
          <h3 tabIndex={-1} ref={heading} className="font-display text-2xl font-bold">Practice summary</h3>
          <p className="mt-2 text-lg font-semibold text-indigo-900">Score {score.correct} / {ids.length} · {score.accuracy}% accuracy</p>
          <p className="mt-1 text-sm text-slate-600">{score.incorrect} incorrect · {score.unanswered} unanswered. Accuracy is based on answered questions.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button onClick={retryIncorrect} disabled={score.incorrect === 0}>Retry incorrect questions</Button>
            <Button variant="outline" onClick={() => go(position)}>Review answers</Button>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl border bg-white p-4 sm:p-6">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span className="font-semibold">Question {position + 1} of {ids.length}</span>
            {question.difficulty && <span className="rounded bg-slate-100 px-2">{question.difficulty}</span>}
            {question.topic && <span lang={language}>{question.topic}</span>}
            <StudyTimestamp seconds={question.timestampSeconds} videoUrl={videoUrl} />
            <CopyStudy label="Copy question" text={[
              question.question,
              ...question.options.map((option, index) => `${String.fromCharCode(65 + index)}. ${option}`),
              ...(selected === undefined ? [] : [question.options[question.correctAnswer], question.explanation]),
            ].join("\n")} />
          </div>
          <h3 id="quiz-question" tabIndex={-1} ref={heading} lang={language} className="mb-4 text-lg font-semibold leading-[1.8]">{question.question}</h3>
          <div className="space-y-2" role="group" aria-labelledby="quiz-question">
            {question.options.map((option, index) => {
              const correct = selected !== undefined && index === question.correctAnswer;
              const wrong = selected === index && !correct;
              return (
                <button key={index} type="button" aria-pressed={selected === index}
                  aria-disabled={!ready || selected !== undefined}
                  onClick={() => {
                    if (!ready || selected !== undefined) return;
                    setAnswers((previous) => previous[currentId] === undefined ? { ...previous, [currentId]: index } : previous);
                  }}
                  className={cn("flex min-h-12 w-full items-start gap-3 rounded-xl border p-3 text-left focus-visible:outline-2 focus-visible:outline-indigo-600",
                    correct && "border-[#10B981] bg-emerald-50 text-emerald-950",
                    wrong && "border-[#F43F5E] bg-rose-50 text-rose-950",
                    selected === undefined && "hover:border-indigo-300 hover:bg-indigo-50/40")}
                >
                  <span className="shrink-0 rounded-md border bg-white px-2 text-sm font-semibold">{String.fromCharCode(65 + index)}</span>
                  <span lang={language} className="min-w-0 flex-1 leading-[1.8]">{option}</span>
                  {correct && <Check className="size-5 shrink-0" aria-label="Correct option" />}
                  {wrong && <X className="size-5 shrink-0" aria-label="Incorrect option" />}
                </button>
              );
            })}
          </div>
          {selected !== undefined && (
            <div role="status" className={cn("mt-4 rounded-lg p-4", selected === question.correctAnswer ? "bg-emerald-50 text-emerald-950" : "bg-rose-50 text-rose-950")}>
              <strong>{selected === question.correctAnswer ? "Correct" : `Incorrect. Correct answer: ${String.fromCharCode(65 + question.correctAnswer)}`}</strong>
              <p lang={language} className="mt-1 whitespace-pre-line leading-[1.8]">{question.explanation}</p>
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" disabled={position === 0} onClick={() => go(position - 1)}><ArrowLeft aria-hidden="true" /> Previous</Button>
            {position + 1 < ids.length
              ? <Button onClick={() => go(position + 1)}>Next <ArrowRight aria-hidden="true" /></Button>
              : <Button onClick={() => { setSummary(true); requestAnimationFrame(() => heading.current?.focus()); }}>View score</Button>}
          </div>
        </section>
      )}
      {!summary && question && position + 1 < ids.length && (
        <Button variant="ghost" onClick={() => { setSummary(true); requestAnimationFrame(() => heading.current?.focus()); }}>Finish and view score</Button>
      )}
    </div>
  );
}
