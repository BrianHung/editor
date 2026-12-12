import { addEffects, remote, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { afterEach, describe, expect, test } from "vitest";
import { type PasteLinkChoice, pasteLinkAs, pasteLinkChoices, pasteLinkChoicesOf, pastedLinkOf } from "../src/link";
import { defineBasicExtension } from "@editor-components/basic";

/** A choice that writes the link's address out in capitals, where its line is only the link. */
const shout: PasteLinkChoice = {
  kind: "shout",
  command: (link) => (state, dispatch) => {
    dispatch?.(state.tr.insertText(link.url.toUpperCase(), link.from, link.to));
    return true;
  },
};

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const page = (content = "<p>See</p>", choices = [shout]) =>
  (current = setup(union(defineBasicExtension(), ...choices.map((choice) => pasteLinkChoices.of(choice))), content));

/** Paste plain text as the browser hands it over; jsdom has no ClipboardEvent. Falls back to inserting it, as ProseMirror would. */
function paste(view: EditorView, text: string) {
  const event = Object.assign(new Event("paste"), { clipboardData: { getData: (type: string) => (type === "text/plain" ? text : "") } });
  // jsdom has no ClipboardEvent: the event has the one property handlers read.
  if (!view.someProp("handlePaste", (f) => f(view, event as unknown as ClipboardEvent, Slice.empty))) view.dispatch(view.state.tr.insertText(text));
}

const URL = "https://prosemirror.net/docs/";

describe("a pasted link", () => {
  test("goes in as a link over no selection, mid-line too, and offers the choices extensions add, then keeping it", () => {
    const { view, doc, select } = page();
    select(4);
    paste(view, ` ${URL} `);
    expect(doc()).toBe(`doc(paragraph("See", link("${URL}")))`);
    expect(pastedLinkOf(view.state)).toEqual({ from: 4, to: 4 + URL.length, url: URL });
    expect(view.state.selection.from).toBe(4 + URL.length);
    expect(pasteLinkChoicesOf(view.state)).toEqual(["shout", "link"]);
  });

  test("a choice is an undo step of its own: undo gives the link back", () => {
    const { view, doc, select, press, run } = page();
    select(4);
    paste(view, URL);
    expect(run(pasteLinkAs("shout"))).toBe(true);
    expect(doc()).toBe(`doc(paragraph("See${URL.toUpperCase()}"))`);
    expect(pastedLinkOf(view.state)).toBeNull();
    press("Mod-z");
    expect(doc()).toBe(`doc(paragraph("See", link("${URL}")))`);
  });

  test('"link" keeps it, as Escape and typing do: the menu has nothing left to offer', () => {
    const { view, doc, select, run, type } = page();
    select(4);
    paste(view, URL);
    run(pasteLinkAs("link"));
    expect(pastedLinkOf(view.state)).toBeNull();
    expect(doc()).toBe(`doc(paragraph("See", link("${URL}")))`);
    paste(view, URL);
    expect(pastedLinkOf(view.state)).not.toBeNull();
    type("!");
    expect(pastedLinkOf(view.state)).toBeNull();
    expect(pasteLinkChoicesOf(view.state)).toEqual([]);
  });

  test("over selected text, links the text instead", () => {
    const { view, doc, select } = page();
    select(1, 4);
    paste(view, URL);
    expect(doc()).toBe(`doc(paragraph(link("See")))`);
    expect(pastedLinkOf(view.state)).toBeNull();
  });

  test("not in code, not for text with more than a link in it, and not without a choice to offer", () => {
    const code = page("<p><code>ab</code></p>");
    code.select(2);
    paste(code.view, URL);
    expect(pastedLinkOf(code.view.state)).toBeNull();
    const text = page();
    text.select(4);
    paste(text.view, `see ${URL}`);
    expect(pastedLinkOf(text.view.state)).toBeNull();
    paste(text.view, "javascript:alert(1)");
    expect(pastedLinkOf(text.view.state)).toBeNull();
    const none = page("<p>See</p>", []);
    none.select(4);
    paste(none.view, URL);
    expect(none.doc()).toBe(`doc(paragraph("See${URL}"))`);
  });

  test("another peer's edit before it moves it; one through it ends it", () => {
    const { view, select } = page();
    select(4);
    paste(view, URL);
    view.dispatch(addEffects(view.state.tr.insertText("> ", 1), remote.of(true)));
    expect(pastedLinkOf(view.state)).toEqual({ from: 6, to: 6 + URL.length, url: URL });
    view.dispatch(addEffects(view.state.tr.delete(8, 10), remote.of(true)));
    expect(pastedLinkOf(view.state)).toBeNull();
  });
});
