import { Router } from "express";
import { z } from "zod";

import { type Deps } from "../deps.js";
import { HttpError, parse } from "../lib/errors.js";
import { devLog } from "../lib/logger.js";
import { currentUser } from "../modules/auth/auth.js";
import { generateSpec } from "../modules/generation/service.js";
import { reviewWidgetDesign } from "../modules/generation/design-review.js";
import { LlmUnavailableError } from "../modules/generation/llm.js";
import { previewData } from "../modules/widget-data/service.js";
import { getWidget } from "../modules/widgets/service.js";
import {
  SCHEMA_VERSION,
  SUPPORTED_SCHEMA_VERSIONS,
  type WidgetSpec,
  validateSpec,
} from "../spec/widget-spec.js";
import { COMPONENT_CATALOG, WIDGET_ACTIONS, WIDGET_FONT_FAMILIES, WIDGET_SIZES, WIDGET_THEMES } from "../spec/component-catalog.js";
import { DATA_PROVIDER_CATALOG } from "../spec/provider-catalog.js";
import { prompt, rendererId, specFrom, userRateLimit } from "./shared.js";

export function generationRoutes(deps: Deps): Router {
  const router = Router();
  const { db } = deps;

  router.get("/widgets/components", (_req, res) => {
    res.json({
      schemaVersion: SCHEMA_VERSION,
      supportedSchemaVersions: SUPPORTED_SCHEMA_VERSIONS,
      components: COMPONENT_CATALOG,
      providers: DATA_PROVIDER_CATALOG.filter(({ id }) => id !== "website" && id !== "news"),
      sizes: WIDGET_SIZES,
      themes: WIDGET_THEMES,
      fontFamilies: WIDGET_FONT_FAMILIES,
      actions: WIDGET_ACTIONS,
    });
  });

  router.post("/widgets/generate", userRateLimit("generation", 10), async (req, res) => {
    if (!deps.llm) throw new HttpError(503, "LLM_UNAVAILABLE", "Widget generation is not configured on the server.");
    const body = parse(z.object({ prompt, widgetId: z.uuid().optional() }).strict(), req.body, "Please enter a valid widget prompt.");
    const userId = currentUser(res);
    let base: WidgetSpec | undefined;
    if (body.widgetId) {
      const widget = await getWidget(db, userId, body.widgetId);
      base = widget.latestVersion?.spec;
    }
    const { spec, runId } = await generateSpec(db, deps.llm, { userId, prompt: body.prompt, base });
    res.json({ spec, generationRunId: runId });
  });

  router.post("/widgets/validate", (req, res) => {
    const body = parse(z.object({ spec: z.unknown(), renderer: rendererId.optional() }).strict(), req.body);
    const checked = validateSpec(body.spec, body.renderer);
    res.json(checked.ok ? { valid: true, issues: [] } : { valid: false, issues: checked.issues });
  });

  router.post("/widgets/validate-design", userRateLimit("design-review", 8), async (req, res) => {
    if (!deps.llm) throw new HttpError(503, "LLM_UNAVAILABLE", "AI design review is not configured on the server.");
    const body = parse(z.object({ spec: z.unknown(), renderer: rendererId.optional() }).strict(), req.body);
    const spec = specFrom(body.spec, body.renderer);
    try {
      res.json({ valid: true, review: await reviewWidgetDesign(deps.llm, spec) });
    } catch (error) {
      if (error instanceof LlmUnavailableError) {
        throw new HttpError(error.code === "LLM_RATE_LIMITED" ? 429 : 503, error.code, `${error.message} Try again shortly.`);
      }
      throw new HttpError(502, "DESIGN_REVIEW_FAILED", "The AI design review could not be completed. Please try again.");
    }
  });

  router.post("/widgets/preview-data", async (req, res) => {
    const body = parse(z.object({ spec: z.unknown() }).strict(), req.body);
    res.json(await previewData(deps, currentUser(res), specFrom(body.spec)));
  });

  return router;
}
