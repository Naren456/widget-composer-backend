import { type CodeSnippetRow } from "../../repositories/code.repository.js";

/**
 * View layer: converts stored rows into the public JSON shape. Dates become ISO strings
 * and no storage-only fields (such as `user_id`) leak out.
 */

export type CodeSnippetView = {
  id: string;
  title: string;
  language: string;
  code: string;
  createdAt: string;
  updatedAt: string;
};

const iso = (date: Date) => new Date(date).toISOString();

export function toCodeSnippetView(row: CodeSnippetRow): CodeSnippetView {
  return {
    id: row.id,
    title: row.title,
    language: row.language,
    code: row.code,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}
