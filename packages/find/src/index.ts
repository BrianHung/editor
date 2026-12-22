import { keymap, plugins, union } from "@editor-components/core";
import { findNext, findPrev, search } from "prosemirror-search";
import {
  closeFind,
  findPlugin,
  openFind,
  revealSelectedMatch,
  openFindWith,
  replaceMatch,
  replaceAllMatches,
  setFindQuery,
  setFindReplacement,
} from "./plugin";

export { type FindMatch, type FindOptions, type FindState, findOf } from "./plugin";

/**
 * Find and replace, on prosemirror-search: whether find is open, the matches marked in the text
 * (`.ProseMirror-search-match`, and `.ProseMirror-active-search-match` on the selected one), and
 * its keys: ⌘F opens find, ⌘G and ⇧⌘G select the next and previous match, and Escape closes it.
 */
export function find() {
  return union(
    plugins.of(() => [findPlugin(), search()]),
    revealSelectedMatch,
    keymap.of({ "Mod-f": openFind, "Mod-g": findNext, "Shift-Mod-g": findPrev, Escape: closeFind }),
  );
}

/**
 * Open find (⌘F), looking for the selected text, or else the last query, and select the first match
 * from the selection on. A find bar's field takes focus when find opens.
 */
find.open = openFind;

/** Select the next match, wrapping from the last to the first (⌘G): prosemirror-search's `findNext`. */
find.next = findNext;

/** Select the previous match, wrapping from the first to the last (⇧⌘G): prosemirror-search's `findPrev`. */
find.prev = findPrev;

/** Open find looking for `query`, as `find.open` does the selected text. */
find.openWith = openFindWith;

/** Close find (Escape), leaving the current match selected. The query is kept for next time. */
find.close = closeFind;

/**
 * Replace the selected match with find's replacement (`find.setReplacement`), then select the next;
 * with no match selected, select the next one. prosemirror-search's `replaceNext`.
 */
find.replace = replaceMatch;

/** Replace every match with find's replacement, as one change that a single undo takes back. prosemirror-search's `replaceAll`. */
find.replaceAll = replaceAllMatches;

/** Look for `query`, with `options` changed as given, and select the first match from the selection on. */
find.setQuery = setFindQuery;

/**
 * Replace matches with `replacement` from here on: it is the query's replacement, which
 * prosemirror-search's replace commands read. The selection stays where it is.
 */
find.setReplacement = setFindReplacement;
