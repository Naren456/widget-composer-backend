import { DEFAULT_WIDGET_PALETTES, type WidgetPalette } from "./component-catalog.js";
import {
  nearestShapeRole,
  nearestSpacingRole,
  resolveColorScheme,
  type ColorRole,
} from "./design-tokens.js";
import { type WidgetNode, type WidgetSpec } from "./widget-spec.js";

const legacyColorRole = (token: "text" | "muted" | "accent" | undefined, style?: "title" | "body" | "caption"): ColorRole => {
  if (token === "accent") return "primary";
  if (token === "muted" || (!token && style === "caption")) return "onSurfaceVariant";
  return "onSurface";
};

function normalizeNode(node: WidgetNode): WidgetNode {
  switch (node.type) {
    case "column":
    case "row":
      return {
        ...node,
        ...(node.gap !== undefined ? { gapRole: node.gapRole ?? nearestSpacingRole(node.gap) } : {}),
        ...(node.surface || node.radiusDp !== undefined
          ? { shapeRole: node.shapeRole ?? nearestShapeRole(node.radiusDp ?? 16) }
          : {}),
        ...(node.paddingDp !== undefined ? { paddingRole: node.paddingRole ?? nearestSpacingRole(node.paddingDp) } : {}),
        children: node.children.map(normalizeNode),
      };
    case "text":
      return {
        ...node,
        typographyRole: node.typographyRole ?? (
          node.style === "title" ? "title" : node.style === "caption" ? "label" : "body"
        ),
        colorRole: node.colorRole ?? legacyColorRole(node.colorToken, node.style),
      };
    case "image":
      return node.radiusDp === undefined && node.shapeRole === undefined
        ? node
        : { ...node, shapeRole: node.shapeRole ?? nearestShapeRole(node.radiusDp ?? 12) };
    case "spacer":
      return { ...node, sizeRole: node.sizeRole ?? nearestSpacingRole(node.sizeDp) };
    default:
      return node;
  }
}

/**
 * Produces a rendering/editing design projection without rewriting a stored
 * WidgetSpec or its historical schema version.
 */
export function normalizeWidgetDesign(spec: WidgetSpec): {
  designSystem: "material3-expressive";
  seedColor: string;
  palette: WidgetPalette;
  colorSchemes: { light: ReturnType<typeof resolveColorScheme>; dark: ReturnType<typeof resolveColorScheme> };
  root: WidgetNode;
} {
  const palette = spec.presentation.palette ??
    DEFAULT_WIDGET_PALETTES[spec.presentation.theme === "light" ? "light" : "dark"];
  const seedColor = spec.presentation.seedColor ?? palette.accent;
  return {
    designSystem: "material3-expressive",
    seedColor,
    palette,
    colorSchemes: spec.presentation.colorSchemes ?? {
      light: resolveColorScheme("light", { seedColor, legacyPalette: palette }),
      dark: resolveColorScheme("dark", { seedColor, legacyPalette: palette }),
    },
    root: normalizeNode(spec.root),
  };
}
