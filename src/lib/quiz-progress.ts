import type { AdvancedMcq } from "@/lib/study-schema";

export type QuizAnswers = Record<number, number>;

export function getQuizScore(questions: AdvancedMcq[], ids: number[], answers: QuizAnswers) {
  let correct = 0;
  let incorrect = 0;
  for (const id of ids) {
    if (answers[id] === undefined) continue;
    if (answers[id] === questions[id].correctAnswer) correct++;
    else incorrect++;
  }
  const answered = correct + incorrect;
  return {
    correct, incorrect, answered, unanswered: ids.length - answered,
    accuracy: answered ? Math.round(correct / answered * 100) : 0,
  };
}

export function readQuizAnswers(raw: string | null, count: number): QuizAnswers {
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([key, answer]) =>
      /^(0|[1-9]\d*)$/.test(key) && Number(key) < count && Number.isInteger(answer) && answer >= 0 && answer < 4,
    ));
  } catch {
    return {};
  }
}
