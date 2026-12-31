import { describe, expect, it } from "vitest";
import { parseYouTubeUrl } from "@/lib/youtube";

describe("YouTube URL parsing", () => {
  it.each([
    "https://www.youtube.com/watch?v=ABCDEFGHijk",
    "https://youtube.com/watch?v=ABCDEFGHijk&t=120",
    "https://m.youtube.com/watch?v=ABCDEFGHijk&list=playlist",
    "https://music.youtube.com/watch?v=ABCDEFGHijk",
    "https://youtu.be/ABCDEFGHijk?si=shared",
    "https://www.youtube.com/shorts/ABCDEFGHijk",
    "https://www.youtube.com/live/ABCDEFGHijk",
    "https://www.youtube.com/embed/ABCDEFGHijk",
    " https://youtu.be/ABCDEFGHijk ",
  ])("normalizes supported links: %s", (url) => {
    expect(parseYouTubeUrl(url)).toEqual({
      videoId: "ABCDEFGHijk",
      videoUrl: "https://www.youtube.com/watch?v=ABCDEFGHijk",
    });
  });

  it.each([
    "not a url",
    "http://www.youtube.com/watch?v=ABCDEFGHijk",
    "https://youtube.com.evil.example/watch?v=ABCDEFGHijk",
    "https://youtube.com@evil.example/watch?v=ABCDEFGHijk",
    "https://user:password@youtube.com/watch?v=ABCDEFGHijk",
    "https://youtube.com:444/watch?v=ABCDEFGHijk",
    "https://youtu.be/ABCDEFGHijk/extra",
    "https://youtube.com/watch?v=ABCDEFGHijk&v=12345678901",
    "https://youtube.com/playlist?list=ABCDEFGHijk",
    "https://youtube.com/watch?v=short",
    "https://youtube.com/watch?v=ABCDEFGHIJKL",
    "https://youtube.com/watch?v=ABCDEFGHIJ%2F",
    "javascript:alert(1)",
    "https://127.0.0.1/watch?v=ABCDEFGHijk",
  ])("rejects unsafe, ambiguous or invalid links: %s", (url) => {
    expect(parseYouTubeUrl(url)).toBeNull();
  });
});
