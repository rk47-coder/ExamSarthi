import { expect, it } from "vitest";
import { demoStudy } from "@/lib/demo-study";
import { getQuizScore, readQuizAnswers } from "@/lib/quiz-progress";
import { formatDuration, readerSearchIndex, revisionContent, searchStudy } from "@/lib/study-reader";

it("finds Devanagari text inside chapters, tables and questions with stable reader targets", () => {
  const index = readerSearchIndex(demoStudy);
  expect(searchStudy(index, "अवसर समानता").map(({ id }) => id)).toEqual(expect.arrayContaining(["chapter-0", "fact-3", "mcq-2"]));
  expect(searchStudy(index, "अंगीकरण").some(({ tab }) => tab === "questions")).toBe(true);
  expect(searchStudy(index, "nonexistent token")).toEqual([]);
});

it("builds the revision view from the stored material and formats video length", () => {
  const revision = revisionContent(demoStudy);
  expect(revision.datesAndFormulas.some((fact) => fact.includes("1950"))).toBe(true);
  expect(revision.summaries).toHaveLength(2);
  expect(formatDuration(3910)).toBe("1h 5m 10s");
});

it("counts skipped questions separately from incorrect answers and scopes a retry score", () => {
  const answers = { 0: 0, 1: 0 };
  expect(getQuizScore(demoStudy.advancedMcqs, [0, 1, 2], answers)).toEqual({
    correct: 1, incorrect: 1, answered: 2, unanswered: 1, accuracy: 50,
  });
  expect(getQuizScore(demoStudy.advancedMcqs, [1], { ...answers, 1: 2 }).accuracy).toBe(100);
});

it("ignores malformed and out-of-range quiz progress from local storage", () => {
  expect(readQuizAnswers('{"0":2,"1":5,"2":"1","3":0,"-1":0,"01":0}', 3)).toEqual({ 0: 2 });
  expect(readQuizAnswers("corrupt", 3)).toEqual({});
});
