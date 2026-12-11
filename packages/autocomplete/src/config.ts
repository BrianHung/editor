import type { CompletionAnnouncements } from "./announce";
import type { CompletionSource } from "./types";

/** Options for `defineAutocomplete`. */
export interface AutocompleteOptions {
  /** Where completions come from: tried in order, every one shown, grouped by section. More can be added with `completionSources.of`. */
  sources?: readonly CompletionSource[];
  /** Ask the sources as you type. Otherwise only ⌃Space (or `openCompletion()`) does. Default true. */
  activateOnTyping?: boolean;
  /** Close the list when the text loses focus. Default true. */
  closeOnBlur?: boolean;
  /**
   * A menu's keys for submenus: → opens the highlighted option's, and ← or Escape goes back to the
   * list it opened from. Without them, Enter, Tab or a click opens one, ← and → move the caret, and
   * Escape closes the whole list. Default false.
   */
  submenuKeys?: boolean;
  /**
   * What a screen reader hears, from a live region of the editor's own, while a list is on screen:
   * how many options it has as it opens ("12 results", "No results"), and the highlighted one once
   * the highlight rests ("Heading 2, 3 of 12"). False says nothing.
   */
  announce?: CompletionAnnouncements | false;
}
