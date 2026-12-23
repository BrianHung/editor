import { StateEffect, union } from "@editor-components/core";

import { basicSetup } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { type Collaborator, collaborationCursors } from "../src";
import { remoteEffect } from "@editor-components/core/binding";

let current: ReturnType<typeof setup> | undefined;
const editor = (content: Parameters<typeof setup>[1], idleAfter?: number) =>
  (current = setup(union(basicSetup(), collaborationCursors({ idleAfter })), content));
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  current?.destroy();
  vi.useRealTimers();
});

const ada: Collaborator = { id: "ada", name: "Ada", color: "#2383e2" };
const grace: Collaborator = { id: "grace", name: "Grace", color: "#d44c47" };

const carets = (dom: HTMLElement) =>
  [...dom.querySelectorAll<HTMLElement>("[data-slot=collaborator-caret]")].map((caret) => ({
    id: caret.dataset.collaborator,
    name: caret.querySelector("[data-slot=collaborator-label]")?.textContent,
    color: caret.style.getPropertyValue("--editor-collab-color"),
    hidden: caret.getAttribute("aria-hidden"),
    idle: caret.hasAttribute("data-idle"),
  }));

test("each person gets a named caret and selection highlight", () => {
  // a caret with a name and color for each person, and their selection highlighted; the document is untouched
  const { view, run } = editor(({ doc, p }) => doc(p("Hello world")));
  const before = view.state.doc;
  run(
    collaborationCursors.set([
      { ...ada, anchor: 1, head: 6 },
      { ...grace, anchor: 7, head: 7 },
    ]),
  );

  expect(view.state.doc).toBe(before);
  expect(carets(view.dom)).toEqual([
    { id: "ada", name: "Ada", color: "#2383e2", hidden: "true", idle: false },
    { id: "grace", name: "Grace", color: "#d44c47", hidden: "true", idle: false },
  ]);
  // Ada's caret is at the end of "Hello", which she selected; Grace has a caret and no selection.
  const selections = [...view.dom.querySelectorAll<HTMLElement>("[data-collaborator-selection]")];
  expect(selections.map((s) => [s.dataset.collaborator, s.textContent])).toEqual([["ada", "Hello"]]);
  expect(selections[0]!.style.getPropertyValue("--editor-collab-color")).toBe("#2383e2");
  expect(view.posAtDOM(view.dom.querySelector("[data-slot=collaborator-caret][data-collaborator=grace]")!, 0)).toBe(7);

  // Someone without a position is here, with no caret.
  run(collaborationCursors.set([ada]));
  expect(collaborationCursors.collaboratorsOf(view.state)).toEqual([ada]);
  expect(carets(view.dom)).toEqual([]);
});

test("cursors move with an edit made before them", () => {
  const { view, run, select, type } = editor(({ doc, p }) => doc(p("Hello world")));
  run(collaborationCursors.set([{ ...ada, anchor: 7, head: 12 }]));

  select(1);
  type("Oh, ");
  expect(collaborationCursors.collaboratorsOf(view.state)).toEqual([{ ...ada, anchor: 11, head: 16 }]);
  expect(view.dom.querySelector("[data-collaborator-selection]")?.textContent).toBe("world");
  expect(view.posAtDOM(view.dom.querySelector("[data-slot=collaborator-caret]")!, 0)).toBe(16);
});

test("whole-document replacement moves cursors only where changed", () => {
  // a binding that replaces the whole document on a remote keystroke (y-prosemirror) moves cursors only where it changed
  const { view, run } = editor(({ doc, p }) => doc(p("Hello world"), p("again")));
  run(
    collaborationCursors.set([
      { ...ada, anchor: 7, head: 12 },
      { ...grace, anchor: 16, head: 16 },
    ]),
  );
  // Another peer typed "Oh, " at the start; the binding writes the whole document it now has.
  const after = view.state.apply(view.state.tr.insertText("Oh, ", 1)).doc;
  view.dispatch(StateEffect.add(view.state.tr.replaceWith(0, view.state.doc.content.size, after.content), remoteEffect.of(true)));
  expect(collaborationCursors.collaboratorsOf(view.state)).toEqual([
    { ...ada, anchor: 11, head: 16 },
    { ...grace, anchor: 20, head: 20 },
  ]);
  expect(view.dom.querySelector("[data-collaborator-selection]")?.textContent).toBe("world");
  expect([...view.dom.querySelectorAll("[data-slot=collaborator-caret]")].map((caret) => view.posAtDOM(caret, 0))).toEqual([16, 20]);
});

test("a name hides when its person rests and shows when they move", () => {
  const { view, run } = editor(({ doc, p }) => doc(p("Hello world")), 1000);
  run(collaborationCursors.set([{ ...ada, anchor: 2, head: 2 }]));
  expect(carets(view.dom)[0]!.idle).toBe(false);

  vi.advanceTimersByTime(1000);
  expect(carets(view.dom)[0]!.idle).toBe(true);
  // The same place again is no move.
  run(collaborationCursors.set([{ ...ada, anchor: 2, head: 2 }]));
  expect(carets(view.dom)[0]!.idle).toBe(true);

  run(collaborationCursors.set([{ ...ada, anchor: 3, head: 3 }]));
  expect(carets(view.dom)[0]!.idle).toBe(false);
  vi.advanceTimersByTime(999);
  expect(carets(view.dom)[0]!.idle).toBe(false);
  vi.advanceTimersByTime(1);
  expect(carets(view.dom)[0]!.idle).toBe(true);
});

test("drawing a caret reads idleness without searching", () => {
  // drawing a caret only reads who is idle: the timers start where the plugin hears of a move, and marking searches nothing
  const { view, run, type, select } = editor(({ doc, p }) => doc(p("Hello world")), 1000);
  run(collaborationCursors.set([{ ...ada, anchor: 7, head: 7 }]));
  expect(vi.getTimerCount()).toBe(1);
  // Typing before the caret draws it again, as a new widget: no timer, no move.
  select(1);
  type("Oh ");
  expect(vi.getTimerCount()).toBe(1);
  const search = vi.spyOn(view.dom, "querySelectorAll");
  vi.advanceTimersByTime(1000);
  expect(search).not.toHaveBeenCalled();
  search.mockRestore();
  expect(carets(view.dom)[0]!.idle).toBe(true);
});

test("two editors keep their own idle timers", () => {
  // two editors made from one extension each keep their own timers: destroying one leaves the other's names hiding
  const extension = union(basicSetup(), collaborationCursors({ idleAfter: 1000 }));
  const a = setup(extension, ({ doc, p }) => doc(p("Hello world")));
  const b = (current = setup(extension, ({ doc, p }) => doc(p("Hello world"))));
  a.run(collaborationCursors.set([{ ...ada, anchor: 2, head: 2 }]));
  b.run(collaborationCursors.set([{ ...ada, anchor: 3, head: 3 }]));
  a.destroy();
  expect(carets(b.view.dom)[0]!.idle).toBe(false);
  vi.advanceTimersByTime(1000);
  expect(carets(b.view.dom)[0]!.idle).toBe(true);
});

test("past-end positions clamp; a leaving person takes their caret", () => {
  const { view, run } = editor(({ doc, p }) => doc(p("Hi")));
  run(
    collaborationCursors.set([
      { ...ada, anchor: 1, head: 99 },
      { ...grace, anchor: 1, head: 1 },
    ]),
  );
  expect(collaborationCursors.collaboratorsOf(view.state)?.map((c) => c.head)).toEqual([view.state.doc.content.size, 1]);
  run(collaborationCursors.set([{ ...grace, anchor: 1, head: 1 }]));
  expect(carets(view.dom).map((c) => c.id)).toEqual(["grace"]);
});

test("collaborationCursors.set needs the extension", () => {
  const plain = (current = setup(basicSetup(), ({ doc, p }) => doc(p("Hi"))));
  expect(collaborationCursors.set([ada])(plain.view.state)).toBe(false);
  expect(collaborationCursors.collaboratorsOf(plain.view.state)).toBeNull();
});

test("a cursor moved by an edit doesn't show its name", () => {
  // an edit that moves a cursor along doesn't show the name: only a cursor its person moves does
  const { view, run, select, type } = editor(({ doc, p }) => doc(p("Hello world")), 1000);
  run(collaborationCursors.set([{ ...ada, anchor: 7, head: 7 }]));
  vi.advanceTimersByTime(1000);
  expect(carets(view.dom)[0]!.idle).toBe(true);
  select(1);
  type("Oh, ");
  expect(carets(view.dom)[0]!.idle).toBe(true);
  run(collaborationCursors.set([{ ...ada, anchor: 12, head: 12 }]));
  expect(carets(view.dom)[0]!.idle).toBe(false);
});

test("two editors keep their own activity", () => {
  // two editors from one extension each have their own activity: a person moving in one shows their name there alone
  const extension = union(basicSetup(), collaborationCursors({ idleAfter: 1000 }));
  const a = setup(extension, ({ doc, p }) => doc(p("Hello world")));
  const b = (current = setup(extension, ({ doc, p }) => doc(p("Hello world"))));
  a.run(collaborationCursors.set([{ ...ada, anchor: 2, head: 2 }]));
  b.run(collaborationCursors.set([{ ...ada, anchor: 2, head: 2 }]));
  vi.advanceTimersByTime(1000);
  a.run(collaborationCursors.set([{ ...ada, anchor: 3, head: 3 }]));
  expect(carets(a.view.dom)[0]!.idle).toBe(false);
  expect(carets(b.view.dom)[0]!.idle).toBe(true);
  a.destroy();
});

test("two editors from one extension each draw their own people", () => {
  const extension = union(basicSetup(), collaborationCursors());
  const a = setup(extension, ({ doc, p }) => doc(p("Hello world")));
  const b = setup(extension, ({ doc, p }) => doc(p("Hello world")));
  a.run(collaborationCursors.set([{ ...ada, anchor: 1, head: 6 }]));
  b.run(collaborationCursors.set([{ ...grace, anchor: 7, head: 7 }]));
  expect(carets(a.view.dom).map((c) => c.id)).toEqual(["ada"]);
  expect(carets(b.view.dom).map((c) => c.id)).toEqual(["grace"]);
  a.destroy();
  b.destroy();
});
