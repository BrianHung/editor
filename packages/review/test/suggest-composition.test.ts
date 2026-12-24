import { basicSetup } from "@editor-components/basic";
import { createState, mode, undo, union } from "@editor-components/core";
import { correctTransaction } from "@editor-components/core/binding";
import { history } from "@editor-components/extensions/history";
import { setup, tagged } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { suggestions } from "../src";
import { endComposition } from "../src/suggest";

const b = tagged(union(basicSetup(), suggestions()));

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

/** Paste `html` as the browser hands it over. */
function paste(view: ReturnType<typeof setup>["view"], html: string) {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  const clipboardData = { getData: (type: string) => (type === "text/html" ? html : ""), types: ["text/html"], files: [], items: [] };
  Object.defineProperty(event, "clipboardData", { value: clipboardData });
  view.dom.dispatchEvent(event);
}

// docs/api-conventions.md, Remote edits, rule 3: "One that returns false during IME composition
// breaks typing in Chinese, Japanese and Korean." The suggest mode's record once swapped a
// composing transaction for a selection-only one when it lands in a struck block: the composed
// text is in the DOM and never in the state.
test("suggest mode never refuses composition transactions", () => {
  // the suggest mode never refuses a transaction ProseMirror dispatches during composition
  current = setup(union(basicSetup(), suggestions({ generateId: () => "s" }), mode({ mode: "suggest" })), b.doc(b.p("hello world"), b.p("next")));
  const { view, select } = current;
  select(6);
  paste(view, "<p>one</p><p>two</p>");
  expect(view.state.doc.firstChild?.marks.map((m) => m.type.name)).toEqual(["deletion"]);
  const before = view.state.doc;
  select(3);
  // What ProseMirror dispatches for text an IME composed: marked with the composition's id.
  view.dispatch(view.state.tr.insertText("你", 3).setMeta("composition", 1));
  expect(view.state.doc.eq(before)).toBe(false);
});

test("IME text is recorded as a suggestion on composition end", async () => {
  // text an IME composed goes in as typed and is recorded once the composition ends, in a bare state given correctTransaction as in a view
  const extension = union(basicSetup(), suggestions({ generateId: () => "s" }), mode({ mode: "suggest" }));
  current = setup(extension, b.doc(b.p("hello")));
  const { view } = current;
  let bare = createState(extension, { content: b.doc(b.p("hello")) });
  view.dispatch(view.state.tr.insertText("你", 6).setMeta("composition", 1));
  bare = bare.apply(correctTransaction(bare, bare.tr.insertText("你", 6).setMeta("composition", 1)));
  expect(view.state.doc.textContent).toBe("hello你");
  expect(bare.doc.toString()).toBe(view.state.doc.toString());
  // The view ends it once it stops composing; a bare state, when given the end.
  await Promise.resolve();
  bare = bare.apply(correctTransaction(bare, endComposition(bare.tr)));
  const composed = view.state.doc.firstChild!.lastChild!;
  expect({ text: composed.text, marks: composed.marks.map((m) => m.type.name) }).toEqual({ text: "你", marks: ["insertion"] });
  expect(bare.doc.toString()).toBe(view.state.doc.toString());
});

// A peer's text beside what an IME composed outlives the composition's undo (audit 29 N4): the
// composition is an undo step of its own, so its record maps back over the peer's edit exactly.
test("undoing a composition is its own step", async () => {
  // an undo of a composition takes back only what was composed, in a step apart from the typing before it
  current = setup(union(basicSetup(), suggestions({ generateId: () => "s" }), mode({ mode: "suggest" }), history()), b.doc(b.p("hello")));
  const { view } = current;
  view.dispatch(view.state.tr.insertText("!", 6));
  view.dispatch(view.state.tr.insertText("你", 7).setMeta("composition", 1));
  await Promise.resolve();
  expect(view.state.doc.textContent).toBe("hello!你");
  undo(view.state, view.dispatch, view);
  expect(view.state.doc.textContent).toBe("hello!");
  undo(view.state, view.dispatch, view);
  expect(view.state.doc.textContent).toBe("hello");
});
