import { basicSetup } from "@editor-components/basic";
import { apply, tagged } from "@editor-components/test-utils";
import { describe, expect, test } from "vitest";
import { linkPopover, linkPopoverOf } from "../src";

const extension = [basicSetup(), linkPopover()];
const { doc, p, a, pre } = tagged(extension);

describe("openLinkEditor", () => {
  test("opens for selected text, changing nothing in the document", () => {
    const state = apply(extension, doc(p("<a>one<b> two")), linkPopover.openEditor, doc(p("<a>one<b> two")));
    expect(linkPopover.isEditorOpen(state)).toBe(true);
  });

  test("opens for the link around the cursor", () => {
    const state = apply(extension, doc(p(a("on<a>e"))), linkPopover.openEditor, doc(p(a("on<a>e"))));
    expect(linkPopover.isEditorOpen(state)).toBe(true);
  });

  test("fails with only a cursor outside a link, or in code", () => {
    apply(extension, doc(p("on<a>e")), linkPopover.openEditor, null);
    apply(extension, doc(pre("<a>code<b>")), linkPopover.openEditor, null);
  });

  test("fails in an editor without the popover", () => {
    const plain = basicSetup();
    const { doc, p } = tagged(plain);
    apply(plain, doc(p("<a>one<b>")), linkPopover.openEditor, null);
  });
});

describe("closeLinkPopover", () => {
  test("closes the popover of the link at the cursor", () => {
    const state = apply(extension, doc(p(a("on<a>e"))), linkPopover.close, doc(p(a("on<a>e"))));
    expect(linkPopoverOf(state)).toEqual({ editing: false, dismissed: true });
  });

  test("fails with nothing open", () => {
    apply(extension, doc(p("on<a>e")), linkPopover.close, null);
    const closed = apply(extension, doc(p(a("on<a>e"))), linkPopover.close, doc(p(a("on<a>e"))));
    expect(linkPopover.close(closed)).toBe(false);
  });
});

describe("closeLinkEditor", () => {
  test("fails while the editor is closed", () => apply(extension, doc(p(a("on<a>e"))), linkPopover.closeEditor, null));
});

describe("the open editor", () => {
  test("closes on an edit, stays open on a skipped one", () => {
    // closes on an edit here, and stays open through one kept out of the undo history (an upload arriving)
    const open = apply(extension, doc(p("<a>one<b> two")), linkPopover.openEditor, doc(p("<a>one<b> two")));
    const background = open.apply(open.tr.insertText("!", open.doc.content.size - 1).setMeta("addToHistory", false));
    expect(linkPopover.isEditorOpen(background)).toBe(true);
    const typed = background.apply(background.tr.insertText("?", background.doc.content.size - 1));
    expect(linkPopover.isEditorOpen(typed)).toBe(false);
  });
});

test("the popover edits a link unless a toolbar holds it", () => {
  // the popover edits a link unless a toolbar holds the field, and then only selected text's
  const held = [extension, linkPopover.editorHost.of("toolbar")];
  const t = tagged(held);
  expect(linkPopover.editorOf(apply(extension, doc(p("<a>one<b> two")), linkPopover.openEditor, doc(p("<a>one<b> two"))))).toBe("popover");
  expect(linkPopover.editorOf(apply(held, t.doc(t.p("<a>one<b> two")), linkPopover.openEditor, t.doc(t.p("<a>one<b> two"))))).toBe("toolbar");
  expect(linkPopover.editorOf(apply(held, t.doc(t.p(t.a("on<a>e"))), linkPopover.openEditor, t.doc(t.p(t.a("on<a>e")))))).toBe("popover");
  expect(linkPopover.editorOf(apply(held, t.doc(t.p("<a>one<b> two")), linkPopover.close, null))).toBe(null);
});

describe("linkPopover.submit", () => {
  test("an address links, normalized; an empty field unlinks", () => {
    const linked = apply(extension, doc(p("<a>one<b>")), linkPopover.submit("example.com"), doc(p(a("one"))));
    expect(linkPopover.isEditorOpen(linked)).toBe(false);
    apply(extension, doc(p(a("on<a>e"))), linkPopover.submit("  "), doc(p("one")));
  });

  test("words or a script are no link: it fails, changing nothing", () => {
    apply(extension, doc(p("<a>one<b>")), linkPopover.submit("not a link"), null);
    apply(extension, doc(p("<a>one<b>")), linkPopover.submit("javascript:alert(1)"), null);
  });
});
