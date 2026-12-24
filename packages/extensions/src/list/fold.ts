import {
  Command,
  StateEffect,
  Prec,
  deleteBackward,
  deleteForward,
  enter,
  phrase,
  plugin,
  union,
  isInCode,
  mapPos,
  skipHistory,
  ariaKeyShortcuts,
  changedMapping,
  changedRanges,
  insertParagraph,
  attributesOf,
  setAttributes,
} from "@editor-components/core";
import type { Node } from "prosemirror-model";
import { type EditorState, PluginKey, Selection, NodeSelection, TextSelection, type Transaction, Plugin } from "prosemirror-state";
import { DecorationSet, Decoration, type EditorView } from "prosemirror-view";
import { blockOfFirstLine } from "../utils/structure";
import { joinTextblockTo } from "../utils/schema";
import { flatListAttrsOf } from "./shared";
import { chainCommands } from "prosemirror-commands";

/**
 * What toggle lists, flat lists' toggles and toggle headings share: a toggle is a block whose first child is its
 * summary and whose other children fold away. Which toggles are folded is this reader's own, kept
 * in the editor's state and never in the document, so folding one never edits the page for others.
 */
export interface Folds {
  folded: ReadonlySet<number>;
  /** The arrow in each summary, `data-folded` on folded toggles, and the line in an empty open one. */
  decorations: DecorationSet;
}
export const key = new PluginKey<Folds>("toggle-list");
/** Fold or unfold the toggle at a position. */
export const flipFold = StateEffect.define<number>({ name: "flipFold", map: mapPos });

/**
 * Whether `node`, a child of `parent`, is a toggle: an item of a toggle list, a flat list's toggle
 * item, or a toggle heading. Its summary is its first child, a line or a block that holds none (a
 * divider). A flat list's toggle can be given other blocks first (a paste, a join, a step of a
 * command); those are no summary, so until it has a line first it is an item that folds nothing,
 * and an edit at the end of its first blocks can never reach a line folded away.
 */
export const isToggleNode = (node: Node, parent: Node | null) =>
  (node.type.name === "toggle_heading" ||
    (node.type.name === "list_item" && parent?.type.name === "toggle_list") ||
    (node.type.name === "list" && flatListAttrsOf(node).kind === "toggle")) &&
  isSummary(node.firstChild);

const isSummary = (node: Node | null) => !!node && (node.isTextblock || node.isLeaf);

/** Whether the node at `pos` is a toggle. */
export const isToggleAt = (doc: Node, pos: number) => {
  const node = doc.nodeAt(pos);
  return !!node && isToggleNode(node, doc.resolve(pos).parent);
};

/**
 * Fold or unfold the toggle (a toggle list's item, a flat list's toggle, or a toggle heading) at `pos`, as `toggleFold`
 * does the cursor's. A cursor inside what folds away moves to the end of the summary.
 */
export const toggleFoldAt =
  (pos: number): Command =>
  (state, dispatch) => {
    const node = state.doc.nodeAt(pos);
    const summary = node?.firstChild;
    if (!key.getState(state) || !node || !summary || !isToggleAt(state.doc, pos)) return false;
    if (dispatch) {
      const tr = skipHistory(StateEffect.add(state.tr, flipFold.of(pos)));
      const bodyFrom = pos + 1 + summary.nodeSize;
      const { from, to } = state.selection;
      // To the end of the summary's text, or the summary itself when it holds none (a divider).
      if (!isFolded(state, pos) && to > bodyFrom && from < pos + node.nodeSize) tr.setSelection(Selection.near(tr.doc.resolve(bodyFrom), -1));
      dispatch(tr);
    }
    return true;
  };

/** Whether the toggle at `pos` is folded. */
export const isFolded = (state: EditorState, pos: number) => !!key.getState(state)?.folded.has(pos);

/** The toggle whose summary holds the cursor: its position and node. */
export function summaryAt(state: EditorState) {
  const { $from } = state.selection;
  const node = blockOfFirstLine($from);
  return node && $from.parent.isTextblock && isToggleNode(node, $from.node(-2)) ? { pos: $from.before(-1), node } : null;
}

/**
 * Fold or unfold the toggle whose summary holds the cursor. ⌘Enter; move it with
 * `toggleFold.keys(keys)`.
 */
export const toggleFold = Command.define({
  name: "toggleFold",
  keys: ["Mod-Enter"],
  prec: Prec.high,
  fallback: (state, dispatch) => {
    const summary = summaryAt(state);
    // In code, ⌘Enter is the code block's own (it leaves the block).
    if (!summary || isInCode(state.selection.$from)) return false;
    return toggleFoldAt(summary.pos)(state, dispatch);
  },
});

/**
 * Enter at the end of a summary: on an open toggle it starts the first block inside, on a folded
 * one the next block after it (another toggle in a list, folded as this one is; a
 * paragraph after a toggle heading). An empty summary is left to the list's own Enter, which leaves the list.
 *
 * Enter over text selected in a summary, here and below, is Enter at the caret the text's deletion
 * leaves: each takes the text out first.
 */
const enterAtSummaryEnd: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const summary = summaryAt(state);
  const paragraph = state.schema.nodes.paragraph;
  if (!summary || !paragraph || !$from.sameParent($to) || $to.parentOffset !== $to.parent.content.size || $from.parentOffset === 0) return false;
  const { pos, node } = summary;
  const folded = isFolded(state, pos);
  // A paragraph inside an open toggle, or after a folded toggle heading.
  const $line = !folded || node.type.name === "toggle_heading" ? state.doc.resolve(folded ? pos + node.nodeSize : $to.after()) : null;
  if ($line && !$line.parent.canReplaceWith($line.index(), $line.index(), paragraph)) return false;
  if (dispatch) {
    const tr = state.tr.delete($from.pos, $to.pos);
    if ($line) {
      const at = tr.mapping.map($line.pos);
      tr.insert(at, paragraph.create()).setSelection(TextSelection.create(tr.doc, at + 1));
    } else {
      const at = tr.mapping.map(pos + node.nodeSize);
      // The next toggle: another item, or another toggle of a flat list.
      tr.insert(at, node.type.create(node.type.name === "list" ? { kind: "toggle" } : null, paragraph.create()));
      StateEffect.add(tr, flipFold.of(at)).setSelection(TextSelection.create(tr.doc, at + 2));
    }
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/**
 * Enter inside a folded summary, with text on both sides of the caret the selection's deletion
 * leaves: what is after it starts the next block after the toggle, as Enter at its end does, and
 * the body stays folded under what is before it. The list's own split would take the body along
 * into the second half, open.
 */
const splitFoldedSummary: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const summary = summaryAt(state);
  const paragraph = state.schema.nodes.paragraph;
  if (!summary || !paragraph || !$from.sameParent($to) || !isFolded(state, summary.pos)) return false;
  if ($from.parentOffset === 0 || $to.parentOffset === $to.parent.content.size) return false;
  if (dispatch) {
    const { pos, node } = summary;
    const line = paragraph.create(null, $to.parent.content.cut($to.parentOffset));
    const heading = node.type.name === "toggle_heading";
    const tr = state.tr.delete($from.pos, $from.end());
    const at = tr.mapping.map(pos + node.nodeSize);
    tr.insert(at, heading ? line : node.type.create(node.type.name === "list" ? { kind: "toggle" } : null, line));
    dispatch(tr.setSelection(TextSelection.create(tr.doc, at + (heading ? 1 : 2))).scrollIntoView());
  }
  return true;
};

/**
 * Enter at the start of a summary with text, or of a folded toggle's empty summary over a body: an
 * empty line goes above the toggle, and the cursor, the summary and its fold stay together. A split
 * would leave the toggle an empty summary, with the text first in its body (a toggle heading's), or
 * move the fold off it onto the new line (a toggle list's item). A flat list's toggle is left to the
 * list's own split, which does this.
 */
const enterAtSummaryStart: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  const summary = summaryAt(state);
  if (!summary || !$from.sameParent($to) || $from.parentOffset > 0 || summary.node.type.name === "list") return false;
  const { pos, node } = summary;
  const foldedOverBody = node.childCount > 1 && isFolded(state, pos);
  if ($to.parentOffset === $to.parent.content.size && !foldedOverBody) return false;
  const line = node.type.name === "toggle_heading" ? state.schema.nodes.paragraph?.createAndFill() : node.type.createAndFill();
  const $pos = state.doc.resolve(pos);
  if (!line || !$pos.parent.canReplaceWith($pos.index(), $pos.index(), line.type)) return false;
  dispatch?.(state.tr.delete($from.pos, $to.pos).insert(pos, line).scrollIntoView());
  return true;
};

/**
 * Backspace in a toggle's only line, an empty one, takes the line away and goes back to the end of
 * the summary, rather than moving the line out of the toggle.
 */
const deleteEmptyBody: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.depth < 2 || $from.parent.content.size || $from.index(-1) !== 1) return false;
  const toggle = $from.node(-1);
  if (toggle.childCount !== 2 || !toggle.firstChild?.isTextblock || !isToggleNode(toggle, $from.node(-2))) return false;
  if (dispatch) {
    const tr = state.tr.delete($from.before(), $from.after());
    dispatch(tr.setSelection(TextSelection.create(tr.doc, $from.before() - 1)).scrollIntoView());
  }
  return true;
};

/**
 * Backspace and Delete at a toggle's edge join the two lines that meet there, and nothing else: the
 * toggle never takes in the blocks after it, nor gives up its summary. (ProseMirror's join would
 * wrap the next block into the toggle and then join the toggle with the one after, making that
 * one's summary a line of this one's body.) A folded toggle reads as its summary, so the line that
 * meets the block before or after it is the summary, never a line folded away.
 *
 * The end of the last line before `pos` someone sees, when the content before `pos` ends in a
 * toggle: an open one's last line, a folded one's summary. Null when it ends in no toggle; `-1` when
 * it does, but what ends it is no line (a divider), which a join can't reach.
 */
function lineBefore(state: EditorState, pos: number): number | null {
  const { doc } = state;
  let node = doc.resolve(pos).nodeBefore;
  let at = pos - (node?.nodeSize ?? 0);
  let toggle = false;
  while (node && !node.isTextblock) {
    if (isToggleNode(node, doc.resolve(at).parent)) {
      toggle = true;
      if (isFolded(state, at)) return node.firstChild?.isTextblock ? at + node.firstChild.nodeSize : -1;
    }
    const last: Node | null = node.lastChild;
    at += node.nodeSize - 1 - (last?.nodeSize ?? 0);
    node = last;
  }
  if (!toggle) return null;
  return node ? at + node.nodeSize - 1 : -1;
}

/** Move the textblock at `from` to the end of the line ending at `end`, which is before it, and put the cursor at the join. */
function joinLines(state: EditorState, end: number, from: number, dispatch?: (tr: Transaction) => void) {
  if (dispatch) {
    const tr = joinTextblockTo(state.tr, end, from);
    dispatch(tr.setSelection(TextSelection.create(tr.doc, end)).scrollIntoView());
  }
  return true;
}

/** Select the block at `pos`, as ProseMirror selects a block Delete can't join. */
function selectBlock(state: EditorState, pos: number, dispatch?: (tr: Transaction) => void) {
  dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, pos)).scrollIntoView());
  return true;
}

/** Where the block after `pos` starts, climbing out of the parents `pos` ends; and whether one of those was a toggle. */
function blockAfter(doc: Node, pos: number) {
  let $after = doc.resolve(pos);
  let toggle = false;
  while ($after.depth && $after.index() === $after.parent.childCount) {
    toggle ||= isToggleNode($after.parent, $after.node($after.depth - 1));
    $after = doc.resolve($after.after());
  }
  return { $after, toggle };
}

/** The first toggle down the first children of the block at `pos`, which a Delete before it reaches, or null. */
function toggleStarting(doc: Node, pos: number): number | null {
  for (let at = pos, node = doc.nodeAt(pos); node && !node.isTextblock; at++, node = node.firstChild) if (isToggleNode(node, doc.resolve(at).parent)) return at;
  return null;
}

/** Backspace at the start of a block right after a toggle: the block's line joins the toggle's last line in sight. */
const joinBackwardAcrossToggle: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || $from.parentOffset > 0 || !$from.parent.isTextblock || $from.index(-1) === 0) return false;
  const end = lineBefore(state, $from.before());
  if (end === null) return false;
  if (end < 0) return selectBlock(state, $from.before() - (state.doc.resolve($from.before()).nodeBefore?.nodeSize ?? 0), dispatch);
  return joinLines(state, end, $from.before(), dispatch);
};

/**
 * Delete at the end of a line: from a folded summary or a toggle's last line, the next block's line
 * joins this one when it is a line; before a toggle, or a block a line can't take, Delete selects it.
 */
const joinForwardAcrossToggle: Command = (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parentOffset < $from.parent.content.size) return false;
  const summary = summaryAt(state);
  const folded = !!summary && isFolded(state, summary.pos);
  const { $after, toggle } = blockAfter(state.doc, folded && summary ? summary.pos + summary.node.nodeSize : $from.after());
  const next = $after.nodeAfter;
  if (!next) return folded;
  const ahead = toggleStarting(state.doc, $after.pos);
  if (ahead !== null) return selectBlock(state, ahead, dispatch);
  if (!folded && !toggle) return false;
  return next.isTextblock ? joinLines(state, $from.pos, $after.pos, dispatch) : selectBlock(state, $after.pos, dispatch);
};

const SVG = "http://www.w3.org/2000/svg";

/**
 * The arrow before a summary: a button that says whether its toggle is open, and folds it when
 * pressed; `data-empty` with nothing inside, for a style to draw it fainter. It holds its triangle,
 * pointing down while open, so it shows with no stylesheet; the SVG's size is an attribute, which
 * any CSS rule overrides.
 */
function arrow(folded: boolean, empty: boolean) {
  return (view: EditorView, getPos: () => number | undefined) => {
    const doc = view.dom.ownerDocument;
    const button = doc.createElement("span");
    button.dataset.slot = "toggle-button";
    button.contentEditable = "false";
    button.style.userSelect = "none";
    setAttributes(button, attributesOf(view.state, "toggle-button", view.state.doc));
    const icon = doc.createElementNS(SVG, "svg");
    icon.setAttribute("viewBox", "0 0 16 16");
    icon.setAttribute("width", "12");
    icon.setAttribute("height", "12");
    icon.setAttribute("fill", "currentColor");
    icon.setAttribute("aria-hidden", "true");
    const path = doc.createElementNS(SVG, "path");
    path.setAttribute("d", "M3.5 2.05v11.9L14 8z");
    if (!folded) path.setAttribute("transform", "rotate(90 8 8)");
    icon.append(path);
    button.append(icon);
    button.setAttribute("role", "button");
    button.setAttribute("aria-label", phrase(view.state, "Contents"));
    button.setAttribute("aria-expanded", String(!folded));
    if (empty) button.dataset.empty = "";
    // Pressed from the keyboard on its line, as a to-do's box is: focusable, but not a tab stop, as
    // Tab stays in the text.
    button.tabIndex = -1;
    const keys = Command.keysOf(view.state, toggleFold);
    if (keys.length) button.setAttribute("aria-keyshortcuts", ariaKeyShortcuts(keys));
    const press = () => {
      const at = getPos();
      if (at === undefined) return;
      const $at = view.state.doc.resolve(at);
      toggleFoldAt($at.before($at.depth - 1))(view.state, view.dispatch);
    };
    button.addEventListener("mousedown", (event) => {
      if (event.button !== 0) return;
      // The text keeps its focus and its cursor.
      event.preventDefault();
      press();
    });
    // Focused, it presses as a button does.
    button.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      press();
    });
    return button;
  };
}

/** The line in an open toggle with nothing inside: pressed, it starts the first block there. */
function emptyLine(view: EditorView, getPos: () => number | undefined) {
  const line = view.dom.ownerDocument.createElement("div");
  line.dataset.slot = "toggle-placeholder";
  line.contentEditable = "false";
  line.style.userSelect = "none";
  setAttributes(line, attributesOf(view.state, "toggle-placeholder", view.state.doc));
  line.setAttribute("aria-hidden", "true");
  line.addEventListener("mousedown", (event) => {
    const at = getPos();
    if (event.button !== 0 || at === undefined) return;
    event.preventDefault();
    insertParagraph(at)(view.state, view.dispatch);
    view.focus();
  });
  return line;
}

/** A folded block's: out of the page and of what is read, whatever display a style gives it. */
const HIDDEN = { hidden: "", style: "display: none" };

/** The decorations of the toggles from `from` to `to`: the arrows, `data-folded`, and the line in an empty open one. */
function decorationsBetween(doc: Node, from: number, to: number, folded: ReadonlySet<number>): Decoration[] {
  const decorations: Decoration[] = [];
  doc.nodesBetween(from, to, (node, pos, parent) => {
    if (node.isTextblock) return false;
    if (isToggleNode(node, parent) && node.firstChild?.isTextblock) {
      const closed = folded.has(pos);
      const empty = node.childCount === 1;
      if (closed) {
        decorations.push(Decoration.node(pos, pos + node.nodeSize, { "data-folded": "" }));
        // What a folded toggle holds past its summary is hidden by the editor, not a stylesheet.
        node.forEach((child, offset, index) => {
          if (index > 0) decorations.push(Decoration.node(pos + 1 + offset, pos + 1 + offset + child.nodeSize, HIDDEN));
        });
      }
      const key = `toggle-${closed ? "closed" : "open"}${empty ? "-empty" : ""}`;
      decorations.push(Decoration.widget(pos + 2, arrow(closed, empty), { side: -1, key, ignoreSelection: true }));
      if (!closed && empty) decorations.push(Decoration.widget(pos + node.nodeSize - 1, emptyLine, { side: 1, key: "toggle-empty", ignoreSelection: true }));
    }
    return true;
  });
  return decorations;
}

/**
 * The decorations after a change: mapped, and drawn again only for the top-level blocks the change
 * touched. Typing in a page of many blocks walks the one it is in; a page that is one long list
 * at the top level is walked whole.
 */
function redecorate(tr: Transaction, set: DecorationSet, folded: ReadonlySet<number>): DecorationSet {
  const { doc } = tr;
  let mapped = set.map(changedMapping(tr), doc);
  for (const range of changedRanges([tr])) {
    const $from = doc.resolve(range.from);
    const $to = doc.resolve(range.to);
    const from = $from.depth ? $from.before(1) : $from.pos;
    const to = $to.depth ? $to.after(1) : $to.pos;
    mapped = mapped.remove(mapped.find(from, to, () => true).filter((d) => d.from >= from && d.to <= to));
    mapped = mapped.add(doc, decorationsBetween(doc, from, to, folded));
  }
  return mapped;
}

/** Unfold every toggle the selection's head is inside, below its summary: what's selected is shown. */
function reveal(tr: Transaction, folded: ReadonlySet<number>): ReadonlySet<number> {
  const { $head } = tr.selection;
  let out: Set<number> | null = null;
  for (let d = $head.depth - 1; d > 0; d--) {
    const pos = $head.before(d);
    if ($head.index(d) > 0 && folded.has(pos)) (out ??= new Set(folded)).delete(pos);
  }
  return out ?? folded;
}

/**
 * Whether `node` is `was` but for its own marks: a block a suggestion strikes out, or marks inserted,
 * where the change took it out and put it back, is still the toggle it was.
 */
const isSameBlock = (node: Node, was: Node) => node.hasMarkup(was.type, was.attrs, node.marks) && node.content.eq(was.content);

/**
 * The folds after `tr`: each mapped, and one whose toggle was deleted kept on the very same node
 * where the change put it back, the nearest to where it was when there are two (a suggestion's
 * struck block and its inserted copy). A fold is the reader's, outside the document, so every
 * change that rebuilds a range around a toggle (moving a block past it, lifting it out of a list,
 * an undo) would drop it; a node is a value, so one equal to it put back is the toggle as it was.
 */
function keptFolds(tr: Transaction, folded: ReadonlySet<number>): Set<number> {
  const mapping = changedMapping(tr);
  const kept = new Set<number>();
  const lost: { near: number; was: Node }[] = [];
  for (const pos of folded) {
    const moved = mapPos(pos, mapping);
    if (moved !== undefined) {
      if (isToggleAt(tr.doc, moved)) kept.add(moved);
    } else {
      const was = tr.before.nodeAt(pos);
      if (was) lost.push({ near: mapping.map(pos, -1), was });
    }
  }
  // Found by value, not identity: a command that rebuilds a list (flat-list's indent) puts back a copy.
  const ranges = lost.length ? changedRanges([tr]) : [];
  for (const { near, was } of lost) {
    let found = -1;
    for (const { from, to } of ranges)
      tr.doc.nodesBetween(from, to, (node, pos) => {
        if (!kept.has(pos) && isSameBlock(node, was) && (found < 0 || Math.abs(pos - near) < Math.abs(found - near))) found = pos;
        return !node.isTextblock;
      });
    if (found >= 0) kept.add(found);
  }
  return kept;
}

const decorateAll = (doc: Node, folded: ReadonlySet<number>) => DecorationSet.create(doc, decorationsBetween(doc, 0, doc.content.size, folded));

const foldPlugin = () =>
  new Plugin<Folds>({
    key,
    state: {
      init: (_, state) => ({ folded: new Set(), decorations: decorateAll(state.doc, new Set()) }),
      apply(tr, prev) {
        const flips = StateEffect.valuesOf(tr, flipFold);
        if (!tr.docChanged && !tr.selectionSet && !flips.length) return prev;
        let folded: ReadonlySet<number> = prev.folded;
        let refold = false;
        if (tr.docChanged && folded.size) {
          const kept = keptFolds(tr, folded);
          refold = kept.size !== folded.size;
          folded = kept;
        }
        // Each flip in turn: two of one toggle leave it as it was.
        for (const flip of flips) {
          const out = new Set(folded);
          if (!out.delete(flip)) out.add(flip);
          folded = out;
          refold = true;
        }
        // An edit can carry the cursor in too, by mapping: Tab moving its line under a folded toggle.
        if ((tr.selectionSet || tr.docChanged) && !flips.length) {
          const shown = reveal(tr, folded);
          refold ||= shown !== folded;
          folded = shown;
        }
        if (!refold && !tr.docChanged) return prev;
        // Folding or unfolding is rare and draws every toggle again; an edit maps them.
        const decorations = refold ? decorateAll(tr.doc, folded) : redecorate(tr, prev.decorations, folded);
        return { folded, decorations };
      },
    },
    props: {
      decorations: (state) => key.getState(state)?.decorations,
    },
  });

/** Folding, its arrows, Enter on a summary, ⌘Enter, Backspace in an empty body and joins at a toggle's edges, for every kind of toggle. Each toggle extension adds it; given twice, the first is kept. */
export const folding = Prec.high(
  union(
    plugin.of(foldPlugin()),
    toggleFold.keyBinding,
    enter.handler.of(chainCommands(enterAtSummaryStart, enterAtSummaryEnd, splitFoldedSummary)),
    deleteBackward.handler.of(chainCommands(deleteEmptyBody, joinBackwardAcrossToggle)),
    deleteForward.handler.of(joinForwardAcrossToggle),
  ),
);
