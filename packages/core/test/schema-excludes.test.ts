import { describe, expect, test } from "vitest";
import { markSpecs, nodeSpecs, union } from "../src";
import { resolveExtension } from "../src/binding";

const base = nodeSpecs.of({ doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} });

describe("a mark's excludes", () => {
  test("names only marks and groups the editor has", () => {
    // names only the marks and groups the editor has: one that isn't here is left out, and the rest still apply
    const code = markSpecs.of({ code: { excludes: "code link shout", toDOM: () => ["code", 0] } });
    const loud = markSpecs.of({ strong: { group: "shout", toDOM: () => ["strong", 0] } });
    const { schema } = resolveExtension(union(base, code, loud));
    expect(schema.marks.code!.excludes(schema.marks.strong!)).toBe(true);
    expect(schema.marks.code!.excludes(schema.marks.code!)).toBe(true);
  });

  test("with no names left it excludes only itself", () => {
    const { schema } = resolveExtension(union(base, markSpecs.of({ code: { excludes: "link", toDOM: () => ["code", 0] }, em: { toDOM: () => ["em", 0] } })));
    expect(schema.marks.code!.excludes(schema.marks.code!)).toBe(true);
    expect(schema.marks.code!.excludes(schema.marks.em!)).toBe(false);
  });
});
