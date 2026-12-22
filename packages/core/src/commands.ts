import { baseKeymap, setBlockType as pmSetBlockType, toggleMark as pmToggleMark, wrapIn as pmWrapIn } from "prosemirror-commands";
import { type Attrs, type Fragment, MarkType, type Node, NodeType, type Schema } from "prosemirror-model";
import { type Command as PMCommand, type EditorState, NodeSelection, TextSelection } from "prosemirror-state";
import { liftTarget } from "prosemirror-transform";
import { keymap as keymapFacet, type Extension, Facet, facetValue, locate, Prec, union, type ExtensionContext } from "./facet";
import { sequence } from "./transaction";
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

/** prosemirror-commands' `setBlockType`, for a node type or its name. */
export const setBlockType =
  (type: NodeType | string, attrs?: Attrs | null): PMCommand =>
  (state, dispatch) => {
    const node = nodeType(state.schema, type);
    return !!node && pmSetBlockType(node, attrs)(state, dispatch);
  };

/** The schema's plain block: `paragraph`, or its first textblock that isn't code. */
const plainBlock = (schema: Schema) => schema.nodes.paragraph ?? Object.values(schema.nodes).find((type) => type.isTextblock && !type.spec.code);

/** A command that makes the selected textblocks `type`, or plain blocks when they already are. */
export const toggleBlockType =
  (type: NodeType | string, attrs?: Attrs | null): PMCommand =>
  (state, dispatch) => {
    const node = nodeType(state.schema, type);
    if (!node) return false;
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

/** A command that replaces the selection with a node, selecting it when it is an atom. */
export const insertNode =
  (type: Node | NodeType | string, attrs?: Attrs | null): PMCommand =>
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

/** @internal Options for `insertParagraph`. */
export interface InsertParagraphOptions {
  /** The textblock to insert. Defaults to the schema's plain block. */
  type?: NodeType | string | undefined;
  /** Its content. Defaults to none. */
  content?: Fragment | undefined;
}

/** @internal A command that inserts a textblock between blocks at `pos` and puts the cursor in it. */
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
 * Whether a mark or node type is active: a mark in the selection, every selected textblock of a
 * textblock type, or a selected or enclosing node of any other.
 */
export function isActive(state: EditorState, type: NodeType | MarkType | string, attrs?: Attrs): boolean {
  const mark = typeof type === "string" ? state.schema.marks[type] : type instanceof MarkType ? type : undefined;
  if (mark) return isMarkActive(state, mark, attrs);
  const node = typeof type === "string" ? state.schema.nodes[type] : type instanceof NodeType ? type : undefined;
  if (!node) return false;
  if (node.isTextblock) return isBlockActive(state, node, attrs);
  const matches = (n: Node) => n.type === node && hasAttrs(n.attrs, attrs);
  const { selection } = state;
  return (selection instanceof NodeSelection && matches(selection.node)) || around(state, matches);
}

const ARIA_MODIFIERS: Record<string, string> = { Mod: mac ? "Meta" : "Control", Cmd: "Meta", Ctrl: "Control" };

/**
 * @internal Keys as ProseMirror names them (`Alt-F10`, `Mod-Shift-b`), as `aria-keyshortcuts` writes them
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
   * A command that extensions add handlers to, as Wordgard's commands: run, it asks each handler in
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
    readonly keymap: Extension;
    /** An extension binding the command to `keys` in place of its defaults. The highest `keys` wins. */
    keys(keys: readonly string[]): Extension;
  }

  /** Options for `Command.define`. */
  export interface Options {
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

function define({ name, keys = [], prec = Prec.low, fallback }: Command.Options): Command.Named {
  const command: PMCommand = (state, dispatch, view) => {
    for (const handler of facetValue(state, handlers)) if (handler(state, dispatch, view)) return true;
    return fallback ? fallback(state, dispatch, view) : false;
  };
  // Which keys: the highest `keys`', else the defaults.
  const bound = Facet.define<readonly string[], readonly string[]>({ name: `${name} keys`, combine: (inputs) => inputs[0] ?? keys });
  // Whether its keys are bound at all: its keymap is in the editor.
  const keyed = Facet.define<true, boolean>({ name: `${name} keyed`, combine: (inputs) => inputs.length > 0 });
  // A key runs the key handlers, then the command itself; both read their handlers from the state at the key press.
  const pressed: PMCommand = (state, dispatch, view) => {
    for (const handler of facetValue(state, keyHandlers)) if (handler(state, dispatch, view)) return true;
    return command(state, dispatch, view);
  };
  const keymap = union(prec(keymapFacet.compute([bound], (ctx) => Object.fromEntries(ctx.facet(bound).map((key) => [key, pressed])))), keyed.of(true));
  boundKeys.set(command, (state) => {
    if (!facetValue(state, keyed)) return [];
    const kept = locate(state)?.made.commandKeys.get(pressed);
    return facetValue(state, bound).filter((key) => kept?.has(key));
  });
  const handlers = Facet.define<PMCommand>({ name: `${name} handler`, enables: keys.length ? keymap : undefined });
  const keyHandlers = Facet.define<PMCommand>({ name: `${name} keyHandler`, enables: keys.length ? keymap : undefined });
  Object.defineProperty(command, "name", { value: name });
  return Object.assign(command, {
    handler: handlers,
    keyHandler: keyHandlers,
    keymap,
    keys: (to: readonly string[]) => union(bound.of(to), keymap),
  });
}

/**
 * The keys bound to a named command in a state, as ProseMirror names them (`Mod-k`): none that a
 * higher keymap took away with `null`.
 */
function keysOf(state: EditorState, command: Command.Named): readonly string[] {
  return boundKeys.get(command)?.(state) ?? [];
}

/** Commands: `Command.define` makes a named one, `Command.sequence` runs several as one. */
export const Command = {
  /** Define a named command: `Command.define({ name: "toggleFold", keys: ["Mod-."] })`. */
  define,
  /** Several commands as one transaction. Asked without `dispatch`, it asks each of the state as it is. */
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
export const inputRule = Facet.define<InputRule | readonly InputRule[] | ((ctx: ExtensionContext) => InputRule | readonly InputRule[])>({
  name: "inputRule",
  enables: Prec.high(deleteBackward.handler.of(undoInputRule)),
});
