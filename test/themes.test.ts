// @vitest-environment node
import { expect, test } from "vitest";
import { ACCENTS, BASES } from "../apps/demo/src/pages/all/themes";

// The variables a shadcn/ui theme sets, which every part's look reads.
const VARIABLES = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "border",
  "input",
  "ring",
];

// oklch(L C H) or oklch(L C H / A%), L from 0 to 1: a color as shadcn writes one. An HSL triple
// ("0 0% 100%", shadcn's older form) is no color in `var(--background)`, which then draws nothing.
const OKLCH = /^oklch\((0|1|0?\.\d+) (\d*\.?\d+) (\d*\.?\d+)(?: \/ \d{1,3}%)?\)$/;

test("every base and accent sets every theme variable to a color", () => {
  const invalid: string[] = [];
  for (const [base, modes] of Object.entries(BASES))
    for (const [accent, over] of Object.entries(ACCENTS))
      for (const mode of ["light", "dark"] as const) {
        const vars = { ...modes[mode], ...over[mode] };
        for (const name of VARIABLES) if (!OKLCH.test(vars[name] ?? "")) invalid.push(`${base} ${accent} ${mode} --${name}: ${vars[name]}`);
      }
  expect(invalid).toEqual([]);
});
