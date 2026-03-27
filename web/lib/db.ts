import { PrismaClient } from "@/app/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import path from "path";

// Resolve the database file path relative to the web/ directory (process.cwd() when Next.js runs).
// The DB lives at web/dev.db — this matches DATABASE_URL="file:./dev.db" in .env.
const dbPath = path.resolve(process.cwd(), "dev.db");

function createPrismaClient() {
  const adapter = new PrismaBetterSqlite3({ url: dbPath });
  return new PrismaClient({ adapter });
}

// Prisma recommends a singleton in Next.js to avoid creating too many
// DB connections during hot reloads in development.
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
