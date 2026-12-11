import type { Command, EditorState } from "prosemirror-state";
import { defineFacet, type Facet, facetValue } from "./facet";
import { titled } from "./turn-into";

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
   * `"text"`, `"heading-1"`, `"to-do-list"`, `"table"`.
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
  /** The node it makes: `"heading"`, `"bullet_list"`. */
  node?: string;
  /** Inserts one at the selection: what `/` runs. Without it, `/` runs `turnInto`. */
  insert?: Command;
  /** Makes the selected blocks this kind, from any block (`turnInto`): what "Turn into" runs. Without it, "Turn into" doesn't offer it. */
  turnInto?: Command;
  /** Whether the selection is in one. */
  isActive?: (state: EditorState) => boolean;
}

/** The kinds of block an editor offers, from its extensions, highest priority first. */
export const blockTypes: Facet<BlockType> = defineFacet<BlockType>({ static: true, name: "blockTypes" });

/** The kinds of block the editor of `state` offers. */
export const blockTypesOf = (state: EditorState): readonly BlockType[] => facetValue(state, blockTypes);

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
