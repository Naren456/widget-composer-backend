import { z } from "zod";

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const SOURCE_ID = /^[a-z][a-z0-9_]{0,23}$/;
const GITHUB_USERNAME = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;

const hexColorSchema = z.string().regex(HEX_COLOR, "Expected a six-digit hex color.");
const httpUrlSchema = z.string().max(2048).url().refine(
  (value) => {
    const protocol = new URL(value).protocol;
    return protocol === "http:" || protocol === "https:";
  },
  "Expected an HTTP or HTTPS URL.",
);

const gapRoles = [
  "none", "extraSmall", "small", "medium", "large", "extraLarge", "extraExtraLarge",
] as const;
const shapeRoles = ["extraSmall", "small", "medium", "large", "extraLarge", "full"] as const;
const colorRoles = [
  "primary", "onPrimary", "primaryContainer", "onPrimaryContainer",
  "secondary", "onSecondary", "secondaryContainer", "onSecondaryContainer",
  "tertiary", "onTertiary", "tertiaryContainer", "onTertiaryContainer",
  "background", "onBackground", "surface", "onSurface", "surfaceVariant",
  "onSurfaceVariant", "outline", "outlineVariant", "error", "onError",
] as const;

const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("open_url"), urlBinding: z.string().min(1) }).strict(),
  z.object({ type: z.literal("open_app"), screen: z.literal("widget_details") }).strict(),
  z.object({ type: z.literal("refresh") }).strict(),
  z.object({ type: z.literal("lock_screen") }).strict(),
]);

const containerProperties = {
  gap: z.number().min(0).max(64).optional(),
  gapRole: z.enum(gapRoles).optional(),
  surface: z.boolean().optional(),
  radiusDp: z.number().min(0).max(24).optional(),
  shapeRole: z.enum(shapeRoles).optional(),
  paddingDp: z.number().min(0).max(24).optional(),
  paddingRole: z.enum(gapRoles).optional(),
};

const nodeSchema: z.ZodTypeAny = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({
      type: z.literal("column"),
      ...containerProperties,
      children: z.array(nodeSchema).min(1).max(12),
    }).strict(),
    z.object({
      type: z.literal("row"),
      ...containerProperties,
      children: z.array(nodeSchema).min(1).max(12),
    }).strict(),
    z.object({
      type: z.literal("text"),
      text: z.string().min(1).max(120),
      style: z.enum(["title", "body", "caption"]).optional(),
      typographyRole: z.enum(["display", "headline", "title", "body", "label", "numeral"]).optional(),
      fontSizeDp: z.number().min(10).max(32).optional(),
      weight: z.enum(["normal", "medium", "bold"]).optional(),
      colorToken: z.enum(["text", "muted", "accent"]).optional(),
      colorRole: z.enum(colorRoles).optional(),
    }).strict(),
    z.object({
      type: z.literal("image"),
      source: z.string().min(1).max(80),
      alt: z.string().min(1).max(120).optional(),
      imagePrompt: z.string().max(600).optional(),
      widthDp: z.number().int().min(24).max(240).optional(),
      heightDp: z.number().int().min(24).max(240).optional(),
      fit: z.enum(["cover", "contain"]).optional(),
      radiusDp: z.number().int().min(0).max(24).optional(),
      shapeRole: z.enum(shapeRoles).optional(),
    }).strict(),
    z.object({
      type: z.literal("link"),
      label: z.string().min(1).max(40),
      urlBinding: z.string().min(1),
    }).strict(),
    z.object({
      type: z.literal("clock"),
      format: z.enum(["12_hour", "24_hour"]),
      showDate: z.boolean().optional(),
      showSeconds: z.boolean().optional(),
    }).strict(),
    z.object({
      type: z.literal("metric"),
      label: z.string().min(1).max(40),
      valueBinding: z.string().min(1),
    }).strict(),
    z.object({
      type: z.literal("progress"),
      label: z.string().max(40).optional(),
      valueBinding: z.string().min(1),
      maxValue: z.number().int().min(1).max(1_000_000),
      widthDp: z.number().int().min(50).max(240).optional(),
      heightDp: z.number().int().min(3).max(16).optional(),
    }).strict(),
    z.object({
      type: z.literal("device_info"),
      metric: z.enum([
        "battery_level", "battery_status", "battery_health", "bluetooth_status",
        "wifi_status", "network_type", "storage_free", "storage_used_percent",
        "power_saver", "device_model", "android_version",
      ]),
      label: z.string().max(40).optional(),
      display: z.enum(["text", "metric", "progress"]).optional(),
    }).strict(),
    z.object({
      type: z.literal("list"),
      source: z.string().min(1).max(24),
      maxItems: z.number().int().min(1).max(5),
    }).strict(),
    z.object({ type: z.literal("streak_chart"), source: z.string().min(1).max(24) }).strict(),
    z.object({ type: z.literal("divider") }).strict(),
    z.object({
      type: z.literal("spacer"),
      sizeDp: z.number().int().min(1).max(64),
      sizeRole: z.enum(gapRoles).optional(),
    }).strict(),
    z.object({
      type: z.literal("button"),
      label: z.string().min(1).max(40),
      action: actionSchema,
    }).strict(),
    z.object({
      type: z.literal("toggle"),
      label: z.string().min(1).max(40),
      isOn: z.boolean(),
      valueBinding: z.string().min(1),
    }).strict(),
    z.object({
      type: z.literal("slider"),
      label: z.string().min(1).max(40),
      minValue: z.number().min(0),
      maxValue: z.number().max(1_000_000),
      step: z.number().positive().optional(),
      valueBinding: z.string().min(1),
    }).strict().refine((node) => node.maxValue > node.minValue, {
      message: "maxValue must be greater than minValue.",
      path: ["maxValue"],
    }),
    z.object({
      type: z.literal("chip"),
      label: z.string().min(1).max(40),
      isSelected: z.boolean(),
      valueBinding: z.string().min(1),
    }).strict(),
    z.object({
      type: z.literal("shape"),
      shape: z.enum(["circle", "square", "rounded_rectangle", "pill", "line"]),
      colorToken: z.enum(["background", "surface", "text", "muted", "accent", "border"]).optional(),
      widthDp: z.number().int().min(1).max(240),
      heightDp: z.number().int().min(1).max(240),
    }).strict(),
    z.object({
      type: z.literal("badge"),
      label: z.string().min(1).max(40),
      tone: z.enum(["neutral", "info", "success", "warning", "danger"]),
    }).strict(),
  ]),
);

const paletteSchema = z.object({
  background: hexColorSchema,
  surface: hexColorSchema,
  text: hexColorSchema,
  muted: hexColorSchema,
  accent: hexColorSchema,
  border: hexColorSchema,
}).strict();

const semanticColorSchemeSchema = z.object({
  primary: hexColorSchema,
  onPrimary: hexColorSchema,
  primaryContainer: hexColorSchema,
  onPrimaryContainer: hexColorSchema,
  secondary: hexColorSchema,
  onSecondary: hexColorSchema,
  secondaryContainer: hexColorSchema,
  onSecondaryContainer: hexColorSchema,
  tertiary: hexColorSchema,
  onTertiary: hexColorSchema,
  tertiaryContainer: hexColorSchema,
  onTertiaryContainer: hexColorSchema,
  background: hexColorSchema,
  onBackground: hexColorSchema,
  surface: hexColorSchema,
  onSurface: hexColorSchema,
  surfaceVariant: hexColorSchema,
  onSurfaceVariant: hexColorSchema,
  outline: hexColorSchema,
  outlineVariant: hexColorSchema,
  error: hexColorSchema,
  onError: hexColorSchema,
}).strict();

const presentationSchema = z.object({
  theme: z.enum(["light", "dark", "system"]),
  fontFamily: z.enum(["sans", "serif", "monospace"]).optional(),
  themeVariant: z.enum(["mui-light", "mui-dark", "light", "dark"]).optional(),
  palette: paletteSchema,
  designSystem: z.literal("material3-expressive"),
  seedColor: hexColorSchema.optional(),
  colorSchemes: z.object({
    light: semanticColorSchemeSchema,
    dark: semanticColorSchemeSchema,
  }).strict(),
  refreshMinutes: z.number().int().min(15).max(1440),
  backgroundImageAssetId: z.string().uuid().optional(),
  minWidthDp: z.number().int().min(40).max(600).optional(),
  minHeightDp: z.number().int().min(40).max(600).optional(),
}).strict();

const dataSourceSchema = z.discriminatedUnion("connector", [
  z.object({
    id: z.string().regex(SOURCE_ID),
    connector: z.literal("github"),
    query: z.enum(["assigned_issues", "open_pull_requests", "review_requests", "contribution_streak"]),
    user: z.string().regex(GITHUB_USERNAME).optional(),
  }).strict(),
  z.object({
    id: z.string().regex(SOURCE_ID),
    connector: z.literal("website"),
    query: z.literal("page"),
    url: httpUrlSchema,
  }).strict(),
  z.object({
    id: z.string().regex(SOURCE_ID),
    connector: z.literal("news"),
    query: z.literal("latest_items"),
    url: httpUrlSchema,
  }).strict(),
]);

export const widgetSpecSchema = z.object({
  schemaVersion: z.literal(12),
  name: z.string().trim().min(1).max(40),
  presentation: presentationSchema,
  dataSources: z.array(dataSourceSchema).max(3),
  root: nodeSchema,
}).strict().superRefine((spec, ctx) => {
  const ids = spec.dataSources.map((source) => source.id);
  if (new Set(ids).size !== ids.length) {
    ctx.addIssue({
      code: "custom",
      path: ["dataSources"],
      message: "Data source IDs must be unique.",
    });
  }

  spec.dataSources.forEach((source, index) => {
    if (source.connector === "github" && !source.user) {
      ctx.addIssue({
        code: "custom",
        path: ["dataSources", index, "user"],
        message: "A GitHub username is required for WidgetSpec v10 and later.",
      });
    }
  });

  let nodeCount = 0;
  const visit = (node: z.infer<typeof nodeSchema>, depth: number, path: (string | number)[]) => {
    nodeCount += 1;
    if (nodeCount > 40) {
      ctx.addIssue({
        code: "custom",
        path,
        message: "Widget trees may contain at most 40 nodes.",
      });
      return;
    }
    if (depth > 6) {
      ctx.addIssue({
        code: "custom",
        path,
        message: "Widget trees may be at most 6 levels deep.",
      });
      return;
    }
    if ("imagePrompt" in node && node.imagePrompt && spec.schemaVersion < 7) {
      ctx.addIssue({ code: "custom", path: [...path, "imagePrompt"], message: "imagePrompt requires WidgetSpec v7." });
    }
    if (node.type === "button" && node.action.type === "lock_screen" && spec.schemaVersion < 8) {
      ctx.addIssue({ code: "custom", path: [...path, "action"], message: "lock_screen requires WidgetSpec v8." });
    }
    if (node.type === "row" || node.type === "column") {
      node.children.forEach((child, index) => visit(child, depth + 1, [...path, "children", index]));
    }
  };

  visit(spec.root, 1, ["root"]);
});

export type WidgetSpec = z.infer<typeof widgetSpecSchema>;
export type WidgetNode = z.infer<typeof nodeSchema>;
export type WidgetDataSource = z.infer<typeof dataSourceSchema>;
