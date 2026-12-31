import { GENERATION_STREAM_TYPE, type GenerationEvent, type GenerationFailure, type ReportGenerationStage } from "@/lib/generation-progress";

type GenerationResult = Partial<GenerationFailure> & { id?: string; status: number };

export async function readGenerationResponse(
  response: Response,
  reportStage: ReportGenerationStage,
): Promise<GenerationResult> {
  if (!response.headers.get("Content-Type")?.startsWith(GENERATION_STREAM_TYPE) || !response.body) {
    return { ...await response.json(), status: response.status };
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let result: GenerationResult | undefined;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        const event = JSON.parse(line) as GenerationEvent;
        if (event.type === "progress") reportStage(event.stage, event.chunks);
        if (event.type === "result") result = { id: event.id, status: 200 };
        if (event.type === "error") result = event;
      }
    }
  } finally {
    reader.releaseLock();
  }
  if (!result) throw new Error("Generation ended before a result arrived");
  return result;
}
