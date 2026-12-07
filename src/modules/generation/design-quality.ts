import { contrastRatio, resolveTypography, type ColorSchemeMode } from "../../spec/design-tokens.js";
import { normalizeWidgetDesign } from "../../spec/widget-spec-migration.js";
import { type WidgetNode, type WidgetSpec } from "../../spec/widget-spec.js";

export type DesignQualityIssue = { path: string; message: string };

export type DesignQualityResult = {
  score: number;
  issues: DesignQualityIssue[];
};

const MINIMUM_TEXT_CONTRAST = 4.5;
const MINIMUM_LARGE_TEXT_CONTRAST = 3;

/**
 * Deterministic, source-level checks that can be safely used as a generation gate.
 * This intentionally does not claim to measure pixel layout, clipping, or launcher
 * rendering; those require screenshots from the native renderer.
 */
export function evaluateDesignQuality(spec: WidgetSpec): DesignQualityResult {
  const design = normalizeWidgetDesign(spec);
  const modes: ColorSchemeMode[] = spec.presentation.theme === "system"
    ? ["light", "dark"]
    : [spec.presentation.theme];
  const issues: DesignQualityIssue[] = [];

  const visit = (node: WidgetNode, path: string, insideSurface: boolean) => {
    const surface = insideSurface || (
      (node.type === "column" || node.type === "row") && Boolean(node.surface)
    );

    if (node.type === "column" || node.type === "row") {
      node.children.forEach((child, index) => visit(child, `${path}.children[${index}]`, surface));
      return;
    }

    if (node.type !== "text") return;

    const typography = resolveTypography(node.typographyRole ?? "body");
    const fontSize = node.fontSizeDp ?? typography.fontSizeDp;
    const minimum = fontSize >= 20 ? MINIMUM_LARGE_TEXT_CONTRAST : MINIMUM_TEXT_CONTRAST;

    for (const mode of modes) {
      const scheme = design.colorSchemes[mode];
      const foreground = scheme[node.colorRole ?? "onSurface"];
      const background = surface ? scheme.surface : scheme.background;
      const ratio = contrastRatio(foreground, background);
      if (ratio !== null && ratio + 0.001 < minimum) {
        issues.push({
          path: `${path}.text`,
          message: `text contrast is ${ratio.toFixed(2)}:1 in the ${mode} theme; minimum is ${minimum}:1. Choose a higher-contrast text color or adjust the palette.`,
        });
      }
    }
  };

  visit(design.root, "root", false);
  return {
    score: Math.max(0, 100 - issues.length * 25),
    issues,
  };
}
