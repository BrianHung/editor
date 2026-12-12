import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { describe, test } from "vitest";
import { defineFile, defineImage, editMediaCaption, insertMedia, removeMedia, setMediaAlign, setMediaAttrs, toggleMediaCaption } from "../src";

const extension = union(defineBasicExtension(), defineImage(), defineFile());
const builders = tagged(extension);
const { doc, p, ul, li } = builders;
const need = (name: string): Builder => {
  const builder = (builders as unknown as Record<string, Builder | undefined>)[name];
  if (!builder) throw new Error(`No ${name} in the schema`);
  return builder;
};
const image = need("image");
const file = need("file");
const src = "https://cdn.example/a.png";

describe("insertMedia", () => {
  test("puts the block in place of an empty line, keeping a line below", () =>
    apply(extension, doc(p("Intro"), p("<a>")), insertMedia("image", { src }), doc(p("Intro"), image({ src }), p())));

  test("puts it after the block the selection ends in", () =>
    apply(extension, doc(p("In<a>tro"), p("Next")), insertMedia("image", { src }), doc(p("Intro"), image({ src }), p("Next"))));

  test("in an empty list item, puts it in the item, after its line, which can't give way", () => {
    apply(extension, doc(ul(li(p("a")), li(p("<a>")))), insertMedia("image", { src }), doc(ul(li(p("a")), li(p(), image({ src }), p()))));
    apply(extension, doc(p("x"), ul(li(p("<a>")), li(p("b")))), insertMedia("image", { src }), doc(p("x"), ul(li(p(), image({ src }), p()), li(p("b")))));
  });
});

describe("setMediaAttrs", () => {
  test("aligns the selected block, which stays selected", () =>
    apply(extension, doc("<a>", image({ src }), p()), setMediaAlign("start"), doc("<a>", image({ src, align: "start" }), p())));

  test("leaves attributes the block doesn't have", () =>
    apply(extension, doc("<a>", file({ src, name: "a.pdf" }), p()), setMediaAttrs({ alt: "A", name: "b.pdf" }), doc("<a>", file({ src, name: "b.pdf" }), p())));

  test("fails when the block has every attribute already, or only ones it doesn't take", () => {
    apply(extension, doc("<a>", image({ src, align: "start" }), p()), setMediaAlign("start"), null);
    apply(extension, doc("<a>", file({ src, name: "a.pdf" }), p()), setMediaAttrs({ alt: "A" }), null);
  });

  test("fails with no media block selected", () => apply(extension, doc(p("x<a>")), setMediaAlign("start"), null));
});

describe("removeMedia", () => {
  test("takes the selected block out, the cursor on the next line", () =>
    apply(extension, doc(p("x"), "<a>", image({ src }), p("y")), removeMedia, doc(p("x"), p("<a>y"))));

  test("fails with no media block selected", () => apply(extension, doc(p("x<a>")), removeMedia, null));
});

describe("captions", () => {
  test("toggleMediaCaption goes from a selected block to the end of its caption", () =>
    apply(extension, doc("<a>", image({ src }, "cap")), toggleMediaCaption, doc(image({ src }, "cap<a>"))));

  test("and from the caption back to the block, selected", () =>
    apply(extension, doc(image({ src }, "ca<a>p")), toggleMediaCaption, doc("<a>", image({ src }, "cap"))));

  test("editMediaCaption fails on a block with no caption", () => apply(extension, doc("<a>", file({ src, name: "a.pdf" }), p()), editMediaCaption, null));
});
