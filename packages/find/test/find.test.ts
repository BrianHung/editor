import { mode, requestMeasure, undo, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { suggestions } from "@editor-components/review";
import { collabPeers, setup, tagged } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { find, findOf } from "../src";

const b = tagged(union(basicSetup(), find()));

let current: ReturnType<typeof setup> | undefined;
const editor = (content: Parameters<typeof setup>[1]) => (current = setup(union(basicSetup(), find()), content));
afterEach(() => current?.destroy());

/** The text of each match, and of the current one. */
const found = (state: Parameters<typeof findOf>[0]) => {
  const { matches, current } = findOf(state);
  const text = (m: { from: number; to: number }) => state.doc.textBetween(m.from, m.to);
  return { all: matches.map(text), current: matches[current] ? text(matches[current]) : null };
};

test("matches are marked; next and previous wrap", () => {
  const { view, run, press } = editor(b.doc(b.p("one cat, two Cats"), b.p("a catalog")));
  expect(press("Mod-f")).toBe(true);
  run(find.setQuery("cat"));
  expect(found(view.state)).toEqual({ all: ["cat", "Cat", "cat"], current: "cat" });
  expect(view.dom.querySelectorAll(".ProseMirror-search-match, .ProseMirror-active-search-match")).toHaveLength(3);
  expect(view.dom.querySelector(".ProseMirror-active-search-match")?.textContent).toBe("cat");

  run(find.previous);
  expect(findOf(view.state).current).toBe(2);
  run(find.next);
  expect(findOf(view.state).current).toBe(0);

  // Escape closes find, leaves the match selected, and takes the marks away; the query stays.
  run(find.next);
  expect(press("Escape")).toBe(true);
  expect(view.state.doc.textBetween(view.state.selection.from, view.state.selection.to)).toBe("Cat");
  expect(view.dom.querySelector(".ProseMirror-search-match")).toBeNull();
  expect(findOf(view.state)).toMatchObject({ open: false, query: "cat", matches: [] });
});

test("case, whole word and regular expression options", () => {
  const { view, run } = editor(b.doc(b.p("Cat cat catalog c4t")));
  run(find.openWith("cat"));
  expect(found(view.state).all).toEqual(["Cat", "cat", "cat"]);
  run(find.setQuery("cat", { caseSensitive: true }));
  expect(found(view.state).all).toEqual(["cat", "cat"]);
  run(find.setQuery("cat", { wholeWord: true }));
  expect(found(view.state).all).toEqual(["cat"]);
  run(find.setQuery("c\\wt", { caseSensitive: false, wholeWord: false, regexp: true }));
  expect(found(view.state).all).toEqual(["Cat", "cat", "cat", "c4t"]);
  run(find.setQuery("c(", {}));
  expect(findOf(view.state)).toMatchObject({ matches: [], error: expect.any(String) });
});

test("replace all is one undoable change with groups", () => {
  const { view, run, doc } = editor(b.doc(b.p("2024-01-05 and 2025-12-31")));
  run(find.open);
  run(find.setQuery("(\\d{4})-(\\d\\d)-(\\d\\d)", { regexp: true }));
  expect(findOf(view.state).matches).toHaveLength(2);
  run(find.setReplacement("$3/$2/$1"));
  // Choosing the replacement moves nothing.
  expect(findOf(view.state)).toMatchObject({ replacement: "$3/$2/$1", current: 0 });
  run(find.replaceAll);
  expect(view.state.doc.textContent).toBe("05/01/2024 and 31/12/2025");
  expect(findOf(view.state).matches).toHaveLength(0);
  run(undo);
  expect(doc()).toBe('doc(paragraph("2024-01-05 and 2025-12-31"))');
});

test("matches follow edits, and replacing selects the next", () => {
  const { view, run, select } = editor(b.doc(b.p("red fish"), b.p("blue fish"), b.p("old fish")));
  run(find.openWith("fish"));
  run(find.next);
  expect(findOf(view.state).current).toBe(1);

  // Typing in another paragraph makes a new match; breaking one leaves it out.
  select(1);
  view.dispatch(view.state.tr.insertText("fish "));
  expect(found(view.state).all).toEqual(["fish", "fish", "fish", "fish"]);
  const { from } = findOf(view.state).matches[3]!;
  view.dispatch(view.state.tr.insertText("-", from + 2));
  expect(found(view.state).all).toEqual(["fish", "fish", "fish"]);

  // With no match selected, Replace selects the next; then it replaces it and selects the one after.
  run(find.setReplacement("cod"));
  run(find.replace);
  expect(findOf(view.state).current).toBe(1);
  run(find.replace);
  expect(view.state.doc.textContent).toBe("fish red codblue fishold fi-sh");
  expect(found(view.state).current).toBe("fish");
  run(find.close);
});

test("peer edits move matches and keep the current one", () => {
  // another peer's edit moves the matches with the text, and the current match stays current
  const { peers, sync } = collabPeers(({ doc, p }) => doc(p("one fish, two fish")), {
    ada: union(basicSetup(), find()),
    bob: union(basicSetup(), find()),
  });
  const [ada, bob] = peers as [(typeof peers)[0], (typeof peers)[0]];
  for (const command of [find.openWith("fish"), find.next]) command(ada.state, (tr) => ada.edit(() => tr));
  bob.edit((state) => state.tr.insertText("red fish, ", 1));
  sync();
  expect(found(ada.state)).toEqual({ all: ["fish", "fish", "fish"], current: "fish" });
  const { matches, current } = findOf(ada.state);
  expect(ada.state.doc.textBetween(matches[current]!.from - 4, matches[current]!.to)).toBe("two fish");
});

test("a match scrolls clear of the scroller's padding", () => {
  // a match selected while the text lacks focus is scrolled clear of its scroller's scroll padding
  const { view, run } = editor(b.doc(b.p("one cat")));
  const scroller = view.dom.parentElement as HTMLElement;
  const scrolled: Element[] = [];
  const before = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this);
  };
  try {
    // Unscrolled, everything sits at 0 in jsdom, inside a window of no height: in view.
    run(find.openWith("cat"));
    requestMeasure.flush(view);
    expect(scrolled).toEqual([]);
    run(find.close);
    // In a scroller whose padding a find bar keeps, the same match is under the bar.
    scroller.style.overflowY = "auto";
    scroller.style.scrollPaddingTop = "40px";
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
    run(find.openWith("cat"));
    expect(scrolled).toEqual([]);
    requestMeasure.flush(view);
    expect(scrolled.map((el) => el.textContent)).toEqual(["cat"]);
  } finally {
    Element.prototype.scrollIntoView = before;
  }
});

test("in suggest mode a replaced match is struck and skipped", () => {
  // in the suggest mode, a replaced match is struck out and no longer found, so Replace moves on
  current = setup(union(basicSetup(), find(), suggestions(), mode({ mode: "suggest" })), ({ doc, p }) => doc(p("cat cat")));
  const { run, view } = current;
  run(find.openWith("cat"));
  run(find.setReplacement("dog"));
  run(find.replace);
  expect(found(view.state).all).toEqual(["cat"]);
  run(find.replace);
  expect(found(view.state).all).toEqual([]);
  expect(run(find.replace)).toBe(false);
  expect(view.state.doc.textContent).toBe("catdog catdog");
});
