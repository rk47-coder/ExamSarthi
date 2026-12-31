export const FREE_DAILY_LIMIT = 2;
export const USAGE_TIME_ZONE = "Asia/Kolkata";

const DAY_IN_MS = 24 * 60 * 60 * 1_000;
const INDIA_OFFSET_IN_MS = 330 * 60 * 1_000;

export type UsageUser = {
  plan?: "FREE" | "PRO";
  dailyUsageCount: number;
  lastUsageDate: Date | string | null;
};

/** India has no daylight-saving transitions; midnight is always UTC+05:30. */
export function getUsageDayStart(now = new Date()): Date {
  return new Date(
    Math.floor((now.getTime() + INDIA_OFFSET_IN_MS) / DAY_IN_MS) * DAY_IN_MS -
      INDIA_OFFSET_IN_MS,
  );
}

export function getNextUsageReset(now = new Date()): Date {
  return new Date(getUsageDayStart(now).getTime() + DAY_IN_MS);
}

/** A new day resets the displayed count without requiring a database write. */
export function getUsage(user: UsageUser | null | undefined, now = new Date()) {
  const lastUsed = user?.lastUsageDate
    ? new Date(user.lastUsageDate).getTime()
    : Number.NaN;
  const dayStart = getUsageDayStart(now).getTime();
  const used =
    lastUsed >= dayStart && lastUsed < dayStart + DAY_IN_MS
      ? Math.max(0, user?.dailyUsageCount ?? 0)
      : 0;
  return { used, remaining: Math.max(0, FREE_DAILY_LIMIT - used), limit: FREE_DAILY_LIMIT };
}
