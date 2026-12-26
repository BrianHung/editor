import type { Attrs } from "prosemirror-model";
import type { EditorState } from "prosemirror-state";
import { Command, Facet, keymap, type MenuItem, phrase, type Phrases, phrases, isActive, selectedNodes } from "@editor-components/core";
import { hasTitle } from "../utils/structure";
import { setBlockTypeKeepingAttrs, turnInto } from "./turn-into";

// A block type's `turnInto` is made with these, so they are offered with it.
export { hasTitle } from "../utils/structure";
export { setBlockTypeKeepingAttrs, type TurnIntoOptions, turnInto, turnIntoRule } from "./turn-into";

/**
 * A kind of block an editor offers: what the `/` menu inserts, a block's "Turn into" makes, and a
 * toolbar's block menu shows. Each extension adds its own (`heading` adds a heading of each
 * level), so a menu that reads `blockTypesOf(state)` offers what the editor has and nothing else.
 *
 * It carries no look: an app draws `icon` from its own icons. Its words are phrases: `blockTypesOf`
 * gives them as the editor's `phrases` translate them.
 */
export interface BlockType {
  /**
   * What kind of block it is, the same whichever extension makes it (a nested list's bulleted list
   * and a flat list's are both `"bulleted-list"`), so labels, icons and an order key on it:
   * `"text"`, `"heading-1"`, `"to-do-list"`, `"table"`. It names the kind, not a node: the node
   * it makes is `node` and `attrs`.
   */
  id: string;
  /** Its name, in English, a phrase: `"Heading 1"`. */
  title: string;
  /** A line on what it is, in English, a phrase: `"Big section heading."` */
  description?: string | undefined;
  /** The kind of block it is, for a menu's sections: `"text"`, `"list"`, `"block"`, `"media"`, `"math"`, `"inline"`, `"layout"`. */
  group: string;
  /** Other words it is found by: `["h1", "title"]`. */
  keywords?: readonly string[] | undefined;
  /** The icon an app draws for it, by name in the app's own set: `"heading1"`, `"bulletList"`. */
  icon?: string | undefined;
  /** What typed at a line's start makes it: `"##"`, `"-"`, `"[]"`. */
  markdown?: string | undefined;
  /**
   * The key that makes it, as ProseMirror writes keys: `"Mod-Alt-1"`, for a menu to show. With
   * `command`, `blockTypesOf` gives the first key it is bound to, so a menu shows a rebinding
   * (`command.keys(keys)`).
   */
  shortcut?: string | undefined;
  /** The named command its keys run: `heading.toggle({ level: 1 })`. */
  command?: Command.Named | undefined;
  /**
   * The node it makes, by its schema name: `"heading"`, `"bullet_list"`, `"list"` for a flat list's
   * every kind. With `attrs`, it says which block this is in the document, for an app that maps
   * block types to its own. Every type the packages add has one; an entry of yours that only runs a
   * command (opens the `@` menu) may leave it out.
   */
  node?: string | undefined;
  /** The attributes that tell this kind from others of the same node: `{ level: 1 }`, a flat list's `{ kind: "task" }`. */
  attrs?: Attrs | undefined;
  /** Inserts one at the selection: what `/` runs. Without it, `/` runs `turnInto`. */
  insert?: Command | undefined;
  /** Makes the selected blocks this kind, from any block (`turnInto`): what "Turn into" runs. Without it, "Turn into" doesn't offer it. */
  turnInto?: Command | undefined;
  /** Whether the selection is in one. */
  active?: ((state: EditorState) => boolean) | undefined;
}

/** The kinds of block an editor offers, from its extensions, highest priority first. */
export const blockType: Facet<BlockType> = Facet.define<BlockType>({ name: "blockType" });

/** Each list of block types with text first, as `blockTypesOf` gives it: the same list for the same input. */
const withText = new WeakMap<readonly BlockType[], readonly BlockType[]>();

/** Each list of block types in each translation's words, as `blockTypesOf` gives it. */
const inWords = new WeakMap<readonly BlockType[], WeakMap<readonly Phrases[], readonly BlockType[]>>();

/** Each list of block types with the keys bound in each configuration, as `blockTypesOf` gives it. */
const withKeys = new WeakMap<readonly BlockType[], WeakMap<object, readonly BlockType[]>>();

/** `type` with the key its command is bound to in `state`'s editor, or none when it is bound to none. */
function bound(state: EditorState, type: BlockType): BlockType {
  if (!type.command) return type;
  const shortcut = Command.keysOf(state, type.command)[0];
  return shortcut === type.shortcut ? type : { ...type, shortcut };
}

/** `type` in the words of `state`'s editor; its English title stays one of its keywords, so a search in English still finds it. */
function translated(state: EditorState, type: BlockType): BlockType {
  const title = phrase(state, type.title);
  const description = type.description && phrase(state, type.description);
  if (title === type.title && description === type.description) return type;
  return { ...type, title, description, keywords: [...(type.keywords ?? []), type.title] };
}

/**
 * The kinds of block the editor of `state` offers: its extensions' (`blockType`), and Text first
 * whenever the schema has a `paragraph` and no extension gave it a type, with their titles and
 * descriptions as its `phrases` translate them and the keys their commands are bound to. The same
 * list for the same configuration, so a selector that reads it re-renders only when it changes.
 */
export function blockTypesOf(state: EditorState): readonly BlockType[] {
  const types = blockType.get(state);
  let list = types;
  if (state.schema.nodes.paragraph && !types.some((type) => type.node === "paragraph")) {
    list = withText.get(types) ?? [textBlockType, ...types];
    withText.set(types, list);
  }
  if (list.some((type) => type.command)) {
    // The keymaps are one array per configuration: whatever rebinds a key changes them.
    const keymaps = keymap.get(state);
    let byKeys = withKeys.get(list);
    if (!byKeys) withKeys.set(list, (byKeys = new WeakMap()));
    let keyed = byKeys.get(keymaps);
    if (!keyed) byKeys.set(keymaps, (keyed = list.map((type) => bound(state, type))));
    list = keyed;
  }
  const records = phrases.get(state);
  if (!records.length) return list;
  let byWords = inWords.get(list);
  if (!byWords) inWords.set(list, (byWords = new WeakMap()));
  let said = byWords.get(records);
  if (!said) byWords.set(records, (said = list.map((type) => translated(state, type))));
  return said;
}

/**
 * The kind of block the selection is in, of `types` (by default every kind the editor offers), read
 * from its block: the first it holds whole (`selectedNodes`: a selected quote is a quote), else the
 * textblock it is in. The wrapper whose title that block is (a list item's line, a toggle heading's
 * heading), then the block when it isn't a plain paragraph (a heading in a quote), then the wrapper
 * nearest it (a quote, a callout), then its paragraph.
 */
export function activeBlockTypeOf(state: EditorState, types: readonly BlockType[] = blockTypesOf(state)): BlockType | undefined {
  const { $from } = state.selection;
  const whole = selectedNodes(state.selection)?.[0]?.node;
  const block = whole ?? $from.parent;
  // The depth of the node holding the block.
  const parent = whole ? $from.depth : $from.depth - 1;
  const active = types.filter((type) => type.active?.(state));
  const own = active.find((type) => type.node === block.type.name);
  const title = parent > 0 && $from.index(parent) === 0 && hasTitle($from.node(parent));
  // Plain is what its place would hold by default: a paragraph, in a quote and after a page's title,
  // where the document's own first default is the title.
  const plain = block.type === $from.node(parent).contentMatchAt($from.index(parent)).defaultType;
  if (own && !title && !plain) return own;
  let nearest: BlockType | undefined;
  let deepest = -1;
  for (const type of active) {
    if (type === own) continue;
    for (let depth = parent; depth > deepest; depth--) {
      if ($from.node(depth).type.name !== type.node) continue;
      nearest = type;
      deepest = depth;
      break;
    }
  }
  return nearest ?? own;
}

/** Each list of block types as menu items, as `blockItemsOf` gives it. */
const asItems = new WeakMap<readonly BlockType[], readonly MenuItem[]>();

/** A block type as a menu item: it makes the selected blocks that kind (`turnInto`), or inserts one, on while the selection is in one. */
export const blockItemOf = (type: BlockType): MenuItem => ({
  name: type.id,
  label: type.title,
  title: type.description,
  icon: type.icon,
  keys: type.command ?? (type.shortcut ? [type.shortcut] : undefined),
  run: type.turnInto ?? type.insert ?? (() => false),
  active: type.active,
});

/**
 * The kinds of block the editor offers (`blockTypesOf`) as menu items, for a toolbar's block
 * buttons, from the same list the `/` menu and "Turn into" read: the same array while it stays the same.
 */
export function blockItemsOf(state: EditorState): readonly MenuItem[] {
  const types = blockTypesOf(state);
  let items = asItems.get(types);
  if (!items) asItems.set(types, (items = types.map(blockItemOf)));
  return items;
}

/**
 * Text, the plain paragraph: what `blockTypesOf` reports for a schema with a `paragraph` node that no
 * extension gave a block type (one a CRDT binding brings), so "Turn into" can always go back to it.
 * `paragraph` adds it with its command.
 */
export const textBlockType: BlockType = {
  id: "text",
  title: "Text",
  description: "Just start writing with plain text.",
  group: "text",
  keywords: ["paragraph"],
  icon: "text",
  node: "paragraph",
  turnInto: turnInto(setBlockTypeKeepingAttrs("paragraph")),
  active: (state) => isActive(state, "paragraph"),
};
