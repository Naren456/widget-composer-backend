import { randomUUID } from "node:crypto";
import { type PrismaClient } from "@prisma/client";

import { notFound } from "../../lib/errors.js";
import {
  type CodeSnippetFields,
  deleteOwnedSnippet,
  findOwnedSnippet,
  insertCodeSnippet,
  listOwnedSnippets,
  updateOwnedSnippet,
} from "../../repositories/code.repository.js";
import { type CodeSnippetView, toCodeSnippetView } from "./view.js";

/**
 * Service layer: business rules for user-owned code snippets. Controllers never touch
 * the repository directly; ownership is checked here and rendered by the view layer.
 */

export type CodeSnippetPatch = Partial<CodeSnippetFields>;

async function owned(db: PrismaClient, userId: string, snippetId: string) {
  const row = await findOwnedSnippet(db, userId, snippetId);
  if (!row) throw notFound("Code snippet");
  return row;
}

export async function listCodeSnippets(db: PrismaClient, userId: string): Promise<CodeSnippetView[]> {
  return (await listOwnedSnippets(db, userId)).map(toCodeSnippetView);
}

export async function getCodeSnippet(db: PrismaClient, userId: string, snippetId: string): Promise<CodeSnippetView> {
  return toCodeSnippetView(await owned(db, userId, snippetId));
}

export async function createCodeSnippet(
  db: PrismaClient,
  userId: string,
  input: CodeSnippetFields,
): Promise<CodeSnippetView> {
  const row = await insertCodeSnippet(db, { id: randomUUID(), userId, ...input });
  return toCodeSnippetView(row);
}

export async function updateCodeSnippet(
  db: PrismaClient,
  userId: string,
  snippetId: string,
  patch: CodeSnippetPatch,
): Promise<CodeSnippetView> {
  await owned(db, userId, snippetId);
  const result = await updateOwnedSnippet(db, userId, snippetId, patch);
  if (result.count === 0) throw notFound("Code snippet");
  return getCodeSnippet(db, userId, snippetId);
}

export async function deleteCodeSnippet(db: PrismaClient, userId: string, snippetId: string): Promise<void> {
  const result = await deleteOwnedSnippet(db, userId, snippetId);
  if (result.count === 0) throw notFound("Code snippet");
}
