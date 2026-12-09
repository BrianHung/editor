import { getHTML, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import type { EditorView } from "prosemirror-view";
import { afterEach, describe, expect, test } from "vitest";
import {
  defineInvisibleCharacters,
  insertHardBreak,
  type InvisibleCharactersOptions,
  isInvisibleCharacters,
  setInvisibleCharacters,
  toggleInvisibleCharacters,
} from "../src";
import { defineBasicExtension } from "../src/basic";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const page = (content: string, options?: InvisibleCharactersOptions) =>
  (current = setup(union(defineBasicExtension(), defineInvisibleCharacters(options)), content));

/** Each drawn invisible character's kind, in document order. */
const kinds = (view: EditorView) => [...view.dom.querySelectorAll<HTMLElement>('[data-slot="editor-invisible-character"]')].map((el) => el.dataset.kind);

describe("invisible characters", () => {
  test("a space's ·, a line break's ¬ and a paragraph's ¶, as decorations", () => {
    const { view, run, select } = page("<p>a b c</p><p></p>");
    expect(kinds(view)).toEqual(["space", "space", "paragraph", "paragraph"]);
    select(4);
    run(insertHardBreak());
    expect(kinds(view)).toEqual(["space", "break", "space", "paragraph", "paragraph"]);
    expect(view.state.doc.textContent).toBe("a b c");
    expect(view.dom.querySelector('[data-kind="space"]')?.textContent).toBe(" ");
  });

  test("each block's ¶ is at its end, in headings and code too", () => {
    const { view } = page("<h1>T</h1><pre><code>x y</code></pre><ul><li><p>i</p></li></ul>");
    expect(kinds(view)).toEqual(["paragraph", "space", "paragraph", "paragraph"]);
  });

  test("edits redraw the blocks they touch and map the rest", () => {
    const { view, type, press, select } = page("<p>one</p><p>two three</p>");
    const second = view.dom.querySelectorAll('[data-kind="paragraph"]')[1];
    select(4);
    type(" more words");
    expect(kinds(view)).toEqual(["space", "space", "paragraph", "space", "paragraph"]);
    // The untouched block's ¶ is the same element: its decoration was mapped, not made again.
    expect(view.dom.querySelectorAll('[data-kind="paragraph"]')[1]).toBe(second);
    press("Enter");
    expect(kinds(view)).toEqual(["space", "space", "paragraph", "paragraph", "space", "paragraph"]);
    press("Backspace");
    expect(kinds(view)).toEqual(["space", "space", "paragraph", "space", "paragraph"]);
  });

  test("the decorations after a run of edits match a fresh draw", () => {
    const { view, type, press, select } = page("<p>a b</p><p>c</p>");
    select(2);
    type(" x y");
    press("Enter");
    type("z ");
    select(1, view.state.doc.content.size - 1);
    type("q r");
    const fresh = setup(union(defineBasicExtension(), defineInvisibleCharacters()), getHTML(view.state.doc));
    expect(kinds(view)).toEqual(kinds(fresh.view));
    fresh.destroy();
  });

  test("a command shows and hides them, and the option sets where they start", () => {
    const { view, run } = page("<p>a b</p>", { visible: false });
    expect(isInvisibleCharacters(view.state)).toBe(false);
    expect(kinds(view)).toEqual([]);
    run(toggleInvisibleCharacters());
    expect(isInvisibleCharacters(view.state)).toBe(true);
    expect(kinds(view)).toEqual(["space", "paragraph"]);
    run(setInvisibleCharacters(false));
    expect(kinds(view)).toEqual([]);
  });

  test("the commands don't apply without the extension", () => {
    const { view } = (current = setup(defineBasicExtension(), "<p>a</p>"));
    expect(toggleInvisibleCharacters()(view.state)).toBe(false);
    expect(isInvisibleCharacters(view.state)).toBe(false);
  });
});
