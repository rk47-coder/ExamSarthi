import "server-only";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient() {
  const adapter = new PrismaPg({
    // The fallback allows an unconfigured checkout to render public pages;
    // routes must check configuration before querying a database.
    connectionString:
      process.env.DATABASE_URL ??
      "postgresql://examsarthi:examsarthi@localhost:5432/examsarthi",
    connectionTimeoutMillis: 5_000,
    max: 5,
  });

  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
