import { PrismaClient } from "@prisma/client";

/**
 * One Prisma client per process. On a long-running host we connect eagerly so a bad
 * DATABASE_URL fails the boot. On serverless (Vercel) we skip the eager connect:
 * Prisma opens the pooled connection on the first query, so a brief database outage
 * does not crash the function at import time.
 */
declare global {
  // eslint-disable-next-line no-var
  var __widgetComposerPrisma: PrismaClient | undefined;
}

export async function connectDatabase(databaseUrl: string): Promise<PrismaClient> {
  const db = globalThis.__widgetComposerPrisma ?? new PrismaClient({ datasourceUrl: databaseUrl });
  globalThis.__widgetComposerPrisma = db;
  if (!process.env.VERCEL) await db.$connect();
  return db;
}
