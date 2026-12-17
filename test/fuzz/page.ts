import { addComment, commentsOf, comments, removeComment, setActiveComment, setComments } from "@editor-components/comments";
import { Compartment, getHTML, mode, modeOf, parseContent, setMode, union } from "@editor-components/core";
import { skipHistory } from "@editor-components/core/internal";

import { blockTypesOf } from "@editor-components/extensions/block-types";
import { focusMode } from "@editor-components/extensions/focus-mode";
import { invisibleCharacters } from "@editor-components/extensions/invisible-characters";
import { isFolded, toggleFoldAt } from "@editor-components/extensions/toggle-list";
import { markdownOf } from "@editor-components/markdown";
import { suggestions } from "@editor-components/review";
import {
  clearTableLine,
  deleteTableLine,
  duplicateTableLine,
  insertTableLine,
  moveTableLine,
  type TableAxis,
  toggleTableHeader,
} from "@editor-components/table";
import { setup } from "@editor-components/test-utils";
import { Fragment, type Node } from "prosemirror-model";
import { history } from "@editor-components/extensions/history";
import type { EditorView } from "prosemirror-view";
import { AllSelection, type EditorState, NodeSelection, Selection, TextSelection } from "prosemirror-state";
import { CellSelection, mergeCells, splitCell, TableMap } from "prosemirror-tables";
import { page } from "@/components/page-editor";
import { type Action, numbers, pick, random } from "./kit";

/** The Notion demo's page: flat lists, Tab nesting, a title, comments; with suggestions and modes, and a compartment to swap. */
export const extras = Compartment.define("fuzz-extras");
export const pageExtension = union(
  page({ mentions: { selectable: false }, placeholder: "Press / to insert blocks", title: "New page", lists: "flat", blockKeys: { tabNests: true } }),
  comments(),
  suggestions(),
  mode(),
  extras.of(union()),
);
const swapped = union(invisibleCharacters(), focusMode());

/** A page with one of most blocks, folded and open toggles among them. */
export const START = [
  `<h1 data-node="title">Launch plan</h1>`,
  `<p>Plain <strong>bold</strong> <em>it</em> and <a href="https://example.com">a link</a> with <code>code</code>.</p>`,
  `<h2>Heading</h2>`,
  `<ul><li><p>One</p><ul><li><p>Nested</p></li></ul></li><li><p>Two</p></li></ul>`,
  `<ol><li><p>First</p></li><li><p>Second</p></li></ol>`,
  `<ul><li><input type="checkbox" checked><p>Done</p></li><li><input type="checkbox"><p>To do</p></li></ul>`,
  `<div data-list-kind="toggle"><p>Toggle</p><p>Inside the toggle</p><div data-list-kind="bullet"><p>Deeper</p></div></div>`,
  `<div data-list-kind="toggle"><p>Another toggle</p><p>Its body</p></div>`,
  `<div data-list-kind="plain"><p>A line</p><p>Under it</p></div>`,
  `<div data-node="toggle_heading"><h3>Toggle heading</h3><p>Under it</p></div>`,
  `<blockquote><p>A quote</p></blockquote>`,
  `<aside data-node="callout"><p>A callout</p></aside>`,
  `<pre><code>let x = 1;\nlet y = 2;</code></pre>`,
  `<table><tr><th><p>A</p></th><th><p>B</p></th></tr><tr><td><p>1</p></td><td><p>2</p></td></tr><tr><td><p>3</p></td><td><p>4</p></td></tr></table>`,
  `<div data-node="column_list"><div data-node="column"><p>Left</p></div><div data-node="column"><p>Right</p></div></div>`,
  `<p>Math <span data-node="math_inline">x^2</span> inline.</p>`,
  `<hr>`,
  `<p>Last</p>`,
].join("");

const KINDS: [string, number][] = [
  ["type", 14],
  ["select", 12],
  ["key", 14],
  ["boundary", 8],
  ["turn", 5],
  ["insert", 4],
  ["fold", 5],
  ["table", 5],
  ["paste", 5],
  ["undo", 4],
  ["redo", 2],
  ["storm", 3],
  ["mode", 3],
  ["swap", 2],
  ["comment", 5],
  ["around", 4],
];
const TOTAL = KINDS.reduce((sum, [, weight]) => sum + weight, 0);

/** `steps` actions from `seed`. */
export function generatePage(seed: number, steps = 40): Action[] {
  const next = random(seed);
  return Array.from({ length: 1 + Math.floor(next() * steps) }, () => {
    let roll = next() * TOTAL;
    const kind = KINDS.find(([, weight]) => (roll -= weight) < 0)?.[0] ?? "type";
    return { kind, at: numbers(next, 4) };
  });
}

const TEXTS = ["a", "xy ", "Hello", " ", "# ", "## ", "- ", "1. ", "[] ", "> ", "```", "---", "->", "**b**", "`c`", "$x$"];
const KEYS = [
  "Enter",
  "Backspace",
  "Delete",
  "Tab",
  "Shift-Tab",
  "Shift-Enter",
  "Mod-b",
  "Mod-i",
  "Mod-u",
  "Mod-e",
  "Mod-Shift-s",
  "Mod-Shift-ArrowUp",
  "Mod-Shift-ArrowDown",
  "Mod-d",
  "Mod-Enter",
  "Mod-a",
  "Mod-Alt-1",
  "Mod-Alt-0",
];

/** Whether `node`, a child of `parent`, folds: a flat list's toggle or a toggle heading. */
const isToggle = (node: Node) => node.type.name === "toggle_heading" || (node.type.name === "list" && node.attrs.kind === "toggle");

function positionsOf(doc: Node, test: (node: Node) => boolean): number[] {
  const found: number[] = [];
  doc.descendants((node, pos) => {
    if (test(node)) found.push(pos);
  });
  return found;
}

/** A position in the document from a number in [0, 1). */
const posAt = (doc: Node, at: number) => Math.floor(at * (doc.content.size + 1));

/** The fragment's children as a list, to compare a prefix. */
const childrenOf = (fragment: Fragment) => {
  const out: Node[] = [];
  fragment.forEach((child) => void out.push(child));
  return out;
};

/** Folded toggles' bodies, by position. */
function foldedBodies(state: EditorState) {
  const bodies: { pos: number; end: number; body: Node[] }[] = [];
  for (const pos of positionsOf(state.doc, isToggle)) {
    if (!isFolded(state, pos)) continue;
    const node = state.doc.nodeAt(pos)!;
    bodies.push({ pos, end: pos + node.nodeSize, body: childrenOf(node.content).slice(1) });
  }
  return bodies;
}

/** Where `a` and `b` first differ, with each side as JSON. */
export function difference(a: Node, b: Node, path = "doc"): string {
  if (a.type !== b.type || a.childCount !== b.childCount || (a.isText && a.text !== b.text))
    return `${path}: ${JSON.stringify(a.toJSON())}\n  vs ${JSON.stringify(b.toJSON())}`;
  if (JSON.stringify(a.attrs) !== JSON.stringify(b.attrs)) return `${path} attrs: ${JSON.stringify(a.attrs)} vs ${JSON.stringify(b.attrs)}`;
  if (!a.sameMarkup(b) || (a.isText && !a.eq(b))) return `${path} marks: ${JSON.stringify(a.toJSON())}\n  vs ${JSON.stringify(b.toJSON())}`;
  for (let i = 0; i < a.childCount; i++) {
    if (!a.child(i).eq(b.child(i))) return difference(a.child(i), b.child(i), `${path} > ${i}:${a.child(i).type.name}`);
  }
  return `${path}: equal`;
}

/** Throws unless `state`'s document and selection are valid. */
export function checkValid(state: EditorState) {
  state.doc.check();
  const { selection, doc } = state;
  if (selection.from < 0 || selection.to > doc.content.size) throw new Error(`selection ${selection.from}-${selection.to} is outside the document`);
  for (const range of selection.ranges) {
    if (range.$from.doc !== doc || range.$to.doc !== doc) throw new Error("the selection is in another document");
  }
  if (selection instanceof TextSelection && (!selection.$from.parent.inlineContent || !selection.$to.parent.inlineContent))
    throw new Error(`a text selection ${selection.from}-${selection.to} ends outside text, in ${selection.$from.parent.type.name}`);
  if (selection instanceof NodeSelection && doc.nodeAt(selection.from) !== selection.node) throw new Error("a node selection's node isn't at its position");
}

/** Throws unless every block id is used once. */
export function checkIds(doc: Node) {
  const seen = new Map<string, string>();
  doc.descendants((node) => {
    const id = node.attrs.id;
    if (!node.isBlock || typeof id !== "string" || !id) return;
    if (seen.has(id)) throw new Error(`block id ${id} is on two blocks: a ${seen.get(id)} and a ${node.type.name}`);
    seen.set(id, node.type.name);
  });
}

/** Where two texts first differ, from the line before. */
export function lineDifference(a: string, b: string): string {
  let at = 0;
  while (at < a.length && a[at] === b[at]) at++;
  const from = a.lastIndexOf("\n", a.lastIndexOf("\n", at - 1) - 1) + 1;
  return `${a.slice(from, at + 160)}\n---- read back and written again:\n${b.slice(from, at + 160)}`;
}

type Json = { type: string; text?: string; marks?: { type: string }[]; content?: Json[]; attrs?: Record<string, unknown> };

/**
 * `node` as JSON, as HTML can keep it: its inline content as `collapsed`, and no marks on a table's
 * cells and rows, which HTML can't wrap in an element.
 */
function asHTMLKeeps(node: Json, parentRole?: string): Json {
  const out: Json = { ...node };
  if (parentRole === "table" || parentRole === "row") delete out.marks;
  if (!node.content) return out;
  const role = node.type === "table" ? "table" : node.type === "table_row" ? "row" : undefined;
  let content = node.content.map((child) => asHTMLKeeps(child, role));
  if (content.some((child) => child.text !== undefined)) content = collapsed(content);
  if (content.length) out.content = content;
  else delete out.content;
  return out;
}

/**
 * Inline content as HTML's whitespace leaves it: each run of whitespace one space, across runs of
 * text too, none at a line's start or end (the block's edges and a break's), and runs left with
 * the same marks side by side one run.
 */
function collapsed(content: Json[]): Json[] {
  const out: Json[] = [];
  // Whether text here follows whitespace or a line's start, where a space goes.
  let spaced = true;
  for (const child of content) {
    if (child.text === undefined) {
      if (child.type === "hard_break") trimLineEnd(out);
      spaced = child.type === "hard_break";
      out.push(child);
      continue;
    }
    const text = child.text.replace(/\s+/g, " ").replace(spaced ? /^ / : /(?!)/, "");
    if (!text) continue;
    spaced = text.endsWith(" ");
    const last = out.at(-1);
    if (last?.text !== undefined && JSON.stringify(last.marks ?? []) === JSON.stringify(child.marks ?? []))
      out[out.length - 1] = { ...last, text: last.text + text };
    else out.push({ ...child, text });
  }
  trimLineEnd(out);
  return out;
}

/** The space at the end of the line `out` ends with taken off, and a run it empties. */
function trimLineEnd(out: Json[]) {
  const last = out.at(-1);
  if (last?.text === undefined || !last.text.endsWith(" ")) return;
  const text = last.text.slice(0, -1);
  if (text) out[out.length - 1] = { ...last, text };
  else out.pop();
}

/**
 * `node` without what its Markdown can't keep, as the Markdown package's README lists it: empty
 * paragraphs (where the content can do without them), empty equations in a line, whitespace at
 * the end of a line, a break at the end of a block, emphasis holding emphasis at a letter, a plain
 * item's list around a line with nothing under it, and suggestions, whose text is written as it is.
 */
const SUGGESTIONS = new Set(["insertion", "deletion", "modification"]);

export function asMarkdownKeeps(node: Node): Node {
  const { schema } = node.type;
  const isEmpty = (json: Json) => json.type === "paragraph" && !json.content?.length;
  const keep = (whole: Json): Json => {
    const marks = whole.marks?.filter((mark) => !SUGGESTIONS.has(mark.type));
    const json = marks?.length ? { ...whole, marks } : (({ marks: _, ...rest }) => rest)(whole);
    if (!json.content) return json;
    let content = json.content.map(keep).filter((child) => !(child.type === "math_inline" && !child.content?.length));
    // Whitespace at a line's end, and a break at the block's.
    content = content.map((child, i) =>
      child.text !== undefined && (!content[i + 1] || content[i + 1]?.type === "hard_break") ? { ...child, text: child.text.replace(/[ \t]+$/, "") } : child,
    );
    content = content.filter((child) => child.text !== "");
    // Emphasis holding emphasis, where its edge meets a letter.
    const DELIMITED = new Set(["strong", "em", "strike"]);
    const delimited = (child?: Json) => child?.marks?.filter((mark) => DELIMITED.has(mark.type)).length ?? 0;
    content = content.map((child, i) => {
      const touches = (side?: Json, char?: string) => side?.text !== undefined && /\w/.test(char ?? "") && delimited(side) < delimited(child);
      if (delimited(child) < 2 || !(touches(content[i - 1], content[i - 1]?.text?.at(-1)) || touches(content[i + 1], content[i + 1]?.text?.[0]))) return child;
      return { ...child, marks: (child.marks ?? []).filter((mark) => !DELIMITED.has(mark.type)) };
    });
    while (content.at(-1)?.type === "hard_break") content = content.slice(0, -1);
    // A plain item with nothing under its line, which is written as that line.
    content = content.flatMap((child) => (child.type === "list" && child.attrs?.kind === "plain" && child.content?.length === 1 ? child.content : [child]));
    // Empty paragraphs, but one the content needs.
    const type = schema.nodes[json.type];
    const without = content.filter((child) => !isEmpty(child));
    const fits = (list: Json[]) => !type || type.validContent(Fragment.fromJSON(schema, list));
    if (fits(without)) content = without;
    else if (content.some(isEmpty) && fits([...without, { type: "paragraph" }])) content = [...without, { type: "paragraph" }];
    return { ...json, content };
  };
  return schema.nodeFromJSON(keep(node.toJSON()));
}

/**
 * Throws unless the page's Markdown is its own fixed point (Markdown written from the document
 * reads back to a document that writes the same Markdown), and its HTML reads back to the same
 * document as far as HTML can keep it (`asHTMLKeeps`).
 */
export function checkRoundTrips(state: EditorState) {
  const markdown = markdownOf(state);
  const written = markdown.serialize(asMarkdownKeeps(state.doc));
  const again = markdown.serialize(markdown.parse(written));
  if (again !== written) throw new Error(`Markdown doesn't read back as written:\n${lineDifference(written, again)}`);
  const html = getHTML(state.doc);
  const read = parseContent(state.schema, html);
  if (!read.eq(state.doc) && JSON.stringify(asHTMLKeeps(read.toJSON())) !== JSON.stringify(asHTMLKeeps(state.doc.toJSON())))
    throw new Error(`HTML doesn't read back to the document: ${difference(state.doc, read)}`);
}

/** Runs `actions` on a Notion page, checking the invariants after each, then undoes and redoes all of it. */
export function executePage(actions: Action[]) {
  const editor = setup(pageExtension, START);
  const { view } = editor;
  try {
    // Block ids are given at the first edit, outside the history: make one that changes nothing, so the page starts with them.
    view.dispatch(skipHistory(view.state.tr.insertText("x", 1).delete(1, 2)));
    const start = view.state.doc;
    if (history.undoDepth(view.state) > 0) throw new Error("giving the blocks ids added an undo step");
    checkValid(view.state);
    checkIds(start);
    for (const [index, action] of actions.entries()) {
      const before = view.state;
      try {
        act(editor, action);
      } catch (error) {
        throw new Error(`action ${index} (${action.kind}) threw: ${error instanceof Error ? error.stack : error}`);
      }
      try {
        checkStep(before, view.state, action);
      } catch (error) {
        throw new Error(`after action ${index} (${action.kind}): ${error instanceof Error ? error.message : error}`);
      }
    }
    // Every edit undone gives back the page as it was, and as many redone, as it is.
    const ended = view.state;
    const end = ended.doc;
    const redos = history.redoDepth(view.state);
    let undone = 0;
    while (history.undoDepth(view.state) > 0 && undone < 500) {
      const depth = history.undoDepth(view.state);
      if (!press(view, "Mod-z")) throw new Error(`undo refused with ${depth} to go`);
      if (history.undoDepth(view.state) !== depth - 1 || history.redoDepth(view.state) !== redos + undone + 1)
        throw new Error(
          `an undo left ${history.undoDepth(view.state)} to undo and ${history.redoDepth(view.state)} to redo, from ${depth} and ${redos + undone}`,
        );
      undone++;
    }
    if (!view.state.doc.eq(start)) throw new Error(`undo-all doesn't return to the start: ${difference(start, view.state.doc)}`);
    checkValid(view.state);
    for (let n = 0; n < undone; n++) if (!press(view, "Mod-Shift-z")) throw new Error(`redo refused with ${undone - n} to go`);
    if (!view.state.doc.eq(end)) throw new Error(`redo-all doesn't return to the end: ${difference(end, view.state.doc)}`);
    sameComments(ended, view.state, "redo-all");
    checkValid(view.state);
  } finally {
    release(view);
    editor.destroy();
  }
}

/**
 * Drops the document listener prosemirror-view 1.44 leaves after a hidden selection (a cell or
 * node selected): it waits for the DOM selection to move, comparing a stored copy with itself, so it
 * never goes, and `destroy` keeps it, holding the view. Thousands of runs would run out of memory.
 */
function release(view: EditorView) {
  const guard = (view as unknown as { input: { hideSelectionGuard: EventListener | null } }).input.hideSelectionGuard;
  if (guard) view.dom.ownerDocument.removeEventListener("selectionchange", guard);
}

/** How many plain items in `doc` have nothing under them. */
const barePlainItems = (doc: Node) => positionsOf(doc, (node) => node.type.name === "list" && node.attrs.kind === "plain" && node.childCount < 2).length;

/**
 * Throws when Tab or Shift+Tab left a plain item with nothing under it: the list's commands lift its
 * line out. Other edits (a range deleted over its body, a paste, a merge) may leave one, which is
 * valid, drawn and written as its line.
 */
function checkPlainItems(before: Node, after: Node) {
  if (barePlainItems(after) > barePlainItems(before)) throw new Error(`Tab or Shift+Tab left a plain item with nothing under it:\n${after}`);
}

/**
 * Throws unless every comment's anchor is in the document, in order, and orphaned exactly when its
 * text is gone; and unless the active comment is one of them.
 */
export function checkComments(state: EditorState) {
  const { comments, active } = commentsOf(state);
  for (const { id, from, to, orphaned } of comments) {
    if (from < 0 || to > state.doc.content.size || from > to) throw new Error(`comment ${id} is at ${from}-${to}, outside the document`);
    if (orphaned !== (from === to)) throw new Error(`comment ${id} at ${from}-${to} is ${orphaned ? "" : "not "}orphaned`);
  }
  if (active !== null && !comments.some((c) => c.id === active)) throw new Error(`the active comment ${active} isn't one`);
}

/** Throws unless `a` and `b` anchor the same comments at the same text, as history promises when it brings back a document. */
function sameComments(a: EditorState, b: EditorState, what: string) {
  const anchors = (state: EditorState) => JSON.stringify(commentsOf(state).comments);
  if (anchors(a) !== anchors(b)) throw new Error(`${what} doesn't put the comments back:\n${anchors(a)}\n---- now:\n${anchors(b)}`);
}

/** Kinds that only ever change the document through history, or not at all. */
const NOT_EDITS = new Set(["select", "fold", "mode", "swap", "comment"]);

function checkStep(before: EditorState, after: EditorState, action: Action) {
  checkValid(after);
  checkComments(after);
  checkIds(after.doc);
  if (indents(action)) checkPlainItems(before.doc, after.doc);
  checkRoundTrips(after);
  // What isn't an edit adds no undo step: an appended transaction doesn't reach the history unless it means to.
  if (NOT_EDITS.has(action.kind) && history.undoDepth(after) > history.undoDepth(before))
    throw new Error(`a ${action.kind}, not an edit, added an undo step${after.doc.eq(before.doc) ? "" : ", and changed the document"}`);
  if (action.kind === "storm" && !after.doc.eq(before.doc))
    throw new Error(`undoing and redoing as often doesn't return to the document: ${difference(before.doc, after.doc)}`);
  if (action.kind === "storm") sameComments(before, after, "undoing and redoing as often");
  // A folded toggle the action wasn't aimed at keeps its body.
  if (action.kind === "undo" || action.kind === "redo" || action.kind === "storm") return;
  // What the action was aimed at: the toggle it folds, the block whose edge it put the cursor at, or the selection.
  const folding = action.kind === "fold" ? pick(positionsOf(before.doc, isToggle), action.at[0]) : undefined;
  const edge =
    action.kind === "boundary"
      ? pick(
          positionsOf(before.doc, (node) => node.isTextblock),
          action.at[0],
        )
      : undefined;
  // Or the toggle the action left the cursor in, which shows it: Tab carrying a line into a folded one.
  const holdsCursor = (pos: number) => {
    const node = pos < after.doc.content.size ? after.doc.nodeAt(pos) : null;
    return !!node && isToggle(node) && after.selection.from > pos && after.selection.to < pos + node.nodeSize;
  };
  const aimed = (pos: number, end: number) =>
    pos === folding ||
    (edge !== undefined && edge > pos && edge < end) ||
    [before.selection, after.selection].some(({ from, to }) => from <= end && to >= pos) ||
    holdsCursor(pos);
  const bodies = foldedBodies(after).map(({ body }) => body);
  for (const { pos, end, body } of foldedBodies(before)) {
    if (aimed(pos, end)) continue;
    const kept = bodies.findIndex((other) => body.every((node, i) => other[i]?.eq(node)));
    if (kept < 0) throw new Error(`the folded toggle at ${pos} lost its body or was unfolded:\n${before.doc.nodeAt(pos)}\n---- now:\n${after.doc}`);
    bodies.splice(kept, 1);
  }
}

/**
 * Press a key like "Enter", "Mod-b" or "Mod-Shift-z" as a browser sends it: with Shift, a letter's
 * key is its capital and its keyCode the letter's, which keymaps fall back to. (test-utils' `press`
 * sends the small letter, which a keymap binding the key without Shift takes too.)
 */
export function press(view: EditorView, combo: string) {
  const parts = combo.split("-");
  const named = parts.pop() || "-";
  const has = (m: string) => parts.includes(m);
  const letter = /^[a-z]$/.test(named);
  const event = new KeyboardEvent("keydown", {
    key: letter && has("Shift") ? named.toUpperCase() : named,
    ctrlKey: has("Mod") || has("Ctrl"),
    shiftKey: has("Shift"),
    altKey: has("Alt"),
    bubbles: true,
    cancelable: true,
  });
  if (letter) Object.defineProperty(event, "keyCode", { value: named.toUpperCase().charCodeAt(0) });
  return !!view.someProp("handleKeyDown", (f) => f(view, event));
}

type Editor = ReturnType<typeof setup>;

const BOUNDARY_KEYS = ["Enter", "Backspace", "Delete", "Tab", "Shift-Tab"];

/** Whether `action` presses Tab or Shift+Tab, as `act` reads it. */
function indents({ kind, at: [a = 0, , c = 0] }: Action) {
  const key = kind === "key" ? pick(KEYS, a) : kind === "boundary" ? pick(BOUNDARY_KEYS, c) : null;
  return key === "Tab" || key === "Shift-Tab";
}

function act(editor: Editor, { kind, at }: Action) {
  const { view } = editor;
  const state = view.state;
  const [a = 0, b = 0, c = 0, d = 0] = at;
  switch (kind) {
    case "type":
      return editor.type(pick(TEXTS, a)!);
    case "select":
      return select(editor, a, b, c);
    case "key":
      return press(editor.view, pick(KEYS, a)!);
    case "boundary": {
      // A textblock's start or end, then Enter, Backspace or Delete there.
      const blocks = positionsOf(state.doc, (node) => node.isTextblock);
      const pos = pick(blocks, a)!;
      const node = state.doc.nodeAt(pos)!;
      view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, b < 0.5 ? pos + 1 : pos + node.nodeSize - 1)));
      return press(editor.view, pick(BOUNDARY_KEYS, c)!);
    }
    case "turn": {
      const type = pick(
        blockTypesOf(state).filter((t) => t.turnInto),
        a,
      );
      return type?.turnInto?.(state, view.dispatch, view);
    }
    case "insert": {
      const type = pick(
        blockTypesOf(state).filter((t) => t.insert && t.node && !["image", "video", "file", "embed", "bookmark", "mention"].includes(t.node)),
        a,
      );
      return type?.insert?.(state, view.dispatch, view);
    }
    case "fold": {
      const pos = pick(positionsOf(state.doc, isToggle), a);
      return pos !== undefined && toggleFoldAt(pos)(state, view.dispatch, view);
    }
    case "table":
      return tableEdit(editor, a, b, c, d);
    case "paste": {
      // Copy a range of the page as the editor writes it to the clipboard, then paste it as HTML or as its text (Markdown).
      const from = posAt(state.doc, b);
      const to = posAt(state.doc, c);
      const slice = state.doc.slice(Math.min(from, to), Math.max(from, to));
      if (!slice.content.size) return;
      const { dom, text } = view.serializeForClipboard(slice);
      const html = d < 0.5 ? dom.innerHTML : "";
      // As a browser's paste event carries it: the HTML and its text, or the text (Markdown) alone.
      const clipboardData = { getData: (type: string) => (type === "text/html" ? html : type === "text/plain" ? text : "") };
      const event = Object.assign(new Event("paste"), { clipboardData }) as unknown as ClipboardEvent;
      return html ? view.pasteHTML(html, event) : view.pasteText(text, event);
    }
    case "undo":
      return press(editor.view, "Mod-z");
    case "redo":
      return press(editor.view, "Mod-Shift-z");
    case "storm": {
      let undone = 0;
      for (let n = 1 + Math.floor(a * 8); n > 0; n--) if (press(editor.view, "Mod-z")) undone++;
      for (; undone > 0; undone--) press(editor.view, "Mod-Shift-z");
      return;
    }
    case "mode":
      return setMode(modeOf(state) === "suggest" ? "edit" : "suggest")(state, view.dispatch);
    case "swap":
      return extras.reconfigure(extras.get(state) === swapped ? union() : swapped)(state, view.dispatch);
    case "comment":
      return comment(editor, a, b, c, d);
    case "around":
      return editAround(editor, a, b, c);
  }
  throw new Error(`no action ${kind}`);
}

/**
 * A thread's life as an app drives it: added over the text between two places, opened to reply
 * (made active), resolved (the app loads its anchors without it), or deleted.
 */
function comment(editor: Editor, a: number, b: number, c: number, d: number) {
  const { view } = editor;
  const { state } = view;
  const { comments } = commentsOf(state);
  const id = pick(comments, d)?.id;
  if (a < 0.4 || !id) {
    const { from, to } = TextSelection.between(state.doc.resolve(posAt(state.doc, b)), state.doc.resolve(posAt(state.doc, c)));
    return addComment(`c${Math.floor(d * 1e6)}`, { from, to })(state, view.dispatch);
  }
  if (a < 0.55) return setActiveComment(id)(state, view.dispatch);
  if (a < 0.75) return setComments(comments.filter((other) => other.id !== id))(state, view.dispatch);
  return removeComment(id)(state, view.dispatch);
}

/** An edit at a comment's end, or just inside or outside it: text typed, or a character deleted either way. */
function editAround(editor: Editor, a: number, b: number, c: number) {
  const { view } = editor;
  const { state } = view;
  const target = pick(
    commentsOf(state).comments.filter((other) => !other.orphaned),
    a,
  );
  if (!target) return;
  const end = b < 0.5 ? target.from : target.to;
  const pos = Math.min(state.doc.content.size, Math.max(0, end + (Math.floor(b * 6) % 3) - 1));
  view.dispatch(state.tr.setSelection(Selection.near(state.doc.resolve(pos))));
  if (c < 0.5) return editor.type(pick(TEXTS, c * 2)!);
  return press(view, c < 0.75 ? "Backspace" : "Delete");
}

function select(editor: Editor, a: number, b: number, c: number) {
  const { view } = editor;
  const { doc, tr } = view.state;
  if (a < 0.45) return view.dispatch(tr.setSelection(Selection.near(doc.resolve(posAt(doc, b)))));
  if (a < 0.85) return view.dispatch(tr.setSelection(TextSelection.between(doc.resolve(posAt(doc, b)), doc.resolve(posAt(doc, c)))));
  if (a < 0.95) {
    const pos = pick(
      positionsOf(doc, (node) => node.isBlock && NodeSelection.isSelectable(node)),
      b,
    );
    if (pos !== undefined) return view.dispatch(tr.setSelection(NodeSelection.create(doc, pos)));
  }
  return view.dispatch(tr.setSelection(new AllSelection(doc)));
}

function tableEdit(editor: Editor, a: number, b: number, c: number, d: number) {
  const { view } = editor;
  const { state } = view;
  // A table's controls are on the table: one folded away has none to use.
  const hidden = foldedBodies(state);
  const tablePos = pick(
    positionsOf(state.doc, (node) => node.type.name === "table").filter((pos) => !hidden.some((toggle) => pos > toggle.pos && pos < toggle.end)),
    a,
  );
  if (tablePos === undefined) return;
  const table = state.doc.nodeAt(tablePos)!;
  const map = TableMap.get(table);
  const axis: TableAxis = c < 0.5 ? "row" : "column";
  const size = axis === "row" ? map.height : map.width;
  const line = { axis, index: Math.floor(d * size) };
  const run = (command: ReturnType<typeof insertTableLine>) => command(view.state, view.dispatch, view);
  switch (Math.floor(b * 8)) {
    case 0:
      return run(insertTableLine(tablePos, line, d < 0.5 ? "before" : "after"));
    case 1:
      return run(deleteTableLine(tablePos, line));
    case 2:
      return run(moveTableLine(tablePos, line, Math.floor(c * size)));
    case 3:
      return run(duplicateTableLine(tablePos, line));
    case 4:
      return run(clearTableLine(tablePos, line));
    case 5:
      return run(toggleTableHeader(tablePos, axis));
    case 6: {
      // Cells from one to another, merged.
      const cells = map.map.filter((pos, i) => map.map.indexOf(pos) === i);
      const anchor = tablePos + 1 + pick(cells, c)!;
      const head = tablePos + 1 + pick(cells, d)!;
      view.dispatch(view.state.tr.setSelection(CellSelection.create(view.state.doc, anchor, head)));
      return run(mergeCells);
    }
    default: {
      const cell = tablePos + 1 + pick(map.map, d)!;
      view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(cell + 1))));
      return run(splitCell);
    }
  }
}
