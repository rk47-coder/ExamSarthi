import Link from "next/link";
import {
  BookOpen,
  Check,
  CircleCheck,
  FileText,
  GraduationCap,
  Landmark,
  Layers3,
  Link2,
  ListChecks,
  NotebookPen,
  Sparkles,
  Target,
  TrainFront,
  Youtube,
  Zap,
} from "lucide-react";

import { FREE_DAILY_LIMIT } from "@/lib/usage";
import { getPlusOffer } from "@/lib/plus-pricing";
import { GenerateForm } from "@/components/generate-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const exams = [
  { name: "SSC", detail: "CGL · CHSL · MTS", icon: Landmark },
  { name: "Railway", detail: "NTPC · Group D", icon: TrainFront },
  { name: "Banking", detail: "IBPS · SBI · RBI", icon: Landmark },
  { name: "Bihar Teacher", detail: "BPSC TRE", icon: GraduationCap },
  { name: "All Govt Exams", detail: "One focused study space", icon: Target },
];

const studyTools = [
  {
    title: "Short notes. Clear concepts.",
    description:
      "Keep the key ideas together in concise, structured notes made for revision.",
    icon: FileText,
    color: "bg-indigo-50 text-indigo-600",
  },
  {
    title: "Go beyond memorising.",
    description:
      "Revisit detailed explanations to understand the why behind every important topic.",
    icon: Layers3,
    color: "bg-sky-50 text-sky-700",
  },
  {
    title: "Make every spare minute count.",
    description:
      "Use quick one-liners to refresh facts between classes, on your commute, or before a test.",
    icon: Zap,
    color: "bg-amber-50 text-amber-700",
  },
  {
    title: "Revise it. Then test it.",
    description:
      "Put your understanding to work with practice MCQs and explanations for each answer.",
    icon: ListChecks,
    color: "bg-emerald-50 text-emerald-700",
  },
];

export function Landing() {
  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-slate-200/80 bg-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-36 -top-48 -z-10 h-[700px] w-[700px] rounded-full bg-indigo-50/70 blur-[100px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 opacity-[0.28] [background-image:radial-gradient(#cbd5e1_0.65px,transparent_0.65px)] [background-size:22px_22px] [mask-image:linear-gradient(to_right,transparent_25%,black)]"
        />

        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:px-10 lg:py-20">
          <div className="max-w-xl">
            <div className="mb-7 inline-flex items-center gap-2.5 rounded-full border border-indigo-100 bg-indigo-50/80 px-3.5 py-2 text-xs font-semibold tracking-[0.11em] text-indigo-700">
              <Sparkles className="size-3.5" aria-hidden="true" />
              YOUR NEXT RANK STARTS HERE
            </div>

            <h1 className="font-display text-[2.75rem] font-extrabold leading-[1.12] tracking-[-0.055em] text-slate-950 sm:text-6xl lg:text-[4.3rem]">
              Less watching.
              <br />
              <span className="text-indigo-600">More learning.</span>
            </h1>
            <p className="mt-6 max-w-[29rem] text-base leading-[1.85] text-slate-600 sm:text-lg">
              Turn YouTube lectures into exam-ready notes, quick revision, and
              practice questions. Your preparation, with a little more direction.
            </p>
            <p
              lang="hi"
              className="mt-4 text-base leading-[1.8] text-slate-500"
            >
              मेहनत आपकी। तैयारी में साथ हमारा।
            </p>

            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-3 text-sm font-medium text-slate-600">
              <span className="inline-flex items-center gap-2">
                <CircleCheck
                  className="size-4 text-emerald-600"
                  aria-hidden="true"
                />
                {FREE_DAILY_LIMIT} free credits daily
              </span>
              <span className="inline-flex items-center gap-2">
                <CircleCheck
                  className="size-4 text-emerald-600"
                  aria-hidden="true"
                />
                Hindi, English & Hinglish
              </span>
            </div>

            <div className="mt-9 flex items-center gap-3 border-t border-slate-200/80 pt-6 text-sm text-slate-500 lg:max-w-[25rem]">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500">
                <BookOpen className="size-5" aria-hidden="true" />
              </span>
              <p className="leading-relaxed">
                One lecture. Four ways to learn.
                <br />
                <Link
                  href="/study/demo"
                  className="font-semibold text-indigo-600 underline-offset-4 hover:underline focus-visible:rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
                >
                  Explore a sample study kit
                </Link>
              </p>
            </div>
          </div>

          <div className="relative w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_18px_70px_-25px_rgba(49,46,129,0.20)] sm:p-8">
            <div className="mb-6 flex items-start gap-3.5">
              <span className="mt-0.5 flex size-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-500">
                <Youtube className="size-6" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-xl font-bold leading-snug tracking-tight text-slate-900">
                  Your next revision starts here
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                  Bring a lecture. Leave with a study plan.
                </p>
              </div>
            </div>
            <GenerateForm offer={getPlusOffer()} />
          </div>
        </div>
      </section>

      <section
        aria-labelledby="exam-targets-title"
        className="border-b border-slate-200 bg-slate-50/60"
      >
        <div className="mx-auto max-w-7xl px-5 py-7 sm:px-8 lg:px-10">
          <h2
            id="exam-targets-title"
            className="mb-5 text-center text-xs font-semibold uppercase tracking-[0.15em] text-slate-500"
          >
            Different exams. One study companion.
          </h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-0">
            {exams.map(({ name, detail, icon: Icon }, index) => (
              <div
                key={name}
                className={`flex items-center gap-3 lg:justify-center ${index > 0 ? "lg:border-l lg:border-slate-200" : ""} ${index === exams.length - 1 ? "col-span-2 justify-center sm:col-span-1 sm:justify-start lg:justify-center" : ""}`}
              >
                <Icon
                  className="size-5 shrink-0 text-slate-400"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-slate-700">{name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="study-kit-title"
        className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20 lg:px-10"
      >
        <div className="mb-10 flex flex-col gap-4 sm:mb-12 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.15em] text-indigo-600">
              BUILT FOR YOUR REVISION ROUTINE
            </p>
            <h2
              id="study-kit-title"
              className="font-display text-3xl font-bold leading-tight tracking-[-0.035em] text-slate-900 sm:text-4xl"
            >
              One lecture.
              <br className="sm:hidden" /> Your complete study kit.
            </h2>
          </div>
          <p className="max-w-xs text-sm leading-relaxed text-slate-500">
            Less time organising your preparation.
            <br className="hidden sm:block" /> More time making it count.
          </p>
        </div>

        <div className="grid items-center gap-10 lg:grid-cols-[1.08fr_1fr] lg:gap-16">
          <div className="relative rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold uppercase tracking-[0.11em] text-slate-500">
                A LOOK INSIDE
              </span>
              <Badge
                variant="outline"
                className="border-slate-200 bg-white text-xs font-medium text-slate-500"
              >
                Sample preview
              </Badge>
            </div>

            <article className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-indigo-600">
                  <FileText className="size-4" aria-hidden="true" />
                  Short notes
                </span>
                <span className="text-xs font-medium text-slate-500">
                  Hindi · Polity
                </span>
              </div>

              <div className="px-5 py-6 sm:px-6">
                <div className="mb-3 flex flex-wrap gap-2">
                  <span className="rounded-md bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-600">
                    Indian Constitution
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-500">
                    SSC
                  </span>
                </div>
                <div lang="hi" className="leading-[1.8]">
                  <h3 className="text-xl font-semibold leading-[1.8] text-slate-800">
                    भारतीय संविधान की प्रस्तावना
                  </h3>
                  <p className="mt-3 text-base leading-[1.8] text-slate-600">
                    प्रस्तावना संविधान के मूल उद्देश्यों और आदर्शों का परिचय देती
                    है।
                  </p>
                  <ul className="mt-4 space-y-3 text-base leading-[1.8] text-slate-600">
                    <li className="flex items-start gap-2.5">
                      <Check
                        className="mt-1.5 size-4 shrink-0 text-indigo-500"
                        aria-hidden="true"
                      />
                      <span>
                        न्याय, स्वतंत्रता, समानता और बंधुता इसके प्रमुख आदर्श हैं।
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check
                        className="mt-1.5 size-4 shrink-0 text-indigo-500"
                        aria-hidden="true"
                      />
                      <span>
                        <span className="rounded bg-indigo-50 px-1 text-indigo-700">
                          “हम भारत के लोग”
                        </span>{" "}
                        जनता की सर्वोच्चता को व्यक्त करता है।
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="mt-6 rounded-lg border border-emerald-100 bg-emerald-50/60 p-3.5">
                  <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                    <Target className="size-4" aria-hidden="true" />
                    Revision focus
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-emerald-800/85">
                    Connect each constitutional ideal with its meaning and
                    purpose.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-3 sm:px-6">
                <span className="text-xs text-slate-500">Illustrative study content</span>
                <Link
                  href="/study/demo"
                  className="rounded text-sm font-semibold text-indigo-600 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-600"
                >
                  Open sample
                </Link>
              </div>
            </article>
          </div>

          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-1 lg:gap-7">
            {studyTools.map(({ title, description, icon: Icon, color }) => (
              <div key={title} className="flex items-start gap-4">
                <span
                  className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${color}`}
                >
                  <Icon className="size-5" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold tracking-tight text-slate-800">
                    {title}
                  </h3>
                  <p className="mt-1.5 max-w-sm text-sm leading-[1.8] text-slate-500">
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="how-it-works-title"
        className="border-t border-slate-200 bg-slate-50/60"
      >
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:px-10">
          <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <h2
              id="how-it-works-title"
              className="font-display text-2xl font-bold tracking-tight text-slate-900"
            >
              A simpler way to prepare.
            </h2>
            <Button
              asChild
              variant="outline"
              className="w-fit border-slate-200 bg-white text-slate-700"
            >
              <Link href="/study/demo">
                <BookOpen className="size-4" aria-hidden="true" />
                Try the sample study kit
              </Link>
            </Button>
          </div>
          <div className="grid gap-7 md:grid-cols-3 md:gap-10">
            {[
              {
                icon: Link2,
                title: "Paste your lecture link",
                description: "Start with the YouTube lesson you want to revise.",
              },
              {
                icon: Target,
                title: "Make it your own",
                description: "Choose your target exam and preferred language.",
              },
              {
                icon: NotebookPen,
                title: "Build your revision library",
                description: "Keep your notes together and return when you need them.",
              },
            ].map(({ icon: Icon, title, description }) => (
              <div key={title} className="flex gap-3.5">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-indigo-600">
                  <Icon className="size-4.5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
                    {description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
