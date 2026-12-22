import { createState, Effect, union } from "@editor-components/core";
import { htmlOf, textOf } from "@editor-components/core/serialize";
import { remoteEffect } from "@editor-components/core/internal";

import { basicSetup } from "@editor-components/basic";
import { link } from "@editor-components/extensions/link";
import { setup, tagged } from "@editor-components/test-utils";
import { Fragment, Slice } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mentions, type LinkMetadata, type ResolveLink } from "../src";
import { linkHost } from "../src/links";
import { linkMention } from "../src/links";

const b = tagged(union(basicSetup(), mentions()));

let current: ReturnType<typeof setup> | undefined;
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  current?.destroy();
  vi.useRealTimers();
});

/** Every lookup answered so far, filled in. */
const settled = () => vi.runAllTimersAsync();

/** A `resolveLink` that answers when the test says, and counts what it was asked. */
function resolver() {
  const asked: string[] = [];
  const answers = new Map<string, (meta: LinkMetadata | null) => void>();
  const failures = new Map<string, (error: Error) => void>();
  const resolveLink: ResolveLink = (url) =>
    new Promise((resolve, reject) => {
      asked.push(url);
      answers.set(url, resolve);
      failures.set(url, reject);
    });
  return {
    asked,
    resolveLink,
    answer: (url: string, meta: LinkMetadata | null) => answers.get(url)?.(meta),
    fail: (url: string) => failures.get(url)?.(new Error("offline")),
  };
}

function paste(view: EditorView, text: string) {
  const event = Object.assign(new Event("paste"), { clipboardData: { getData: (type: string) => (type === "text/plain" ? text : "") } });
  // jsdom has no ClipboardEvent: the event has the one property handlers read.
  if (!view.someProp("handlePaste", (f) => f(view, event as unknown as ClipboardEvent, Slice.empty))) view.dispatch(view.state.tr.insertText(text));
}

const URL = "https://prosemirror.net/docs/";
const page = (resolveLink: ResolveLink) => (current = setup(union(basicSetup(), mentions({ resolveLink })), b.doc(b.p("See"))));
const mention = (view: EditorView) => {
  const node = view.state.doc.firstChild?.child(1);
  return node ? mentions.attrsOf(node) : null;
};

test("resolveLink offers Mention: a chip that fills its title", async () => {
  // with resolveLink, the paste menu offers Mention: a chip waiting for the page's title, then with its title and icon
  const { asked, resolveLink, answer } = resolver();
  const { view, select, run, doc, press } = page(resolveLink);
  select(4);
  paste(view, URL);
  expect(link.pasteChoicesOf(view.state)).toEqual(["mention", "link"]);
  run(link.pasteAs("mention"));
  expect(mention(view)).toMatchObject({ id: URL, kind: "link", label: "", url: URL });
  // The cursor is after it; until the title comes it reads as its address.
  expect(view.state.selection.from).toBe(5);
  expect(textOf(view.state.doc)).toBe(`See${URL}`);
  expect(asked).toEqual([URL]);

  answer(URL, { title: "  ProseMirror Reference  ", icon: "https://prosemirror.net/favicon.ico" });
  await settled();
  expect(mention(view)).toMatchObject({ label: "ProseMirror Reference", icon: "https://prosemirror.net/favicon.ico" });
  expect(textOf(view.state.doc)).toBe("SeeProseMirror Reference");
  // Undo takes the mention back, not its title.
  press("Mod-z");
  expect(doc()).toBe(`doc(paragraph("See", link("${URL}")))`);
  // Redo puts it back, and it gets the title it was given, without asking again.
  press("Mod-y");
  await settled();
  expect(mention(view)?.label).toBe("ProseMirror Reference");
  expect(asked).toEqual([URL]);
});

test("failed lookups show the address; only https icons kept", async () => {
  // a failed lookup, or one without a title, shows the address; only https icons are kept
  const { resolveLink, fail, answer } = resolver();
  const { view, select, run } = page(resolveLink);
  const mentionOf = (url: string) => {
    select(view.state.doc.firstChild?.content.size ?? 0);
    paste(view, url);
    run(link.pasteAs("mention"));
  };
  mentionOf(URL);
  fail(URL);
  mentionOf("https://example.com/untitled");
  answer("https://example.com/untitled", { title: " " });
  mentionOf("http://example.com/a");
  answer("http://example.com/a", { title: "Example", icon: "http://example.com/favicon.ico" });
  await settled();
  const mentions: unknown[] = [];
  view.state.doc.descendants((node) => {
    if (node.type.name === "mention") mentions.push({ label: node.attrs.label, icon: node.attrs.icon });
  });
  expect(mentions).toEqual([
    { label: URL, icon: null },
    { label: "https://example.com/untitled", icon: null },
    { label: "Example", icon: null },
  ]);
});

test("resolveLink may answer at once; without it no mention", async () => {
  const { view, select, run } = page(() => ({ title: "Docs" }));
  select(4);
  paste(view, URL);
  run(link.pasteAs("mention"));
  await settled();
  expect(mention(view)?.label).toBe("Docs");

  current = setup(union(basicSetup(), mentions()), b.doc(b.p("See")));
  current.select(4);
  paste(current.view, URL);
  expect(link.pasteChoicesOf(current.view.state)).toEqual([]);
});

test("a page mention's attributes and host while waiting", () => {
  expect(linkMention(URL)).toEqual({ id: URL, kind: "link", label: "", url: URL });
  expect(linkMention("javascript:alert(1)")).toBeNull();
  expect(linkHost(URL)).toBe("prosemirror.net");
  expect(linkHost("not a url")).toBe("not a url");
});

test("a document saved untitled looks titles up on open", async () => {
  const { view } = (current = setup(
    union(basicSetup(), mentions({ resolveLink: () => ({ title: "Docs" }) })),
    `<p>See<span data-node="mention" data-id="${URL}" data-kind="link" data-url="${URL}"></span></p>`,
  ));
  await settled();
  expect(mention(view)?.label).toBe("Docs");
});

test("pasting many page mentions looks every one up", () => {
  const { asked, resolveLink } = resolver();
  const { view } = page(resolveLink);
  const { mention } = view.state.schema.nodes;
  const urls = Array.from({ length: 80 }, (_, i) => `https://example.com/${i}`);
  if (!mention) throw new Error("No mention node.");
  const chips = urls.map((url) => mention.create(linkMention(url)));
  view.dispatch(view.state.tr.insert(4, Fragment.from(chips)));
  expect(asked).toEqual(urls);
});

test("a peer's mention is looked up by that peer", () => {
  // a mention another peer put in is theirs to look up: this peer gets its title with their edit
  const { asked, resolveLink } = resolver();
  const { view } = page(resolveLink);
  const { mention } = view.state.schema.nodes;
  if (!mention) throw new Error("No mention node.");
  view.dispatch(Effect.add(view.state.tr.insert(4, mention.create(linkMention(URL))), remoteEffect.of(true)));
  expect(asked).toEqual([]);
  // The same mention typed here is looked up.
  view.dispatch(view.state.tr.insert(1, mention.create(linkMention(URL))));
  expect(asked).toEqual([URL]);
});

test("after a log gap every untitled mention is looked up", () => {
  // across a gap in the log, whose changes are unknown, every mention still without a title is looked up
  const { asked, resolveLink } = resolver();
  const { view } = page(resolveLink);
  const { mention } = view.state.schema.nodes;
  if (!mention) throw new Error("No mention node.");
  // A state the view is given without its transactions being recorded: a gap.
  view.updateState(view.state.apply(view.state.tr.insert(4, mention.create(linkMention(URL)))));
  expect(asked).toEqual([URL]);
});

test("link mention HTML round-trips titled or untitled", () => {
  // an untitled link mention's HTML reads back untitled, showing its address; a titled one keeps its title, even one that is its address
  const extension = union(basicSetup(), mentions());
  for (const label of ["", "Example", URL]) {
    const node = createState(extension).schema.nodes.mention!.create({ id: URL, kind: "link", label, url: URL });
    const state = createState(extension, { content: { type: "doc", content: [{ type: "paragraph", content: [node.toJSON()] }] } });
    const html = htmlOf(state.doc);
    expect(html).toContain(label || URL);
    const back = createState(extension, { content: html });
    expect(back.doc.firstChild!.firstChild!.attrs).toEqual(node.attrs);
    expect(textOf(back.doc)).toBe(textOf(state.doc));
  }
});
