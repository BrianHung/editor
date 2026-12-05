import { Priority, getText, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineTrigger, openTrigger } from "@editor-components/extensions/trigger";
import { DOMSerializer } from "prosemirror-model";
import { NodeSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { defineMentions, insertMention } from "../src";
import { setup } from "./helpers";

let current: ReturnType<typeof setup> | undefined;
const pages: Record<string, string> = { Roadmap: "p1" };
const page = (content?: string) =>
  (current = setup(
    union(
      defineBasicExtension(),
      withPriority(defineTrigger({ chars: { "@": "mention" }, spaced: ["mention"] }), Priority.high),
      defineMentions({ resolvePage: (title) => (pages[title] ? { id: pages[title], label: title } : null) }),
    ),
    content,
  ));
afterEach(() => current?.destroy());

test("a mention round-trips through HTML and reads as @label for people, the title for pages", () => {
  const html =
    '<p>ask <span data-mention data-kind="person" data-id="u1">@Ada</span> about <span data-mention data-kind="page" data-id="p1">Roadmap</span></p>';
  const { view } = page(html);
  const out = document.createElement("div");
  out.append(DOMSerializer.fromSchema(view.state.schema).serializeFragment(view.state.doc.content));
  expect(out.innerHTML).toBe(html.replace(/data-mention /g, 'data-mention="" '));
  expect(view.state.doc.firstChild!.child(1).attrs).toEqual({ id: "u1", kind: "person", label: "Ada" });
  expect(getText(view.state.doc)).toBe("ask @Ada about Roadmap");
});

test("picking from the @ menu replaces the trigger and its query with a mention and a space", () => {
  const { type, run, doc, view } = page();
  type("hi @ad");
  expect(openTrigger(view.state)?.query).toBe("ad");
  expect(run(insertMention({ id: "u1", kind: "person", label: "Ada Lovelace" }))).toBe(true);
  expect(doc()).toBe('doc(paragraph("hi ", mention, " "))');
  expect(openTrigger(view.state)).toBeNull();
  type("ok");
  expect(view.state.doc.textContent).toBe("hi @Ada Lovelace ok");
});

test("[[Title]] becomes a page mention when the title resolves; Backspace selects it, then deletes it", () => {
  const { type, press, select, doc, view } = page();
  type("see [[Nowhere]] [[Roadmap]]");
  expect(doc()).toBe('doc(paragraph("see [[Nowhere]] ", mention))');
  expect(view.state.doc.firstChild!.child(1).attrs).toEqual({ id: "p1", kind: "page", label: "Roadmap" });
  // Right after the rule, Backspace undoes it; once the cursor has moved, it selects the mention.
  select(view.state.doc.content.size - 1);
  expect(press("Backspace")).toBe(true);
  expect(view.state.selection).toBeInstanceOf(NodeSelection);
  press("Backspace");
  expect(doc()).toBe('doc(paragraph("see [[Nowhere]] "))');
});

test('with backspace: "text", Backspace after a mention turns it back into its text and reopens the menu', () => {
  current = setup(
    union(
      defineBasicExtension(),
      withPriority(defineTrigger({ chars: { "@": "mention" }, spaced: ["mention"] }), Priority.high),
      defineMentions({ backspace: "text" }),
    ),
    '<p>hi <span data-mention data-kind="person" data-id="u1">@Ada Lovelace</span></p>',
  );
  const { view, press, select } = current;
  select(view.state.doc.content.size - 1);
  expect(press("Backspace")).toBe(true);
  expect(view.state.doc.textContent).toBe("hi @Ada Lovelac");
  expect(view.state.doc.firstChild!.childCount).toBe(1);
  expect(openTrigger(view.state)).toEqual({ kind: "mention", query: "Ada Lovelac", from: 4 });
});
