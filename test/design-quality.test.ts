import assert from "node:assert/strict";
import { test } from "node:test";

import { evaluateDesignQuality } from "../src/modules/generation/design-quality.js";
import { validateSpec } from "../src/spec/widget-spec.js";
import { sampleSpec } from "./helpers.js";

test("default widget palettes pass text contrast checks", () => {
  const checked = validateSpec(sampleSpec());
  assert.ok(checked.ok);
  const result = evaluateDesignQuality(checked.spec);
  assert.equal(result.score, 100);
  assert.deepEqual(result.issues, []);
});

test("low-contrast text is reported against the actual container surface", () => {
  const checked = validateSpec(sampleSpec());
  assert.ok(checked.ok);
  const spec = checked.spec;
  spec.presentation.palette = {
    background: "#FFFFFF",
    surface: "#17191D",
    text: "#242321",
    muted: "#242321",
    accent: "#9B4F31",
    border: "#E6E0D8",
  };
  spec.root = {
    type: "column",
    surface: true,
    children: [{ type: "text", text: "Low contrast", style: "body", colorToken: "text" }],
  };

  const result = evaluateDesignQuality(spec);
  assert.ok(result.issues.some((issue) => issue.path === "root.children[0].text"));
  assert.match(result.issues[0].message, /contrast is .* in the dark theme/);
  assert.ok(result.score < 100);
});

test("system theme checks both light and dark palettes", () => {
  const checked = validateSpec(sampleSpec());
  assert.ok(checked.ok);
  const spec = checked.spec;
  spec.presentation.theme = "system";
  spec.presentation.palette = {
    background: "#101010",
    surface: "#101010",
    text: "#202020",
    muted: "#202020",
    accent: "#444444",
    border: "#303030",
  };

  const result = evaluateDesignQuality(spec);
  assert.ok(result.issues.some((issue) => issue.message.includes("light theme")));
  assert.ok(result.issues.some((issue) => issue.message.includes("dark theme")));
});
