import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      plan: "FREE" | "PRO";
      dailyUsageCount: number;
      lastUsageDate: Date | string;
    } & DefaultSession["user"];
  }

  interface User {
    plan: "FREE" | "PRO";
    dailyUsageCount: number;
    lastUsageDate: Date;
  }
}
