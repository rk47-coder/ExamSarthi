import "server-only";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

export function geminiRates(model: string) {
  const input = process.env.GEMINI_INPUT_USD_PER_MILLION?.trim();
  const output = process.env.GEMINI_OUTPUT_USD_PER_MILLION?.trim();
  if (input || output) {
    const rates = { input: Number(input), output: Number(output) };
    if (!input || !output || Object.values(rates).some((rate) => !Number.isFinite(rate) || rate < 0 || rate > 10_000)) {
      throw new Error("Configure both Gemini token prices as nonnegative USD rates");
    }
    return rates;
  }
  return model === DEFAULT_GEMINI_MODEL ? { input: 0.30, output: 2.50 } : null;
}

export function estimateGeminiCost(inputTokens: number, outputTokens: number, rates: ReturnType<typeof geminiRates>) {
  return rates ? (inputTokens * rates.input + outputTokens * rates.output) / 1_000_000 : null;
}
