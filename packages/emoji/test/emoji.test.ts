import { autocompleteState, defineAutocomplete } from "@editor-components/autocomplete";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { afterEach, beforeEach, expect, test } from "vitest";
import { defineEmoji, emojiCompletions, searchEmoji } from "../src";
import { emojiStore } from "./data";
import { setup } from "@editor-components/test-utils";

let current: ReturnType<typeof setup> | undefined;
let store = emojiStore();
beforeEach(() => {
  store = emojiStore();
});
afterEach(() => current?.destroy());
const editor = (content?: string) =>
  (current = setup(union(defineBasicExtension(), defineAutocomplete({ sources: [emojiCompletions({ limit: 3 })] }), defineEmoji({ store })), content));

test("search puts the exact shortcode first, then longer shortcodes, then keywords; what you pick most rises, in your skin tone", () => {
  expect(searchEmoji(store, "smile").map((m) => m.emoji)[0]).toBe("😄");
  const [tada, ...more] = searchEmoji(store, ":tada:");
  expect(more).toEqual([]);
  // The match is where in the shortcode the query is, for a menu to mark.
  expect(tada).toMatchObject({ emoji: "🎉", unified: "1f389", name: "party popper", shortcode: "tada", match: [0, 4] });
  expect(tada!.record).toBe(store.get("1f389"));
  // "happy" is no shortcode; it is a keyword of the smiling faces, and matches no part of theirs.
  const happy = searchEmoji(store, "happy", { limit: 5 });
  expect(happy).toHaveLength(5);
  expect(happy.map((m) => m.emoji)).toContain("😄");
  expect(happy.every((m) => m.match === null)).toBe(true);
  expect(searchEmoji(store, "thumbs").map((m) => m.shortcode)).toEqual(["thumbsup", "thumbsdown"]);
  expect(searchEmoji(store, "")).toEqual([]);

  const before = searchEmoji(store, "smi").map((m) => m.emoji);
  const last = searchEmoji(store, "smi").at(-1)!;
  for (let i = 0; i < 3; i++) store.select(last.unified);
  expect(searchEmoji(store, "smi")[0]!.emoji).toBe(last.emoji);
  expect(before[0]).not.toBe(last.emoji);
  store.setSkinTone(3);
  expect(searchEmoji(store, "thumbsup")[0]).toMatchObject({ emoji: "👍🏽", unified: "1f44d-1f3fd" });
});

test("`:` completes emoji after two characters, best first; an emoticon offers none", () => {
  const { type, view } = editor();
  type("hi :s");
  expect(autocompleteState(view.state)).toBeNull();
  type("mile");
  expect(autocompleteState(view.state)?.options.map((o) => o.completion.label)).toEqual(["smile", "smiley", "smile_cat"]);
  type(" ok :)");
  expect(autocompleteState(view.state)).toBeNull();
});

test(":smile: becomes 😄 on its closing colon and closes the : list; Backspace right after brings the shortcode back", () => {
  const { type, doc, view, press } = editor();
  type("hi :smile");
  expect(autocompleteState(view.state)).not.toBeNull();
  type(":");
  expect(doc()).toBe('doc(paragraph("hi 😄"))');
  expect(autocompleteState(view.state)).toBeNull();
  press("Backspace");
  expect(doc()).toBe('doc(paragraph("hi :smile:"))');
});

test("unknown shortcodes, times and code stay as text", () => {
  const { type, doc, select } = editor("<p><code>x</code></p>");
  select(2);
  type(" :nope: at 10:30:00");
  expect(doc()).toBe('doc(paragraph(code("x :nope: at 10:30:00")))');
  const plain = editor();
  plain.type(":nope: 10:30:");
  expect(plain.doc()).toBe('doc(paragraph(":nope: 10:30:"))');
});
