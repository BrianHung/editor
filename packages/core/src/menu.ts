import { editorError } from "./diagnostic";
import type { Attrs, MarkType, NodeType } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { Command, isActive, setBlockType, toggleMark, toggleWrap } from "./commands";
import { isEditable } from "./mode";

// What a toolbar, a menu or a palette offers, as data: prosemirror-menu's `MenuItemSpec`, with its
// `run`, `select`, `enable` and `active`, and without its rendering, which is the app's.

/**
 * One thing a menu offers: what it runs, whether it is offered, applies and is on now, and its
 * words. Every surface reads the same item, so a toolbar's Bold and a palette's are one.
 */
export interface MenuItem {
  /** What names it among the others: `"bold"`, `"heading-1"`. */
  name: string;
  /** What it does. */
  run: Command;
  /** Whether it is offered now; an item that isn't is left out. Default: always. */
  select?: ((state: EditorState) => boolean) | undefined;
  /** Whether it applies now; one that doesn't shows as disabled. Default: `run`'s dry run. */
  enable?: ((state: EditorState) => boolean) | undefined;
  /** Whether it shows as on: Bold over bold text. Default: never. */
  active?: ((state: EditorState) => boolean) | undefined;
  /** Its name, in English, a phrase: `"Bold"`. */
  label: string;
  /** A line on what it does, in English, a phrase, for a tooltip. */
  title?: string | undefined;
  /** The icon an app draws for it, by name in the app's own set: `"bold"`, `"heading1"`. */
  icon?: string | undefined;
  /** Its keys: as ProseMirror names them (`["Mod-b"]`), or a named command whose keys they are, which follows a rebinding. */
  keys?: readonly string[] | Command.Named | undefined;
  /**
   * It leaves the document as it is (it comments or selects), so it applies in a mode that can't
   * edit (`"comment"`, `"view"`), where any other item is disabled. Default false.
   */
  keepsDocument?: boolean | undefined;
}

/** What an item is in a state: offered, applicable, on. */
export interface MenuItemState {
  shown: boolean;
  enabled: boolean;
  active: boolean;
}

/** Whether `item` is offered, applies and is on in `state`. */
export function menuItemState(state: EditorState, item: MenuItem): MenuItemState {
  const shown = item.select?.(state) ?? true;
  const enabled = shown && (!!item.keepsDocument || isEditable(state)) && (item.enable ? item.enable(state) : dryRun(state, item));
  return { shown, enabled, active: shown && !!item.active?.(state) };
}

/** Whether `item` would run, asked of its command without a dispatch: a command must answer, not throw. */
function dryRun(state: EditorState, item: MenuItem): boolean {
  if (process.env.NODE_ENV === "production") return item.run(state);
  try {
    return item.run(state);
  } catch (cause) {
    throw editorError(
      "core/menu-item-threw",
      `The menu item ${JSON.stringify(item.label || item.name)} threw when asked whether it applies. A command asked without a dispatch returns false where it can't run.`,
      { cause },
    );
  }
}

/** The keys that run `item` in `state`, as ProseMirror names them. */
export const menuItemKeys = (state: EditorState, item: MenuItem): readonly string[] =>
  !item.keys ? [] : "keyBinding" in item.keys ? Command.keysOf(state, item.keys) : item.keys;

/** What the item helpers take: anything of an item, over what they make of the type. */
export type MenuItemOptions = Partial<MenuItem> & Pick<MenuItem, "label"> & { attrs?: Attrs | undefined };

const typeName = (type: MarkType | NodeType | string) => (typeof type === "string" ? type : type.name);

/** `made`, with `options` over it, as prosemirror-menu's helpers take theirs. */
function item(made: MenuItem, { attrs: _, ...options }: MenuItemOptions): MenuItem {
  return { ...made, ...options };
}

/** An item that toggles a mark, on while the selection has it (or, empty, will type with it); offered while the schema has it. */
export function markItem(type: MarkType | string, options: MenuItemOptions): MenuItem {
  const name = typeName(type);
  return item(
    {
      name,
      label: options.label,
      run: toggleMark(type, options.attrs),
      select: (state) => !!state.schema.marks[name],
      active: (state) => isActive(state, type, options.attrs),
    },
    options,
  );
}

/** An item that makes the selected textblocks a type, on while each is one; offered while the schema has it. */
export function blockTypeItem(type: NodeType | string, options: MenuItemOptions): MenuItem {
  const name = typeName(type);
  return item(
    {
      name,
      label: options.label,
      run: setBlockType(type, options.attrs),
      select: (state) => !!state.schema.nodes[name],
      active: (state) => isActive(state, type, options.attrs),
    },
    options,
  );
}

/** An item that wraps the selected blocks in a node, or lifts them out of the one they are in, on while they are in one. */
export function wrapItem(type: NodeType | string, options: MenuItemOptions): MenuItem {
  const name = typeName(type);
  return item(
    {
      name,
      label: options.label,
      run: toggleWrap(type, options.attrs),
      select: (state) => !!state.schema.nodes[name],
      active: (state) => isActive(state, type, options.attrs),
    },
    options,
  );
}

/** An item that runs any command: enabled while its dry run applies. */
export function commandItem(run: Command, options: MenuItemOptions & Pick<MenuItem, "name">): MenuItem {
  return item({ name: options.name, label: options.label, run }, options);
}
