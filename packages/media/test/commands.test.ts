import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { describe, test } from "vitest";
import { file, image, mediaBlock } from "../src";

const extension = union(basicSetup(), image(), file());
const builders = tagged(extension);
const { doc, p, ul, li } = builders;
const need = (name: string): Builder => {
  const builder = (builders as unknown as Record<string, Builder | undefined>)[name];
  if (!builder) throw new Error(`No ${name} in the schema`);
  return builder;
};
const imageNode = need("image");
const fileNode = need("file");
const src = "https://cdn.example/a.png";

describe("insertMedia", () => {
  test("replaces an empty line, keeping a line below", () =>
    apply(extension, doc(p("Intro"), p("<a>")), mediaBlock.insert("image", { src }), doc(p("Intro"), imageNode({ src }), p())));

  test("puts it after the block the selection ends in", () =>
    apply(extension, doc(p("In<a>tro"), p("Next")), mediaBlock.insert("image", { src }), doc(p("Intro"), imageNode({ src }), p("Next"))));

  test("in an empty list item, goes after its line", () => {
    apply(extension, doc(ul(li(p("a")), li(p("<a>")))), mediaBlock.insert("image", { src }), doc(ul(li(p("a")), li(p(), imageNode({ src }), p()))));
    apply(
      extension,
      doc(p("x"), ul(li(p("<a>")), li(p("b")))),
      mediaBlock.insert("image", { src }),
      doc(p("x"), ul(li(p(), imageNode({ src }), p()), li(p("b")))),
    );
  });
});

describe("setMediaAttrs", () => {
  test("aligns the selected block, which stays selected", () =>
    apply(extension, doc("<a>", imageNode({ src }), p()), mediaBlock.setAlign("start"), doc("<a>", imageNode({ src, align: "start" }), p())));

  test("leaves attributes the block doesn't have", () =>
    apply(
      extension,
      doc("<a>", fileNode({ src, name: "a.pdf" }), p()),
      mediaBlock.setAttrs({ alt: "A", name: "b.pdf" }),
      doc("<a>", fileNode({ src, name: "b.pdf" }), p()),
    ));

  test("fails when nothing would change", () => {
    apply(extension, doc("<a>", imageNode({ src, align: "start" }), p()), mediaBlock.setAlign("start"), null);
    apply(extension, doc("<a>", fileNode({ src, name: "a.pdf" }), p()), mediaBlock.setAttrs({ alt: "A" }), null);
  });

  test("fails with no media block selected", () => apply(extension, doc(p("x<a>")), mediaBlock.setAlign("start"), null));
});

describe("removeMedia", () => {
  test("takes the selected block out, the cursor on the next line", () =>
    apply(extension, doc(p("x"), "<a>", imageNode({ src }), p("y")), mediaBlock.remove, doc(p("x"), p("<a>y"))));

  test("fails with no media block selected", () => apply(extension, doc(p("x<a>")), mediaBlock.remove, null));
});

describe("captions", () => {
  test("toggleMediaCaption goes to the caption's end", () =>
    apply(extension, doc("<a>", imageNode({ src }, "cap")), mediaBlock.toggleCaption, doc(imageNode({ src }, "cap<a>"))));

  test("and from the caption back to the block, selected", () =>
    apply(extension, doc(imageNode({ src }, "ca<a>p")), mediaBlock.toggleCaption, doc("<a>", imageNode({ src }, "cap"))));

  test("editMediaCaption fails on a block with no caption", () =>
    apply(extension, doc("<a>", fileNode({ src, name: "a.pdf" }), p()), mediaBlock.editCaption, null));
});
