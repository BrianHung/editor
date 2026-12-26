import {
  Command,
  correction,
  Facet,
  StateEffect,
  Prec,
  changedMapping,
  editorError,
  isDOMNode,
  mode,
  mapPos,
  isInCode,
  arrowIsForward,
  type Popup,
} from "@editor-components/core";
import type { Node as PMNode, Fragment, Slice, NodeType, Schema } from "prosemirror-model";
import { type EditorState, NodeSelection, Plugin, PluginKey, Selection, TextSelection, type Transaction } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { undoInputRule, InputRule } from "prosemirror-inputrules";

/** How many characters `a` and `b` share at the start, and then at the end: what an edit from one to the other leaves. */
export function sharedEnds(a: string, b: string): { start: number; end: number } {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return { start, end };
}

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
export const setOpen = StateEffect.define<Open | null>({
  name: "setOpen",
  map: (open, mapping) => {
    if (!open) return null;
    const pos = mapPos(open.pos, mapping);
    return pos === undefined ? undefined : { ...open, pos };
  },
});

const key = new PluginKey<PluginState>("math-editing");

/**
 * Where equations are edited, as `math({ edit })` says: configuration, so a facet, never plugin
 * state, which a reconfigure keeps by its key and would outlive the `math` that set it. Two `math`
 * that say different places conflict, which throws (`core/config-conflict`).
 */
export const mathEditMode = Facet.define<MathEditMode, MathEditMode>({
  name: "mathEditMode",
  combine: (modes) =>
    Facet.combineConfig<{ edit: MathEditMode }>(
      modes.map((edit) => ({ edit })),
      { edit: "popover" },
    ).edit,
});

/**
 * An equation opened in a popover, at its position: an event, heard with `effectListener` or
 * `useEffectListener`, so a popover's field starts afresh each time one opens, the same one again
 * included.
 */
export const mathOpened = StateEffect.define<number>({ name: "mathOpened", map: mapPos });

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
export const mathEditModeOf = (state: EditorState): MathEditMode => mathEditMode.get(state);

/**
 * Open the equation at `pos` in `tr`'s document. In a popover it is selected and its field opens;
 * in place the cursor goes into its source, at its start or end, or around all of it.
 */
export function enterMathIn(tr: Transaction, pos: number, select: MathSelect, edit: MathEditMode): Transaction {
  const node = tr.doc.nodeAt(pos);
  if (!isMath(node)) throw editorError("math/no-equation", `No equation at ${pos}.`, { kind: RangeError });
  if (edit === "popover") return StateEffect.add(tr.setSelection(NodeSelection.create(tr.doc, pos)), setOpen.of({ pos, select }), mathOpened.of(pos));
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

export const closeMath: Command = (state, dispatch) => {
  const open = openOf(state);
  const node = open && state.doc.nodeAt(open.pos);
  return !!node && closeMathTo(node.isBlock ? "select" : "after")(state, dispatch);
};

/**
 * An equation open in a popover (`math({ edit: "popover" })`, the default) as a popup at it. One
 * edited in place has none.
 */
export const mathEditor: Popup<MathEditing> = {
  open: (state) => {
    const open = mathEditingOf(state);
    return open?.edit === "popover" ? open : null;
  },
  close: closeMath,
  requires: { extension: "math()", has: (state) => key.getState(state) !== undefined },
};

export const closeMathTo =
  (exit: MathExit): Command =>
  (state, dispatch) => {
    const open = openOf(state);
    const node = open && state.doc.nodeAt(open.pos);
    if (!open || !isMath(node)) return false;
    if (!dispatch) return true;
    const tr = StateEffect.add(state.tr, setOpen.of(null));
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
  const set = StateEffect.valuesOf(tr, setOpen).at(-1);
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
        if (!mode.isEditable(view.state) || !isDOMNode(event.target)) return false;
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
  return plugin;
};

/**
 * Inline math from the selection (⌘⌥E): the selected text in a line becomes the equation's source.
 * With nothing selected, an empty equation goes in at the cursor, open for editing.
 */
export const mathInlineFromSelection: Command = (state, dispatch) => {
  const type = state.schema.nodes.math_inline;
  const { $from, $to, from, to, empty } = state.selection;
  if (!type || !$from.sameParent($to) || !$from.parent.inlineContent || isInCode($from)) return false;
  if (!$from.parent.canReplaceWith($from.index(), $to.indexAfter(), type)) return false;
  if (!dispatch) return true;
  const latex = empty ? "" : state.doc.textBetween(from, to, " ");
  const tr = state.tr.replaceWith(from, to, type.create(null, latex ? state.schema.text(latex) : null));
  dispatch((latex ? tr : enterMathIn(tr, from, "start", mathEditModeOf(state))).scrollIntoView());
  return true;
};

/**
 * A block equation, open for editing: in place of an empty paragraph, or after the block the
 * selection ends in. A selected inline equation turns into a block one, keeping its source.
 */
export const insertMathBlock: Command = (state, dispatch) => {
  const type = state.schema.nodes.math_block;
  if (!type) return false;
  const { selection } = state;
  const inline = selection instanceof NodeSelection && selection.node.type.name === "math_inline" ? selection.node : null;
  const $to = selection.$to;
  // The innermost line the selection ends in, so a list item or a table cell keeps the equation;
  // none when a block is selected whole.
  let depth = $to.depth;
  while (depth > 0 && !$to.node(depth).isTextblock) depth--;
  const block = depth > 0 ? $to.node(depth) : null;
  // A line holding only the selected equation is empty once it goes.
  const emptyLine = !!block && (block.content.size === 0 || (!!inline && block.childCount === 1));
  const from = !block ? $to.pos : emptyLine ? $to.before(depth) : $to.after(depth);
  const $at = state.doc.resolve(from);
  if (!$at.parent.canReplaceWith($at.index(), $at.index() + (emptyLine ? 1 : 0), type)) return false;
  if (!dispatch) return true;
  const tr = state.tr;
  if (inline) tr.delete(selection.from, selection.to);
  const at = tr.mapping.map(from);
  tr.replaceWith(at, emptyLine && block ? tr.mapping.map(from + block.nodeSize) : at, type.create(null, inline?.content));
  dispatch(enterMathIn(tr, at, inline ? "end" : "start", mathEditModeOf(state)).scrollIntoView());
  return true;
};

export const insertMathInline = Command.define({ name: "insertMathInline", keys: ["Mod-Alt-e"], prec: Prec.high, fallback: mathInlineFromSelection });

/**
 * A slice as plain text, with each whole equation in dollar signs: `$$x^2$$` in a line, which block editors
 * read as an inline equation where one dollar is text, and `$$` lines around a block.
 */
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
    else if (math) out += open ? node.textContent : node.isBlock ? `$$\n${node.textContent}\n$$` : `$$${node.textContent}$$`;
    else if (node.isLeaf) out += node.type.spec.leafText?.(node) ?? "";
    else out += text(node.content, first ? Math.max(openStart - 1, 0) : 0, last ? Math.max(openEnd - 1, 0) : 0);
    if (node.isBlock && !last) out += "\n\n";
  });
  return out;
}

/** Plain text on the clipboard with equations in dollar signs, as Markdown and most math editors read them. */
export const mathClipboardPlugin = () => new Plugin({ props: { clipboardTextSerializer: (slice) => mathClipboardText(slice) } });

/** Take out the equation at `pos`: an inline one goes, a block one becomes an empty line, the cursor there. */
function removeMath(state: EditorState, pos: number, dispatch?: (tr: Transaction) => void) {
  const node = state.doc.nodeAt(pos);
  if (!isMath(node)) return false;
  if (!dispatch) return true;
  const tr = StateEffect.add(state.tr, setOpen.of(null));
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

/**
 * An arrow key, by the cursor: next to an inline equation it opens it from that side (the cursor at
 * its source's near end); at the edge of an equation's source it leaves on that side. In place, an
 * arrow off the end of a line onto a block equation opens it too; with a popover that selects it.
 */
export const mathArrow =
  (dir: "left" | "right" | "up" | "down"): Command =>
  (state, dispatch, view) => {
    if (view && !mode.isEditable(view.state)) return false;
    const { selection } = state;
    if (!(selection instanceof TextSelection) || !selection.empty) return false;
    const $cursor = selection.$from;
    const horizontal = dir === "left" || dir === "right";
    const forward = arrowIsForward(view, dir, $cursor.pos);
    if (isMath($cursor.parent)) {
      const atEdge = horizontal
        ? $cursor.parentOffset === (forward ? $cursor.parent.content.size : 0)
        : $cursor.parent.isBlock && (!view || view.endOfTextblock(dir));
      return atEdge && closeMathTo(forward ? "after" : "before")(state, dispatch);
    }
    if (horizontal) {
      const node = forward ? $cursor.nodeAfter : $cursor.nodeBefore;
      if (node?.type.name === "math_inline")
        return openMathAt(forward ? $cursor.pos : $cursor.pos - node.nodeSize, { select: forward ? "start" : "end" })(state, dispatch);
    }
    if (mathEditModeOf(state) === "in-place" && $cursor.depth > 0 && view?.endOfTextblock(dir)) {
      const $edge = state.doc.resolve(forward ? $cursor.after() : $cursor.before());
      const node = forward ? $edge.nodeAfter : $edge.nodeBefore;
      if (node?.type.name === "math_block")
        return openMathAt(forward ? $edge.pos : $edge.pos - node.nodeSize, { select: forward ? "start" : "end" })(state, dispatch);
    }
    return false;
  };

/** Enter: on a selected equation, open it; in an equation's source, leave it. */
export const mathEnter: Command = (state, dispatch, view) => {
  const { selection } = state;
  if (selection instanceof NodeSelection && isMath(selection.node))
    return (
      (!view || mode.isEditable(view.state)) && openMathAt(selection.from, { select: mathEditModeOf(state) === "in-place" ? "end" : "all" })(state, dispatch)
    );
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
 * TeX between dollar signs, as Pandoc and most Markdown math reads it: the opening `$` has no
 * backslash, word character or digit before it and no space after it (so `US$5`, `\$` and
 * `$ 5` stay text); the closing one, the `$` being typed, has no space or backslash before it (so
 * "$5 and $10" stays text). The source holds no `$`.
 */
const source = String.raw`([^\s$\\]|[^\s$][^$]*[^\s$\\])`;
const opening = String.raw`(?<![\\$\w])`;
const single = new RegExp(String.raw`${opening}\$${source}\$$`);
const double = new RegExp(String.raw`${opening}\$\$${source}\$\$$`);

/**
 * Whether a rule's match is plain text the person typed: all of it in one line, none of it code or
 * inside another node, and not after an open backtick. The input-rules plugin reads the line's text with an equation's source in
 * it, so a match can reach across an equation, or into a code span, without this.
 */
function plainText(state: EditorState, start: number, end: number, typed: string) {
  const $start = state.doc.resolve(start);
  if (isInCode($start) || end > $start.end()) return false;
  let plain = true;
  $start.parent.nodesBetween(start - $start.start(), end - $start.start(), (node) => {
    if (!node.isText || node.marks.some((mark) => mark.type.spec.code)) plain = false;
    return false;
  });
  if (!plain || state.doc.textBetween(start, end) + typed.slice(-1) !== typed) return false;
  // After an odd number of backticks the dollar signs are in a code span still being typed.
  return (state.doc.textBetween($start.start(), start, null, "\ufffc").split("`").length - 1) % 2 === 0;
}

const inlineRule = (regexp: RegExp, type: NodeType) =>
  new InputRule(
    regexp,
    (state, match, start, end) => {
      const $start = state.doc.resolve(start);
      const source = match[1];
      if (!source || !plainText(state, start, end, match[0]) || !$start.parent.canReplaceWith($start.index(), $start.index(), type)) return null;
      // The rule fires on the closing `$`, which isn't in the document yet; `end` is where it would go.
      return state.tr.replaceWith(start, end, type.create(null, state.schema.text(source))).scrollIntoView();
    },
    { inCode: false, inCodeMark: false },
  );

/** `$x^2$` or `$$x^2$$`, closed in a line, becomes inline math with the source between the dollar signs. */
export const inlineMathRules = (schema: Schema) => {
  const type = schema.nodes.math_inline;
  return type ? [inlineRule(double, type), inlineRule(single, type)] : [];
};

/** The line the cursor is in, where it starts, if it holds just `$$` and can become a block equation. */
function mathLine(state: EditorState): { from: number; type: NodeType } | null {
  const type = state.schema.nodes.math_block;
  const { $from, empty } = state.selection;
  if (!type || !empty || $from.depth === 0 || isInCode($from) || !$from.parent.isTextblock) return null;
  if ($from.parent.textContent !== "$$" || $from.parentOffset !== $from.parent.content.size) return null;
  const $line = state.doc.resolve($from.before());
  return $line.parent.canReplaceWith($line.index(), $line.index() + 1, type) ? { from: $from.before(), type } : null;
}

/** Replace the `$$` line with an open block equation. */
function blockFromLine(state: EditorState, { from, type }: { from: number; type: NodeType }) {
  // The `$$` goes, then the line changes type, so Backspace right after (undoing these steps) leaves
  // the cursor after the `$$` it puts back.
  const tr = state.tr.delete(from + 1, state.selection.from).setBlockType(from + 1, from + 1, type);
  return enterMathIn(tr, from, "start", mathEditModeOf(state));
}

/** `$$` and a space on an empty line becomes a block equation, open for editing. */
export const blockMathRule = () =>
  new InputRule(
    /^\$\$\s$/,
    (state) => {
      const line = mathLine(state);
      return line && blockFromLine(state, line);
    },
    { inCode: false, inCodeMark: false },
  );

/** Enter on a line of just `$$` makes it a block equation, open for editing. */
export const blockMathOnEnter: Command = (state, dispatch) => {
  const line = mathLine(state);
  if (!line) return false;
  dispatch?.(blockFromLine(state, line).scrollIntoView());
  return true;
};
