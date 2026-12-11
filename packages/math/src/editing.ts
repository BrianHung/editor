import { addEffects, changedMapping, defineEffect, effectOf, isRemoteTransaction } from "@editor-components/core";
import type { Fragment, Node as PMNode, Slice } from "prosemirror-model";
import { isHistoryTransaction } from "prosemirror-history";
import { undoInputRule } from "prosemirror-inputrules";
import { type Command, type EditorState, NodeSelection, Plugin, PluginKey, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { sharedEnds } from "./text";

/**
 * Where an equation's TeX is edited: `"popover"` in a field anchored to the equation (the `/react`
 * entry's `MathEditor` parts), the equation previewing as you type; `"in-place"` in the line
 * itself, the source showing where the equation was while the cursor is in it.
 */
export type MathEditMode = "popover" | "in-place";

/** What of an equation's source the cursor lands on as it opens: its start, its end, or all of it. */
export type MathSelect = "start" | "end" | "all";

/** Where the cursor goes as an equation closes: before it, after it, or onto it, selected. */
export type MathExit = "before" | "after" | "select";

/** The equation open for editing. */
export interface MathEditing {
  /** The equation's position. */
  pos: number;
  /** It is a block equation. */
  block: boolean;
  /** Its TeX source. */
  latex: string;
  /** Where its source is edited. */
  edit: MathEditMode;
  /** What of the source the cursor landed on as it opened: a popover's field selects it. */
  select: MathSelect;
  /** Counts openings, so a popover's field knows another one (or the same equation again) opened. */
  opened: number;
}

interface Open {
  pos: number;
  select: MathSelect;
  opened: number;
}

interface PluginState {
  edit: MathEditMode;
  /** In a popover: the open equation, open only while it is the selected node. In place, the selection says. */
  open: Open | null;
  /** How many times an equation has opened in this editor: the next opening's `opened`. */
  openings: number;
}

/** Opens an equation in a popover, or with `null` closes it. */
const setOpen = defineEffect<Omit<Open, "opened"> | null>({
  set: true,
  map: (open, mapping) => {
    if (!open) return null;
    const moved = mapping.mapResult(open.pos, 1);
    return moved.deletedAfter ? undefined : { ...open, pos: moved.pos };
  },
});

const key = new PluginKey<PluginState>("math-editing");

/** Whether an event's target is a node, by its type, as `instanceof` can't tell for one from another window. */
const isNode = (target: EventTarget | null): target is Node => !!target && "nodeType" in target;

/** An equation node, inline or block. */
export const isMath = (node: PMNode | null | undefined): node is PMNode => node?.type.name === "math_inline" || node?.type.name === "math_block";

function openOf(state: EditorState): Open | null {
  const plugin = key.getState(state);
  if (!plugin) return null;
  if (plugin.edit === "popover") return plugin.open;
  // In place, an equation is open while the selection is in its source.
  const { selection } = state;
  const { $from, $to } = selection;
  if (!(selection instanceof TextSelection) || !$from.sameParent($to) || !isMath($from.parent)) return null;
  const all = $from.parentOffset === 0 && $to.parentOffset === $to.parent.content.size && !selection.empty;
  return { pos: $from.before(), select: all ? "all" : $from.parentOffset === 0 ? "start" : "end", opened: 0 };
}

const shown = new WeakMap<PMNode, MathEditing>();

/** The equation open for editing, if any: the same object until it, its source or its place changes. */
export const mathEditingOf = (state: EditorState): MathEditing | null => {
  const plugin = key.getState(state);
  const open = openOf(state);
  const node = open && state.doc.nodeAt(open.pos);
  if (!plugin || !open || !isMath(node)) return null;
  const cached = shown.get(node);
  if (cached && cached.pos === open.pos && cached.edit === plugin.edit && cached.select === open.select && cached.opened === open.opened) return cached;
  const editing: MathEditing = { pos: open.pos, block: node.isBlock, latex: node.textContent, edit: plugin.edit, select: open.select, opened: open.opened };
  shown.set(node, editing);
  return editing;
};

/** Where this editor edits equations: `defineMath({ edit })`. */
export const mathEditModeOf = (state: EditorState): MathEditMode => key.getState(state)?.edit ?? "popover";

/**
 * Open the equation at `pos` in `tr`'s document. In a popover it is selected and its field opens;
 * in place the cursor goes into its source, at its start or end, or around all of it.
 */
export function enterMathIn(tr: Transaction, pos: number, select: MathSelect, edit: MathEditMode): Transaction {
  const node = tr.doc.nodeAt(pos);
  if (!isMath(node)) throw new RangeError(`No equation at ${pos}.`);
  if (edit === "popover") return addEffects(tr.setSelection(NodeSelection.create(tr.doc, pos)), setOpen.of({ pos, select }));
  const from = pos + 1;
  const to = pos + node.nodeSize - 1;
  return tr.setSelection(TextSelection.create(tr.doc, select === "start" ? from : to, select === "all" ? from : undefined));
}

/** Open the equation at `pos` for editing, with the cursor on `select` of its source (all of it by default). */
export const openMath =
  (pos: number, select: MathSelect = "all"): Command =>
  (state, dispatch) => {
    if (!isMath(state.doc.nodeAt(pos))) return false;
    dispatch?.(enterMathIn(state.tr, pos, select, mathEditModeOf(state)).scrollIntoView());
    return true;
  };

/**
 * Close the open equation, the cursor going after an inline equation and onto a block one, selected:
 * Escape. The source is already in the document; an inline equation left empty goes.
 */
export const closeMath: Command = (state, dispatch) => {
  const open = openOf(state);
  const node = open && state.doc.nodeAt(open.pos);
  return !!node && closeMathTo(node.isBlock ? "select" : "after")(state, dispatch);
};

/** Close the open equation with the cursor `exit`: before it, after it, or onto it, selected. */
export const closeMathTo =
  (exit: MathExit): Command =>
  (state, dispatch) => {
    const open = openOf(state);
    const node = open && state.doc.nodeAt(open.pos);
    if (!open || !isMath(node)) return false;
    if (!dispatch) return true;
    const tr = addEffects(state.tr, setOpen.of(null));
    const { pos } = open;
    let selection: Selection;
    if (exit === "select") selection = NodeSelection.create(tr.doc, pos);
    else if (node.isInline) selection = TextSelection.create(tr.doc, exit === "before" ? pos : pos + node.nodeSize);
    // Beside a block, the nearest place for a cursor: the line before or after it, or the block itself.
    else selection = exit === "before" ? Selection.near(tr.doc.resolve(pos), -1) : Selection.near(tr.doc.resolve(pos + node.nodeSize), 1);
    dispatch(tr.setSelection(selection).scrollIntoView());
    return true;
  };

/**
 * Set the open equation's source to `latex`, changing only the characters that differ, so an edit
 * from a field merges with another person's edit to the same equation.
 */
export const setMathSource =
  (latex: string): Command =>
  (state, dispatch) => {
    const open = openOf(state);
    const node = open && state.doc.nodeAt(open.pos);
    if (!open || !isMath(node)) return false;
    const old = node.textContent;
    if (old === latex || !dispatch) return true;
    const { start, end } = sharedEnds(old, latex);
    const from = open.pos + 1 + start;
    const to = open.pos + 1 + old.length - end;
    const inserted = latex.slice(start, latex.length - end);
    dispatch(inserted ? state.tr.replaceWith(from, to, state.schema.text(inserted)) : state.tr.delete(from, to));
    return true;
  };

/** Take out the equation at `pos`: an inline one goes, a block one becomes an empty line, the cursor there. */
function removeMath(state: EditorState, pos: number, dispatch?: (tr: Transaction) => void) {
  const node = state.doc.nodeAt(pos);
  if (!isMath(node)) return false;
  if (!dispatch) return true;
  const tr = addEffects(state.tr, setOpen.of(null));
  const paragraph = state.schema.nodes.paragraph;
  const $pos = state.doc.resolve(pos);
  if (node.isBlock && paragraph && $pos.parent.canReplaceWith($pos.index(), $pos.index() + 1, paragraph)) {
    tr.replaceWith(pos, pos + node.nodeSize, paragraph.create());
    tr.setSelection(TextSelection.create(tr.doc, pos + 1));
  } else {
    tr.delete(pos, pos + node.nodeSize);
    tr.setSelection(Selection.near(tr.doc.resolve(pos)));
  }
  dispatch(tr.scrollIntoView());
  return true;
}

/** Whether the line at `pos` runs right to left, so the arrow keys swap their sides. */
function rtl(view: EditorView | undefined, pos: number) {
  const win = view?.dom.ownerDocument.defaultView;
  if (!view || !win) return false;
  const { node } = view.domAtPos(pos);
  const element = node.nodeType === 1 ? node : node.parentNode;
  return element instanceof win.Element && win.getComputedStyle(element).direction === "rtl";
}

/**
 * An arrow key, by the cursor: next to an inline equation it opens it from that side (the cursor at
 * its source's near end); at the edge of an equation's source it leaves on that side. In place, an
 * arrow off the end of a line onto a block equation opens it too; with a popover that selects it.
 */
export const mathArrow =
  (dir: "left" | "right" | "up" | "down"): Command =>
  (state, dispatch, view) => {
    if (view && !view.editable) return false;
    const { selection } = state;
    if (!(selection instanceof TextSelection) || !selection.empty) return false;
    const $cursor = selection.$from;
    const horizontal = dir === "left" || dir === "right";
    const forward = horizontal ? (dir === "right") !== rtl(view, $cursor.pos) : dir === "down";
    if (isMath($cursor.parent)) {
      const atEdge = horizontal
        ? $cursor.parentOffset === (forward ? $cursor.parent.content.size : 0)
        : $cursor.parent.isBlock && (!view || view.endOfTextblock(dir));
      return atEdge && closeMathTo(forward ? "after" : "before")(state, dispatch);
    }
    if (horizontal) {
      const node = forward ? $cursor.nodeAfter : $cursor.nodeBefore;
      if (node?.type.name === "math_inline") return openMath(forward ? $cursor.pos : $cursor.pos - node.nodeSize, forward ? "start" : "end")(state, dispatch);
    }
    if (mathEditModeOf(state) === "in-place" && $cursor.depth > 0 && view?.endOfTextblock(dir)) {
      const $edge = state.doc.resolve(forward ? $cursor.after() : $cursor.before());
      const node = forward ? $edge.nodeAfter : $edge.nodeBefore;
      if (node?.type.name === "math_block") return openMath(forward ? $edge.pos : $edge.pos - node.nodeSize, forward ? "start" : "end")(state, dispatch);
    }
    return false;
  };

/** Enter: on a selected equation, open it; in an equation's source, leave it. */
export const mathEnter: Command = (state, dispatch, view) => {
  const { selection } = state;
  if (selection instanceof NodeSelection && isMath(selection.node))
    return (!view || view.editable) && openMath(selection.from, mathEditModeOf(state) === "in-place" ? "end" : "all")(state, dispatch);
  return !!openOf(state) && closeMath(state, dispatch);
};

/** Shift-Enter in a block equation's source: a new line. In an inline one, leave it. */
export const mathNewline: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!$from.sameParent($to) || !isMath($from.parent)) return false;
  if ($from.parent.isInline) return closeMath(state, dispatch);
  dispatch?.(state.tr.insertText("\n").scrollIntoView());
  return true;
};

/** ⌘A in an equation's source selects the source first, as in a code block. */
export const mathSelectAll: Command = (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!$from.sameParent($to) || !isMath($from.parent)) return false;
  const from = $from.start();
  const to = $from.end();
  if ($from.pos === from && $to.pos === to) return false;
  dispatch?.(state.tr.setSelection(TextSelection.create(state.doc, from, to)));
  return true;
};

/**
 * Backspace (`forward` for Delete) by an equation: right after (before) an inline one it selects it,
 * so a second press deletes it; in an empty source it takes the equation out, and at the start
 * (end) of a full one it does nothing rather than reach past it.
 */
export const mathDelete =
  (forward: boolean): Command =>
  (state, dispatch) => {
    const { selection } = state;
    if (selection instanceof NodeSelection && isMath(selection.node) && selection.node.content.size === 0) return removeMath(state, selection.from, dispatch);
    if (!(selection instanceof TextSelection) || !selection.empty) return false;
    const $cursor = selection.$from;
    if (isMath($cursor.parent)) {
      if ($cursor.parentOffset !== (forward ? $cursor.parent.content.size : 0)) return false;
      return $cursor.parent.content.size === 0 ? removeMath(state, $cursor.before(), dispatch) : true;
    }
    const node = forward ? $cursor.nodeAfter : $cursor.nodeBefore;
    if (node?.type.name !== "math_inline") return false;
    dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, forward ? $cursor.pos : $cursor.pos - node.nodeSize)));
    return true;
  };

/**
 * Backspace right after `$$` and a space made a block equation (which opens it, selected for a
 * popover): put the text back, as the history's Backspace does, with the cursor after it rather
 * than the restored line selected.
 */
export const undoMathRule: Command = (state, dispatch) => {
  const { selection } = state;
  if (!(selection instanceof NodeSelection) || !isMath(selection.node)) return false;
  return undoInputRule(state, dispatch && ((tr) => dispatch(tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(selection.to)), -1)))));
};

/**
 * Tracks the open equation and marks it with a node decoration (`data-editing` with the edit mode);
 * opens an equation when it is clicked; removes an inline equation left empty as it closes.
 */
export const mathEditingPlugin = (edit: MathEditMode) =>
  new Plugin<PluginState>({
    key,
    props: {
      // Only an editor that can be edited opens an equation; a read-only one just shows it. The
      // equation is the one the browser hit, found from the event's target: ProseMirror's
      // `handleClick` goes by the click's coordinates, which a mouse event rounds to whole pixels,
      // and KaTeX's glyphs reach past the equation's own box, so a click on its edge can resolve to
      // the text around it.
      handleClick(view, _pos, event) {
        if (!view.editable || !isNode(event.target)) return false;
        const pos = view.posAtDOM(event.target, 0);
        const $pos = view.state.doc.resolve(pos);
        // In place, a click in an open equation's source puts the cursor there, as in any text.
        if (isMath($pos.parent) && openOf(view.state)?.pos === $pos.before()) return false;
        const at = isMath(view.state.doc.nodeAt(pos)) ? pos : isMath($pos.parent) ? $pos.before() : null;
        if (at === null || !view.nodeDOM(at)?.contains(event.target)) return false;
        return openMath(at, edit === "in-place" ? "end" : "all")(view.state, view.dispatch);
      },
      decorations(state) {
        const open = openOf(state);
        const node = open && state.doc.nodeAt(open.pos);
        if (!open || !isMath(node)) return null;
        return DecorationSet.create(state.doc, [Decoration.node(open.pos, open.pos + node.nodeSize, { "data-editing": edit })]);
      },
    },
    state: {
      init: () => ({ edit, open: null, openings: 0 }),
      apply(tr, value, _old, state) {
        if (value.edit === "in-place") return value;
        const set = effectOf(tr, setOpen);
        if (set === null) return value.open ? { ...value, open: null } : value;
        if (set) return { ...value, open: { ...set, opened: value.openings + 1 }, openings: value.openings + 1 };
        if (!value.open) return value;
        const mapped = changedMapping(tr).mapResult(value.open.pos);
        // Open only while it is the selected node: a click or a key that moves the selection
        // elsewhere (another equation, the text) closes it, as does the equation going.
        const { selection } = state;
        if (mapped.deleted || !isMath(state.doc.nodeAt(mapped.pos)) || !(selection instanceof NodeSelection && selection.from === mapped.pos)) {
          return { ...value, open: null };
        }
        return mapped.pos === value.open.pos ? value : { ...value, open: { ...value.open, pos: mapped.pos } };
      },
    },
    // In place, the browser's cursor beside an equation and at the near end of its source are the
    // same DOM position to ProseMirror, which then leaves it where it was: the cursor going in or
    // out of an inline equation is put where it belongs, so typing lands on the right side. The
    // view draws a cursor leaning into the node before it, with no public way to pick the side,
    // so this writes the DOM selection after the view has drawn it (DESIGN.md, internals).
    // Reported upstream: pending.
    view: () => ({
      update(view, prev) {
        const { selection } = view.state;
        // Never while composing: the IME owns the DOM selection then, and moving it ends the composition.
        if (edit !== "in-place" || !selection.empty || view.composing || !view.hasFocus()) return;
        const now = openOf(view.state)?.pos;
        if (now === openOf(prev)?.pos) return;
        const $head = selection.$head;
        const inside = now !== undefined;
        if (!(inside ? $head.parent.isInline : $head.nodeBefore?.type.name === "math_inline" || $head.nodeAfter?.type.name === "math_inline")) return;
        // Into the source from its start, or out before the equation, the position leans right.
        const side = inside ? ($head.parentOffset === 0 ? 1 : -1) : $head.nodeAfter?.type.name === "math_inline" ? -1 : 1;
        const { node, offset } = view.domAtPos($head.pos, side);
        // A shadow root has `getSelection` only where the browser gives it one (Chromium), which its type doesn't say.
        const root: DocumentOrShadowRoot & { getSelection?: () => globalThis.Selection | null } = view.root;
        const domSelection = root.getSelection?.();
        if (domSelection && (domSelection.anchorNode !== node || domSelection.anchorOffset !== offset)) domSelection.collapse(node, offset);
      },
    }),
    // An inline equation closed empty has nothing to show, so it goes. Only the peer whose
    // selection left it removes it, and never in an undo or redo, which would lose the redo.
    appendTransaction(transactions, oldState, newState) {
      if (!transactions.some((tr) => tr.docChanged || tr.selectionSet)) return null;
      if (transactions.some((tr) => isRemoteTransaction(tr, newState) || isHistoryTransaction(tr))) return null;
      const was = openOf(oldState);
      if (!was) return null;
      let pos = was.pos;
      for (const tr of transactions) {
        const mapped = changedMapping(tr).mapResult(pos);
        if (mapped.deleted) return null;
        pos = mapped.pos;
      }
      if (openOf(newState)?.pos === pos) return null;
      const node = newState.doc.nodeAt(pos);
      if (node?.type.name !== "math_inline" || node.content.size > 0) return null;
      return newState.tr.delete(pos, pos + node.nodeSize);
    },
  });

/** A slice as plain text, with each whole equation in dollar signs: `$x^2$` in a line, `$$` lines around a block. */
export function mathClipboardText(slice: Slice): string {
  return text(slice.content, slice.openStart, slice.openEnd);
}

function text(fragment: Fragment, openStart: number, openEnd: number): string {
  let out = "";
  fragment.forEach((node, _offset, index) => {
    const first = index === 0;
    const last = index === fragment.childCount - 1;
    const open = (first && openStart > 0) || (last && openEnd > 0);
    const math: boolean = isMath(node);
    if (node.isText) out += node.text;
    // Part of one equation's source copies as just that.
    else if (math) out += open ? node.textContent : node.isBlock ? `$$\n${node.textContent}\n$$` : `$${node.textContent}$`;
    else if (node.isLeaf) out += node.type.spec.leafText?.(node) ?? "";
    else out += text(node.content, first ? Math.max(openStart - 1, 0) : 0, last ? Math.max(openEnd - 1, 0) : 0);
    if (node.isBlock && !last) out += "\n\n";
  });
  return out;
}

/** Plain text on the clipboard with equations in dollar signs, as Markdown and most math editors read them. */
export const mathClipboardPlugin = () => new Plugin({ props: { clipboardTextSerializer: (slice) => mathClipboardText(slice) } });
