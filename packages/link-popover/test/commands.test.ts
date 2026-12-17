import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { apply, tagged } from "@editor-components/test-utils";
import { describe, expect, test } from "vitest";
import { closeLinkEditor, closeLinkPopover, linkPopover, isLinkEditorOpen, linkEditorHost, linkEditorOf, linkPopoverOf, openLinkEditor } from "../src";

const extension = union(basicSetup(), linkPopover());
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
    const plain = basicSetup();
    const { doc, p } = tagged(plain);
    apply(plain, doc(p("<a>one<b>")), openLinkEditor, null);
  });
});

describe("closeLinkPopover", () => {
  test("closes the popover of the link at the cursor", () => {
    const state = apply(extension, doc(p(a("on<a>e"))), closeLinkPopover, doc(p(a("on<a>e"))));
    expect(linkPopoverOf(state)).toEqual({ editing: false, dismissed: true });
  });

  test("fails with nothing open", () => {
    apply(extension, doc(p("on<a>e")), closeLinkPopover, null);
    const closed = apply(extension, doc(p(a("on<a>e"))), closeLinkPopover, doc(p(a("on<a>e"))));
    expect(closeLinkPopover(closed)).toBe(false);
  });
});

describe("closeLinkEditor", () => {
  test("fails while the editor is closed", () => apply(extension, doc(p(a("on<a>e"))), closeLinkEditor, null));
});

describe("the open editor", () => {
  test("closes on an edit, stays open on a skipped one", () => {
    // closes on an edit here, and stays open through one kept out of the undo history (an upload arriving)
    const open = apply(extension, doc(p("<a>one<b> two")), openLinkEditor, doc(p("<a>one<b> two")));
    const background = open.apply(open.tr.insertText("!", open.doc.content.size - 1).setMeta("addToHistory", false));
    expect(isLinkEditorOpen(background)).toBe(true);
    const typed = background.apply(background.tr.insertText("?", background.doc.content.size - 1));
    expect(isLinkEditorOpen(typed)).toBe(false);
  });
});

test("the popover edits a link unless a toolbar holds it", () => {
  // the popover edits a link unless a toolbar holds the field, and then only selected text's
  const held = union(extension, linkEditorHost.of("toolbar"));
  const t = tagged(held);
  expect(linkEditorOf(apply(extension, doc(p("<a>one<b> two")), openLinkEditor, doc(p("<a>one<b> two"))))).toBe("popover");
  expect(linkEditorOf(apply(held, t.doc(t.p("<a>one<b> two")), openLinkEditor, t.doc(t.p("<a>one<b> two"))))).toBe("toolbar");
  expect(linkEditorOf(apply(held, t.doc(t.p(t.a("on<a>e"))), openLinkEditor, t.doc(t.p(t.a("on<a>e")))))).toBe("popover");
  expect(linkEditorOf(apply(held, t.doc(t.p("<a>one<b> two")), closeLinkPopover, null))).toBe(null);
});
