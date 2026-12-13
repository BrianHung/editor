import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { markdownOf } from "@editor-components/markdown";
import { DOMParser } from "prosemirror-model";
import { expect, test } from "vitest";
import { defineFile, defineImage, defineVideo } from "../src";
import { defineMediaMarkdown } from "../src/markdown";

const extension = union(defineBasicExtension(), defineImage(), defineVideo(), defineFile(), defineExtensionsMarkdown(), defineMediaMarkdown());
const state = createState(extension);
const markdown = markdownOf(state);
const { schema } = state;

test("a width or an alignment the schema refuses is read as the default, so the document is valid", () => {
  const doc = markdown.parse(
    ':::figure{width="abc%" align="banana"}\n![](a.png)\n:::\n\n:::video{src="https://example.com/v.mp4" width="-5" align="left"}\n:::\n',
  );
  expect(doc.child(0).attrs).toMatchObject({ width: null, align: "center" });
  expect(doc.child(1).attrs).toMatchObject({ width: null, align: "center" });
  expect(() => doc.check()).not.toThrow();
  expect(markdown.parse(':::figure{width="50%" align="end"}\n![](a.png)\n:::\n').child(0).attrs).toMatchObject({ width: "50%", align: "end" });
});

test("a width under half a pixel is no width, and a fractional one is rounded, from Markdown and from HTML", () => {
  const md = (width: string) => markdown.parse(`:::video{src="https://example.com/v.mp4" width="${width}"}\n:::\n`).child(0).attrs.width;
  expect([md("0.4"), md("0"), md("0.6"), md("320.4")]).toEqual([null, null, 1, 320]);
  const html = (width: string) => {
    const box = document.createElement("div");
    box.innerHTML = `<img src="a.png" width="${width}">`;
    return DOMParser.fromSchema(schema).parse(box).child(0).attrs.width;
  };
  expect([html("0.4"), html("0.6")]).toEqual([null, 1]);
});

test("an image's alt and title, with Markdown's punctuation and backslashes in them, and a file of no bytes, come back as they were", () => {
  const src = "https://x.com/a.png";
  for (const node of [
    schema.node("image", { src, alt: "a*b_c [d]" }),
    schema.node("image", { src, alt: "a", title: 'a\\ "b"' }),
    schema.node("file", { src: "https://x.com/a.bin", name: "a.bin", size: 0 }),
  ]) {
    const doc = schema.node("doc", null, [node]);
    expect(markdown.parse(markdown.serialize(doc)).firstChild?.attrs).toEqual(node.attrs);
  }
  const inline = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("x "), schema.node("image_inline", { src, alt: "1*2" })])]);
  expect(markdown.parse(markdown.serialize(inline)).eq(inline)).toBe(true);
});
