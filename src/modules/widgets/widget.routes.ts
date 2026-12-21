import type { FastifyInstance } from "fastify";
import { validateWidgetSpec } from "./widget.validator.js";

export async function widgetRoutes(app: FastifyInstance) {
  app.post<{ Body: { spec?: unknown } }>("/validate", async (request, reply) => {
    if (!request.body || typeof request.body !== "object" || !("spec" in request.body)) {
      return reply.code(400).send({
        valid: false,
        errors: [{
          code: "MISSING_SPEC",
          path: "$.spec",
          message: "Expected a WidgetSpec object in the spec field.",
        }],
      });
    }

    const result = validateWidgetSpec(request.body.spec);
    return reply.code(200).send(result);
  });
}
