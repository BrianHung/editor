import { union } from "@editor-components/core";
import { textOf } from "@editor-components/core/serialize";
import { basicSetup } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { DOMSerializer } from "prosemirror-model";
import { afterEach, expect, test } from "vitest";
import { type CompletionSource, autocompletion } from "@editor-components/autocomplete";
import { mentions, type MentionAttrs } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());
const pages: Record<string, string> = { Roadmap: "p1" };
const people: MentionAttrs[] = [
  { id: "u1", kind: "person", label: "Ada Lovelace" },
  { id: "u2", kind: "person", label: "Alan Turing" },
];
// The source the README shows: people after `@`, each a mention when picked.
const mentionSource: CompletionSource = (ctx) => {
  const at = ctx.trigger("@", { spaced: true });
  if (!at) return null;
  return {
    from: at.from,
    queryFrom: at.queryFrom,
    options: people.map((person) => ({
      label: person.label,
      apply: (view, _, from, to) => void mentions.insert(person, { from, to })(view.state, view.dispatch),
    })),
  };
};
const page = (content?: Parameters<typeof setup>[1], backspace?: "delete" | "text") =>
  (current = setup(
    union(
      basicSetup(),
      mentions({ backspace, resolvePage: (title) => (pages[title] ? { id: pages[title], label: title } : null) }),
      autocompletion({ sources: [mentionSource] }),
    ),
    content,
  ));

test("mentions round-trip HTML and read as prefix and label", () => {
  // mentions of any kind round-trip through HTML with their attributes, and read as their kind's prefix, identifier and label
  const html =
    '<p>ask <span data-node="mention" data-kind="person" data-id="u1">@<span data-slot="mention-label">Ada</span></span> about <span data-node="mention" data-kind="issue" data-id="i1" data-icon="🐛" data-identifier="ENG-123" data-status="done" data-url="/i/1">ENG-123 <span data-slot="mention-label">Menus open</span></span> in <span data-node="mention" data-kind="channel" data-id="c1">#<span data-slot="mention-label">general</span></span></p>';
  const { view } = page(html);
  const out = document.createElement("div");
  out.append(DOMSerializer.fromSchema(view.state.schema).serializeFragment(view.state.doc.content));
  expect(out.innerHTML).toBe(html);
  expect(view.state.doc.firstChild!.child(3).attrs).toEqual({
    id: "i1",
    kind: "issue",
    label: "Menus open",
    icon: "🐛",
    identifier: "ENG-123",
    status: "done",
    url: "/i/1",
    date: null,
    end: null,
    timeZone: null,
    format: null,
  });
  expect(textOf(view.state.doc)).toBe("ask @Ada about ENG-123 Menus open in #general");
});

test("an @ completion adds the mention and a space", async () => {
  const { view, type, press, doc } = page();
  type("hi @ad");
  // The sources are asked once the dispatch is over.
  await new Promise((resolve) => setTimeout(resolve));
  expect(press("Enter")).toBe(true);
  expect(doc()).toBe('doc(paragraph("hi ", mention, " "))');
  expect(view.state.doc.firstChild!.child(1).attrs).toMatchObject({ id: "u1", label: "Ada Lovelace" });
});

test("[[Title]] becomes a page mention when the title resolves", () => {
  const { type, doc, view } = page();
  type("see [[Nowhere]] [[Roadmap]]");
  expect(doc()).toBe('doc(paragraph("see [[Nowhere]] ", mention))');
  expect(view.state.doc.firstChild!.child(1).attrs).toMatchObject({ id: "p1", kind: "page", label: "Roadmap" });
});

test("[[Title]] typed in inline code stays text", () => {
  const { type, press, doc } = page();
  press("Mod-e");
  type("[[Roadmap]]");
  expect(doc()).toBe('doc(paragraph(code("[[Roadmap]]")))');
});

test("Backspace after a mention deletes or unmentions it", () => {
  // Backspace after a mention deletes it whole, or with backspace: "text" turns it back into its text less a letter
  const content = '<p>hi <span data-node="mention" data-kind="person" data-id="u1">@Ada Lovelace</span></p>';
  const whole = page(content);
  whole.select(whole.view.state.doc.content.size - 1);
  expect(whole.press("Backspace")).toBe(true);
  expect(whole.doc()).toBe('doc(paragraph("hi "))');
  whole.destroy();

  const { view, press, select } = page(content, "text");
  select(view.state.doc.content.size - 1);
  expect(press("Backspace")).toBe(true);
  expect(view.state.doc.textContent).toBe("hi @Ada Lovelac");
});
