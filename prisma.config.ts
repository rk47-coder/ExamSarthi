import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  // Generation and production builds do not need a live database.
  // Migration commands require DATABASE_URL to be configured.
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
