import { union } from "@editor-components/core";
import { htmlOf } from "@editor-components/core/serialize";
import { setup, type Tagged, tagged } from "@editor-components/test-utils";
import { Fragment } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { insertHardBreak } from "../src/hard-break/commands";
import { invisibleCharacters, type InvisibleCharactersOptions } from "../src/invisible-characters";
import { basicSetup } from "@editor-components/basic";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => {
  current?.destroy();
  vi.useRealTimers();
});
const { doc: d, p, h1, pre, ul, li } = tagged(union(basicSetup(), invisibleCharacters()));
const page = (content: string | Tagged, options?: InvisibleCharactersOptions) => (current = setup(union(basicSetup(), invisibleCharacters(options)), content));

/** The indexes of the paragraphs whose ¶ is drawn. */
const drawn = (view: EditorView) => [...view.dom.querySelectorAll("p")].flatMap((p, i) => (p.querySelector('[data-kind="paragraph"]') ? [i] : []));

/** Each drawn invisible character's kind, in document order. */
const kinds = (view: EditorView) => [...view.dom.querySelectorAll<HTMLElement>('[data-slot="editor-invisible-character"]')].map((el) => el.dataset.kind);

describe("invisible characters", () => {
  test("spaces, line breaks and paragraphs get marks", () => {
    const { view, run, select } = page(d(p("a b c"), p()));
    expect(kinds(view)).toEqual(["space", "space", "paragraph", "paragraph"]);
    select(4);
    run(insertHardBreak);
    expect(kinds(view)).toEqual(["space", "break", "space", "paragraph", "paragraph"]);
    expect(view.state.doc.textContent).toBe("a b c");
    expect(view.dom.querySelector('[data-kind="space"]')?.textContent).toBe(" ");
  });

  test("each block's ¶ is at its end, in headings and code too", () => {
    const { view } = page(d(h1("T"), pre("x y"), ul(li(p("i")))));
    expect(kinds(view)).toEqual(["paragraph", "space", "paragraph", "paragraph"]);
  });

  test("edits redraw the blocks they touch and map the rest", () => {
    const { view, type, press, select } = page(d(p("one"), p("two three")));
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
    const { view, type, press, select } = page(d(p("a b"), p("c")));
    select(2);
    type(" x y");
    press("Enter");
    type("z ");
    select(1, view.state.doc.content.size - 1);
    type("q r");
    const fresh = setup(union(basicSetup(), invisibleCharacters()), htmlOf(view.state.doc));
    expect(kinds(view)).toEqual(kinds(fresh.view));
    fresh.destroy();
  });

  test("a command toggles them; the option sets the start", () => {
    const { view, run } = page(d(p("a b")), { visible: false });
    expect(invisibleCharacters.isVisible(view.state)).toBe(false);
    expect(kinds(view)).toEqual([]);
    run(invisibleCharacters.toggle);
    expect(invisibleCharacters.isVisible(view.state)).toBe(true);
    expect(kinds(view)).toEqual(["space", "paragraph"]);
    run(invisibleCharacters.set(false));
    expect(kinds(view)).toEqual([]);
  });

  test("a whole-document peer rewrite redraws one block", () => {
    // another peer's edit that rewrites the whole document, as y-prosemirror's do, redraws only the block it changed
    const { view } = page(d(p("a b"), p("c d")));
    const [first] = view.dom.querySelectorAll('[data-kind="paragraph"]');
    const { doc, schema } = view.state;
    const second = doc.child(1);
    view.dispatch(
      view.state.tr.replaceWith(0, doc.content.size, doc.content.replaceChild(1, second.copy(second.content.append(Fragment.from(schema.text(" e")))))),
    );
    expect(kinds(view)).toEqual(["space", "paragraph", "space", "space", "paragraph"]);
    expect(view.dom.querySelectorAll('[data-kind="paragraph"]')[0]).toBe(first);
  });

  test("a change of marks only maps them", () => {
    const { view } = page(d(p("a b c")));
    const end = view.dom.querySelector('[data-kind="paragraph"]');
    const { strong } = view.state.schema.marks;
    if (!strong) throw new Error("The basic extension has no strong mark");
    view.dispatch(view.state.tr.addMark(1, 4, strong.create()));
    expect(kinds(view)).toEqual(["space", "space", "paragraph"]);
    expect(view.dom.querySelector('[data-kind="paragraph"]')).toBe(end);
  });

  describe("a long document", () => {
    // 300 paragraphs of 48 characters, 10 of them spaces, each 50 positions long: 15,000 in all, past the few
    // screens drawn before the editor measures.
    const line = (i: number) => `line ${String(i).padStart(3, "0")} of a long document, in a few more words`;
    const long = Array.from({ length: 300 }, (_, i) => `<p>${line(i)}</p>`).join("");
    const frame = () => vi.advanceTimersToNextFrame();
    beforeEach(() => void vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] }));

    test("draws its start at once, all of it if unmeasurable", async () => {
      // draws its start at once, and all of it once a frame shows it can't measure what is on screen
      const { view } = page(long);
      expect(line(0)).toHaveLength(48);
      const total = 300 * 11;
      expect(kinds(view).length).toBeLessThan(total);
      frame();
      expect(kinds(view)).toHaveLength(total);
    });

    test("draws the visible screen and one either side", async () => {
      const { view } = page(long);
      const size = view.state.doc.content.size;
      // A window 500px tall over an editor 15,000px tall, with 1px of it a position.
      Object.defineProperty(window, "innerHeight", { value: 500, configurable: true });
      let scrolled = 0;
      view.dom.getBoundingClientRect = () => {
        const top = -scrolled;
        return { x: 0, y: top, top, left: 0, width: 600, height: 15_000, right: 600, bottom: top + 15_000, toJSON: () => ({}) };
      };
      view.posAtCoords = ({ top }) => ({ pos: Math.min(size, Math.round(scrolled + top)), inside: -1, affinity: 0 });
      const paragraphs = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
      // On screen are positions 1 to 499, inside the first 10,000 drawn before measuring: no redraw.
      frame();
      expect(drawn(view)).toEqual(paragraphs(0, 199));
      // Then 12,001 to 12,499 (paragraphs 240 to 249), past them: 2,000 more either side are drawn.
      scrolled = 12_000;
      window.dispatchEvent(new Event("scroll"));
      frame();
      expect(drawn(view)).toEqual(paragraphs(200, 289));
      // Back up a little, still inside what is drawn: nothing moves.
      scrolled = 11_000;
      window.dispatchEvent(new Event("scroll"));
      frame();
      expect(drawn(view)).toEqual(paragraphs(200, 289));
    });
  });

  test("the commands don't apply without the extension", () => {
    const { view } = (current = setup(basicSetup(), d(p("a"))));
    expect(invisibleCharacters.toggle(view.state)).toBe(false);
    expect(invisibleCharacters.isVisible(view.state)).toBe(false);
  });
});
