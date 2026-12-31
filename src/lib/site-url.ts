import "server-only";

export function getSiteUrl() {
  const configured = process.env.SITE_URL?.trim() || process.env.AUTH_URL?.trim();
  try {
    const url = new URL(configured || "http://localhost:3000");
    if (["http:", "https:"].includes(url.protocol) && !url.username && !url.password) {
      return url.origin;
    }
  } catch {
    // Local development default for missing or malformed configuration.
  }
  return "http://localhost:3000";
}
