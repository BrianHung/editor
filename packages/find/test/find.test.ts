import { union } from "@editor-components/core";
import { defineBasicExtension, undo } from "@editor-components/extensions";
import { afterEach, expect, test } from "vitest";
import { closeFind, compileQuery, defineFind, findNext, findPrevious, findState, openFind, replaceAll, replaceCurrent, setFindQuery } from "../src";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const editor = (content: string) => (current = setup(union(defineBasicExtension(), defineFind()), content));
afterEach(() => current?.destroy());

/** The text of each match, and of the current one. */
const found = (state: Parameters<typeof findState>[0]) => {
  const { matches, current } = findState(state);
  const text = (m: { from: number; to: number }) => state.doc.textBetween(m.from, m.to);
  return { all: matches.map(text), current: matches[current] ? text(matches[current]) : null };
};

test("matches are marked in the text, and next and previous wrap around", () => {
  const { view, run, press } = editor("<p>one cat, two Cats</p><p>a catalog</p>");
  expect(press("Mod-f")).toBe(true);
  run(setFindQuery("cat"));
  expect(found(view.state)).toEqual({ all: ["cat", "Cat", "cat"], current: "cat" });
  expect(view.dom.querySelectorAll("[data-find-match]")).toHaveLength(3);
  expect(view.dom.querySelector("[data-find-current]")?.textContent).toBe("cat");

  run(findPrevious());
  expect(findState(view.state).current).toBe(2);
  run(findNext());
  expect(findState(view.state).current).toBe(0);

  // Escape closes find, selects where it was, and takes the marks away; the query stays.
  run(findNext());
  expect(press("Escape")).toBe(true);
  expect(view.state.doc.textBetween(view.state.selection.from, view.state.selection.to)).toBe("Cat");
  expect(view.dom.querySelector("[data-find-match]")).toBeNull();
  expect(findState(view.state)).toMatchObject({ open: false, query: "cat", matches: [] });
});

test("case, whole word and regular expression options", () => {
  const { view, run } = editor("<p>Cat cat catalog c4t</p>");
  run(openFind("cat"));
  expect(found(view.state).all).toEqual(["Cat", "cat", "cat"]);
  run(setFindQuery("cat", { caseSensitive: true }));
  expect(found(view.state).all).toEqual(["cat", "cat"]);
  run(setFindQuery("cat", { wholeWord: true }));
  expect(found(view.state).all).toEqual(["cat"]);
  run(setFindQuery("c\\wt", { caseSensitive: false, wholeWord: false, regex: true }));
  expect(found(view.state).all).toEqual(["Cat", "cat", "cat", "c4t"]);
  run(setFindQuery("c(", {}));
  expect(findState(view.state)).toMatchObject({ matches: [], error: expect.any(String) });
});

test("replace all is one change that one undo takes back, and fills in groups", () => {
  const { view, run, doc } = editor("<p>2024-01-05 and 2025-12-31</p>");
  run(openFind());
  run(setFindQuery("(\\d{4})-(\\d\\d)-(\\d\\d)", { regex: true }));
  expect(findState(view.state).matches).toHaveLength(2);
  run(replaceAll("$3/$2/$1"));
  expect(view.state.doc.textContent).toBe("05/01/2024 and 31/12/2025");
  expect(findState(view.state).matches).toHaveLength(0);
  run(undo());
  expect(doc()).toBe('doc(paragraph("2024-01-05 and 2025-12-31"))');
});

test("matches stay right through edits, and replacing moves to the next", () => {
  const { view, run, select } = editor("<p>red fish</p><p>blue fish</p><p>old fish</p>");
  run(openFind("fish"));
  run(findNext());
  expect(found(view.state).current).toBe("fish");
  expect(findState(view.state).current).toBe(1);

  // Typing in another paragraph moves the matches after it, and makes a new one.
  select(1);
  view.dispatch(view.state.tr.insertText("fish "));
  expect(found(view.state).all).toEqual(["fish", "fish", "fish", "fish"]);
  expect(findState(view.state).current).toBe(2);
  // Breaking a match leaves it out.
  const { from } = findState(view.state).matches[3]!;
  view.dispatch(view.state.tr.insertText("-", from + 2));
  expect(found(view.state).all).toEqual(["fish", "fish", "fish"]);

  run(replaceCurrent("cod"));
  expect(view.state.doc.textContent).toBe("fish red fishblue codold fi-sh");
  expect(findState(view.state).current).toBe(0);
  run(closeFind());
});

test("a regex may escape punctuation that isn't syntax, as most regex flavours allow", () => {
  const options = { regex: true, caseSensitive: false, wholeWord: false };
  expect(compileQuery("a\\-b\\:", options).pattern?.test("a-b:")).toBe(true);
  expect(compileQuery("[a\\-z]", options).pattern?.test("-")).toBe(true);
});
