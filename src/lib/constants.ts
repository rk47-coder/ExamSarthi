export const EXAM_CATEGORIES = [
  { value: "UPSC", label: "UPSC (Civil Services)", shortLabel: "UPSC" },
  { value: "BPSC", label: "BPSC (Combined Competitive Exam)", shortLabel: "BPSC" },
  { value: "SSC", label: "SSC (CGL, CHSL & more)", shortLabel: "SSC" },
  { value: "RAILWAY", label: "Railway (RRB NTPC, Group D)", shortLabel: "Railway" },
  { value: "BANKING", label: "Banking (IBPS, SBI & more)", shortLabel: "Banking" },
  { value: "BIHAR_TEACHER", label: "Bihar Teacher / BPSC TRE", shortLabel: "BPSC TRE" },
  { value: "ALL_GOVT", label: "All Govt Exams", shortLabel: "All Govt Exams" },
] as const;

export const LANGUAGES = [
  { value: "HINDI", label: "हिन्दी", shortLabel: "Hindi" },
  { value: "ENGLISH", label: "English", shortLabel: "English" },
  { value: "HINGLISH", label: "Hinglish", shortLabel: "Hinglish" },
] as const;

export type ExamCategory = (typeof EXAM_CATEGORIES)[number]["value"];
export type StudyLanguage = (typeof LANGUAGES)[number]["value"];

export function examLabel(value: string) {
  return EXAM_CATEGORIES.find((exam) => exam.value === value)?.shortLabel ?? value;
}

export function languageLabel(value: string) {
  return LANGUAGES.find((language) => language.value === value)?.shortLabel ?? value;
}
