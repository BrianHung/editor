import { baseKeymap, setBlockType as pmSetBlockType, toggleMark as pmToggleMark, wrapIn as pmWrapIn } from "prosemirror-commands";
import { type Attrs, type Fragment, MarkType, type Node, NodeType, type Schema } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import { defineKeymap } from "./builtins";
import { type Extension, Priority, union, withPriority } from "./extension";
import { defineFacet, type Facet, facetValue, locate } from "./facet";

// Commands over node and mark types. Each also takes a type's name, looked up in the state's
// schema, and doesn't apply where the schema has no such type.

/** A state, or a view holding one. */
export type StateLike = EditorState | { readonly state: EditorState };
const stateOf = (from: StateLike): EditorState => ("state" in from ? from.state : from);

const nodeType = (schema: Schema, type: NodeType | string): NodeType | undefined => (typeof type === "string" ? schema.nodes[type] : type);
const markType = (schema: Schema, type: MarkType | string): MarkType | undefined => (typeof type === "string" ? schema.marks[type] : type);
/** Whether `attrs` has every attribute in `want`. */
const hasAttrs = (attrs: Attrs, want?: Attrs | null) => !want || Object.entries(want).every(([k, v]) => attrs[k] === v);

/**
 * prosemirror-commands' `toggleMark`, for a mark type or its name. On a selection only partly marked
 * it adds the mark to all of it, as Google Docs and Notion do: it takes the mark off only where
 * `isActive` says it is on, the whole selection.
 */
export const toggleMark =
  (type: MarkType | string, attrs?: Attrs | null, options?: Parameters<typeof pmToggleMark>[2]): Command =>
  (state, dispatch) => {
    const mark = markType(state.schema, type);
    return !!mark && pmToggleMark(mark, attrs, { removeWhenPresent: false, ...options })(state, dispatch);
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
function isInside(source: StateLike, type: NodeType | string): boolean {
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
 * A command that extensions add handlers to, as Wordgard's commands: run, it asks each handler in
 * priority order until one applies, then its fallback.
 */
export interface NamedCommand extends Command {
  /** Its name, for debugging. */
  readonly name: string;
  /** The handlers, highest priority first. */
  readonly handlers: Facet<Command>;
  /** An extension that adds a handler, a command that acts only when given `dispatch`. */
  handler(handler: Command): Extension<never, never>;
  /** The key handlers, highest priority first. */
  readonly keyHandlers: Facet<Command>;
  /** An extension that adds a handler asked only when one of the command's keys is pressed. */
  keyHandler(handler: Command): Extension<never, never>;
  /** The extension binding the command's keys at its key priority. A handler adds it when the command has default keys. */
  readonly keymap: Extension<never, never>;
  /** An extension binding the command to `keys` in place of its defaults. The highest `bind` wins. */
  bind(keys: readonly string[]): Extension<never, never>;
}

/** Options for `defineCommand`. */
export interface CommandOptions {
  /** Its name, for debugging. */
  name: string;
  /** Keys bound to the command, once any extension adds a handler or binds it: `["Enter"]`. */
  keys?: readonly string[];
  /** The priority its keys are bound at. Defaults to low. */
  priority?: Priority;
  /** What runs when no handler applies. */
  fallback?: Command;
}

/** Each named command's keys in a state, for `keysOf`. */
const boundKeys = new WeakMap<Command, (state: EditorState) => readonly string[]>();

/**
 * The keys bound to a named command in a state, as ProseMirror names them (`Mod-k`): none that a
 * higher keymap took away with `null`.
 */
export function keysOf(source: StateLike, command: NamedCommand): readonly string[] {
  return boundKeys.get(command)?.(stateOf(source)) ?? [];
}

// prosemirror-keymap's own test for what `Mod` means, which it doesn't export.
const mac = typeof navigator !== "undefined" && /Mac|iP(hone|[oa]d)/.test(navigator.platform);
const ARIA_MODIFIERS: Record<string, string> = { Mod: mac ? "Meta" : "Control", Cmd: "Meta", Ctrl: "Control" };

/**
 * Keys as ProseMirror names them (`Alt-F10`, `Mod-Shift-b`), as `aria-keyshortcuts` writes them
 * (`Alt+F10 Meta+Shift+B`): what tells people the keys `keysOf` reads.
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

/** Define a named command: `defineCommand({ name: "toggleFold", keys: ["Mod-."] })`. */
export function defineCommand({ name, keys = [], priority = Priority.low, fallback }: CommandOptions): NamedCommand {
  const command: Command = (state, dispatch, view) => {
    for (const handler of facetValue(state, handlers)) if (handler(state, dispatch, view)) return true;
    return fallback ? fallback(state, dispatch, view) : false;
  };
  // Which keys: the highest `bind`'s, else the defaults.
  const bound = defineFacet<readonly string[], readonly string[]>({ name: `${name} keys`, combine: (inputs) => inputs[0] ?? keys });
  // Whether its keys are bound at all: its keymap is in the editor.
  const keyed = defineFacet<true, boolean>({ name: `${name} keyed`, combine: (inputs) => inputs.length > 0 });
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
  boundKeys.set(command, (state) => {
    if (!facetValue(state, keyed)) return [];
    const kept = locate(state)?.made.commandKeys.get(pressed);
    return facetValue(state, bound).filter((key) => kept?.has(key));
  });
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

/** The Enter command, falling back to ProseMirror's `baseKeymap.Enter`. */
export const enter = defineCommand({ name: "enter", keys: ["Enter"], fallback: baseKeymap.Enter });
/** The Backspace command, falling back to ProseMirror's `baseKeymap.Backspace`. */
export const deleteBackward = defineCommand({ name: "deleteBackward", keys: ["Backspace"], fallback: baseKeymap.Backspace });
/** The Delete command, falling back to ProseMirror's `baseKeymap.Delete`. */
export const deleteForward = defineCommand({ name: "deleteForward", keys: ["Delete"], fallback: baseKeymap.Delete });
/** The undo command (⌘Z), with no fallback: a history adds its handler (`defineHistory`, or a collaboration's own). */
export const undo = defineCommand({ name: "undo", keys: ["Mod-z"], priority: Priority.high });
/** The redo command (⌘⇧Z, ⌘Y), with no fallback: a history adds its handler. */
export const redo = defineCommand({ name: "redo", keys: ["Mod-Shift-z", "Mod-y"], priority: Priority.high });
/** The Tab command, with no fallback. */
export const indent = defineCommand({ name: "indent", keys: ["Tab"] });
/** The Shift-Tab command, with no fallback. */
export const outdent = defineCommand({ name: "outdent", keys: ["Shift-Tab"] });
