// @vitest-environment node
// The repository's checks fail on what they are for: a check that can't fail guards nothing.
import { expect, test } from "vitest";
import { isEditorToken } from "../packages/react/src/styles/tokens";
import { attrsReads, booleanBundles, camelCaseValues, facetNameProblems, misreadFallbacks, productNames, undeclaredTokens, usedTokens } from "../scripts/rules";

test("an options interface over the boolean budget fails", () => {
  // an options interface over the boolean budget fails, however its booleans are written
  const snapshot = `
interface FeedOptions {
    a?: boolean;
    b?: boolean | undefined;
    readonly c: boolean;
    d?: true | false | undefined;
    label?: string | undefined;
    nested?: { e: boolean; f: boolean } | undefined;
}
interface ShortOptions {
    a?: boolean | undefined;
    b?: boolean | undefined;
    c?: boolean | undefined;
}
interface NotAnOptionsBag {
    a: boolean; b: boolean; c: boolean; d: boolean;
}`;
  expect(booleanBundles(snapshot, 3)).toEqual([{ name: "FeedOptions", line: 2, booleans: 4 }]);
});

test("a camelCase string value fails", () => {
  const snapshot = `
interface MarksOptions {
    show?: "always" | "atCaret" | undefined;
    order?: "day-month-year" | "monthDayYear";
}
interface Props extends Omit<Base, "onSelect" | "autoFocus"> {}
type Picked = Pick<Media, "aspectRatio" | "align">;
type NodeProps = Props["nodeProps"];`;
  expect(camelCaseValues(snapshot).map(({ line, value }) => [line, value])).toEqual([
    [3, "atCaret"],
    [4, "monthDayYear"],
  ]);
});

test("a product name in an entry's API fails", () => {
  // a product's name in any entry's API fails, as a name or a value: entries are named for formats
  const snapshot = `// ./clipboard
interface PasteSources {
    notion: { block: NotionBlock };
}
type Preset = "default" | "slack";
declare function clipboard(): void;

// ./clipboard/notion
interface NotionBlock { id: string }
declare const blockJSON: Reader<"blockJSON">;`;
  expect(productNames(snapshot).map(({ entry, line, name }) => [entry, line, name])).toEqual([
    ["./clipboard", 3, "notion"],
    ["./clipboard", 3, "NotionBlock"],
    ["./clipboard", 5, "slack"],
    ["./clipboard/notion", 9, "NotionBlock"],
  ]);
});

test("an attribute read by name fails", () => {
  const source = `
const a = node.attrs.level;
const b = node.attrs["level"];
const { level, id } = node.attrs;
const typed = headingAttrsOf(node).level;
const probed = node.attrs[name];
const copied = { ...node.attrs, level: 2 };`;
  expect(attrsReads("fixture.ts", source).map((found) => found.line)).toEqual([2, 3, 4]);
});

test("an undeclared token fails", () => {
  const css = ".style-x { --editor-menu-acent: red; color: var(--editor-font, var(--editor-block-gap)); }";
  expect(undeclaredTokens(css, isEditorToken)).toEqual(["--editor-menu-acent"]);
  expect(undeclaredTokens('const style = { "--editor-toolbar-disabled": "1" }; // --editor-foo-bar', isEditorToken, { comments: true })).toEqual([
    "--editor-foo-bar",
    "--editor-toolbar-disabled",
  ]);
});

test("a read falls back only as the manifest declares", () => {
  // a read falls back only as the manifest declares, through any token whose fallbacks reach it
  const declared = new Map([
    ["--editor-block-gap", { value: "1rem" }],
    ["--editor-message-block-gap", { fallback: "--editor-block-gap" }],
    ["--editor-list-run-gap", { fallback: "--editor-block-gap" }],
    ["--editor-placeholder", {}],
  ]);
  const css = `a { margin: var(--editor-list-run-gap, var(--editor-message-block-gap, var(--editor-block-gap))); }
    b { margin: var(--editor-list-run-gap, var(--editor-placeholder)); padding: var(--editor-block-gap, var(--editor-list-run-gap)); }
    c { color: var(--editor-placeholder, var(--editor-muted)); /* var(--editor-placeholder, var(--editor-x)) */ }`;
  expect(misreadFallbacks(css, declared)).toEqual([
    "--editor-block-gap falls back to --editor-list-run-gap, but has a default, so never falls back",
    "--editor-list-run-gap falls back to --editor-placeholder, not --editor-block-gap as the manifest declares",
    "--editor-placeholder falls back to --editor-muted, which the manifest doesn't declare",
  ]);
});

test("a token is used where a part names it", () => {
  const source = [
    "const ring = `var(--editor-swatch-ring-$",
    "{tint})`;",
    'const theme = { prefix: "--editor-code-" }; /* --editor-gone */ x("--editor-menu-muted")',
  ];
  const { names, families } = usedTokens(source.join(""));
  expect([...names]).toEqual(["--editor-menu-muted"]);
  expect(families).toEqual(["--editor-swatch-ring-", "--editor-code-"]);
});

test("a facet named for what it collects, or not for its binding, fails", () => {
  const source = `
export const keymap = Facet.define<readonly KeyBinding[]>({ name: "keymap" });
export const nodeSpecs = Facet.define<Record<string, NodeSpec>>({ name: "nodeSpecs" });
export const keepsBlockMarks = Facet.define<boolean, boolean>({ name: "keepsBlockMarks" });
const blockWidthFacet = Facet.define<WidthInput>({ name: "blockWidth" });
export const readers = Facet.define<Reader>({ name: "readers" });
const config = Facet.define<Options>({ name: "autocompleteConfig" });`;
  expect(facetNameProblems("facets.ts", source).map(({ line }) => line)).toEqual([6, 7]);
});
