import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, tagged } from "@editor-components/test-utils";
import { describe, expect, test } from "vitest";
import { closeLinkEditor, defineLinkPopover, isLinkEditorOpen, openLinkEditor } from "../src";

const extension = union(defineBasicExtension(), defineLinkPopover());
const { doc, p, a, pre } = tagged(extension);

describe("openLinkEditor", () => {
  test("opens for selected text, changing nothing in the document", () => {
    const state = apply(extension, doc(p("<a>one<b> two")), openLinkEditor, doc(p("<a>one<b> two")));
    expect(isLinkEditorOpen(state)).toBe(true);
  });

  test("opens for the link around the cursor", () => {
    const state = apply(extension, doc(p(a("on<a>e"))), openLinkEditor, doc(p(a("on<a>e"))));
    expect(isLinkEditorOpen(state)).toBe(true);
  });

  test("fails with only a cursor outside a link, or in code", () => {
    apply(extension, doc(p("on<a>e")), openLinkEditor, null);
    apply(extension, doc(pre("<a>code<b>")), openLinkEditor, null);
  });

  test("fails in an editor without the popover", () => {
    const plain = defineBasicExtension();
    const { doc, p } = tagged(plain);
    apply(plain, doc(p("<a>one<b>")), openLinkEditor, null);
  });
});

describe("closeLinkEditor", () => {
  test("fails while the editor is closed", () => apply(extension, doc(p(a("on<a>e"))), closeLinkEditor, null));
});
