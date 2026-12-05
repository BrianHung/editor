import { defineKeymap, definePlugin, union } from "@editor-components/core";
import { closeFind, findNext, findPlugin, findPrevious, openFind } from "./plugin";

export {
  type CloseFindOptions,
  closeFind,
  findFocusRequest,
  findNext,
  findPlugin,
  findPrevious,
  type FindState,
  findState,
  openFind,
  replaceAll,
  replaceCurrent,
  setFindQuery,
} from "./plugin";
export { compileQuery, defaultFindOptions, expandReplacement, type FindMatch, type FindOptions } from "./search";

/**
 * Find and replace: the find state, the decorations that mark matches (`[data-find-match]`, and
 * `[data-find-current]` on the current one), and its keys: ⌘F opens find, ⌘G and ⇧⌘G go to the
 * next and previous match, and Escape closes it.
 */
export function defineFind() {
  return union(
    definePlugin(() => findPlugin()),
    defineKeymap({ "Mod-f": openFind(), "Mod-g": findNext(), "Shift-Mod-g": findPrevious(), Escape: closeFind() }),
  );
}
