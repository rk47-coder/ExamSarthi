import { describe, expect, it } from "vitest";
import {
  advancedMcqsSchema,
  generatedStudySchema,
  generationRequestSchema,
} from "@/lib/study-schema";

const question = {
  question: "भारत का संविधान कब लागू हुआ?",
  options: ["26 जनवरी 1950", "15 अगस्त 1947", "26 नवंबर 1949", "2 अक्टूबर 1950"],
  correctAnswer: 0,
  explanation: "भारत का संविधान 26 जनवरी 1950 को लागू हुआ।",
};

describe("Study input validation", () => {
  const validInput = {
    videoUrl: "https://youtu.be/ABCDEFGHijk",
    examCategory: "BIHAR_TEACHER",
    language: "HINDI",
  };

  it("accepts supported exam and language values", () => {
    expect(generationRequestSchema.parse(validInput)).toEqual(validInput);
    for (const examCategory of ["UPSC", "BPSC"]) expect(generationRequestSchema.safeParse({ ...validInput, examCategory }).success).toBe(true);
  });

  it("rejects unsupported exams, languages and client-supplied fields", () => {
    expect(generationRequestSchema.safeParse({ ...validInput, examCategory: "UNKNOWN_EXAM" }).success).toBe(false);
    expect(generationRequestSchema.safeParse({ ...validInput, language: "FRENCH" }).success).toBe(false);
    expect(generationRequestSchema.safeParse({ ...validInput, userId: "someone-else" }).success).toBe(false);
  });

  it("requires exactly four MCQ options and an in-range integer answer", () => {
    expect(advancedMcqsSchema.safeParse([question]).success).toBe(true);
    expect(advancedMcqsSchema.safeParse([{ ...question, correctAnswer: 4 }]).success).toBe(false);
    expect(advancedMcqsSchema.safeParse([{ ...question, correctAnswer: 1.5 }]).success).toBe(false);
    expect(advancedMcqsSchema.safeParse([{ ...question, options: ["A", "B"] }]).success).toBe(false);
  });

  it("preserves Devanagari and rejects empty upstream results", () => {
    const material = {
      videoTitle: "भारतीय संविधान",
      shortNotes: [{ heading: "संविधान", points: ["भारत एक लोकतांत्रिक गणराज्य है।"] }],
      detailedAnalysis: "संविधान नागरिकों के अधिकारों की रक्षा करता है।",
      oneLiners: ["संविधान 26 जनवरी 1950 को लागू हुआ।"],
      advancedMcqs: [question],
    };
    expect(generatedStudySchema.parse(material).videoTitle).toBe("भारतीय संविधान");
    expect(generatedStudySchema.safeParse({ ...material, shortNotes: [] }).success).toBe(false);
    expect(generatedStudySchema.safeParse({ ...material, detailedAnalysis: " " }).success).toBe(false);
    expect(generatedStudySchema.safeParse({ ...material, advancedMcqs: [] }).success).toBe(false);
  });
});
