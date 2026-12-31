import "server-only";

/** Configuration presence only; credentials are never sent to the browser. */
export const authConfigured = Boolean(
  process.env.DATABASE_URL &&
    process.env.AUTH_SECRET &&
    process.env.AUTH_GOOGLE_ID &&
    process.env.AUTH_GOOGLE_SECRET,
);
