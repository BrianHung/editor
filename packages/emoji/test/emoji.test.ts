import { currentCompletions, defineAutocomplete, openCompletion } from "@editor-components/autocomplete";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { afterEach, beforeEach, expect, test } from "vitest";
import { defineEmoji, emojiCompletions, insertEmoji, searchEmoji } from "../src";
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

test("search puts the exact shortcode first, then longer shortcodes, then keyword matches", () => {
  expect(searchEmoji(store, "smile").map((m) => m.emoji)[0]).toBe("😄");
  expect(searchEmoji(store, ":tada:")).toEqual([{ emoji: "🎉", unified: "1f389", name: "party popper", shortcode: "tada" }]);
  // "happy" is no shortcode; it is a keyword of the smiling faces.
  const happy = searchEmoji(store, "happy", { limit: 5 }).map((m) => m.emoji);
  expect(happy).toHaveLength(5);
  expect(happy).toContain("😄");
  expect(searchEmoji(store, "thumbs").map((m) => m.shortcode)).toEqual(["thumbsup", "thumbsdown"]);
  expect(searchEmoji(store, "")).toEqual([]);
});

test("what you pick most rises in the results, and the skin tone carries into them", () => {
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
  expect(openCompletion(view.state)).toBeNull();
  type("mile");
  expect(currentCompletions(view.state).map((o) => o.completion.label)).toEqual(["smile", "smiley", "smile_cat"]);
  type(" ok :)");
  expect(openCompletion(view.state)).toBeNull();
});

test(":smile: becomes 😄 on its closing colon, and closes the : list", () => {
  const { type, doc, view } = editor();
  type("hi :smile");
  expect(openCompletion(view.state)).not.toBeNull();
  type(": there");
  expect(doc()).toBe('doc(paragraph("hi 😄 there"))');
  expect(openCompletion(view.state)).toBeNull();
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

test("Backspace right after the conversion brings the shortcode back", () => {
  const { type, press, doc } = editor();
  type(":tada:");
  expect(doc()).toBe('doc(paragraph("🎉"))');
  press("Backspace");
  expect(doc()).toBe('doc(paragraph(":tada:"))');
});

test("insertEmoji replaces a range, else the selection", () => {
  const { run, doc, select } = editor("<p>one two</p>");
  expect(run(insertEmoji("🎉", { from: 5, to: 8 }))).toBe(true);
  expect(doc()).toBe('doc(paragraph("one 🎉"))');
  select(1, 4);
  run(insertEmoji("👋"));
  expect(doc()).toBe('doc(paragraph("👋 🎉"))');
});
