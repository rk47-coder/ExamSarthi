const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
]);

/** Parse supported YouTube links without contacting an arbitrary remote host. */
export function parseYouTubeUrl(input: string): {
  videoId: string;
  videoUrl: string;
} | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443")
  ) {
    return null;
  }

  const segments = url.pathname.split("/").filter(Boolean);
  let videoId: string | null = null;

  if (url.hostname === "youtu.be" && segments.length === 1) {
    videoId = segments[0];
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    if (url.pathname === "/watch" || url.pathname === "/watch/") {
      // Ambiguous video parameters should never point the cache at the wrong video.
      const values = url.searchParams.getAll("v");
      if (values.length === 1) videoId = values[0];
    } else if (
      segments.length === 2 &&
      ["shorts", "live", "embed"].includes(segments[0])
    ) {
      videoId = segments[1];
    }
  }

  if (!videoId || !VIDEO_ID_PATTERN.test(videoId)) return null;

  return {
    videoId,
    videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
  };
}
