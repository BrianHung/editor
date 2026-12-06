import { getText, union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { DOMSerializer } from "prosemirror-model";
import { afterEach, expect, test } from "vitest";
import { defineMentions, deleteMentionBefore, insertMention } from "../src";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
const pages: Record<string, string> = { Roadmap: "p1" };
const page = (content?: string) =>
  (current = setup(
    union(defineBasicExtension(), defineMentions({ resolvePage: (title) => (pages[title] ? { id: pages[title], label: title } : null) })),
    content,
  ));
afterEach(() => current?.destroy());

test("a mention round-trips through HTML, its label marked as the view marks it, and reads as @label for people, the title for pages", () => {
  const html =
    '<p>ask <span data-mention="" data-kind="person" data-id="u1">@<span data-mention-label="">Ada</span></span> about <span data-mention="" data-kind="page" data-id="p1"><span data-mention-label="">Roadmap</span></span></p>';
  const { view } = page(html);
  const out = document.createElement("div");
  out.append(DOMSerializer.fromSchema(view.state.schema).serializeFragment(view.state.doc.content));
  expect(out.innerHTML).toBe(html);
  expect(view.state.doc.firstChild!.child(1).attrs).toMatchObject({ id: "u1", kind: "person", label: "Ada", icon: null });
  expect(getText(view.state.doc)).toBe("ask @Ada about Roadmap");
});

test("insertMention replaces the range it's given (the trigger and its query) with a mention and a space", () => {
  const { type, run, doc, view } = page();
  type("hi @ad");
  expect(run(insertMention({ id: "u1", kind: "person", label: "Ada Lovelace" }, { from: 4, to: 7 }))).toBe(true);
  expect(doc()).toBe('doc(paragraph("hi ", mention, " "))');
  type("ok");
  expect(view.state.doc.textContent).toBe("hi @Ada Lovelace ok");
});

test("[[Title]] becomes a page mention when the title resolves", () => {
  const { type, doc, view } = page();
  type("see [[Nowhere]] [[Roadmap]]");
  expect(doc()).toBe('doc(paragraph("see [[Nowhere]] ", mention))');
  expect(view.state.doc.firstChild!.child(1).attrs).toMatchObject({ id: "p1", kind: "page", label: "Roadmap" });
});

test("deleteMentionBefore takes a mention out whole, in one press", () => {
  const { run, select, doc, view } = page('<p>ask <span data-mention data-kind="person" data-id="u1">@Ada</span></p>');
  select(view.state.doc.content.size - 1);
  expect(run(deleteMentionBefore())).toBe(true);
  expect(doc()).toBe('doc(paragraph("ask "))');
  expect(run(deleteMentionBefore())).toBe(false);
});

test('with backspace: "text", Backspace after a mention turns it back into its text, less a letter', () => {
  current = setup(
    union(defineBasicExtension(), defineMentions({ backspace: "text" })),
    '<p>hi <span data-mention data-kind="person" data-id="u1">@Ada Lovelace</span></p>',
  );
  const { view, press, select } = current;
  select(view.state.doc.content.size - 1);
  expect(press("Backspace")).toBe(true);
  expect(view.state.doc.textContent).toBe("hi @Ada Lovelac");
  expect(view.state.doc.firstChild!.childCount).toBe(1);
});

test("any kind round-trips with its icon, identifier, status and url, and reads as prefix, identifier and label", () => {
  const html =
    '<p><span data-mention="" data-kind="issue" data-id="i1" data-icon="🐛" data-identifier="ENG-123" data-status="done" data-url="/i/1">ENG-123 <span data-mention-label="">Menus open</span></span> in <span data-mention="" data-kind="channel" data-id="c1">#<span data-mention-label="">general</span></span></p>';
  const { view } = page(html);
  const out = document.createElement("div");
  out.append(DOMSerializer.fromSchema(view.state.schema).serializeFragment(view.state.doc.content));
  expect(out.innerHTML).toBe(html);
  expect(view.state.doc.firstChild!.child(0).attrs).toEqual({
    id: "i1",
    kind: "issue",
    label: "Menus open",
    icon: "🐛",
    identifier: "ENG-123",
    status: "done",
    url: "/i/1",
  });
  expect(view.state.doc.firstChild!.child(2).attrs.label).toBe("general");
  expect(getText(view.state.doc)).toBe("ENG-123 Menus open in #general");
});
