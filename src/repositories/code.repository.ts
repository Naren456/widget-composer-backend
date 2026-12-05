import { type PrismaClient } from "@prisma/client";

/**
 * Model layer: the only place that talks to Prisma for code snippets. Every query is
 * scoped by `user_id`, so a snippet id from another account behaves like a missing row.
 */

const snippetSelect = {
  id: true,
  title: true,
  language: true,
  code: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type CodeSnippetRow = {
  id: string;
  title: string;
  language: string;
  code: string;
  createdAt: Date;
  updatedAt: Date;
};

export type CodeSnippetFields = {
  title: string;
  language: string;
  code: string;
};

export function insertCodeSnippet(
  db: PrismaClient,
  input: { id: string; userId: string } & CodeSnippetFields,
): Promise<CodeSnippetRow> {
  return db.codeSnippet.create({
    data: { id: input.id, userId: input.userId, title: input.title, language: input.language, code: input.code },
    select: snippetSelect,
  });
}

export function findOwnedSnippet(db: PrismaClient, userId: string, snippetId: string): Promise<CodeSnippetRow | null> {
  return db.codeSnippet.findFirst({ where: { id: snippetId, userId }, select: snippetSelect });
}

export function listOwnedSnippets(db: PrismaClient, userId: string, take = 200): Promise<CodeSnippetRow[]> {
  return db.codeSnippet.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take,
    select: snippetSelect,
  });
}

export function updateOwnedSnippet(
  db: PrismaClient,
  userId: string,
  snippetId: string,
  patch: Partial<CodeSnippetFields>,
): Promise<{ count: number }> {
  return db.codeSnippet.updateMany({
    where: { id: snippetId, userId },
    data: { ...patch, updatedAt: new Date() },
  });
}

export function deleteOwnedSnippet(db: PrismaClient, userId: string, snippetId: string): Promise<{ count: number }> {
  return db.codeSnippet.deleteMany({ where: { id: snippetId, userId } });
}
