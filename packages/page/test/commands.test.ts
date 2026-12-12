import { defineBasicExtension } from "@editor-components/basic";
import { deleteBackward, deleteForward, undo, union } from "@editor-components/core";
import { apply, type Builder, tagged } from "@editor-components/test-utils";
import { describe, expect, test } from "vitest";
import { definePageAttrs, definePageTitle, setPageAttrs } from "../src";

const extension = union(defineBasicExtension(), definePageAttrs(), definePageTitle());
const builders = tagged(extension);
const { doc, p, br, strong } = builders;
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

  test("fails, dry run and all, on a value the page can't take", () =>
    apply(extension, doc(title("Notes"), p("One")), setPageAttrs({ fullWidth: true, coverPosition: 150 }), null));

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

  test("joins the page's only block to the title, leaving an empty line", () =>
    apply(extension, doc(title("Notes"), p("<a>One")), deleteBackward, doc(title("Notes<a>One"), p())));

  test("joins marked text without its marks, with more blocks below and without, and one undo takes it back", () => {
    for (const rest of [[p("Two")], []]) {
      const before = doc(title("Notes"), p("<a>", strong!("One"), " more"), ...rest);
      let state = apply(extension, before, deleteBackward, doc(title("Notes<a>One more"), ...(rest.length ? rest : [p()])));
      expect(
        undo(state, (tr) => {
          state = state.apply(tr);
        }),
      ).toBe(true);
      expect(state.doc.eq(before)).toBe(true);
    }
  });
});

describe("Delete at the title's end", () => {
  test("joins plain text below to the title", () =>
    apply(extension, doc(title("Notes<a>"), p("One"), p("Two")), deleteForward, doc(title("Notes<a>One"), p("Two"))));

  test("joins the page's only block, leaving an empty line", () =>
    apply(extension, doc(title("Notes<a>"), p("One")), deleteForward, doc(title("Notes<a>One"), p())));

  test("moves the cursor into a line that holds what a title can't, which stays as it is", () =>
    apply(extension, doc(title("Notes<a>"), p("a", br(), "b")), deleteForward, doc(title("Notes"), p("<a>a", br(), "b"))));
});

describe("an empty line that is the page's only block", () => {
  test.each([
    ["Backspace at its start", doc(title("Notes"), p("<a>")), deleteBackward],
    ["Delete at the title's end", doc(title("Notes<a>"), p()), deleteForward],
  ])("%s moves the cursor to the title's end and leaves nothing to undo", (_name, before, command) => {
    const state = apply(extension, before, command, doc(title("Notes<a>"), p()));
    expect(undo(state)).toBe(false);
  });
});

describe("an empty heading or code block that is the page's only block", () => {
  const { h2, code_block } = builders as unknown as Record<string, Builder>;
  test.each([
    ["Backspace at a heading's start", doc(title("Notes"), h2!("<a>")), deleteBackward],
    ["Delete at the title's end, a code block below", doc(title("Notes<a>"), code_block!()), deleteForward],
  ])("%s makes it a paragraph again, one undo putting it back", (_name, before, command) => {
    const state = apply(extension, before, command, doc(title("Notes<a>"), p()));
    expect(undo(state, (tr) => expect(state.apply(tr).doc.eq(before)).toBe(true))).toBe(true);
  });
});
