// @vitest-environment node
// The repository's checks fail on what they are for: a check that can't fail guards nothing.
import { expect, test } from "vitest";
import { isEditorToken } from "../packages/react/src/styles/tokens";
import { attrsReads, booleanBundles, undeclaredTokens } from "../scripts/rules";

test("an options interface over the boolean budget fails, however its booleans are written", () => {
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

test("an attribute read by name fails, as a member, a string key or a destructure", () => {
  const source = `
const a = node.attrs.level;
const b = node.attrs["level"];
const { level, id } = node.attrs;
const typed = headingAttrsOf(node).level;
const probed = node.attrs[name];
const copied = { ...node.attrs, level: 2 };`;
  expect(attrsReads("fixture.ts", source).map((found) => found.line)).toEqual([2, 3, 4]);
});

test("a token the manifest doesn't declare fails, in a look or in a part, and one built from a family passes", () => {
  const css = ".style-x { --editor-menu-acent: red; color: var(--editor-foreground, var(--editor-block-menu-item-height)); }";
  expect(undeclaredTokens(css, isEditorToken)).toEqual(["--editor-menu-acent"]);
  expect(undeclaredTokens('const style = { "--editor-toolbar-disabled": "1" }; // --editor-foo-bar', isEditorToken, { comments: true })).toEqual([
    "--editor-foo-bar",
    "--editor-toolbar-disabled",
  ]);
});
