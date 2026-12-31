import "server-only";

import {
  fetchTranscript,
  listLanguages,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptNotAvailableError,
  YoutubeTranscriptNotAvailableLanguageError,
  YoutubeTranscriptVideoUnavailableError,
  type FetchParams,
} from "youtube-transcript-plus";
import { GenerationError } from "@/lib/generation-error";
import type { GenerationRequest } from "@/lib/study-schema";

export async function fetchYouTubeSource(videoId: string, language: GenerationRequest["language"]) {
  const signal = AbortSignal.timeout(12_000);
  const youtubeFetch = async ({ url, method, body, headers, lang, userAgent }: FetchParams) => {
    const target = new URL(url);
    if (target.protocol !== "https:" || target.host !== "www.youtube.com" || target.username || target.password) {
      throw new Error("Unexpected caption host");
    }
    const requestHeaders = new Headers(headers);
    if (lang) requestHeaders.set("Accept-Language", lang);
    if (userAgent) requestHeaders.set("User-Agent", userAgent);
    return fetch(target, { method, body, headers: requestHeaders, signal, redirect: "error", cache: "no-store" });
  };
  const config = { signal, videoFetch: youtubeFetch, playerFetch: youtubeFetch, transcriptFetch: youtubeFetch };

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
        if (!videoTitle) throw new Error("Missing video title");
        return { segments, videoTitle, durationSeconds: videoDetails.lengthSeconds };
      } catch (error) {
        if (!(error instanceof YoutubeTranscriptNotAvailableLanguageError || error instanceof YoutubeTranscriptNotAvailableError)) throw error;
      }
    }
  } catch (error) {
    if (error instanceof YoutubeTranscriptVideoUnavailableError) {
      throw new GenerationError("YouTube could not open this video. Check the link or try a public lecture.", "VIDEO_UNAVAILABLE", 422);
    }
    if (signal.aborted) {
      throw new GenerationError("YouTube took too long to return captions. Try again in a moment.", "YOUTUBE_TIMEOUT", 504);
    }
    if (!(error instanceof YoutubeTranscriptDisabledError || error instanceof YoutubeTranscriptNotAvailableError)) {
      throw new GenerationError("We couldn't retrieve this video's captions right now. Try again or choose another video.", "YOUTUBE_UNAVAILABLE", 502);
    }
  }
  throw new GenerationError("This video has no accessible captions. Try a video with captions enabled.", "TRANSCRIPT_UNAVAILABLE", 422);
}
