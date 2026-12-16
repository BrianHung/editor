// @vitest-environment node
// The repository's checks fail on what they are for: a check that can't fail guards nothing.
import { expect, test } from "vitest";
import { attrsReads, booleanBundles } from "../scripts/rules";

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
