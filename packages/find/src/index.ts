import { defineKeymap, definePlugin, union } from "@editor-components/core";
import { findNext, findPrev, search } from "prosemirror-search";
import { closeFind, findPlugin, openFind, revealSelectedMatch } from "./plugin";

export {
  closeFind,
  type FindMatch,
  type FindOptions,
  type FindState,
  findOf,
  openFind,
  openFindWith,
  replaceAllMatches,
  replaceMatch,
  setFindQuery,
  setFindReplacement,
} from "./plugin";
/** Select the next match, wrapping from the last to the first (⌘G), and the previous (⇧⌘G): prosemirror-search's own. */
export { findNext, findPrev } from "prosemirror-search";

/**
 * Find and replace, on prosemirror-search: whether find is open, the matches marked in the text
 * (`.ProseMirror-search-match`, and `.ProseMirror-active-search-match` on the selected one), and
 * its keys: ⌘F opens find, ⌘G and ⇧⌘G select the next and previous match, and Escape closes it.
 */
export function defineFind() {
  return union(
    definePlugin(() => [findPlugin(), search()]),
    revealSelectedMatch,
    defineKeymap({ "Mod-f": openFind, "Mod-g": findNext, "Shift-Mod-g": findPrev, Escape: closeFind }),
  );
}
