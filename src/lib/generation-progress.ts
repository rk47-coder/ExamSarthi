export const GENERATION_STREAM_TYPE = "application/x-ndjson";

export const GENERATION_STEPS = [
  { id: "transcript", label: "Fetching video transcript…" },
  { id: "analysis", label: "Analyzing video content and generating study material…" },
  { id: "notes", label: "Assembling detailed notes…" },
  { id: "one-liners", label: "Organizing important one-liners…" },
  { id: "questions", label: "Preparing important questions…" },
  { id: "mcqs", label: "Assembling MCQs…" },
  { id: "validation", label: "Validating study material…" },
  { id: "saving", label: "Saving results…" },
] as const;

export type GenerationStage = (typeof GENERATION_STEPS)[number]["id"];
export type ChunkProgress = { completed: number; total: number };
export type ReportGenerationStage = (stage: GenerationStage, chunks?: ChunkProgress) => void;

export type GenerationFailure = {
  error: string;
  code?: string;
  resetAt?: string;
};

export type GenerationEvent =
  | { type: "progress"; stage: GenerationStage; chunks?: ChunkProgress }
  | { type: "result"; id: string }
  | ({ type: "error"; status: number } & GenerationFailure);
