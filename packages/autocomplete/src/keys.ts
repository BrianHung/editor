import { defineCommand, facetValue, type NamedCommand, Priority } from "@editor-components/core";
import type { Command, EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { acceptCompletion, closeCompletion, closeCompletionSubmenu, moveCompletionHighlight, openCompletion, openCompletionSubmenu } from "./commands";
import { config } from "./config";
import { type HeldKey, key } from "./state";
import { hold } from "./view";

/** The open list, or null. */
const openList = (state: EditorState) => key.getState(state)?.open ?? null;

/** A list that takes its own keys gets them from the editor's DOM. */
const ownsKeys = (state: EditorState) => !!key.getState(state)?.list?.ownKeys;

/**
 * Run `command` while a list is open. Over a list that takes its own keys it does nothing, but the
 * key is still taken, so the editor's own bindings (Enter that sends or splits a block) are kept
 * from it.
 */
const whileOpen =
  (command: Command): Command =>
  (state, dispatch, view) =>
    !!openList(state) && (ownsKeys(state) || command(state, dispatch, view));

/** Run `command` while a list is open whose keys are the plugin's, and its options give submenu keys. */
const withSubmenuKeys =
  (command: Command): Command =>
  (state, dispatch, view) =>
    !!openList(state) && !ownsKeys(state) && facetValue(state, config).submenuKeys && command(state, dispatch, view);

const command = (name: string, keys: readonly string[], fallback: Command): NamedCommand => defineCommand({ name, keys, priority: Priority.highest, fallback });

/**
 * The open list's keys, as named commands bound above the editor's own keys, as CodeMirror's
 * `completionKeymap` is: rebind one with `completionKeys.pick.bind(["Enter"])`, or take it off with
 * `bind([])`.
 *
 * - `start`, ⌃Space: ask for completions where the cursor is (`openCompletion`).
 * - `next`, `previous` (↓ ↑) and `nextPage`, `previousPage` (Page Down, Page Up): move the highlight.
 * - `pick`, Enter and Tab: pick the highlighted option, or dismiss an empty list.
 * - `close`, Escape: back out of a submenu (with `submenuKeys`), or close the list.
 * - `openSubmenu`, `closeSubmenu` (→ ←, with `submenuKeys`): into the highlighted option's submenu, and back.
 * - `keepCaret`, Home and End: in a menu (a list that ends with a close option), they stay with it
 *   rather than move the caret out of the query.
 */
export const completionKeys = {
  start: command("startCompletion", ["Ctrl-Space"], (state, dispatch, view) => !openList(state) && openCompletion(state, dispatch, view)),
  next: command("nextCompletion", ["ArrowDown"], whileOpen(moveCompletionHighlight(1))),
  previous: command("previousCompletion", ["ArrowUp"], whileOpen(moveCompletionHighlight(-1))),
  nextPage: command("nextCompletionPage", ["PageDown"], whileOpen(moveCompletionHighlight(1, "page"))),
  previousPage: command("previousCompletionPage", ["PageUp"], whileOpen(moveCompletionHighlight(-1, "page"))),
  pick: command(
    "pickCompletion",
    ["Enter", "Tab"],
    // An empty list kept open (keepEmpty) is dismissed, rather than the key going on to the text.
    whileOpen(
      (state, dispatch, view) => acceptCompletion(state, dispatch, view) || (!openList(state)?.options.length && closeCompletion(state, dispatch, view)),
    ),
  ),
  close: command(
    "closeCompletion",
    ["Escape"],
    (state, dispatch, view) =>
      (facetValue(state, config).submenuKeys && closeCompletionSubmenu(state, dispatch, view)) || closeCompletion(state, dispatch, view),
  ),
  openSubmenu: command("openCompletionSubmenu", ["ArrowRight"], withSubmenuKeys(openCompletionSubmenu())),
  closeSubmenu: command("closeCompletionSubmenu", ["ArrowLeft"], withSubmenuKeys(closeCompletionSubmenu)),
  keepCaret: command("keepCompletionCaret", ["Home", "End"], (state) => !!openList(state)?.closeOption),
} satisfies Record<string, NamedCommand>;

/**
 * Enter or Tab pressed on a list that is waiting for a source with nothing yet to pick: held until
 * the answer comes, then it picks from the list, or dismisses an empty one. Before a list shows, the
 * key is the text's, as in CodeMirror.
 */
export function holdPendingKey(view: EditorView, event: KeyboardEvent): boolean {
  const value = key.getState(view.state);
  if (event.isComposing || !value?.open || value.list?.ownKeys) return false;
  if (event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return false;
  const pressed: HeldKey | null = event.key === "Enter" || event.key === "Tab" ? event.key : null;
  return !!pressed && value.open.pending && !acceptCompletion(view.state, undefined, view) && hold(view, pressed);
}
