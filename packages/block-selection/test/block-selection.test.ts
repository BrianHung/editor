import { createState, StateEffect, requestMeasure, union } from "@editor-components/core";

import { color } from "@editor-components/extensions/color";
import { blockTypesOf } from "@editor-components/extensions/block-types";
import { heading } from "@editor-components/extensions/heading";
import { list } from "@editor-components/extensions/list";
import { basicSetup } from "@editor-components/basic";
import { collabPeers, setup, type Tagged, tagged } from "@editor-components/test-utils";
import { EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import { afterEach, expect, test, vi } from "vitest";
import { BlockSelection, blockSelection, isBlockSelection, keepBlockSelection } from "../src";
import { remoteEffect } from "@editor-components/core/binding";

const extension = union(basicSetup(), blockSelection({ marquee: false }));
const replacing = union(basicSetup(), blockSelection({ marquee: false, typingReplaces: true }));
const { doc, p, ul, li } = tagged(extension);

let current: ReturnType<typeof setup> | undefined;
const page = (content: Parameters<typeof setup>[1], ext = extension) => (current = setup(ext, content));
/** The blocks from the one at `<a>` to the one at `<b>`. */
const blocksTagged = (doc: Tagged) => BlockSelection.create(doc, doc.tag.a ?? 0, doc.tag.b);
afterEach(() => {
  current?.destroy();
  vi.useRealTimers();
});

const texts = (sel: Selection) => (isBlockSelection(sel) ? sel.blocks.map((b) => b.node.textContent) : null);
const blocks = (view: ReturnType<typeof setup>["view"]) => view.state.doc.content.content.map((b) => b.textContent);
/** What the live region says once the selection rests. */
const status = async () => {
  await new Promise((resolve) => setTimeout(resolve, 200));
  return document.querySelector("[data-slot=editor-announcer]")?.textContent;
};

test("keyboard block selection: select, grow, move, edit, all", async () => {
  // from the keyboard: Escape selects the block, Shift-arrows grow and shrink it, arrows move it, Enter edits, ⌘A twice selects all
  const { view, press } = page(doc(p("one"), p("tw<a>o"), p("three"), p("four")));
  expect(press("Escape")).toBe(true);
  expect(texts(view.state.selection)).toEqual(["two"]);
  press("Shift-ArrowDown");
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["two", "three", "four"]);
  expect(await status()).toBe("3 blocks selected");
  press("Shift-ArrowUp");
  press("Shift-ArrowUp");
  press("Shift-ArrowUp");
  expect(texts(view.state.selection)).toEqual(["one", "two"]);
  press("ArrowDown");
  expect(texts(view.state.selection)).toEqual(["three"]);
  expect(await status()).toBe("1 block selected");
  press("Enter");
  expect(view.state.selection).toBeInstanceOf(TextSelection);
  expect(view.state.selection.$from.parent.textContent).toBe("three");
  expect(await status()).toBe("");

  press("Mod-a");
  expect(view.state.selection).toBeInstanceOf(TextSelection);
  press("Mod-a");
  expect(texts(view.state.selection)).toEqual(["one", "two", "three", "four"]);
});

test("a second Escape clears the selected blocks", () => {
  // a second Escape clears the selected blocks, as in Notion, leaving nothing selected
  const { view, press } = page(doc(p("one"), p("tw<a>o"), p("three")));
  view.focus();
  press("Escape");
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["two", "three"]);
  expect(press("Escape")).toBe(true);
  expect(view.state.selection).toBeInstanceOf(TextSelection);
  expect(view.state.selection.$from.parent.textContent).toBe("three");
  expect(view.hasFocus()).toBe(false);
});

test("BlockSelection.create round-trips JSON and maps", () => {
  // an app makes one with BlockSelection.create, reads it back from JSON, and it maps past edits around it
  const { view } = page(({ doc, p }) => doc(p("one"), p("two"), p("three")));
  const { doc } = view.state;
  // Up from "three" (at 10) to "two" (at 5): the anchor after "three", the head before "two".
  const selection = BlockSelection.create(doc, 10, 5);
  expect(texts(selection)).toEqual(["two", "three"]);
  expect([selection.anchorBlock, selection.headBlock]).toEqual([10, 5]);
  expect(selection.toJSON()).toEqual({ type: "block", anchor: 17, head: 5 });
  expect(Selection.fromJSON(doc, selection.toJSON()).eq(selection)).toBe(true);

  view.dispatch(view.state.tr.setSelection(selection));
  const state = EditorState.fromJSON({ schema: view.state.schema, plugins: view.state.plugins }, view.state.toJSON());
  expect(texts(state.selection)).toEqual(["two", "three"]);

  // A block inserted at either edge stays outside; text typed in one keeps it selected.
  const paragraph = (text: string) => view.state.schema.nodes.paragraph!.create(null, view.state.schema.text(text));
  view.dispatch(view.state.tr.insert(17, paragraph("after")).insert(5, paragraph("before")).insertText("!", 17));
  expect(blocks(view)).toEqual(["one", "before", "two!", "three", "after"]);
  expect(texts(view.state.selection)).toEqual(["two!", "three"]);
  // Its blocks deleted, it becomes a cursor nearby.
  view.dispatch(view.state.tr.delete(view.state.selection.from, view.state.selection.to));
  expect(view.state.selection).toBeInstanceOf(TextSelection);
});

test("BlockSelection refuses positions that don't bound blocks", () => {
  const { doc } = page(({ doc, p }) => doc(p("one"), p("two"))).view.state;
  expect(() => BlockSelection.create(doc, 2)).toThrow(RangeError);
  expect(() => Selection.fromJSON(doc, { type: "block", anchor: 0, head: 0 })).toThrow(RangeError);
  expect(() => Selection.fromJSON(doc, { type: "block", anchor: "0" })).toThrow(RangeError);
});

test("BlockSelection.between selects the blocks at positions", () => {
  // BlockSelection.between takes positions anywhere and selects the blocks they are in, keeping the direction
  // one: 0–5, the list: 5–22 (its items 6–13 and 13–21), three: 22–29.
  const { doc } = page(({ doc, li, p, ul }) => doc(p("one"), ul(li(p("two")), li(p("four"))), p("three"))).view.state;
  const between = (anchor: number, head: number) => {
    const sel = BlockSelection.between(doc.resolve(anchor), doc.resolve(head));
    return sel && [sel.anchor, sel.head, texts(sel)];
  };
  // Inside one paragraph, or at one position in it: that paragraph.
  expect(between(2, 2)).toEqual([0, 5, ["one"]]);
  // From a paragraph into the list: the paragraph and the whole list, at the top level.
  expect(between(2, 9)).toEqual([0, 22, ["one", "twofour"]]);
  // Two list items: the items, not the list.
  expect(between(9, 16)).toEqual([6, 21, ["two", "four"]]);
  // Upward, the anchor stays after the block it started from.
  expect(between(25, 2)).toEqual([29, 0, ["one", "twofour", "three"]]);
  // Already between blocks, it is what create makes.
  expect(BlockSelection.between(doc.resolve(0), doc.resolve(5))?.eq(BlockSelection.create(doc, 0))).toBe(true);
  // One position between blocks has nothing between.
  expect(between(5, 5)).toBeNull();
});

test("a list item is selected whole, then grows past the list", () => {
  const { view, press } = page(doc(ul(li(p("a<a>")), li(p("b"))), p("c")));
  press("Escape");
  expect(texts(view.state.selection)).toEqual(["a"]);
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["a", "b"]);
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["ab", "c"]);
});

test("selected blocks copy, move, duplicate and delete", () => {
  const start = doc("<a>", p("one"), "<b>", p("two"), p("three"));
  const { view, press } = page(start);
  view.dispatch(view.state.tr.setSelection(blocksTagged(start)));
  expect(view.state.selection.content().content.childCount).toBe(2);
  press("Mod-Shift-ArrowDown");
  expect(blocks(view)).toEqual(["three", "one", "two"]);
  expect(texts(view.state.selection)).toEqual(["one", "two"]);
  press("Mod-d");
  expect(blocks(view)).toEqual(["three", "one", "two", "one", "two"]);
  expect(texts(view.state.selection)).toEqual(["one", "two"]);
  press("Backspace");
  expect(blocks(view)).toEqual(["three", "one", "two"]);
});

test("a text action applies to each selected block", () => {
  const start = doc("<a>", p("one"), "<b>", p("two"), p("three"));
  const { view, run } = page(start);
  view.dispatch(view.state.tr.setSelection(blocksTagged(start)));
  run(keepBlockSelection(heading.set({ level: 2 })));
  expect(view.state.doc.content.content.map((b) => b.type.name)).toEqual(["heading", "heading", "paragraph"]);
  expect(texts(view.state.selection)).toEqual(["one", "two"]);
});

test("range commands run on selected blocks as they are", () => {
  // prosemirror-commands' range commands run on selected blocks as they are: a mark over their text, a list around them, still selected
  const start = doc("<a>", p("one"), "<b>", p("two"), p("three"));
  const { view, run } = page(start);
  view.dispatch(view.state.tr.setSelection(blocksTagged(start)));
  expect(run(keepBlockSelection(color.set("red")))).toBe(true);
  expect(view.state.doc.firstChild?.firstChild?.marks.map((m) => m.attrs.color)).toEqual(["red"]);
  expect(texts(view.state.selection)).toEqual(["one", "two"]);
  expect(run(keepBlockSelection(list.toggleBullet))).toBe(true);
  expect(view.state.doc.firstChild?.type.name).toBe("bullet_list");
  // The list that now holds them is the block selected.
  expect(texts(view.state.selection)).toEqual(["onetwo"]);
});

test("a text action is its own transaction, meta kept", () => {
  // an action on their text goes out as its own transaction, meta and effects kept; asked, it only asks
  const start = doc("<a>", p("one"), "<b>", p("two"), p("three"));
  const { view } = page(start);
  view.dispatch(view.state.tr.setSelection(blocksTagged(start)));
  const noted = StateEffect.define<string>({ name: "noted" });
  const seen: string[] = [];
  const turn = heading.set({ level: 2 });
  const action = keepBlockSelection((state, dispatch) => {
    seen.push(state.doc.textBetween(state.selection.from, state.selection.to, "|"));
    return turn(state, dispatch && ((tr) => dispatch(StateEffect.add(tr.setMeta("noted", true), noted.of("turned")))));
  });
  const apply = vi.spyOn(EditorState.prototype, "apply");
  const applyTransaction = vi.spyOn(EditorState.prototype, "applyTransaction");
  expect(action(view.state)).toBe(true);
  expect([apply.mock.calls.length, applyTransaction.mock.calls.length]).toEqual([0, 0]);
  let sent: Parameters<typeof view.dispatch>[0] | undefined;
  action(view.state, (tr) => {
    sent = tr;
    view.dispatch(tr);
  });
  apply.mockRestore();
  applyTransaction.mockRestore();
  expect(seen).toEqual(["one|two", "one|two"]);
  expect(sent?.getMeta("noted")).toBe(true);
  expect(sent && StateEffect.valuesOf(sent, noted)).toEqual(["turned"]);
  expect(view.state.doc.content.content.map((b) => b.type.name)).toEqual(["heading", "heading", "paragraph"]);
  expect(texts(view.state.selection)).toEqual(["one", "two"]);
});

test("peer edits keep the same blocks selected", () => {
  // another peer's edits, a block before them and text inside one, keep the same blocks selected
  const { peers, sync } = collabPeers(({ doc, p }) => doc(p("one"), p("two"), p("three")), { ada: extension, bob: extension });
  const [ada, bob] = peers as [(typeof peers)[0], (typeof peers)[0]];
  ada.edit((state) => state.tr.setSelection(BlockSelection.create(state.doc, 5, 10)));
  bob.edit((state) => state.tr.insert(0, state.schema.nodes.paragraph!.create(null, state.schema.text("zero"))).insertText("!", 15));
  sync();
  expect(texts(ada.state.selection)).toEqual(["two!", "three"]);
});

test("a margin drag survives a peer shortening the document", () => {
  const { view, select } = (current = setup(union(basicSetup(), blockSelection()), ({ doc, p }) => doc(p("one"), p("two two two"))));
  select(view.state.doc.content.size - 1);
  const doc = view.dom.ownerDocument;
  // jsdom lays nothing out: every rect is 0, so the box crosses no block and restores the selection from before it.
  view.dom.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: 0, clientY: 0, bubbles: true, cancelable: true }));
  doc.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 10, bubbles: true }));
  view.dispatch(StateEffect.add(view.state.tr.delete(5, view.state.doc.content.size), remoteEffect.of(true)));
  expect(() => doc.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 20, bubbles: true }))).not.toThrow();
  expect(view.state.selection.from).toBeLessThanOrEqual(view.state.doc.content.size);
});

test("a margin drag starts a box in an editor inside a dialog", () => {
  const { view } = (current = setup(union(basicSetup(), blockSelection()), ({ doc, p }) => doc(p("one"), p("two"))));
  const page = view.dom.parentElement!;
  page.setAttribute("role", "dialog");
  const doc = view.dom.ownerDocument;
  page.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: 0, clientY: 0, bubbles: true, cancelable: true }));
  doc.dispatchEvent(new MouseEvent("mousemove", { clientX: 0, clientY: 10, bubbles: true }));
  expect(doc.querySelector("[data-slot=block-selection-band]")).not.toBeNull();
  doc.dispatchEvent(new MouseEvent("mouseup", { clientX: 0, clientY: 10, bubbles: true }));
});

test("typing over selected blocks does nothing by default", () => {
  // typing over selected blocks does nothing, as in Notion; with typingReplaces it replaces them
  const start = doc(p("one"), p("tw<a>o"));
  const { view, press, type, destroy } = page(start);
  press("Escape");
  type("x");
  expect(blocks(view)).toEqual(["one", "two"]);
  expect(texts(view.state.selection)).toEqual(["two"]);
  press("Backspace");
  expect(blocks(view)).not.toContain("two");
  destroy();

  current = page(start, replacing);
  current.press("Escape");
  current.type("x");
  expect(blocks(current.view)).toEqual(["one", "x"]);
});

/**
 * An IME composition as a browser makes it: its key, compositionstart, then the composed text written over
 * the DOM selection, then compositionend, which prosemirror-view reads back as a change.
 */
function compose(view: ReturnType<typeof setup>["view"], text: string, { keydown = true } = {}) {
  // Chrome and Firefox send the IME's key (229) first; Safari starts the composition first.
  if (keydown) view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: "Process", keyCode: 229, bubbles: true, cancelable: true }));
  view.dom.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  const selection = document.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  if (!selection || !range) throw new Error("No DOM selection to compose over");
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  selection.collapse(node, text.length);
  view.dom.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: text }));
  // prosemirror-view reads the change a moment after the composition ends.
  vi.advanceTimersByTime(50);
}

test("an IME over selected blocks can't erase their text", async () => {
  // an IME composition over selected blocks can't erase their text: it goes after them, or in their place with typingReplaces
  // jsdom's ranges have no rects; scrolling the cursor into view asks for them.
  Range.prototype.getClientRects = () => document.createElement("div").getClientRects();
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const start = doc(p("one"), p("<a>two"), p("three"));
  const { view, press, destroy } = page(start);
  view.focus();
  press("Escape");
  press("Shift-ArrowDown");
  compose(view, "か");
  expect(blocks(view)).toEqual(["one", "two", "threeか"]);
  destroy();

  current = page(start, replacing);
  current.view.focus();
  current.press("Escape");
  current.press("Shift-ArrowDown");
  compose(current.view, "か", { keydown: false });
  expect(blocks(current.view)).toEqual(["one", "か"]);
});

test("Android DOM typing over selected blocks: keys inert", () => {
  // Android's typing and deleting through the DOM over selected blocks: a key does nothing, a deletion deletes them
  const { view, press } = page(doc(p("one"), p("<a>two")));
  press("Escape");
  const input = (inputType: string) => {
    const event = new InputEvent("beforeinput", { inputType, data: inputType === "insertText" ? "x" : null, bubbles: true, cancelable: true });
    view.dom.dispatchEvent(event);
    return event.defaultPrevented;
  };
  expect(input("insertText")).toBe(true);
  expect(blocks(view)).toEqual(["one", "two"]);
  expect(input("deleteContentBackward")).toBe(true);
  expect(blocks(view)).toEqual(["one"]);
});

test("Android Backspace over selected blocks deletes them", () => {
  // Android's Backspace over selected blocks deletes them: its keydown (229 for every key) leaves the selection to beforeinput
  const { view, press, select } = page(doc(p("one"), p("<a>two"), p("three")));
  press("Escape");
  press("Shift-ArrowDown");
  const key = (keyCode: number, key: string) => view.dom.dispatchEvent(new KeyboardEvent("keydown", { key, keyCode, bubbles: true, cancelable: true }));
  // As Gboard sends Backspace: keydown 229 with no key it names, then the deletion through beforeinput.
  key(229, "Unidentified");
  expect(isBlockSelection(view.state.selection)).toBe(true);
  const deletion = new InputEvent("beforeinput", { inputType: "deleteContentBackward", bubbles: true, cancelable: true });
  view.dom.dispatchEvent(deletion);
  expect(deletion.defaultPrevented).toBe(true);
  expect(blocks(view)).toEqual(["one"]);
  // And a letter: keydown 229, then beforeinput insertText, refused.
  select(2); // in "one", all that is left
  press("Escape");
  key(229, "Unidentified");
  const letter = new InputEvent("beforeinput", { inputType: "insertText", data: "x", bubbles: true, cancelable: true });
  view.dom.dispatchEvent(letter);
  expect(letter.defaultPrevented).toBe(true);
  expect(blocks(view)).toEqual(["one"]);
});

test("a margin drag measures only the blocks at its edges", () => {
  // a margin drag finds the blocks at the box's edges from a point, measuring only those, not every block
  const n = 200;
  const content = Array.from({ length: n }, (_, i) => `<p>b${i}</p>`).join("");
  const { view } = (current = setup(union(basicSetup(), blockSelection()), content));
  const doc = view.dom.ownerDocument;
  // A layout: each block 20px tall with a 10px gap, the text column from x 100 to 600.
  const starts: number[] = [];
  view.state.doc.forEach((_, pos) => void starts.push(pos));
  let measured = 0;
  const rectAt = (top: number, height: number) => new DOMRect(100, top, 500, height);
  view.dom.getBoundingClientRect = () => rectAt(0, n * 30);
  starts.forEach((pos, i) => {
    const dom = view.nodeDOM(pos) as HTMLElement;
    dom.getBoundingClientRect = () => (measured++, rectAt(i * 30, 20));
  });
  view.posAtCoords = ({ top }) => {
    const i = Math.max(0, Math.min(n - 1, Math.round((top - 10) / 30)));
    return { pos: starts[i]! + 1, inside: starts[i]!, affinity: 1 as const };
  };
  view.dom.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: 90, clientY: 35, bubbles: true, cancelable: true }));
  doc.dispatchEvent(new MouseEvent("mousemove", { clientX: 90, clientY: 100, bubbles: true }));
  expect(blocks(view).length).toBe(n);
  expect(texts(view.state.selection)).toEqual(["b1", "b2", "b3"]);
  // Down into the gap under b5: the box takes b1 to b5, not b6.
  doc.dispatchEvent(new MouseEvent("mousemove", { clientX: 90, clientY: 175, bubbles: true }));
  expect(texts(view.state.selection)).toEqual(["b1", "b2", "b3", "b4", "b5"]);
  expect(measured).toBeLessThanOrEqual(8);
  doc.dispatchEvent(new MouseEvent("mouseup", { clientX: 90, clientY: 175, bubbles: true }));
});

test("a margin drag measures blocks inside the padding", () => {
  // in a padded editor, a margin drag measures the blocks inside the padding, and a box in the padding alone selects none
  const { view, select } = (current = setup(union(basicSetup(), blockSelection()), ({ doc, p }) => doc(p("b0"), p("b1"), p("b2"))));
  const doc = view.dom.ownerDocument;
  select(2);
  // The editor from x 0 to 700 and y 0 to 170, padded 40px above and below and 100px beside: its
  // blocks 20px tall with a 10px gap, from y 40, across x 100 to 600.
  view.dom.style.padding = "40px 100px";
  view.dom.getBoundingClientRect = () => new DOMRect(0, 0, 700, 170);
  const starts: number[] = [];
  view.state.doc.forEach((_, pos) => void starts.push(pos));
  starts.forEach((pos, i) => {
    (view.nodeDOM(pos) as HTMLElement).getBoundingClientRect = () => new DOMRect(100, 40 + i * 30, 500, 20);
  });
  const asked: number[] = [];
  view.posAtCoords = ({ left, top }) => {
    asked.push(left);
    const i = Math.max(0, Math.min(starts.length - 1, Math.round((top - 50) / 30)));
    return { pos: starts[i]! + 1, inside: starts[i]!, affinity: 1 as const };
  };
  const drag = (from: [number, number], to: [number, number]) => {
    view.dom.dispatchEvent(new MouseEvent("mousedown", { button: 0, clientX: from[0], clientY: from[1], bubbles: true, cancelable: true }));
    doc.dispatchEvent(new MouseEvent("mousemove", { clientX: to[0], clientY: to[1], bubbles: true }));
    const selected = texts(view.state.selection);
    doc.dispatchEvent(new MouseEvent("mouseup", { clientX: to[0], clientY: to[1], bubbles: true }));
    return selected;
  };

  // In the left padding, from beside b0 down to beside b1.
  expect(drag([20, 45], [60, 75])).toEqual(["b0", "b1"]);
  expect(asked.every((left) => left === 350)).toBe(true);
  // Only in the padding above the first block, or below the last: no block.
  select(2);
  expect(drag([20, 5], [60, 30])).toBeNull();
  expect(drag([20, 140], [60, 165])).toBeNull();
});

test("a bookmark keeps blocks inserted at its edges outside", () => {
  // a bookmark keeps blocks inserted at either edge outside, as the selection's own map does
  const start = doc(p("one"), "<a>", p("two"), "<b>", p("three"));
  const { view } = page(start);
  const selection = BlockSelection.create(view.state.doc, start.tag.a ?? 0);
  const paragraph = () => view.state.schema.nodes.paragraph!.create(null, view.state.schema.text("new"));
  const tr = view.state.tr.setSelection(selection).insert(selection.to, paragraph()).insert(selection.from, paragraph());
  const bookmarked = selection.getBookmark().map(tr.mapping).resolve(tr.doc);
  expect(texts(bookmarked)).toEqual(["two"]);
  expect(texts(tr.selection)).toEqual(["two"]);
});

test("up from an item's child selects the whole item", () => {
  // up from an item's child selects the item, title and children, and Delete takes what is selected
  const { view, press } = page(doc(p("before"), ul(li(p("title"), p("x"), p("y<a>"))), p("after")));
  press("Escape");
  press("ArrowUp");
  expect(texts(view.state.selection)).toEqual(["x"]);
  press("ArrowUp");
  expect(texts(view.state.selection)).toEqual(["titlexy"]);
  press("ArrowUp");
  expect(texts(view.state.selection)).toEqual(["before"]);
  press("ArrowDown");
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["titlexy", "after"]);
});

test("Shift-↑ from an item's child takes in the whole item", () => {
  const { view, press } = page(doc(p("before"), ul(li(p("title"), p("x<a>"), p("y"))), p("after")));
  press("Escape");
  press("Shift-ArrowUp");
  expect(texts(view.state.selection)).toEqual(["titlexy"]);
  press("Backspace");
  expect(blocks(view)).toEqual(["before", "after"]);
});

test("Shift-↑ steps into an open list a line at a time", async () => {
  // Shift-↑ from the block under an open list steps into it a line at a time, as Notion's does, then takes the whole item; Shift-↓ steps back
  const { view, press } = page(doc(p("before"), ul(li(p("title"), p("x"), p("y"))), p("after<a>")));
  press("Escape");
  press("Shift-ArrowUp");
  expect(texts(view.state.selection)).toEqual(["y", "after"]);
  expect(await status()).toBe("2 blocks selected");
  press("Shift-ArrowUp");
  expect(texts(view.state.selection)).toEqual(["x", "y", "after"]);
  press("Shift-ArrowUp");
  expect(texts(view.state.selection)).toEqual(["titlexy", "after"]);
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["x", "y", "after"]);
  press("Shift-ArrowDown");
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["after"]);
  press("Shift-ArrowUp");
  press("Backspace");
  expect(blocks(view)).toEqual(["before", "titlex"]);
});

test("Shift-↑ from a toggle takes in only the line above it", () => {
  // Shift-↑ from a toggle selected from inside takes in only the line above it, the last of the list before, as Notion's does; Shift-↓ gives it back
  const { view, press } = page(
    `<ul><li><p>first</p><ul><li><p>nested</p></li></ul></li></ul><ul data-node="toggle-list"><li><p>Toggle</p><p>inside</p><p>second</p></li></ul>`,
  );
  let inside = 0;
  view.state.doc.descendants((node, pos) => void (node.textContent === "inside" && node.isTextblock && (inside = pos + 1)));
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, inside)));
  press("Escape");
  press("Shift-ArrowUp");
  expect(texts(view.state.selection)).toEqual(["Toggleinsidesecond"]);
  press("Shift-ArrowUp");
  expect(texts(view.state.selection)).toEqual(["nested", "Toggleinsidesecond"]);
  press("Shift-ArrowUp");
  expect(texts(view.state.selection)).toEqual(["firstnested", "Toggleinsidesecond"]);
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["nested", "Toggleinsidesecond"]);
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["Toggleinsidesecond"]);
});

test("Delete over a selected item title leaves its children", () => {
  // Delete over blocks selected as such takes those blocks alone: an item's title, made with create, leaves its children
  const start = doc(p("before"), ul(li("<a>", p("title"), p("x"))), p("after"));
  const { view, press } = page(start);
  view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, start.tag.a ?? 0)));
  press("Backspace");
  expect(current?.doc()).toBe('doc(paragraph("before"), bullet_list(list_item(paragraph("x"))), paragraph("after"))');
});

test("Turn into on a selected item keeps its children", () => {
  // Turn into on an item selected as a block turns it as a cursor in it would, keeping its children after it, and the blocks stay selected
  const base = createState(extension, { content: doc(ul(li(p("a")), li(p("b"), ul(li(p("c")))))) });
  let item = 0;
  base.doc.descendants((node, pos) => void (node.type.name === "list_item" && node.firstChild?.textContent === "b" && (item = pos)));
  const turnable = blockTypesOf(base).filter((type) => type.turnInto && type.id !== "text");
  expect(turnable.length).toBeGreaterThan(5);
  for (const type of turnable) {
    const turned = (selection: Selection) => {
      let state = base.apply(base.tr.setSelection(selection));
      const answer = type.turnInto!(state);
      const ran = keepBlockSelection(type.turnInto!)(state, (tr) => (state = state.apply(tr)));
      expect(ran, type.id).toBe(answer);
      return state;
    };
    const asBlock = turned(BlockSelection.create(base.doc, item));
    expect(asBlock.doc.toString(), type.id).toBe(turned(TextSelection.create(base.doc, item + 2)).doc.toString());
    expect(isBlockSelection(asBlock.selection), type.id).toBe(true);
  }
});

test("a press selecting text across blocks selects the blocks", () => {
  // a press that leaves text selected across blocks selects the blocks; within one block it stays text
  const { view } = page(doc(p("one"), ul(li(p("two")), li(p("three"))), p("four")));
  const press = (from: number, to: number) => {
    // The plugin's own handler: ProseMirror's would read a layout jsdom doesn't have.
    const down = new MouseEvent("mousedown", { button: 0 });
    view.someProp("handleDOMEvents", (handlers) => handlers.mousedown?.(view, down));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, from, to)));
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    requestMeasure.flush(view);
  };
  press(2, 3);
  expect(view.state.selection).toBeInstanceOf(TextSelection);
  // From "one" into "three": the paragraph and the list.
  press(2, 16);
  expect(texts(view.state.selection)).toEqual(["one", "twothree"]);
  // Two items of one list: the items.
  press(8, 16);
  expect(texts(view.state.selection)).toEqual(["two", "three"]);
});

test("a text block selected as a node is marked selected", () => {
  const { view } = page(doc(p("one"), p("two")));
  view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 5)));
  expect([...view.dom.querySelectorAll("[data-block-selected]")].map((el) => el.textContent)).toEqual(["two"]);
});

test("Shift-↓ then Shift-↑ returns to the starting blocks", () => {
  // Shift-↓ then Shift-↑, or the reverse, goes back to the blocks it started from, though the ends lifted a level
  const nested =
    "<p>a</p><ul><li><p>b</p><ul><li><p>c</p></li><li><p>d</p><ul><li><p>e</p></li></ul></li></ul></li><li><p>f</p></li></ul><p>g</p><blockquote><p>i</p><p>j</p></blockquote><p>k</p>";
  const { view, press } = page(nested);
  const failures: string[] = [];
  view.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, pos + 1)));
    press("Escape");
    const start = view.state.selection;
    for (const [grow, shrink] of [
      ["Shift-ArrowDown", "Shift-ArrowUp"],
      ["Shift-ArrowUp", "Shift-ArrowDown"],
    ] as const) {
      view.dispatch(view.state.tr.setSelection(start));
      press(grow);
      if (view.state.selection.eq(start)) continue;
      press(shrink);
      if (!view.state.selection.eq(start)) failures.push(`${node.textContent} ${grow}: ${texts(view.state.selection)}`);
    }
  });
  expect(failures).toEqual([]);
  // "c" under "b": up takes in all of "b", down gives back "c" alone, and down again adds "d".
  const c = view.state.doc.child(1).child(0).child(1).child(0);
  let at = 0;
  view.state.doc.descendants((node, pos) => {
    if (node === c) at = pos;
  });
  view.dispatch(view.state.tr.setSelection(BlockSelection.create(view.state.doc, at)));
  press("Shift-ArrowUp");
  expect(texts(view.state.selection)).toEqual(["bcde"]);
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["c"]);
  press("Shift-ArrowDown");
  expect(texts(view.state.selection)).toEqual(["c", "de"]);
});
