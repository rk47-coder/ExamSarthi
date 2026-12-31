import { describe, expect, it } from "vitest";
import { FREE_DAILY_LIMIT, getNextUsageReset, getUsage, getUsageDayStart } from "@/lib/usage";

describe("India daily credit reset", () => {
  it("uses midnight IST rather than server midnight", () => {
    const before = new Date("2026-12-29T18:29:59Z");
    const after = new Date("2026-12-29T18:30:00Z");
    expect(getUsageDayStart(before).toISOString()).toBe("2026-12-28T18:30:00.000Z");
    expect(getUsageDayStart(after).toISOString()).toBe("2026-12-29T18:30:00.000Z");
    expect(getNextUsageReset(before).toISOString()).toBe("2026-12-29T18:30:00.000Z");
  });

  it("resets the visible allowance without a scheduled database write", () => {
    const user = { plan: "FREE" as const, dailyUsageCount: FREE_DAILY_LIMIT, lastUsageDate: "2026-12-29T18:29:59Z" };
    expect(getUsage(user, new Date("2026-12-29T18:29:59Z")).remaining).toBe(0);
    expect(getUsage(user, new Date("2026-12-29T18:30:00Z")).remaining).toBe(FREE_DAILY_LIMIT);
  });

  it("never returns a negative allowance and gives legacy plans the same daily allowance", () => {
    const now = new Date("2026-12-29T10:00:00Z");
    expect(getUsage({ plan: "FREE", dailyUsageCount: FREE_DAILY_LIMIT + 1, lastUsageDate: now }, now).remaining).toBe(0);
    expect(getUsage({ plan: "PRO", dailyUsageCount: 20, lastUsageDate: now }, now)).toMatchObject({ remaining: 0, limit: FREE_DAILY_LIMIT });
  });
});
