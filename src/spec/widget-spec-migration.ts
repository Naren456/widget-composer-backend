import { DEFAULT_WIDGET_PALETTES, type WidgetPalette } from "./component-catalog.js";
import {
  nearestShapeRole,
  nearestSpacingRole,
  resolveColorScheme,
  type ColorRole,
} from "./design-tokens.js";
import {
  LIMITS,
  SCHEMA_VERSION,
  SUPPORTED_SCHEMA_VERSIONS,
  type WidgetNode,
  type WidgetSpec,
} from "./widget-spec.js";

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

/** Default palette for a theme when a stored spec has none (pre-v6 specs). */
function defaultPaletteFor(theme: WidgetSpec["presentation"]["theme"]): WidgetPalette {
  const key = theme === "light" ? "light" : "dark";
  return DEFAULT_WIDGET_PALETTES[key];
}

/** v1→v2: no shape changes; version bump only. */
function migrateV1ToV2(spec: any): any { return { ...spec, schemaVersion: 2 }; }
/** v2→v3: no shape changes; version bump only. */
function migrateV2ToV3(spec: any): any { return { ...spec, schemaVersion: 3 }; }
/** v3→v4: fontFamily becomes available; default to sans. */
function migrateV3ToV4(spec: any): any {
  return { ...spec, presentation: { ...spec.presentation, fontFamily: spec.presentation.fontFamily ?? "sans" } };
}
/** v4→v5: streak_chart becomes allowed; no data changes required. */
function migrateV4ToV5(spec: any): any { return { ...spec, schemaVersion: 5 }; }
/** v5→v6: palette becomes required; default from theme. */
function migrateV5ToV6(spec: any): any {
  return {
    ...spec,
    presentation: {
      ...spec.presentation,
      palette: spec.presentation.palette ?? defaultPaletteFor(spec.presentation.theme),
    },
    schemaVersion: 6,
  };
}
/** v6→v7: imagePrompt becomes available; no data changes required. */
function migrateV6ToV7(spec: any): any { return { ...spec, schemaVersion: 7 }; }
/** v7→v8: lock_screen action becomes available; no data changes required. */
function migrateV7ToV8(spec: any): any { return { ...spec, schemaVersion: 8 }; }
/** v8→v9: backgroundImageAssetId becomes available; no data changes required. */
function migrateV8ToV9(spec: any): any { return { ...spec, schemaVersion: 9 }; }
/**
 * v9→v10: GitHub user becomes required. Cannot auto-fill a username, so leave it
 * unset; the spec will fail v10 validation until the user names a GitHub account.
 * designSystem/seedColor/colorSchemes are forbidden below v11, so strip them.
 */
function migrateV9ToV10(spec: any): any {
  const { designSystem, seedColor, colorSchemes, ...rest } = spec.presentation;
  return { ...spec, presentation: rest, schemaVersion: 10 };
}
/** v10→v11: designSystem and colorSchemes become required. */
function migrateV10ToV11(spec: any): any {
  const palette = spec.presentation.palette ?? defaultPaletteFor(spec.presentation.theme);
  const seedColor = spec.presentation.seedColor ?? palette.accent;
  return {
    ...spec,
    schemaVersion: 11,
    presentation: {
      ...spec.presentation,
      designSystem: "material3-expressive",
      seedColor,
      colorSchemes: {
        light: resolveColorScheme("light", { seedColor, legacyPalette: palette }),
        dark: resolveColorScheme("dark", { seedColor, legacyPalette: palette }),
      },
    },
  };
}
/** v11→v12: shape and badge components become allowed; no data changes required. */
function migrateV11ToV12(spec: any): any { return { ...spec, schemaVersion: 12 }; }

const MIGRATIONS: Record<number, (spec: any) => any> = {
  1: migrateV1ToV2,
  2: migrateV2ToV3,
  3: migrateV3ToV4,
  4: migrateV4ToV5,
  5: migrateV5ToV6,
  6: migrateV6ToV7,
  7: migrateV7ToV8,
  8: migrateV8ToV9,
  9: migrateV9ToV10,
  10: migrateV10ToV11,
  11: migrateV11ToV12,
};

/**
 * Migrates a stored WidgetSpec forward one schema version at a time until it
 * reaches `targetVersion`. Each step adds defaults for newly required fields and
 * strips fields forbidden by newer versions. Throws when the target is unreachable
 * (e.g. downgrading, or a version outside the supported range).
 */
export function migrateSpec(spec: WidgetSpec, targetVersion: number): WidgetSpec {
  if (!SUPPORTED_SCHEMA_VERSIONS.includes(targetVersion as (typeof SUPPORTED_SCHEMA_VERSIONS)[number])) {
    throw new Error(`Unsupported target schema version ${targetVersion}`);
  }
  if (spec.schemaVersion === targetVersion) return spec;
  if (spec.schemaVersion > targetVersion) {
    throw new Error(`Cannot downgrade WidgetSpec from v${spec.schemaVersion} to v${targetVersion}`);
  }

  let current: any = spec;
  for (let version = spec.schemaVersion; version < targetVersion; version += 1) {
    const migrate = MIGRATIONS[version];
    if (!migrate) throw new Error(`No migration defined for WidgetSpec v${version} → v${version + 1}`);
    current = migrate(current);
  }
  return current as WidgetSpec;
}

/**
 * Returns the nearest supported schema version that is >= `version`, or null when
 * no supported version can satisfy it.
 */
export function nearestSupportedVersion(version: number): number | null {
  for (const supported of SUPPORTED_SCHEMA_VERSIONS) {
    if (supported >= version) return supported;
  }
  return null;
}

export { LIMITS };
