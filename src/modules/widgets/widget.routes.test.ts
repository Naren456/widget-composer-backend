import { afterAll, describe, expect, it } from "vitest";
import Fastify from "fastify";
import { widgetRoutes } from "./widget.routes.js";

const semanticColors = {
  primary: "#6750A4",
  onPrimary: "#FFFFFF",
  primaryContainer: "#EADDFF",
  onPrimaryContainer: "#21005D",
  secondary: "#625B71",
  onSecondary: "#FFFFFF",
  secondaryContainer: "#E8DEF8",
  onSecondaryContainer: "#1D192B",
  tertiary: "#7D5260",
  onTertiary: "#FFFFFF",
  tertiaryContainer: "#FFD8E4",
  onTertiaryContainer: "#31111D",
  background: "#FFFBFE",
  onBackground: "#1C1B1F",
  surface: "#FFFBFE",
  onSurface: "#1C1B1F",
  surfaceVariant: "#E7E0EC",
  onSurfaceVariant: "#49454F",
  outline: "#79747E",
  outlineVariant: "#CAC4D0",
  error: "#B3261E",
  onError: "#FFFFFF",
};

const validSpec = {
  schemaVersion: 12,
  name: "Daily overview",
  presentation: {
    theme: "system",
    palette: {
      background: "#FFFBFE",
      surface: "#F3EDF7",
      text: "#1C1B1F",
      muted: "#49454F",
      accent: "#6750A4",
      border: "#CAC4D0",
    },
    designSystem: "material3-expressive",
    colorSchemes: { light: semanticColors, dark: semanticColors },
    refreshMinutes: 60,
  },
  dataSources: [
    {
      id: "github",
      connector: "github",
      query: "assigned_issues",
      user: "octocat",
    },
  ],
  root: {
    type: "column",
    children: [
      { type: "text", text: "My dashboard", style: "title" },
      {
        type: "row",
        children: [
          { type: "metric", label: "Issues", valueBinding: "github.count" },
          { type: "badge", label: "Active", tone: "success" },
        ],
      },
    ],
  },
};

describe("POST /v1/widgets/validate", () => {
  const app = Fastify();
  app.register(widgetRoutes, { prefix: "/v1/widgets" });

  afterAll(async () => app.close());

  it("accepts a valid nested WidgetSpec v12", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/widgets/validate",
      payload: { spec: validSpec },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ valid: true, errors: [] });
  });

  it("rejects unsupported component types", async () => {
    const spec = structuredClone(validSpec);
    (spec.root.children[0] as { type: string; text: string }).type = "webview";

    const response = await app.inject({
      method: "POST",
      url: "/v1/widgets/validate",
      payload: { spec },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().valid).toBe(false);
  });

  it("rejects duplicate data source IDs", async () => {
    const spec = structuredClone(validSpec);
    spec.dataSources.push({ ...spec.dataSources[0] });

    const response = await app.inject({
      method: "POST",
      url: "/v1/widgets/validate",
      payload: { spec },
    });

    expect(response.json().valid).toBe(false);
  });

  it("rejects an invalid slider range", async () => {
    const spec = structuredClone(validSpec);
    spec.root = {
      type: "slider",
      label: "Volume",
      minValue: 100,
      maxValue: 10,
      valueBinding: "settings.volume",
    };

    const response = await app.inject({
      method: "POST",
      url: "/v1/widgets/validate",
      payload: { spec },
    });

    expect(response.json().valid).toBe(false);
  });

  it("rejects missing WidgetSpec payloads", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/v1/widgets/validate",
      payload: {},
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().errors[0].code).toBe("MISSING_SPEC");
  });
});
