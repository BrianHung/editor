import { type Command, correction, Effect } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { changedMapping, editorError, isDOMNode, isUndoRedo, mapPos } from "@editor-components/core/internal";

import type { Node as PMNode } from "prosemirror-model";
import { type EditorState, NodeSelection, Plugin, PluginKey, Selection, TextSelection, type Transaction } from "prosemirror-state";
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
}

interface Open {
  pos: number;
  select: MathSelect;
}

interface PluginState {
  /** In a popover: the open equation, open only while it is the selected node. In place, the selection says. */
  open: Open | null;
}

/** Opens an equation in a popover, or with `null` closes it. */
export const setOpen = Effect.define<Open | null>({
  name: "setOpen",
  map: (open, mapping) => {
    if (!open) return null;
    const pos = mapPos(open.pos, mapping);
    return pos === undefined ? undefined : { ...open, pos };
  },
});

const key = new PluginKey<PluginState>("math-editing");

/**
 * Each plugin's edit mode. A construction option is never plugin state: a reconfigure keeps a
 * plugin's state by its key, so a mode kept there would outlive the `math({ edit })` that set it.
 */
const modes = new WeakMap<Plugin, MathEditMode>();

/**
 * An equation opened in a popover, at its position: an event, heard with `onEffect` or
 * `useEffectListener`, so a popover's field starts afresh each time one opens, the same one again
 * included.
 */
export const mathOpened = Effect.define<number>({ name: "mathOpened", map: mapPos });

/** An equation node, inline or block. */
export const isMath = (node: PMNode | null | undefined): node is PMNode => node?.type.name === "math_inline" || node?.type.name === "math_block";

export function openOf(state: EditorState): Open | null {
  const plugin = key.getState(state);
  if (!plugin) return null;
  if (mathEditModeOf(state) === "popover") return plugin.open;
  // In place, an equation is open while the selection is in its source.
  const { selection } = state;
  const { $from, $to } = selection;
  if (!(selection instanceof TextSelection) || !$from.sameParent($to) || !isMath($from.parent)) return null;
  const all = $from.parentOffset === 0 && $to.parentOffset === $to.parent.content.size && !selection.empty;
  return { pos: $from.before(), select: all ? "all" : $from.parentOffset === 0 ? "start" : "end" };
}

const shown = new WeakMap<PMNode, MathEditing>();

/** The equation open for editing, if any: the same object until it, its source or its place changes. */
export const mathEditingOf = (state: EditorState): MathEditing | null => {
  const open = openOf(state);
  const node = open && state.doc.nodeAt(open.pos);
  if (!open || !isMath(node)) return null;
  const edit = mathEditModeOf(state);
  const cached = shown.get(node);
  if (cached && cached.pos === open.pos && cached.edit === edit && cached.select === open.select) return cached;
  const editing: MathEditing = { pos: open.pos, block: node.isBlock, latex: node.textContent, edit, select: open.select };
  shown.set(node, editing);
  return editing;
};

/** Where this editor edits equations: `math({ edit })`. */
export const mathEditModeOf = (state: EditorState): MathEditMode => {
  const plugin = key.get(state);
  return (plugin && modes.get(plugin)) ?? "popover";
};

/**
 * Open the equation at `pos` in `tr`'s document. In a popover it is selected and its field opens;
 * in place the cursor goes into its source, at its start or end, or around all of it.
 */
export function enterMathIn(tr: Transaction, pos: number, select: MathSelect, edit: MathEditMode): Transaction {
  const node = tr.doc.nodeAt(pos);
  if (!isMath(node)) throw editorError("math/no-equation", `No equation at ${pos}.`, { kind: RangeError });
  if (edit === "popover") return Effect.add(tr.setSelection(NodeSelection.create(tr.doc, pos)), setOpen.of({ pos, select }), mathOpened.of(pos));
  const from = pos + 1;
  const to = pos + node.nodeSize - 1;
  return tr.setSelection(TextSelection.create(tr.doc, select === "start" ? from : to, select === "all" ? from : undefined));
}

/** How `openMathAt` opens an equation. */
export interface OpenMathOptions {
  /** What of its source the cursor lands on: all of it by default. */
  select?: MathSelect | undefined;
}

/** Open the equation at `pos` for editing, with the cursor on `select` of its source. */
export const openMathAt =
  (pos: number, { select = "all" }: OpenMathOptions = {}): Command =>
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
    const tr = Effect.add(state.tr, setOpen.of(null));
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
 * from a field merges with another person's edit to the same equation. Fails when it is the source
 * already.
 */
export const setMathSource =
  (latex: string): Command =>
  (state, dispatch) => {
    const open = openOf(state);
    const node = open && state.doc.nodeAt(open.pos);
    if (!open || !isMath(node)) return false;
    const old = node.textContent;
    if (old === latex) return false;
    if (!dispatch) return true;
    const { start, end } = sharedEnds(old, latex);
    const from = open.pos + 1 + start;
    const to = open.pos + 1 + old.length - end;
    const inserted = latex.slice(start, latex.length - end);
    dispatch(inserted ? state.tr.replaceWith(from, to, state.schema.text(inserted)) : state.tr.delete(from, to));
    return true;
  };

/** The open equation after `tr`: as set, or mapped, and closed once it isn't the selected node. */
function openAfter(edit: MathEditMode, tr: Transaction, value: PluginState, state: Pick<EditorState, "doc" | "selection">): PluginState {
  if (edit === "in-place") return value;
  const set = Effect.valuesOf(tr, setOpen).at(-1);
  if (set === null) return value.open ? { ...value, open: null } : value;
  if (set) return { ...value, open: set };
  if (!value.open) return value;
  const mapped = changedMapping(tr).mapResult(value.open.pos);
  // Open only while it is the selected node: a click or a key that moves the selection
  // elsewhere (another equation, the text) closes it, as does the equation going.
  const { selection } = state;
  if (mapped.deleted || !isMath(state.doc.nodeAt(mapped.pos)) || !(selection instanceof NodeSelection && selection.from === mapped.pos)) {
    return { ...value, open: null };
  }
  return mapped.pos === value.open.pos ? value : { ...value, open: { ...value.open, pos: mapped.pos } };
}

/**
 * In place, the browser's cursor beside an equation and at the near end of its source are the
 * same DOM position to ProseMirror, which then leaves it where it was: the cursor going in or
 * out of an inline equation is put where it belongs, so typing lands on the right side. The
 * view draws a cursor leaning into the node before it, with no public way to pick the side,
 * so this writes the DOM selection after the view has drawn it (DESIGN.md, internals).
 */
function placeCursorBeside(edit: MathEditMode, view: EditorView, prev: EditorState) {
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
  const root: DocumentOrShadowRoot & { getSelection?: (() => globalThis.Selection | null) | undefined } = view.root;
  const domSelection = root.getSelection?.();
  if (domSelection && (domSelection.anchorNode !== node || domSelection.anchorOffset !== offset)) domSelection.collapse(node, offset);
}

/** Where the equation open after `tr` is, as `openOf` reads it from the state `tr` makes. */
function openPosAfter(edit: MathEditMode, tr: Transaction, state: EditorState): number | null {
  if (edit === "popover") return openAfter(edit, tr, key.getState(state) ?? { open: null }, tr).open?.pos ?? null;
  const { selection } = tr;
  const { $from, $to } = selection;
  return selection instanceof TextSelection && $from.sameParent($to) && isMath($from.parent) ? $from.before() : null;
}

/**
 * An inline equation closed empty has nothing to show, so the edit or the selection change that
 * closes it removes it (`correction`). Another peer's edit, an undo and a redo never do, as no
 * correction runs on them: an undo would lose the redo.
 */
export const removeClosedEmpty = (edit: MathEditMode) =>
  correction.of((tr, state) => {
    const was = openOf(state);
    if (!was || (!tr.docChanged && !tr.selectionSet)) return;
    const mapped = changedMapping(tr).mapResult(was.pos);
    if (mapped.deleted || openPosAfter(edit, tr, state) === mapped.pos) return;
    const node = tr.doc.nodeAt(mapped.pos);
    if (node?.type.name !== "math_inline" || node.content.size > 0) return;
    tr.delete(mapped.pos, mapped.pos + node.nodeSize);
  });

/**
 * Tracks the open equation and marks it with a node decoration (`data-editing` with the edit mode);
 * opens an equation when it is clicked. `removeClosedEmpty` removes an inline equation left empty as it closes.
 */
export const mathEditingPlugin = (edit: MathEditMode) => {
  const plugin = new Plugin<PluginState>({
    key,
    props: {
      // Only an editor that can be edited opens an equation; a read-only one just shows it. The
      // equation is the one the browser hit, found from the event's target: ProseMirror's
      // `handleClick` goes by the click's coordinates, which a mouse event rounds to whole pixels,
      // and KaTeX's glyphs reach past the equation's own box, so a click on its edge can resolve to
      // the text around it.
      handleClick(view, _pos, event) {
        if (!view.editable || !isDOMNode(event.target)) return false;
        const pos = view.posAtDOM(event.target, 0);
        const $pos = view.state.doc.resolve(pos);
        // In place, a click in an open equation's source puts the cursor there, as in any text.
        if (isMath($pos.parent) && openOf(view.state)?.pos === $pos.before()) return false;
        const at = isMath(view.state.doc.nodeAt(pos)) ? pos : isMath($pos.parent) ? $pos.before() : null;
        if (at === null || !view.nodeDOM(at)?.contains(event.target)) return false;
        return openMathAt(at, { select: edit === "in-place" ? "end" : "all" })(view.state, view.dispatch);
      },
      decorations(state) {
        const open = openOf(state);
        const node = open && state.doc.nodeAt(open.pos);
        if (!open || !isMath(node)) return null;
        return DecorationSet.create(state.doc, [Decoration.node(open.pos, open.pos + node.nodeSize, { "data-editing": edit })]);
      },
    },
    state: {
      init: () => ({ open: null }),
      apply: (tr, value, _old, state) => openAfter(edit, tr, value, state),
    },
    view: () => ({ update: (view, prev) => placeCursorBeside(edit, view, prev) }),
  });
  modes.set(plugin, edit);
  return plugin;
};
