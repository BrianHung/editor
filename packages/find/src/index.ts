import { defineKeymap, definePlugin, union } from "@editor-components/core";
import { search } from "prosemirror-search";
import { closeFind, findNext, findPlugin, findPrevious, openFind } from "./plugin";

export {
  closeFind,
  type FindMatch,
  type FindOptions,
  findNext,
  findPrevious,
  type FindState,
  findState,
  openFind,
  replaceAll,
  replaceCurrent,
  setFindQuery,
} from "./plugin";

/**
 * Find and replace, on prosemirror-search: whether find is open, the matches marked in the text
 * (`.ProseMirror-search-match`, and `.ProseMirror-active-search-match` on the selected one), and
 * its keys: ⌘F opens find, ⌘G and ⇧⌘G select the next and previous match, and Escape closes it.
 */
export function defineFind() {
  return union(
    definePlugin(() => [findPlugin(), search()]),
    defineKeymap({ "Mod-f": openFind(), "Mod-g": findNext(), "Shift-Mod-g": findPrevious(), Escape: closeFind() }),
  );
}
