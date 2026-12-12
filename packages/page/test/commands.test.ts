import { defineBasicExtension } from "@editor-components/basic";
import { deleteBackward, union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { describe, test } from "vitest";
import { definePageAttrs, definePageTitle, setPageAttrs } from "../src";

const extension = union(defineBasicExtension(), definePageAttrs(), definePageTitle());
const builders = tagged(extension);
const { doc, p, br } = builders;
const title = (builders as unknown as Record<string, Builder | undefined>).title;
if (!title) throw new Error("No title in the schema");

describe("setPageAttrs", () => {
  test("sets the page's settings on the document", () =>
    apply(
      extension,
      doc(title("Notes"), p("One")),
      setPageAttrs({ fullWidth: true, font: "serif" }),
      doc({ fullWidth: true, font: "serif" }, title("Notes"), p("One")),
    ));

  test("fails when nothing would change", () => apply(extension, doc(title("Notes"), p("One")), setPageAttrs({ fullWidth: false }), null));

  test("fails in an editor without definePageAttrs", () => {
    const plain = defineBasicExtension();
    const { doc, p } = tagged(plain);
    apply(plain, doc(p("One")), setPageAttrs({ fullWidth: true }), null);
  });
});

describe("Backspace below the title", () => {
  test("joins plain text to the title", () =>
    apply(extension, doc(title("Notes"), p("<a>One"), p("Two")), deleteBackward, doc(title("Notes<a>One"), p("Two"))));

  test("moves the cursor to the title's end where the line holds what a title can't", () =>
    apply(extension, doc(title("Notes"), p("<a>a", br(), "b")), deleteBackward, doc(title("Notes<a>"), p("a", br(), "b"))));
});
