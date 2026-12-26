import { baseKeymap, setBlockType as pmSetBlockType, toggleMark as pmToggleMark, wrapIn as pmWrapIn } from "prosemirror-commands";
import { type Attrs, type Fragment, MarkType, type Node, NodeType, type ResolvedPos, type Schema } from "prosemirror-model";
import { type Command as PMCommand, type EditorState, NodeSelection, type Selection, TextSelection } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import { keymap as keymapFacet, type Extension, Facet, locate, Prec } from "./facet";
import { copyMeta, effectsIn, mapEffects, setEffects, skipHistory, skipsHistory, type StateEffect } from "./transaction";
import { allowDocChange, isAllowedDocChange, markDirect } from "./mode";
import { StepMap } from "prosemirror-transform";
import type { Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { mac } from "./dom";
import { type InputRule, undoInputRule } from "prosemirror-inputrules";

// Commands over node and mark types. Each also takes a type's name, looked up in the state's
// schema, and doesn't apply where the schema has no such type.

const nodeType = (schema: Schema, type: NodeType | string): NodeType | undefined => (typeof type === "string" ? schema.nodes[type] : type);
const markType = (schema: Schema, type: MarkType | string): MarkType | undefined => (typeof type === "string" ? schema.marks[type] : type);
/** Whether `attrs` has every attribute in `want`. */
const hasAttrs = (attrs: Attrs, want?: Attrs | null) => !want || Object.entries(want).every(([k, v]) => attrs[k] === v);

/**
 * prosemirror-commands' `toggleMark`, for a mark type or its name. On a selection only partly marked
 * it adds the mark to all of it, and takes the mark off only where
 * `isActive` says it is on, the whole selection.
 */
export const toggleMark =
  (type: MarkType | string, attrs?: Attrs | null, options?: Parameters<typeof pmToggleMark>[2]): PMCommand =>
  (state, dispatch) => {
    const mark = markType(state.schema, type);
    return !!mark && pmToggleMark(mark, attrs, { removeWhenPresent: false, ...options })(state, dispatch);
  };

/** prosemirror-commands' `setBlockType`, for a node type or its name. False for a type that isn't a textblock, which it can't set. */
export const setBlockType =
  (type: NodeType | string, attrs?: Attrs | null): PMCommand =>
  (state, dispatch) => {
    const node = nodeType(state.schema, type);
    return !!node?.isTextblock && pmSetBlockType(node, attrs)(state, dispatch);
  };

/** The schema's plain block: `paragraph`, or its first textblock that isn't code. */
const plainBlock = (schema: Schema) => schema.nodes.paragraph ?? Object.values(schema.nodes).find((type) => type.isTextblock && !type.spec.code);

/** A command that makes the selected textblocks `type`, or plain blocks when they already are. */
export const toggleBlockType =
  (type: NodeType | string, attrs?: Attrs | null): PMCommand =>
  (state, dispatch) => {
    const node = nodeType(state.schema, type);
    if (!node?.isTextblock) return false;
    const plain = plainBlock(state.schema);
    if (isBlockActive(state, node, attrs ?? undefined)) return !!plain && pmSetBlockType(plain)(state, dispatch);
    return pmSetBlockType(node, attrs)(state, dispatch);
  };

/** A command that wraps the selection in `type`, or lifts it out of the nearest one it is in. */
export const toggleWrap =
  (type: NodeType | string, attrs?: Attrs | null): PMCommand =>
  (state, dispatch) => {
    const node = nodeType(state.schema, type);
    if (!node) return false;
    if (!isInside(state, node)) return pmWrapIn(node, attrs)(state, dispatch);
    const { $from, $to } = state.selection;
    const range = $from.blockRange($to, (parent) => parent.type === node);
    const target = range && liftTarget(range);
    if (range == null || target == null) return false;
    dispatch?.(state.tr.lift(range, target).scrollIntoView());
    return true;
  };

/**
 * A command that replaces the selection with a node, selecting it when it is an atom. It applies
 * where the node can go: in the selection's parent, or in one around it that the parent is split out of.
 */
export const insertNode =
  (type: Node | NodeType | string, attrs?: Attrs | null): PMCommand =>
  (state, dispatch) => {
    const node = typeof type === "object" && "nodeSize" in type ? type : nodeType(state.schema, type)?.createAndFill(attrs);
    if (!node || !fitsAround(state.selection.$from, node)) return false;
    if (dispatch) {
      const tr = state.tr.replaceSelectionWith(node);
      if (node.isAtom) {
        // Mid-textblock, the block is fitted in by splitting it, so it isn't just before the cursor.
        let at = -1;
        tr.doc.nodesBetween(tr.mapping.map(state.selection.from, -1), tr.mapping.map(state.selection.to), (child, pos) => {
          if (child.eq(node)) at = pos;
        });
        if (at >= 0) tr.setSelection(NodeSelection.create(tr.doc, at));
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Whether `node` can go at `$pos` or in a node around it, as `replaceSelectionWith` places it. */
function fitsAround($pos: ResolvedPos, node: Node): boolean {
  for (let d = $pos.depth; d >= 0; d--) {
    const index = $pos.index(d);
    if ($pos.node(d).canReplaceWith(index, index, node.type, node.marks)) return true;
  }
  return false;
}

/** Options for `insertParagraph`. */
export interface InsertParagraphOptions {
  /** The textblock to insert. Defaults to the schema's plain block. */
  type?: NodeType | string | undefined;
  /** Its content. Defaults to none. */
  content?: Fragment | undefined;
}

/** A command that inserts a textblock between blocks at `pos` and puts the cursor in it. */
export const insertParagraph =
  (pos: number, { type, content }: InsertParagraphOptions = {}): PMCommand =>
  (state, dispatch) => {
    const node = type ? nodeType(state.schema, type) : plainBlock(state.schema);
    if (!node) return false;
    const $pos = state.doc.resolve(pos);
    if (!$pos.parent.canReplaceWith($pos.index(), $pos.index(), node)) return false;
    if (dispatch) {
      const tr = state.tr.insert(pos, node.create(null, content));
      dispatch(tr.setSelection(TextSelection.create(tr.doc, pos + 1)).scrollIntoView());
    }
    return true;
  };

/**
 * A command that removes every inclusive mark from the selection. Marks with `inclusive: false`,
 * like links, stay.
 */
export const clearFormatting: PMCommand = (state, dispatch) => {
  const { from, to, empty } = state.selection;
  if (empty) return false;
  const styles = Object.values(state.schema.marks).filter((type) => type.spec.inclusive !== false);
  if (!styles.some((type) => state.doc.rangeHasMark(from, to, type))) return false;
  if (dispatch) {
    const tr = state.tr;
    for (const type of styles) tr.removeMark(from, to, type);
    dispatch(tr);
  }
  return true;
};

/**
 * Whether `mark` is on all of the selection, or stored at the cursor: on every inline node in each
 * range that can take it, but for whitespace, as prosemirror-commands' `toggleMark` reads it with
 * `removeWhenPresent: false`. A selection only partly marked doesn't have it.
 */
function isMarkActive(state: EditorState, mark: MarkType, attrs?: Attrs): boolean {
  const { empty, $from, ranges } = state.selection;
  const has = (marks: readonly { type: MarkType; attrs: Attrs }[]) => marks.some((m) => m.type === mark && hasAttrs(m.attrs, attrs));
  if (empty) return has(state.storedMarks ?? $from.marks());
  let any = false;
  let all = true;
  for (const range of ranges) {
    const [from, to] = [range.$from.pos, range.$to.pos];
    state.doc.nodesBetween(from, to, (node, pos, parent) => {
      if (!all) return false;
      if (!node.isInline || !parent?.type.allowsMarkType(mark)) return true;
      if (node.isText && /^\s*$/.test(node.textBetween(Math.max(0, from - pos), Math.min(node.nodeSize, to - pos)))) return false;
      any = true;
      if (!has(node.marks)) all = false;
      return false;
    });
  }
  // Only whitespace selected: whether any of it has the mark, which the toggle then takes off.
  return any ? all : ranges.some((r) => state.doc.rangeHasMark(r.$from.pos, r.$to.pos, mark));
}

/** Whether every selected textblock is `node`, with `attrs`. */
function isBlockActive(state: EditorState, node: NodeType, attrs?: Attrs): boolean {
  let all = true;
  let any = false;
  state.doc.nodesBetween(state.selection.from, state.selection.to, (n) => {
    if (!n.isTextblock) return true;
    any = true;
    if (n.type !== node || !hasAttrs(n.attrs, attrs)) all = false;
    return false;
  });
  return any && all;
}

/** Whether a node around the selection's start passes `test`. */
const around = (state: EditorState, test: (node: Node) => boolean) => {
  const { $from } = state.selection;
  for (let d = $from.depth; d > 0; d--) if (test($from.node(d))) return true;
  return false;
};

/** Whether the selection is inside a node of `type`. */
function isInside(state: EditorState, type: NodeType | string): boolean {
  const node = nodeType(state.schema, type);
  return !!node && around(state, (n) => n.type === node);
}

/**
 * The nodes a selection holds whole, each the outermost wholly inside it, for any
 * selection but one in text: a selected node, every block of the document, or the blocks another
 * package's selection holds (a block selection). Null for a selection in text or an empty one, which
 * the textblocks it touches and the nodes around it stand for.
 */
export function selectedNodes(selection: Selection): readonly { node: Node; pos: number }[] | null {
  if (selection instanceof TextSelection || selection.empty) return null;
  const { from, to } = selection;
  const nodes: { node: Node; pos: number }[] = [];
  selection.$from.doc.nodesBetween(from, to, (node, pos) => {
    if (pos < from || pos + node.nodeSize > to) return true;
    nodes.push({ node, pos });
    return false;
  });
  return nodes.length ? nodes : null;
}

/**
 * Whether a mark or node type is active: a mark in the selection, every selected textblock of a
 * textblock type, or for any other every node the selection holds whole (`selectedNodes`) or a node
 * around it.
 */
export function isActive(state: EditorState, type: NodeType | MarkType | string, attrs?: Attrs): boolean {
  const mark = typeof type === "string" ? state.schema.marks[type] : type instanceof MarkType ? type : undefined;
  if (mark) return isMarkActive(state, mark, attrs);
  const node = typeof type === "string" ? state.schema.nodes[type] : type instanceof NodeType ? type : undefined;
  if (!node) return false;
  if (node.isTextblock) return isBlockActive(state, node, attrs);
  const matches = (n: Node) => n.type === node && hasAttrs(n.attrs, attrs);
  return !!selectedNodes(state.selection)?.every(({ node }) => matches(node)) || around(state, matches);
}

const ARIA_MODIFIERS: Record<string, string> = { Mod: mac ? "Meta" : "Control", Cmd: "Meta", Ctrl: "Control" };

/**
 * Keys as ProseMirror names them (`Alt-F10`, `Mod-Shift-b`), as `aria-keyshortcuts` writes them
 * (`Alt+F10 Meta+Shift+B`): what tells people the keys `Command.keysOf` reads.
 */
export function ariaKeyShortcuts(keys: readonly string[]): string {
  return keys
    .map((name) => {
      const modifiers = name.split(/-(?!$)/);
      const key = modifiers.pop() ?? "";
      return [...modifiers.map((m) => ARIA_MODIFIERS[m] ?? m), key.length === 1 ? key.toUpperCase() : key].join("+");
    })
    .join(" ");
}

/**
 * A ProseMirror command: `(state, dispatch?, view?) => boolean`, which acts only when given
 * `dispatch` and says, without it, whether it would. `Command.define` makes a named one.
 */
export type Command = PMCommand;

export declare namespace Command {
  /**
   * A command that extensions add handlers to: run, it asks each handler in
   * precedence order until one applies, then its fallback.
   */
  export interface Named extends PMCommand {
    /** Its name, for debugging. */
    readonly name: string;
    /** The handlers, highest precedence first: `command.handler.of(handler)` adds one, a command that acts only when given `dispatch`. */
    readonly handler: Facet<PMCommand>;
    /** The handlers asked only when one of the command's keys is pressed, highest precedence first. */
    readonly keyHandler: Facet<PMCommand>;
    /** The extension binding the command's keys at its precedence. A handler adds it when the command has default keys. */
    readonly keyBinding: Extension;
    /** An extension binding the command to `keys` in place of its defaults. The highest `keys` wins. */
    keys(keys: readonly string[]): Extension;
  }

  /** What `Command.define` makes a named command from. */
  export interface Spec {
    /** Its name, for debugging. */
    name: string;
    /** Keys bound to the command, once any extension adds a handler or rebinds it: `["Enter"]`. */
    keys?: readonly string[] | undefined;
    /** The precedence its keys are bound at. Defaults to `Prec.low`. */
    prec?: ((extension: Extension) => Extension) | undefined;
    /** What runs when no handler applies. */
    fallback?: PMCommand | undefined;
  }
}

/** Each named command's keys in a state, for `Command.keysOf`. */
const boundKeys = new WeakMap<PMCommand, (state: EditorState) => readonly string[]>();

function define({ name, keys = [], prec = Prec.low, fallback }: Command.Spec): Command.Named {
  const command: PMCommand = (state, dispatch, view) => {
    for (const handler of handlers.get(state)) if (handler(state, dispatch, view)) return true;
    return fallback ? fallback(state, dispatch, view) : false;
  };
  // Which keys: the highest `keys`' wins, so `.keys()` at a higher precedence rebinds; else the defaults.
  const bound = Facet.define<readonly string[], readonly string[]>({ name: `${name} keys`, combine: (inputs) => inputs[0] ?? keys });
  // Whether its keys are bound at all: its keymap is in the editor.
  const keyed = Facet.define<true, boolean>({ name: `${name} keyed`, combine: (inputs) => inputs.length > 0 });
  // A key runs the key handlers, then the command itself; both read their handlers from the state at the key press.
  const pressed: PMCommand = (state, dispatch, view) => {
    for (const handler of keyHandlers.get(state)) if (handler(state, dispatch, view)) return true;
    return command(state, dispatch, view);
  };
  const keymap = [prec(keymapFacet.compute([bound], (ctx) => Object.fromEntries(ctx.facet(bound).map((key) => [key, pressed])))), keyed.of(true)];
  boundKeys.set(command, (state) => {
    if (!keyed.get(state)) return [];
    const kept = locate(state)?.made.commandKeys.get(pressed);
    return bound.get(state).filter((key) => kept?.has(key));
  });
  const handlers = Facet.define<PMCommand>({ name: `${name} handler`, enables: keys.length ? keymap : undefined });
  const keyHandlers = Facet.define<PMCommand>({ name: `${name} keyHandler`, enables: keys.length ? keymap : undefined });
  Object.defineProperty(command, "name", { value: name });
  return Object.assign(command, {
    handler: handlers,
    keyHandler: keyHandlers,
    keyBinding: keymap,
    keys: (to: readonly string[]) => [bound.of(to), keymap],
  });
}

/**
 * The keys bound to a named command in a state, as ProseMirror names them (`Mod-k`): none that a
 * higher keymap took away with `null`.
 */
function keysOf(state: EditorState, command: Command.Named): readonly string[] {
  return boundKeys.get(command)?.(state) ?? [];
}

// Several commands as one.

/**
 * Add `next`, made from `tr`'s document, to `tr`: its steps, selection, stored marks, scroll and
 * effects, and its meta when it is a command's own, but `addToHistory`, which is the whole
 * sequence's (`sequence`).
 */
function extendWith(tr: Transaction, next: Transaction, effects: readonly StateEffect<unknown>[], own: boolean): Transaction {
  const carried = [...mapEffects(effectsIn(tr), next.mapping), ...effects];
  for (const step of next.steps) tr.step(step);
  if (next.selectionSet) tr.setSelection(next.selection.map(tr.doc, StepMap.empty));
  if (next.storedMarksSet) tr.setStoredMarks(next.storedMarks);
  if (next.scrolledIntoView) tr.scrollIntoView();
  // An appended transaction's meta is about it alone: a normalizer's `addToHistory: false` isn't the command's.
  if (own) copyMeta(next, tr, ["addToHistory"]);
  return setEffects(tr, carried);
}

/**
 * Run `commands` in turn from `state`, each on the state the ones before it left, giving `took` each
 * transaction one makes, its own effects, and what the state made of it. Without `took`, the last
 * is only asked. Null when one doesn't apply, or a filter refuses what one made (a limit, a lock).
 *
 * A transaction goes in as it is, past the mode's guard and not recorded alone: what runs them
 * whole is judged and recorded (the suggest mode's record of it).
 */
function inTurn(
  state: EditorState,
  commands: readonly Command[],
  view: EditorView | undefined,
  took?: (made: Transaction, effects: readonly StateEffect<unknown>[], applied: readonly Transaction[]) => void,
): EditorState | null {
  let current = state;
  for (const [i, command] of commands.entries()) {
    if (!took && i === commands.length - 1) return command(current, undefined, view) ? current : null;
    const made: Transaction[] = [];
    if (!command(current, (t) => made.push(t), view)) return null;
    for (const t of made) {
      // Taken before the marks below, which are for applying it here alone.
      const effects = effectsIn(t);
      const applied = current.applyTransaction(markDirect(isAllowedDocChange(t) ? t : allowDocChange(t)));
      if (!applied.transactions.length) return null;
      took?.(t, effects, applied.transactions);
      current = applied.state;
    }
  }
  return current;
}

/**
 * A command that runs `commands` in turn, each on the state the ones before it left, and dispatches
 * one transaction. It applies only when every command does.
 *
 * Asked without `dispatch`, it runs them the same way on states of its own, thrown away after,
 * since a command may apply only after another has run (a block selected, then turned into a
 * heading): it answers what running it would, once per state, as a menu asks it on every draw. The
 * last command is only asked. A step that may have nothing left to do is a command that returns
 * true either way.
 *
 * The transaction stays out of the history only when the commands' own do: those that edit, or
 * every one when none edits. A selection step's `addToHistory: false` isn't the edit's after it.
 */
export function sequence(...commands: Command[]): Command {
  const answers = new WeakMap<EditorState, boolean>();
  return (state, dispatch, view) => {
    if (!dispatch) {
      let answer = answers.get(state);
      if (answer === undefined) answers.set(state, (answer = inTurn(state, commands, view) !== null));
      return answer;
    }
    const tr = state.tr;
    const own: Transaction[] = [];
    // What plugins append to a command's transaction (a normalizer) is in the state the next is given, so in this one too.
    const ran = inTurn(state, commands, view, (made, effects, applied) => {
      for (const each of applied) extendWith(tr, each, each === made ? effects : effectsIn(each), each === made);
      own.push(made);
    });
    if (!ran) return false;
    const edits = own.filter((t) => t.docChanged);
    if ((edits.length ? edits : own).every(skipsHistory)) skipHistory(tr);
    dispatch(tr);
    return true;
  };
}

/** Commands: `Command.define` makes a named one, `Command.sequence` runs several as one. */
export const Command = {
  /** Define a named command: `Command.define({ name: "toggleFold", keys: ["Mod-."] })`. */
  define,
  /** Several commands as one transaction. Asked without `dispatch`, it answers what running them would. */
  sequence,
  keysOf,
};

/** The Enter command, falling back to ProseMirror's `baseKeymap.Enter`. */
export const enter = define({ name: "enter", keys: ["Enter"], fallback: baseKeymap.Enter });
/** The Backspace command, falling back to ProseMirror's `baseKeymap.Backspace`. */
export const deleteBackward = define({ name: "deleteBackward", keys: ["Backspace"], fallback: baseKeymap.Backspace });
/** The Delete command, falling back to ProseMirror's `baseKeymap.Delete`. */
export const deleteForward = define({ name: "deleteForward", keys: ["Delete"], fallback: baseKeymap.Delete });
/** The undo command (⌘Z), with no fallback: a history adds its handler (`history`, or a collaboration's own). */
export const undo = define({ name: "undo", keys: ["Mod-z"], prec: Prec.high });
/** The redo command (⌘⇧Z, ⌘Y), with no fallback: a history adds its handler. */
export const redo = define({ name: "redo", keys: ["Mod-Shift-z", "Mod-y"], prec: Prec.high });
/** The Tab command, with no fallback. */
export const indent = define({ name: "indent", keys: ["Tab"] });
/** The Shift-Tab command, with no fallback. */
export const outdent = define({ name: "outdent", keys: ["Shift-Tab"] });

/** Input rules, gathered into the editor's one input-rules plugin. Backspace right after a rule undoes it. */
export const inputRule = Facet.define<InputRule | readonly InputRule[]>({
  name: "inputRule",
  enables: Prec.high(deleteBackward.handler.of(undoInputRule)),
});
