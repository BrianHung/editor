import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { acceptCompletion, closeCompletion, closeCompletionSubmenu, moveCompletionHighlight, openCompletion, openCompletionSubmenu } from "./commands";
import type { AutocompleteOptions } from "./config";
import { type HeldKey, key, PENDING } from "./state";
import { hold } from "./view";

/**
 * The open list's keys, before the editor's own: the arrows and Page Up and Down move the highlight,
 * Enter and Tab pick (or wait for a source still answering), Escape closes, and ⌃Space opens.
 */
export function handleCompletionKey(view: EditorView, event: KeyboardEvent, read: (state: EditorState) => Required<AutocompleteOptions>): boolean {
  const value = key.getState(view.state);
  const open = value?.open;
  if (event.isComposing || !value) return false;
  if (event.key === " " && event.ctrlKey && !event.metaKey && !open) return openCompletion()(view.state, view.dispatch, view);
  const plain = !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey;
  const accepts: HeldKey | null = plain && (event.key === "Enter" || event.key === "Tab") ? event.key : null;
  // Typed fast, Enter can come before a slow source's first answer, while no list shows yet: it
  // waits for the answer, then picks from the list or, if none opens, goes on to the text.
  // A list that takes its own keys gets them from the editor's DOM, so Enter is never held for the plugin to pick.
  const owned = !!value.list?.ownKeys;
  if (!open) return !!accepts && !owned && value.active.some((a) => a.state === PENDING) && hold(view, accepts);
  // A list that ends with a close option is a menu: Home and End stay with it, rather than moving the caret out of the query.
  if ((event.key === "Home" || event.key === "End") && open.closeOption && !event.shiftKey && !event.metaKey && !event.ctrlKey && !event.altKey) return true;
  // A list that takes its own keys has them from the editor's DOM; the editor's own bindings
  // (Enter that sends or splits a block) are kept from them, and the plugin does nothing.
  switch (event.key) {
    case "ArrowDown":
      return owned || moveCompletionHighlight(1)(view.state, view.dispatch, view);
    case "ArrowUp":
      return owned || moveCompletionHighlight(-1)(view.state, view.dispatch, view);
    case "PageDown":
      return owned || moveCompletionHighlight(1, "page")(view.state, view.dispatch, view);
    case "PageUp":
      return owned || moveCompletionHighlight(-1, "page")(view.state, view.dispatch, view);
    case "Enter":
    case "Tab":
      if (event.shiftKey) return false;
      if (owned) return true;
      // While the list is waiting with nothing to pick, Enter waits for it, rather than breaking the line.
      // An empty list kept open (keepEmpty) is dismissed, rather than Enter going on to the text.
      return (
        acceptCompletion()(view.state, view.dispatch, view) ||
        (open.pending && hold(view, event.key)) ||
        (!open.options.length && closeCompletion(view.state, view.dispatch, view))
      );
    case "ArrowRight":
      return !owned && plain && read(view.state).submenuKeys && openCompletionSubmenu()(view.state, view.dispatch, view);
    case "ArrowLeft":
      return !owned && plain && read(view.state).submenuKeys && closeCompletionSubmenu(view.state, view.dispatch, view);
    case "Escape":
      return (read(view.state).submenuKeys && closeCompletionSubmenu(view.state, view.dispatch, view)) || closeCompletion(view.state, view.dispatch, view);
  }
  return false;
}
