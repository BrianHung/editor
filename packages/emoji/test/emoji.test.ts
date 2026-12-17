import { autocompleteOf } from "@editor-components/autocomplete";
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { afterEach, beforeEach, expect, test } from "vitest";
import { emoji, emojiCompletions } from "../src";
import { completionOptions, emojiStoreOf, findEmoji, listOptions } from "#internal";
import { createEmojiStore } from "@emoji-components/core";
import data from "@emoji-components/data/en/iamcal.json";
import { emojiStore } from "./data";
import { setup } from "@editor-components/test-utils";

/** Let the sources be asked, and answers in flight arrive. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

let current: ReturnType<typeof setup> | undefined;
let store = emojiStore();
beforeEach(() => {
  store = emojiStore();
});
afterEach(() => current?.destroy());
const editor = (content?: string) => (current = setup(union(basicSetup(), emojiCompletions({ limit: 3 }), emoji({ store })), content));

/** What `findEmoji` finds now: a store whose search engine answers at once. */
const searchEmoji = (s: typeof store, query: string, options: Parameters<typeof findEmoji>[2] = {}) => {
  const found = findEmoji(s, query, options);
  if (!Array.isArray(found)) throw new Error("the test store answers at once");
  return found;
};

test("search ranks exact, prefix, then keywords, then usage", () => {
  // search puts the exact shortcode first, then those it starts by how commonly each means it, then keywords; what you pick most rises, in your skin tone
  expect(searchEmoji(store, "smile").map((m) => m.emoji)[0]).toBe("😄");
  // Smiling in name and keywords both, 😃 and 😄 come before 😏 smirk, as in the apps.
  const smi = searchEmoji(store, "smi").map((m) => m.emoji);
  expect(smi.slice(0, 2)).toEqual(["😃", "😄"]);
  expect(smi.indexOf("😏")).toBeGreaterThan(1);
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

test("rank and keywords can come from the app", () => {
  // rank and keywords are an app's data: the shortest shortcode first, as a chat app lists them; or an app's own order and words
  const codes = (query: string, options: Parameters<typeof findEmoji>[2]) => searchEmoji(store, query, options).map((m) => m.shortcode);
  expect(codes("smi", { rank: "shortest", limit: 4 })).toEqual(["smile", "smirk", "smiley", "smile_cat"]);
  // 😉 has no word "smile" in the data; an app's keywords find it, and its order puts it third, or
  // by shortcode after those the query starts.
  const app = { rank: ["smile", "smirk", "wink"], keywords: { wink: ["flirt", "smile"] } };
  expect(codes("smi", { ...app, matchBy: "search", limit: 3 })).toEqual(["smile", "smirk", "wink"]);
  expect(codes("smi", { ...app, limit: 40 }).indexOf("wink")).toBeGreaterThan(codes("smi", app).indexOf("smiley"));
  expect(codes("smi", { limit: 40 })).not.toContain("wink");
});

test("matchBy picks shortcode or name and keyword matching", () => {
  // matchBy: by shortcode, the shortcodes the query starts, marked; by search, names and keywords, as emoji-components' suggestions match
  const by = (query: string, matchBy: "shortcode" | "search") => searchEmoji(store, query, { matchBy, limit: 3 });
  const [first, second] = by("party", "shortcode");
  expect([first, second].map((m) => [m?.emoji, m?.shortcode, m?.match])).toEqual([
    ["🥳", "partying_face", [0, 5]],
    ["🎉", "tada", null],
  ]);
  // Searched, 🎉 is first for "party" (its name is "party popper"), and each is shown by its first shortcode, unmarked.
  expect(by("party", "search")[0]).toMatchObject({ emoji: "🎉", shortcode: "tada", match: null });
  expect(by("thumbs", "search").map((m) => m.shortcode)).toEqual(["+1", "-1"]);
  expect(by("happy", "search").every((m) => m.match === null)).toBe(true);
  expect(by("::", "search")).toEqual([]);
  // The default is by shortcode.
  expect(searchEmoji(store, "party", { limit: 3 })).toEqual(by("party", "shortcode"));
});

test("search completions wait for a late search engine", async () => {
  // emojiCompletions by search offers names and keywords, and waits for a search engine that answers later
  const shortcodes = editor();
  shortcodes.type(":party");
  await settle();
  expect(autocompleteOf(shortcodes.view.state)?.options[0]?.completion.label).toBe("partying_face");
  shortcodes.destroy();

  store = createEmojiStore({
    data,
    defaultFrequents: {},
    deferStorage: true,
    // An engine that answers later, as a server or a worker does.
    search: async (query) => (query === "party" ? [{ unified: "1f389" }, { unified: "1f973" }] : []),
  });
  await store.load();
  expect(findEmoji(store, "party", { matchBy: "search" })).toBeInstanceOf(Promise);
  const { type, view, press } = (current = setup(union(basicSetup(), emojiCompletions({ matchBy: "search" }), emoji({ store }))));
  type("hi :pa");
  await settle();
  type("rty");
  // Asked for `pa` first, it is asked again for the query typed since.
  for (let i = 0; i < 3; i++) await settle();
  expect(autocompleteOf(view.state)?.options.map((o) => o.completion.label)).toEqual(["tada", "partying_face"]);
  press("Enter");
  expect(view.state.doc.textContent).toBe("hi 🎉");
});

test("two emoji merge field by field", () => {
  // two emoji merge field by field, the higher's first: one's store and another's laziness
  store = createEmojiStore({ data: () => Promise.resolve(data), defaultFrequents: {}, deferStorage: true });
  const { view } = (current = setup(union(basicSetup(), emoji({ lazy: true }), emoji({ store }))));
  expect(emojiStoreOf(view.state)).toBe(store);
  expect(store.status()).toBe("idle");
});

test("a lazy editor loads data on the first : query", async () => {
  store = createEmojiStore({ data: () => Promise.resolve(data), defaultFrequents: {}, deferStorage: true });
  const { type, view } = (current = setup(union(basicSetup(), emojiCompletions(), emoji({ store, lazy: true }))));
  type("hi :");
  expect(store.status()).toBe("idle");
  type("sm");
  // Asked in a microtask, once the dispatch is over.
  await Promise.resolve();
  expect(store.status()).toBe("loading");
  await store.load();
  await settle();
  expect(autocompleteOf(view.state)?.options[0]?.completion.label).toBe("smiley");
});

test(": completes after two characters, emoticons never", async () => {
  const { type, view } = editor();
  type("hi :s");
  await settle();
  expect(autocompleteOf(view.state)).toBeNull();
  type("mile");
  await settle();
  expect(autocompleteOf(view.state)?.options.map((o) => o.completion.label)).toEqual(["smile", "smile_cat", "smiley"]);
  type(" ok :)");
  await settle();
  expect(autocompleteOf(view.state)).toBeNull();
});

test("swapped options override the source's option by option", async () => {
  // options swapped in say how the : list offers emoji over the source's own, option by option
  const { type, view, press } = editor();
  const labels = () => autocompleteOf(view.state)?.options.map((o) => o.completion.label);
  const two = completionOptions.of({ limit: 2 });
  expect(listOptions.reconfigure(two)(view.state)).toBe(true);
  listOptions.reconfigure(two)(view.state, view.dispatch);
  // The same again changes nothing, so it doesn't apply.
  expect(listOptions.reconfigure(two)(view.state)).toBe(false);
  type("hi :smi");
  await settle();
  expect(labels()).toHaveLength(2);
  press("Escape");
  // Left out, an option is the source's own again: three, from `emojiCompletions({ limit: 3 })`.
  listOptions.reconfigure(completionOptions.of({ minQuery: 1 }))(view.state, view.dispatch);
  type(" :s");
  await settle();
  expect(labels()).toHaveLength(3);
  expect(view.state.doc.textContent).toBe("hi :smi :s");
});

test(":smile: converts on its colon; Backspace reverts it", async () => {
  // :smile: becomes 😄 on its closing colon and closes the : list; Backspace right after brings the shortcode back
  const { type, doc, view, press } = editor();
  type("hi :smile");
  await settle();
  expect(autocompleteOf(view.state)).not.toBeNull();
  expect(store.frequents.score("1f604")).toBe(0);
  type(":");
  expect(doc()).toBe('doc(paragraph("hi 😄"))');
  // The rule's transaction says what went in; the listener counts it as a use.
  expect(store.frequents.score("1f604")).toBeGreaterThan(0);
  await settle();
  expect(autocompleteOf(view.state)).toBeNull();
  press("Backspace");
  expect(doc()).toBe('doc(paragraph("hi :smile:"))');
});

test(":smile: converts after a hard break", () => {
  // :smile: becomes 😄 at the start of a line after a hard break, as at a block's start
  const { type, doc, select, view } = editor("<p>hi<br></p>");
  select(view.state.doc.content.size - 1);
  type(":smile:");
  expect(doc()).toBe('doc(paragraph("hi", hard_break, "😄"))');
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
