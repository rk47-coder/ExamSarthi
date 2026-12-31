import "server-only";

import { randomUUID } from "node:crypto";
import {
  fetchTranscript,
  listLanguages,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptNotAvailableError,
  YoutubeTranscriptNotAvailableLanguageError,
  YoutubeTranscriptTooManyRequestError,
  YoutubeTranscriptVideoUnavailableError,
  type FetchParams,
} from "youtube-transcript-plus";
import { GenerationError } from "@/lib/generation-error";
import type { GenerationRequest } from "@/lib/study-schema";

type CaptionStage = "watch" | "player" | "captions";
type FetchDiagnostic = {
  stage: CaptionStage;
  status: number | null;
  elapsedMs: number;
  failure?: "unexpected_target" | "redirect" | "timeout" | "network";
  networkCode?: string;
};

const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const networkCodes = new Set([
  "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT",
  "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT",
  "UND_ERR_SOCKET", "CERT_HAS_EXPIRED", "ERR_TLS_CERT_ALTNAME_INVALID",
]);

function safeNetworkCode(error: unknown) {
  const cause = error instanceof Error ? error.cause ?? error : null;
  const code = cause && typeof cause === "object" && "code" in cause ? cause.code : null;
  return typeof code === "string" && networkCodes.has(code) ? code : undefined;
}

function failureReason(error: unknown, lastRequest?: FetchDiagnostic) {
  if (lastRequest?.failure) return lastRequest.failure;
  if (error instanceof YoutubeTranscriptTooManyRequestError) {
    if (lastRequest?.status === 200 && lastRequest.stage === "player") return "player_bot_challenge";
    if (lastRequest?.status === 200 && lastRequest.stage === "watch") return "watch_bot_challenge";
    return "upstream_rate_limit";
  }
  if (error instanceof YoutubeTranscriptVideoUnavailableError) return "video_unavailable";
  if (error instanceof YoutubeTranscriptDisabledError) return "captions_disabled";
  if (error instanceof SyntaxError) return "malformed_response";
  if (error === undefined || error instanceof YoutubeTranscriptNotAvailableError) return "no_usable_captions";
  if (safeNetworkCode(error)) return "network";
  return "unknown_failure";
}

export async function fetchYouTubeSource(videoId: string, language: GenerationRequest["language"]) {
  const signal = AbortSignal.timeout(12_000);
  const startedAt = performance.now();
  const requests: FetchDiagnostic[] = [];
  let terminalReason: string | undefined;

  const youtubeFetch = (stage: CaptionStage) => async ({ url, method, body, headers, lang, userAgent }: FetchParams) => {
    const requestStartedAt = performance.now();
    const diagnostic: FetchDiagnostic = { stage, status: null, elapsedMs: 0 };
    try {
      const target = new URL(url);
      if (target.protocol !== "https:" || target.host !== "www.youtube.com" || target.username || target.password) {
        diagnostic.failure = "unexpected_target";
        throw new Error("Unexpected caption host");
      }
      const requestHeaders = new Headers(headers);
      if (lang) requestHeaders.set("Accept-Language", lang);
      if (userAgent) requestHeaders.set("User-Agent", userAgent);
      // Observe the status without following redirects or recording their destination.
      const response = await fetch(target, { method, body, headers: requestHeaders, signal, redirect: "manual", cache: "no-store" });
      diagnostic.status = response.status;
      if (redirectStatuses.has(response.status)) {
        diagnostic.failure = "redirect";
        void response.body?.cancel().catch(() => {});
        throw new Error("Unexpected caption redirect");
      }
      return response;
    } catch (error) {
      diagnostic.networkCode = safeNetworkCode(error);
      diagnostic.failure ??= signal.aborted ? "timeout" : "network";
      throw error;
    } finally {
      diagnostic.elapsedMs = Math.round(performance.now() - requestStartedAt);
      requests.push(diagnostic);
    }
  };
  const config = {
    signal,
    videoFetch: youtubeFetch("watch"),
    playerFetch: youtubeFetch("player"),
    transcriptFetch: youtubeFetch("captions"),
  };

  function reportFailure(failure: GenerationError, cause?: unknown) {
    const networkCode = safeNetworkCode(cause);
    console.warn(JSON.stringify({
      event: "youtube_caption_fetch_failed",
      requestId: randomUUID(),
      code: failure.code,
      reason: signal.aborted ? "timeout" : terminalReason ?? failureReason(cause, requests.at(-1)),
      elapsedMs: Math.round(performance.now() - startedAt),
      networkCode,
      requests,
    }));
    return failure;
  }

  let unavailableCause: unknown;

  try {
    const tracks = await listLanguages(videoId, config);
    const preferred = language === "ENGLISH" ? ["en", "hi"] : ["hi", "en"];
    const ranked = [...preferred.flatMap((code) => tracks.filter((track) => track.languageCode.split("-")[0] === code)), ...tracks];
    const candidates = [...new Set(ranked.map((track) => track.languageCode))].slice(0, 3);
    for (const lang of candidates) {
      try {
        const { videoDetails, segments } = await fetchTranscript(videoId, { ...config, lang, videoDetails: true });
        if (!segments.some(({ text }) => text.trim())) continue;
        const videoTitle = videoDetails.title.trim().slice(0, 500).toWellFormed();
        if (!videoTitle) {
          terminalReason = "missing_video_title";
          throw new Error("Missing video title");
        }
        return { segments, videoTitle, durationSeconds: videoDetails.lengthSeconds };
      } catch (error) {
        if (!(error instanceof YoutubeTranscriptNotAvailableLanguageError || error instanceof YoutubeTranscriptNotAvailableError)) throw error;
      }
    }
  } catch (error) {
    if (error instanceof YoutubeTranscriptVideoUnavailableError) {
      throw reportFailure(new GenerationError("YouTube could not open this video. Check the link or try a public lecture.", "VIDEO_UNAVAILABLE", 422), error);
    }
    if (signal.aborted) {
      throw reportFailure(new GenerationError("YouTube took too long to return captions. Try again in a moment.", "YOUTUBE_TIMEOUT", 504), error);
    }
    if (!(error instanceof YoutubeTranscriptDisabledError || error instanceof YoutubeTranscriptNotAvailableError)) {
      throw reportFailure(new GenerationError("We couldn't retrieve this video's captions right now. Try again or choose another video.", "YOUTUBE_UNAVAILABLE", 502), error);
    }
    unavailableCause = error;
  }
  throw reportFailure(new GenerationError("This video has no accessible captions. Try a video with captions enabled.", "TRANSCRIPT_UNAVAILABLE", 422), unavailableCause);
}
