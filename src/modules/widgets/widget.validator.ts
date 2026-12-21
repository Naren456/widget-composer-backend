import { Buffer } from "node:buffer";
import { widgetSpecSchema } from "./widget.schema.js";

const MAX_SPEC_BYTES = 16_000;

export type WidgetValidationIssue = {
  code: string;
  path: string;
  message: string;
};

export type WidgetValidationResult =
  | { valid: true; errors: []; spec: ReturnType<typeof widgetSpecSchema.parse> }
  | { valid: false; errors: WidgetValidationIssue[] };

export function validateWidgetSpec(input: unknown): WidgetValidationResult {
  let serialized: string;

  try {
    serialized = JSON.stringify(input);
  } catch {
    return {
      valid: false,
      errors: [{ code: "INVALID_JSON_VALUE", path: "$", message: "WidgetSpec must be JSON-serializable." }],
    };
  }

  if (Buffer.byteLength(serialized, "utf8") > MAX_SPEC_BYTES) {
    return {
      valid: false,
      errors: [{
        code: "SPEC_SIZE_LIMIT_EXCEEDED",
        path: "$",
        message: `WidgetSpec must be at most ${MAX_SPEC_BYTES} UTF-8 bytes.`,
      }],
    };
  }

  const result = widgetSpecSchema.safeParse(input);

  if (!result.success) {
    return {
      valid: false,
      errors: result.error.issues.map((issue) => ({
        code: issue.code === "custom" ? "INVALID_WIDGET_SPEC" : "INVALID_WIDGET_SPEC",
        path: issue.path.length ? `$.${issue.path.join(".")}` : "$",
        message: issue.message,
      })),
    };
  }

  return { valid: true, errors: [], spec: result.data };
}
