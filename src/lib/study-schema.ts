import { z } from "zod";
import { EXAM_CATEGORIES } from "@/lib/constants";
import { parseYouTubeUrl } from "@/lib/youtube";

export const examCategorySchema = z.enum(EXAM_CATEGORIES.map(({ value }) => value));

export const languageSchema = z.enum(["HINDI", "ENGLISH", "HINGLISH"]);

export const generationRequestSchema = z
  .object({
    videoUrl: z
      .string()
      .trim()
      .min(1, "Paste a YouTube video link to get started.")
      .max(2048, "That video link is too long.")
      .refine((value) => parseYouTubeUrl(value) !== null, {
        message: "Use a valid HTTPS YouTube video link, such as youtube.com/watch?v=… or youtu.be/…",
      }),
    examCategory: examCategorySchema,
    language: languageSchema,
  })
  .strict();

export const shortNotesSchema = z
  .array(
    z.object({
      heading: z.string().trim().min(1).max(300),
      points: z.array(z.string().trim().min(1).max(4000)).min(1).max(30),
    }).strict(),
  )
  .min(1)
  .max(240);

export const oneLinersSchema = z
  .array(z.string().trim().min(1).max(2000))
  .min(1)
  .max(200);

export const advancedMcqsSchema = z
  .array(
    z.object({
      question: z.string().trim().min(1).max(4000),
      options: z.tuple([
        z.string().trim().min(1).max(2000),
        z.string().trim().min(1).max(2000),
        z.string().trim().min(1).max(2000),
        z.string().trim().min(1).max(2000),
      ]),
      correctAnswer: z.number().int().min(0).max(3),
      explanation: z.string().trim().min(1).max(5000),
      difficulty: z.enum(["Easy", "Medium", "Hard"]).optional(),
      topic: z.string().trim().min(1).max(300).optional(),
      timestampSeconds: z.number().int().nonnegative().nullable().optional(),
    }).strict(),
  )
  .min(1)
  .max(150);

const heading = z.string().trim().min(1).max(300);
const body = z.string().trim().min(1).max(6000);
const timestamp = z.number().int().nonnegative().nullable();

export const chapterSchema = z.object({
  heading,
  timestampSeconds: timestamp,
  sections: z.array(z.object({ heading, text: body }).strict()).min(1).max(16),
  recap: body,
  tables: z.array(z.object({
    heading,
    columns: z.array(heading).min(2).max(6),
    rows: z.array(z.array(heading).min(2).max(6)).min(1).max(25),
  }).strict().refine(table => table.rows.every(row => row.length === table.columns.length))).max(4),
}).strict();

export const importantQuestionSchema = z.object({
  question: body, answer: body, topic: heading, timestampSeconds: timestamp,
}).strict();

export const normalizeStudyText = (text: string) =>
  text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}+=×÷±−%<>-]+/gu, " ").trim();

export const chunkStudySchema = z.object({
  chapters: z.array(chapterSchema).max(10),
  shortNotes: z.array(shortNotesSchema.element).max(10),
  oneLiners: z.array(oneLinersSchema.element).max(35),
  importantQuestions: z.array(importantQuestionSchema).max(20),
  advancedMcqs: z.array(advancedMcqsSchema.element.extend({
    difficulty: z.enum(["Easy", "Medium", "Hard"]),
    topic: heading,
    timestampSeconds: timestamp,
  }).refine(({ options }) => new Set(options.map((option) => option.normalize("NFKC").trim().toLowerCase().replace(/\s+/gu, " "))).size === 4)).max(30),
}).strict();

/** Validated study material shared by the generator, database, and study reader. */
export const generatedStudySchema = z.object({
  videoTitle: z.string().trim().min(1).max(500),
  shortNotes: shortNotesSchema,
  detailedAnalysis: z.string().trim().min(1).max(500_000),
  oneLiners: oneLinersSchema,
  advancedMcqs: advancedMcqsSchema,
  chapters: z.array(chapterSchema).max(200).nullish(),
  importantQuestions: z.array(importantQuestionSchema).max(60).nullish(),
});

export type GenerationRequest = z.infer<typeof generationRequestSchema>;
export type GeneratedStudy = z.infer<typeof generatedStudySchema>;
export type ShortNote = z.infer<typeof shortNotesSchema>[number];
export type AdvancedMcq = z.infer<typeof advancedMcqsSchema>[number];
