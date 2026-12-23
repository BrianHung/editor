import { StateEffect, union } from "@editor-components/core";
import { setup, type Tagged, tagged } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { afterEach, describe, expect, test } from "vitest";
import { doc } from "../src/doc";
import { paragraph } from "../src/paragraph";
import { link, type PasteLinkChoice } from "../src/link";
import { pageSetup } from "./setup";
import { remoteEffect } from "@editor-components/core/binding";

const b = tagged<"code">(pageSetup());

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
const page = (content: Tagged = b.doc(b.p("See")), choices = [shout]) =>
  (current = setup(union(pageSetup(), ...choices.map((choice) => link.pasteChoice.of(choice))), content));

/** Paste plain text as the browser hands it over; jsdom has no ClipboardEvent. Falls back to inserting it, as ProseMirror would. */
function paste(view: EditorView, text: string) {
  const event = Object.assign(new Event("paste"), { clipboardData: { getData: (type: string) => (type === "text/plain" ? text : "") } });
  // jsdom has no ClipboardEvent: the event has the one property handlers read.
  if (!view.someProp("handlePaste", (f) => f(view, event as unknown as ClipboardEvent, Slice.empty, false))) view.dispatch(view.state.tr.insertText(text));
}

const URL = "https://prosemirror.net/docs/";

describe("a pasted link", () => {
  test("goes in as a link and offers the extensions' choices", () => {
    // goes in as a link over no selection, mid-line too, and offers the choices extensions add, then keeping it
    const { view, doc, select } = page();
    select(4);
    paste(view, ` ${URL} `);
    expect(doc()).toBe(`doc(paragraph("See", link("${URL}")))`);
    expect(link.pastedOf(view.state)).toEqual({ from: 4, to: 4 + URL.length, url: URL });
    expect(view.state.selection.from).toBe(4 + URL.length);
    expect(link.pasteChoicesOf(view.state)).toEqual(["shout", "link"]);
  });

  test("a choice is its own undo step", () => {
    const { view, doc, select, press, run } = page();
    select(4);
    paste(view, URL);
    expect(run(link.pasteAs("shout"))).toBe(true);
    expect(doc()).toBe(`doc(paragraph("See${URL.toUpperCase()}"))`);
    expect(link.pastedOf(view.state)).toBeNull();
    press("Mod-z");
    expect(doc()).toBe(`doc(paragraph("See", link("${URL}")))`);
  });

  test('"link" keeps it and closes the menu', () => {
    const { view, doc, select, run, type } = page();
    select(4);
    paste(view, URL);
    run(link.pasteAs("link"));
    expect(link.pastedOf(view.state)).toBeNull();
    expect(doc()).toBe(`doc(paragraph("See", link("${URL}")))`);
    paste(view, URL);
    expect(link.pastedOf(view.state)).not.toBeNull();
    type("!");
    expect(link.pastedOf(view.state)).toBeNull();
    expect(link.pasteChoicesOf(view.state)).toEqual([]);
  });

  test("over selected text, links the text instead", () => {
    const { view, doc, select } = page();
    select(1, 4);
    paste(view, URL);
    expect(doc()).toBe(`doc(paragraph(link("See")))`);
    expect(link.pastedOf(view.state)).toBeNull();
  });

  test("not in code, mixed text, or without a choice", () => {
    // not in code, not for text with more than a link in it, and not without a choice to offer
    const code = page(b.doc(b.p(b.code("ab"))));
    code.select(2);
    paste(code.view, URL);
    expect(link.pastedOf(code.view.state)).toBeNull();
    const text = page();
    text.select(4);
    paste(text.view, `see ${URL}`);
    expect(link.pastedOf(text.view.state)).toBeNull();
    paste(text.view, "javascript:alert(1)");
    expect(link.pastedOf(text.view.state)).toBeNull();
    const none = page(b.doc(b.p("See")), []);
    none.select(4);
    paste(none.view, URL);
    expect(none.doc()).toBe(`doc(paragraph("See${URL}"))`);
  });

  test("a peer edit before it moves it; through it ends it", () => {
    const { view, select } = page();
    select(4);
    paste(view, URL);
    view.dispatch(StateEffect.add(view.state.tr.insertText("> ", 1), remoteEffect.of(true)));
    expect(link.pastedOf(view.state)).toEqual({ from: 6, to: 6 + URL.length, url: URL });
    view.dispatch(StateEffect.add(view.state.tr.delete(8, 10), remoteEffect.of(true)));
    expect(link.pastedOf(view.state)).toBeNull();
  });
});

describe("web addresses in pasted text", () => {
  /** Paste plain text through the view's own paste handling, as a browser's paste event goes. */
  const pasteEvent = (view: EditorView, text: string) => {
    const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: { types: ["text/plain"], files: [], items: [], getData: (type: string) => (type === "text/plain" ? text : "") },
    });
    view.dom.dispatchEvent(event);
  };

  test("become links without trailing punctuation, not in code", () => {
    // are links, as typed ones become with autolink: not their trailing punctuation, nor in code
    const { view, doc, select } = (current = setup(pageSetup(), b.doc(b.p("a"), b.pre("b"))));
    select(2);
    pasteEvent(view, " see https://example.com/a. or www.prosemirror.net");
    expect(doc()).toContain('paragraph("a see ", link("https://example.com/a"), ". or ", link("www.prosemirror.net"))');
    expect(view.state.doc.firstChild?.child(3).marks[0]?.attrs.href).toBe("https://www.prosemirror.net");
    select(view.state.doc.content.size - 1);
    pasteEvent(view, " https://example.com");
    expect(view.state.doc.lastChild?.textContent).toBe("b https://example.com");
    expect(doc()).not.toContain('link("https://example.com")');
  });

  test("are links inside quotes and lists too", () => {
    const { view } = (current = setup(pageSetup(), b.doc(b.p())));
    const html = "<blockquote><p>see https://a.com/</p></blockquote><ul><li><p>go www.b.org</p></li></ul><p>top https://c.com</p>";
    const event = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: { types: ["text/html"], files: [], items: [], getData: (type: string) => (type === "text/html" ? html : "") },
    });
    view.dom.dispatchEvent(event);
    const links: string[] = [];
    view.state.doc.descendants((node) => {
      const link = node.marks.find((mark) => mark.type.name === "link");
      if (link) links.push(link.attrs.href);
    });
    expect(links).toEqual(["https://a.com/", "https://www.b.org", "https://c.com"]);
  });

  test("stay text without autolink", () => {
    const { view, doc: outline, select } = (current = setup(union(doc(), paragraph(), link({ autolink: false })), b.doc(b.p("a"))));
    select(2);
    pasteEvent(view, " https://example.com/a");
    expect(outline()).toBe('doc(paragraph("a https://example.com/a"))');
  });
});

describe("typed links in parentheses", () => {
  // TRAILING_PUNCTUATION strips every `)` at the end, so a URL whose own parentheses close it (most of
  // Wikipedia's) is linked one character short. Only an unbalanced `)` is the sentence's.

  const hrefs = (ed: ReturnType<typeof setup>) => {
    const out: string[] = [];
    ed.view.state.doc.descendants((node) => {
      for (const mark of node.marks) if (mark.type.name === "link") out.push(mark.attrs.href);
    });
    return [...new Set(out)];
  };

  test("a typed URL that ends in its own `)` is linked whole", () => {
    const extension = pageSetup();
    const { doc, p } = tagged(extension);
    const ed = setup(extension, doc(p("<a>")));
    ed.type("see https://en.wikipedia.org/wiki/Rust_(programming_language) ");
    expect(hrefs(ed)).toEqual(["https://en.wikipedia.org/wiki/Rust_(programming_language)"]);
    ed.destroy();
  });

  test("a typed URL in parentheses still leaves the closing one out", () => {
    const extension = pageSetup();
    const { doc, p } = tagged(extension);
    const ed = setup(extension, doc(p("<a>")));
    ed.type("(see https://a.com/x) ");
    expect(hrefs(ed)).toEqual(["https://a.com/x"]);
    ed.destroy();
  });
});
