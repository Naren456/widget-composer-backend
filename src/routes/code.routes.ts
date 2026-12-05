import { Router } from "express";
import { z } from "zod";

import { type Deps } from "../deps.js";
import { parse } from "../lib/errors.js";
import { currentUser } from "../modules/auth/auth.js";
import {
  createCodeSnippet,
  deleteCodeSnippet,
  getCodeSnippet,
  listCodeSnippets,
  updateCodeSnippet,
} from "../modules/code/service.js";
import { id } from "./shared.js";

/**
 * Controller layer: validates HTTP input, delegates to the service, and chooses the
 * response status. No SQL or business rules live here.
 */

const snippetFields = z
  .object({
    title: z.string().trim().min(1).max(80),
    language: z.string().trim().min(1).max(40),
    code: z.string().trim().min(1).max(20_000),
  })
  .strict();

const snippetPatch = snippetFields
  .partial()
  .strict()
  .refine(
    (value) => value.title !== undefined || value.language !== undefined || value.code !== undefined,
    "Nothing to update.",
  );

export function codeRoutes(deps: Deps): Router {
  const router = Router();
  const { db } = deps;

  router.get("/code-snippets", async (_req, res) => {
    res.json({ snippets: await listCodeSnippets(db, currentUser(res)) });
  });

  router.post("/code-snippets", async (req, res) => {
    const body = parse(snippetFields, req.body);
    res.status(201).json(await createCodeSnippet(db, currentUser(res), body));
  });

  router.get("/code-snippets/:id", async (req, res) => {
    res.json(await getCodeSnippet(db, currentUser(res), id(req.params.id, "Code snippet")));
  });

  router.patch("/code-snippets/:id", async (req, res) => {
    const body = parse(snippetPatch, req.body);
    res.json(await updateCodeSnippet(db, currentUser(res), id(req.params.id, "Code snippet"), body));
  });

  router.delete("/code-snippets/:id", async (req, res) => {
    await deleteCodeSnippet(db, currentUser(res), id(req.params.id, "Code snippet"));
    res.status(204).end();
  });

  return router;
}
