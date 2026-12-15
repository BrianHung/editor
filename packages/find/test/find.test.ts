import { defineMode, union } from "@editor-components/core";
import { undo } from "@editor-components/extensions/history";
import { defineBasicExtension } from "@editor-components/basic";
import { defineSuggestions } from "@editor-components/review";
import { collabPeers, setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import {
  closeFind,
  defineFind,
  findNext,
  findOf,
  findPrev,
  openFind,
  openFindWith,
  replaceAllMatches,
  replaceMatch,
  setFindQuery,
  setFindReplacement,
} from "../src";

let current: ReturnType<typeof setup> | undefined;
const editor = (content: string) => (current = setup(union(defineBasicExtension(), defineFind()), content));
afterEach(() => current?.destroy());

/** The text of each match, and of the current one. */
const found = (state: Parameters<typeof findOf>[0]) => {
  const { matches, current } = findOf(state);
  const text = (m: { from: number; to: number }) => state.doc.textBetween(m.from, m.to);
  return { all: matches.map(text), current: matches[current] ? text(matches[current]) : null };
};

test("matches are marked in the text, and next and previous wrap around", () => {
  const { view, run, press } = editor("<p>one cat, two Cats</p><p>a catalog</p>");
  expect(press("Mod-f")).toBe(true);
  run(setFindQuery("cat"));
  expect(found(view.state)).toEqual({ all: ["cat", "Cat", "cat"], current: "cat" });
  expect(view.dom.querySelectorAll(".ProseMirror-search-match, .ProseMirror-active-search-match")).toHaveLength(3);
  expect(view.dom.querySelector(".ProseMirror-active-search-match")?.textContent).toBe("cat");

  run(findPrev);
  expect(findOf(view.state).current).toBe(2);
  run(findNext);
  expect(findOf(view.state).current).toBe(0);

  // Escape closes find, leaves the match selected, and takes the marks away; the query stays.
  run(findNext);
  expect(press("Escape")).toBe(true);
  expect(view.state.doc.textBetween(view.state.selection.from, view.state.selection.to)).toBe("Cat");
  expect(view.dom.querySelector(".ProseMirror-search-match")).toBeNull();
  expect(findOf(view.state)).toMatchObject({ open: false, query: "cat", matches: [] });
});

test("case, whole word and regular expression options", () => {
  const { view, run } = editor("<p>Cat cat catalog c4t</p>");
  run(openFindWith("cat"));
  expect(found(view.state).all).toEqual(["Cat", "cat", "cat"]);
  run(setFindQuery("cat", { caseSensitive: true }));
  expect(found(view.state).all).toEqual(["cat", "cat"]);
  run(setFindQuery("cat", { wholeWord: true }));
  expect(found(view.state).all).toEqual(["cat"]);
  run(setFindQuery("c\\wt", { caseSensitive: false, wholeWord: false, regex: true }));
  expect(found(view.state).all).toEqual(["Cat", "cat", "cat", "c4t"]);
  run(setFindQuery("c(", {}));
  expect(findOf(view.state)).toMatchObject({ matches: [], error: expect.any(String) });
});

test("replace all is one change that one undo takes back, and fills in groups", () => {
  const { view, run, doc } = editor("<p>2024-01-05 and 2025-12-31</p>");
  run(openFind);
  run(setFindQuery("(\\d{4})-(\\d\\d)-(\\d\\d)", { regex: true }));
  expect(findOf(view.state).matches).toHaveLength(2);
  run(setFindReplacement("$3/$2/$1"));
  // Choosing the replacement moves nothing.
  expect(findOf(view.state)).toMatchObject({ replacement: "$3/$2/$1", current: 0 });
  run(replaceAllMatches);
  expect(view.state.doc.textContent).toBe("05/01/2024 and 31/12/2025");
  expect(findOf(view.state).matches).toHaveLength(0);
  run(undo);
  expect(doc()).toBe('doc(paragraph("2024-01-05 and 2025-12-31"))');
});

test("matches follow edits, and replacing selects the next", () => {
  const { view, run, select } = editor("<p>red fish</p><p>blue fish</p><p>old fish</p>");
  run(openFindWith("fish"));
  run(findNext);
  expect(findOf(view.state).current).toBe(1);

  // Typing in another paragraph makes a new match; breaking one leaves it out.
  select(1);
  view.dispatch(view.state.tr.insertText("fish "));
  expect(found(view.state).all).toEqual(["fish", "fish", "fish", "fish"]);
  const { from } = findOf(view.state).matches[3]!;
  view.dispatch(view.state.tr.insertText("-", from + 2));
  expect(found(view.state).all).toEqual(["fish", "fish", "fish"]);

  // With no match selected, Replace selects the next; then it replaces it and selects the one after.
  run(setFindReplacement("cod"));
  run(replaceMatch);
  expect(findOf(view.state).current).toBe(1);
  run(replaceMatch);
  expect(view.state.doc.textContent).toBe("fish red codblue fishold fi-sh");
  expect(found(view.state).current).toBe("fish");
  run(closeFind);
});

test("another peer's edit moves the matches with the text, and the current match stays current", () => {
  const { peers, sync } = collabPeers("<p>one fish, two fish</p>", {
    ada: union(defineBasicExtension(), defineFind()),
    bob: union(defineBasicExtension(), defineFind()),
  });
  const [ada, bob] = peers as [(typeof peers)[0], (typeof peers)[0]];
  for (const command of [openFindWith("fish"), findNext]) command(ada.state, (tr) => ada.edit(() => tr));
  bob.edit((state) => state.tr.insertText("red fish, ", 1));
  sync();
  expect(found(ada.state)).toEqual({ all: ["fish", "fish", "fish"], current: "fish" });
  const { matches, current } = findOf(ada.state);
  expect(ada.state.doc.textBetween(matches[current]!.from - 4, matches[current]!.to)).toBe("two fish");
});

test("a match selected while the text lacks focus is scrolled clear of its scroller's scroll padding", () => {
  const { view, run } = editor("<p>one cat</p>");
  const scroller = view.dom.parentElement as HTMLElement;
  const scrolled: Element[] = [];
  const before = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this);
  };
  try {
    // Unscrolled, everything sits at 0 in jsdom, inside a window of no height: in view.
    run(openFindWith("cat"));
    expect(scrolled).toEqual([]);
    run(closeFind);
    // In a scroller whose padding a find bar keeps, the same match is under the bar.
    scroller.style.overflowY = "auto";
    scroller.style.scrollPaddingTop = "40px";
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1)));
    run(openFindWith("cat"));
    expect(scrolled.map((el) => el.textContent)).toEqual(["cat"]);
  } finally {
    Element.prototype.scrollIntoView = before;
  }
});

test("in the suggest mode, a replaced match is struck out and no longer found, so Replace moves on", () => {
  current = setup(union(defineBasicExtension(), defineFind(), defineSuggestions(), defineMode({ mode: "suggest" })), "<p>cat cat</p>");
  const { run, view } = current;
  run(openFindWith("cat"));
  run(setFindReplacement("dog"));
  run(replaceMatch);
  expect(found(view.state).all).toEqual(["cat"]);
  run(replaceMatch);
  expect(found(view.state).all).toEqual([]);
  expect(run(replaceMatch)).toBe(false);
  expect(view.state.doc.textContent).toBe("catdog catdog");
});
