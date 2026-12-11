import { baseKeymap, setBlockType as pmSetBlockType, toggleMark as pmToggleMark, wrapIn as pmWrapIn } from "prosemirror-commands";
import { type Attrs, type Fragment, MarkType, type Node, NodeType, type Schema } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import { defineKeymap } from "./builtins";
import { type Extension, Priority, union, withPriority } from "./extension";
import { defineFacet, type Facet, facetValue } from "./facet";

// Commands over node and mark types. Each also takes a type's name, looked up in the state's
// schema, and doesn't apply where the schema has no such type.

/** A state, or a view holding one. */
export type StateLike = EditorState | { readonly state: EditorState };
const stateOf = (from: StateLike): EditorState => ("state" in from ? from.state : from);

const nodeType = (schema: Schema, type: NodeType | string): NodeType | undefined => (typeof type === "string" ? schema.nodes[type] : type);
const markType = (schema: Schema, type: MarkType | string): MarkType | undefined => (typeof type === "string" ? schema.marks[type] : type);
/** Whether `attrs` has every attribute in `want`. */
const hasAttrs = (attrs: Attrs, want?: Attrs | null) => !want || Object.entries(want).every(([k, v]) => attrs[k] === v);

/** prosemirror-commands' `toggleMark`, for a mark type or its name. */
export const toggleMark =
  (type: MarkType | string, attrs?: Attrs | null, options?: Parameters<typeof pmToggleMark>[2]): Command =>
  (state, dispatch) => {
    const mark = markType(state.schema, type);
    return !!mark && pmToggleMark(mark, attrs, options)(state, dispatch);
  };

/** prosemirror-commands' `setBlockType`, for a node type or its name. */
export const setBlockType =
  (type: NodeType | string, attrs?: Attrs | null): Command =>
  (state, dispatch) => {
    const node = nodeType(state.schema, type);
    return !!node && pmSetBlockType(node, attrs)(state, dispatch);
  };

/** prosemirror-commands' `wrapIn`, for a node type or its name. */
export const wrapIn =
  (type: NodeType | string, attrs?: Attrs | null): Command =>
  (state, dispatch) => {
    const node = nodeType(state.schema, type);
    return !!node && pmWrapIn(node, attrs)(state, dispatch);
  };

/** The schema's plain block: `paragraph`, or its first textblock that isn't code. */
const plainBlock = (schema: Schema) => schema.nodes.paragraph ?? Object.values(schema.nodes).find((type) => type.isTextblock && !type.spec.code);

/** A command that makes the selected textblocks `type`, or plain blocks when they already are. */
export const toggleBlockType =
  (type: NodeType | string, attrs?: Attrs | null): Command =>
  (state, dispatch) => {
    const node = nodeType(state.schema, type);
    if (!node) return false;
    const plain = plainBlock(state.schema);
    if (isBlockActive(state, node, attrs ?? undefined)) return !!plain && pmSetBlockType(plain)(state, dispatch);
    return pmSetBlockType(node, attrs)(state, dispatch);
  };

/** A command that wraps the selection in `type`, or lifts it out of the nearest one it is in. */
export const toggleWrap =
  (type: NodeType | string, attrs?: Attrs | null): Command =>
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

/** A command that replaces the selection with a node, selecting it when it is an atom. */
export const insertNode =
  (type: Node | NodeType | string, attrs?: Attrs | null): Command =>
  (state, dispatch) => {
    const node = typeof type === "object" && "nodeSize" in type ? type : nodeType(state.schema, type)?.createAndFill(attrs);
    if (!node) return false;
    if (dispatch) {
      const tr = state.tr.replaceSelectionWith(node);
      const at = tr.selection.from;
      if (node.isAtom && tr.doc.nodeAt(at - node.nodeSize)?.eq(node)) tr.setSelection(NodeSelection.create(tr.doc, at - node.nodeSize));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Options for `insertParagraph`. */
export interface InsertParagraphOptions {
  /** The textblock to insert. Defaults to the schema's plain block. */
  type?: NodeType | string;
  /** Its content. Defaults to none. */
  content?: Fragment;
}

/** A command that inserts a textblock between blocks at `pos` and puts the cursor in it. */
export const insertParagraph =
  (pos: number, { type, content }: InsertParagraphOptions = {}): Command =>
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
export const clearFormatting: Command = (state, dispatch) => {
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

/** Whether `mark` is in the selection, or stored at the cursor. */
function isMarkActive(state: EditorState, mark: MarkType, attrs?: Attrs): boolean {
  const { from, to, empty, $from } = state.selection;
  const matches = (marks: readonly { type: MarkType; attrs: Attrs }[]) => marks.some((m) => m.type === mark && hasAttrs(m.attrs, attrs));
  if (empty) return matches(state.storedMarks ?? $from.marks());
  return state.doc.rangeHasMark(from, to, mark) && (!attrs || matches(state.doc.resolve(from + 1).marks()));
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
export function isInside(source: StateLike, type: NodeType | string): boolean {
  const state = stateOf(source);
  const node = nodeType(state.schema, type);
  return !!node && around(state, (n) => n.type === node);
}

/**
 * Whether a mark or node type is active: a mark in the selection, every selected textblock of a
 * textblock type, or a selected or enclosing node of any other.
 */
export function isActive(source: StateLike, type: NodeType | MarkType | string, attrs?: Attrs): boolean {
  const state = stateOf(source);
  const mark = typeof type === "string" ? state.schema.marks[type] : type instanceof MarkType ? type : undefined;
  if (mark) return isMarkActive(state, mark, attrs);
  const node = typeof type === "string" ? state.schema.nodes[type] : type instanceof NodeType ? type : undefined;
  if (!node) return false;
  if (node.isTextblock) return isBlockActive(state, node, attrs);
  const matches = (n: Node) => n.type === node && hasAttrs(n.attrs, attrs);
  const { selection } = state;
  return (selection instanceof NodeSelection && matches(selection.node)) || around(state, matches);
}

/**
 * A ProseMirror `Command` that extensions extend, as Wordgard's commands are: run, it asks each
 * handler in priority order until one applies, then its fallback. Keys bind to the command, so a
 * key, a toolbar button and a mobile return key all run the same handlers, and moving the command to
 * other keys is `command.bind(keys)`, not a new handler.
 */
export interface NamedCommand extends Command {
  /** Its name, for debugging. */
  readonly name: string;
  /** The handlers, highest priority first. */
  readonly handlers: Facet<Command>;
  /**
   * An extension that adds a handler. Several in one priority run in the order given. A handler is a
   * command, asked without `dispatch` whenever something wants to know whether the command applies
   * (a button enabling itself), so it acts only when given `dispatch`.
   */
  handler(handler: Command): Extension<never, never>;
  /** The key handlers, highest priority first. */
  readonly keyHandlers: Facet<Command>;
  /**
   * An extension that adds a handler for the command's keys only: pressed, a key bound to the command
   * asks these first, then the command; run any other way (a button), the command skips them. For
   * what a key means besides the command, as Enter in a list starts an item where it would send:
   * `sendMessage.keyHandler(continueList)`, while the Send button still sends.
   */
  keyHandler(handler: Command): Extension<never, never>;
  /**
   * Its keys bound to it, at its key priority (low by default). Any handler adds it; add it alone to
   * bind the keys with only the fallback.
   */
  readonly keymap: Extension;
  /**
   * Bind it to `keys` in place of its defaults: `send.bind(["Mod-Enter"])`. The highest `bind` wins;
   * `bind([])` unbinds it, so its keys reach whatever is bound below.
   */
  bind(keys: readonly string[]): Extension<never, never>;
}

/** Options for `defineCommand`. */
export interface CommandOptions {
  /** Its name, for debugging. */
  name: string;
  /** Keys bound to the command, once any extension adds a handler or binds it: `["Enter"]`. */
  keys?: readonly string[];
  /** The priority its keys are bound at: low by default, so a key bound anywhere else wins. */
  priority?: Priority;
  /** What runs when no handler applies. */
  fallback?: Command;
}

/** Each named command's keys in a state, for `keysOf`. */
const boundKeys = new WeakMap<Command, (state: EditorState) => readonly string[]>();

/**
 * The keys bound to a named command in a state, as ProseMirror names them (`Mod-k`), the defaults
 * or a `bind`'s: none where it is unbound (`bind([])`), or not in the editor at all. For a hint, a
 * tooltip or `aria-keyshortcuts` that names the key a host chose. A key a keymap above takes with
 * `null` still counts.
 */
export function keysOf(source: StateLike, command: NamedCommand): readonly string[] {
  return boundKeys.get(command)?.(stateOf(source)) ?? [];
}

/** A command that extensions add handlers to: `const toggleFold = defineCommand({ name: "toggleFold", keys: ["Mod-."] })`. */
export function defineCommand({ name, keys = [], priority = Priority.low, fallback }: CommandOptions): NamedCommand {
  const command: Command = (state, dispatch, view) => {
    for (const handler of facetValue(state, handlers)) if (handler(state, dispatch, view)) return true;
    return fallback ? fallback(state, dispatch, view) : false;
  };
  // Which keys: the highest `bind`'s, else the defaults.
  const bound = defineFacet<readonly string[], readonly string[]>({ static: true, name: `${name} keys`, combine: (inputs) => inputs[0] ?? keys });
  // Whether its keys are bound at all: its keymap is in the editor.
  const keyed = defineFacet<true, boolean>({ static: true, name: `${name} keyed`, combine: (inputs) => inputs.length > 0 });
  // A key runs the key handlers, then the command itself; both read their handlers from the state at the key press.
  const pressed: Command = (state, dispatch, view) => {
    for (const handler of facetValue(state, keyHandlers)) if (handler(state, dispatch, view)) return true;
    return command(state, dispatch, view);
  };
  const keymap = union(
    withPriority(
      defineKeymap((ctx) => Object.fromEntries(ctx.facet(bound).map((key) => [key, pressed]))),
      priority,
    ),
    keyed.of(true),
  );
  boundKeys.set(command, (state) => (facetValue(state, keyed) ? facetValue(state, bound) : []));
  const handlers = defineFacet<Command>({ name: `${name} handlers`, enables: keys.length ? keymap : undefined });
  const keyHandlers = defineFacet<Command>({ name: `${name} key handlers`, enables: keys.length ? keymap : undefined });
  Object.defineProperty(command, "name", { value: name });
  return Object.assign(command, {
    handlers,
    handler: (handler: Command) => handlers.of(handler),
    keyHandlers,
    keyHandler: (handler: Command) => keyHandlers.of(handler),
    keymap,
    bind: (to: readonly string[]) => union(bound.of(to), keymap),
  });
}

/** Enter: handlers, then ProseMirror's own (a new line in code, split the block, lift an empty one). */
export const enter = defineCommand({ name: "enter", keys: ["Enter"], fallback: baseKeymap.Enter });
/** Backspace: handlers, then ProseMirror's own (delete the selection, join backward, select the node before). */
export const deleteBackward = defineCommand({ name: "deleteBackward", keys: ["Backspace"], fallback: baseKeymap.Backspace });
/** Delete: handlers, then ProseMirror's own (delete the selection, join forward, select the node after). */
export const deleteForward = defineCommand({ name: "deleteForward", keys: ["Delete"], fallback: baseKeymap.Delete });
/** Tab: handlers only. */
export const indent = defineCommand({ name: "indent", keys: ["Tab"] });
/** Shift+Tab: handlers only. */
export const outdent = defineCommand({ name: "outdent", keys: ["Shift-Tab"] });
