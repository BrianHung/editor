import { describe, expect, test } from "vitest";
import { DOMSerializer } from "prosemirror-model";
import { markAttributes, markSpecs, nodeAttributes, nodeSpecs, union } from "../src";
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

describe("view attributes", () => {
  const heading = nodeSpecs.of({
    heading: { attrs: { level: { default: 1 } }, content: "text*", group: "block", toDOM: (node) => [`h${node.attrs.level}`, 0] },
  });
  const em = markSpecs.of({ em: { toDOM: () => ["em", { class: "own" }, 0] } });

  test("draw each node and mark, and leave the document's HTML alone", () => {
    // the view draws a node and a mark with the classes and styles given them; the HTML and the clipboard write the specs' own
    const { schema } = resolveExtension(
      union(
        nodeSpecs.of({ doc: { content: "block+" }, paragraph: { content: "text*", group: "block", toDOM: () => ["p", 0] }, text: {} }),
        heading,
        em,
        nodeAttributes.of({ heading: (node) => ({ class: `level-${node.attrs.level}` }) }),
        nodeAttributes.of({ heading: { class: "title", style: "margin: 0" } }),
        markAttributes.of({ em: { class: "italic" } }),
      ),
    );
    const h2 = schema.nodes.heading!.create({ level: 2 }, schema.text("Hi"));
    expect(schema.nodes.heading!.spec.toDOM!(h2)).toEqual(["h2", { class: "level-2 title", style: "margin: 0" }, 0]);
    expect(schema.marks.em!.spec.toDOM!(schema.marks.em!.create(), true)).toEqual(["em", { class: "own italic" }, 0]);
    const html = DOMSerializer.fromSchema(schema).serializeFragment(schema.nodes.doc!.create(null, h2).content);
    const div = document.createElement("div");
    div.append(html);
    expect(div.innerHTML).toBe("<h2>Hi</h2>");
  });
});
