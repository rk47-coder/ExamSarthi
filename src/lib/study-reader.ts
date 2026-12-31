import type { GeneratedStudy } from "@/lib/study-schema";

export type StudyTab = "notes" | "facts" | "questions" | "quiz" | "revision";

export function revisionContent(content: GeneratedStudy) {
  const summaries = content.chapters?.map(({ heading, recap }) => ({ heading, recap })) ?? [];
  const recall = [...new Set(content.oneLiners)].slice(0, 12);
  const datesAndFormulas = [...new Set([
    ...content.oneLiners, ...content.shortNotes.flatMap(({ points }) => points),
  ])].filter((point) =>
    /\b[12]\d{3}\b|[१२][०-९]{3}|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|[=₹%×÷]|\b(?:formula|equation)\b|सूत्र|समीकरण/iu.test(point),
  ).slice(0, 10);
  return { summaries, concepts: content.shortNotes, recall, datesAndFormulas };
}

export function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remaining = seconds % 60;
  return [hours && `${hours}h`, minutes && `${minutes}m`, remaining && `${remaining}s`].filter(Boolean).join(" ") || "0s";
}

export function readerSearchIndex(content: GeneratedStudy) {
  return [
    ...(content.chapters?.length ? content.chapters.map((chapter, index) => ({
      tab: "notes" as const, id: `chapter-${index}`, title: chapter.heading,
      text: [...chapter.sections.flatMap(({ heading, text }) => [heading, text]), chapter.recap,
        ...chapter.tables.flatMap(({ heading, columns, rows }) => [heading, ...columns, ...rows.flat()])].join(" "),
    })) : [{ tab: "notes" as const, id: "legacy-notes", title: "Detailed notes", text: content.detailedAnalysis }]),
    ...content.oneLiners.map((text, index) => ({ tab: "facts" as const, id: `fact-${index}`, title: `One-liner ${index + 1}`, text })),
    ...(content.importantQuestions ?? []).map(({ question, answer, topic }, index) => ({
      tab: "questions" as const, id: `qa-${index}`, title: question, text: `${topic} ${answer}`,
    })),
    ...content.advancedMcqs.map(({ question, explanation, options, topic }, index) => ({
      tab: "quiz" as const, id: `mcq-${index}`, title: question, text: [topic, ...options, explanation].join(" "),
    })),
  ];
}

export function normalizeSearch(text: string) {
  return text.normalize("NFKC").toLocaleLowerCase("en-IN").replace(/\s+/gu, " ").trim();
}

export function searchStudy(index: ReturnType<typeof readerSearchIndex>, query: string) {
  const terms = normalizeSearch(query).split(" ").filter(Boolean);
  return terms.length ? index.filter(({ title, text }) => {
    const searchable = normalizeSearch(title + " " + text);
    return terms.every((word) => searchable.includes(word));
  }) : [];
}
