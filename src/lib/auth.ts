import "server-only";

import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "@/lib/db";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  session: { strategy: "database" },
  providers: [Google],
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    session({ session, user }) {
      // The database session strategy supplies fresh user fields, so the
      // remaining credit count and plan cannot be changed by the browser.
      session.user.id = user.id;
      session.user.plan = user.plan;
      session.user.dailyUsageCount = user.dailyUsageCount;
      session.user.lastUsageDate = user.lastUsageDate;
      return session;
    },
    redirect({ url, baseUrl }) {
      if (url.startsWith("/") && !url.startsWith("//")) {
        return `${baseUrl}${url}`;
      }

      try {
        if (new URL(url).origin === new URL(baseUrl).origin) return url;
      } catch {
        // Malformed redirect values fall back to the home page.
      }

      return baseUrl;
    },
  },
});
