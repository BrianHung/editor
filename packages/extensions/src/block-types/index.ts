import type { Attrs } from "prosemirror-model";
import type { Command, EditorState } from "prosemirror-state";
import { defineFacet, type Facet, facetValue, isActive } from "@editor-components/core";
import { titled } from "../utils/titled";
import { setTextblockType, turnInto } from "./turn-into";

export { setTextblockType, type TurnIntoOptions, turnInto } from "./turn-into";
/** @internal Shared with `@editor-components/columns`, which needs the same reading of a block's title. Not API. */
export { titled } from "../utils/titled";

/**
 * A kind of block an editor offers: what the `/` menu inserts, a block's "Turn into" makes, and a
 * toolbar's block menu shows. Each extension adds its own (`defineHeading` adds a heading of each
 * level), so a menu that reads `blockTypesOf(state)` offers what the editor has and nothing else.
 *
 * It carries no look: an app draws `icon` from its own icons, and may say `title` in its own words.
 */
export interface BlockType {
  /**
   * What kind of block it is, the same whichever extension makes it (a nested list's bulleted list
   * and a flat list's are both `"bulleted-list"`), so labels, icons and an order key on it:
   * `"text"`, `"heading-1"`, `"to-do-list"`, `"table"`. It names the kind, not a node: the node
   * it makes is `node` and `attrs`.
   */
  id: string;
  /** Its name, in English: `"Heading 1"`. */
  title: string;
  /** A line on what it is, in English: `"Big section heading."` */
  description?: string;
  /** The kind of block it is, for a menu's sections: `"text"`, `"list"`, `"block"`, `"media"`, `"math"`, `"inline"`, `"layout"`. */
  group: string;
  /** Other words it is found by: `["h1", "title"]`. */
  keywords?: readonly string[];
  /** The icon an app draws for it, by name in the app's own set: `"heading1"`, `"bulletList"`. */
  icon?: string;
  /** What typed at a line's start makes it: `"##"`, `"-"`, `"[]"`. */
  markdown?: string;
  /** The keys that make it, as ProseMirror writes them: `"Mod-Alt-1"`. */
  keys?: string;
  /**
   * The node it makes, by its schema name: `"heading"`, `"bullet_list"`, `"list"` for a flat list's
   * every kind. With `attrs`, it says which block this is in the document, for an app that maps
   * block types to its own. Every type the packages add has one; an entry of yours that only runs a
   * command (opens the `@` menu) may leave it out.
   */
  node?: string;
  /** The attributes that tell this kind from others of the same node: `{ level: 1 }`, a flat list's `{ kind: "task" }`. */
  attrs?: Attrs;
  /** Inserts one at the selection: what `/` runs. Without it, `/` runs `turnInto`. */
  insert?: Command;
  /** Makes the selected blocks this kind, from any block (`turnInto`): what "Turn into" runs. Without it, "Turn into" doesn't offer it. */
  turnInto?: Command;
  /** Whether the selection is in one. */
  isActive?: (state: EditorState) => boolean;
}

/** The kinds of block an editor offers, from its extensions, highest priority first. */
export const blockTypes: Facet<BlockType> = defineFacet<BlockType>({ name: "blockTypes" });

/**
 * Text, the plain paragraph: what `blockTypesOf` reports for a schema with a `paragraph` node that no
 * extension gave a block type (one a CRDT binding brings), so "Turn into" can always go back to it.
 * `defineParagraph` adds its own, with its key.
 */
const paragraphType: BlockType = {
  id: "text",
  title: "Text",
  description: "Just start writing with plain text.",
  group: "text",
  keywords: ["paragraph"],
  icon: "text",
  node: "paragraph",
  turnInto: turnInto(setTextblockType("paragraph")),
  isActive: (state) => isActive(state, "paragraph"),
};

/** Each list of block types with text first, as `blockTypesOf` gives it: the same list for the same input. */
const withText = new WeakMap<readonly BlockType[], readonly BlockType[]>();

/**
 * The kinds of block the editor of `state` offers: its extensions' (`blockTypes`), and Text first
 * whenever the schema has a `paragraph` and no extension gave it a type. The same list for the
 * same configuration, so a selector that reads it re-renders only when it changes.
 */
export function blockTypesOf(state: EditorState): readonly BlockType[] {
  const types = facetValue(state, blockTypes);
  if (!state.schema.nodes.paragraph || types.some((type) => type.node === "paragraph")) return types;
  let list = withText.get(types);
  if (!list) withText.set(types, (list = [paragraphType, ...types]));
  return list;
}

/**
 * The kind of block the selection is in, of `types` (by default every kind the editor offers): the
 * wrapper whose title it is (a list item's line, a toggle heading's heading), then its textblock
 * when that isn't a plain paragraph (a heading in a quote), then the wrapper nearest it (a quote, a
 * callout), then its paragraph.
 */
export function blockTypeOf(state: EditorState, types: readonly BlockType[] = blockTypesOf(state)): BlockType | undefined {
  const { $from } = state.selection;
  const textblock = $from.parent;
  const active = types.filter((type) => type.isActive?.(state));
  const own = active.find((type) => type.node === textblock.type.name);
  const title = $from.depth > 0 && $from.index(-1) === 0 && titled($from.node(-1));
  const plain = textblock.type === state.schema.topNodeType.contentMatch.defaultType;
  if (own && !title && !plain) return own;
  let nearest: BlockType | undefined;
  let deepest = -1;
  for (const type of active) {
    if (type === own) continue;
    for (let depth = $from.depth - 1; depth > deepest; depth--) {
      if ($from.node(depth).type.name !== type.node) continue;
      nearest = type;
      deepest = depth;
      break;
    }
  }
  return nearest ?? own;
}
