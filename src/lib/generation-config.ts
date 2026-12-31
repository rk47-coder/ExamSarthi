import "server-only";

export const STUDY_GENERATION_VERSION = 2;
export const GENERATION_DEADLINE_MS = 260_000;

function integer(name: string, fallback: number, min: number, max: number) {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value >= min && value <= max ? value : fallback;
}

export function generationConfig() {
  return {
    chunkTokens: integer("STUDY_CHUNK_TOKENS", 8_000, 1_000, 16_000),
    maxTokens: integer("STUDY_MAX_TRANSCRIPT_TOKENS", 170_000, 1_000, 400_000),
    maxChunks: integer("STUDY_MAX_CHUNKS", 24, 1, 48),
    concurrency: integer("STUDY_GEMINI_CONCURRENCY", 2, 1, 4),
    attempts: integer("STUDY_GEMINI_ATTEMPTS", 3, 1, 4),
  };
}


export function generationAdmissionConfig() {
  return {
    userAttemptsPerHour: integer("STUDY_USER_ATTEMPTS_PER_HOUR", 8, 1, 100),
    globalActiveJobs: integer("STUDY_GLOBAL_ACTIVE_JOBS", 3, 1, 30),
    globalJobsPerDay: integer("STUDY_GLOBAL_JOBS_PER_DAY", 100, 1, 10000),
  };
}
