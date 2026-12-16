import { defineFacet, type Filled } from "@editor-components/core";
import { type CompletionAnnouncements, defaultAnnouncements } from "./announce";
import type { CompletionSource } from "./types";

/** Options for `defineAutocomplete`. */
export interface AutocompleteOptions {
  /** Where completions come from: tried in order, every one shown, grouped by section. More can be added with `completionSources.of`. */
  sources?: readonly CompletionSource[] | undefined;
  /** Ask the sources as you type. Otherwise only ⌃Space (or `openCompletion`) does. Default true. */
  activateOnTyping?: boolean | undefined;
  /** Close the list when the text loses focus. Default true. */
  closeOnBlur?: boolean | undefined;
  /**
   * A menu's keys for submenus: → opens the highlighted option's, and ← or Escape goes back to the
   * list it opened from. Without them, Enter, Tab or a click opens one, ← and → move the caret, and
   * Escape closes the whole list. Default false.
   */
  submenuKeys?: boolean | undefined;
  /**
   * What a screen reader hears, from a live region of the editor's own, while a list is on screen:
   * how many options it has as it opens ("12 results", "No results"), and the highlighted one once
   * the highlight rests ("Heading 2, 3 of 12"). False says nothing.
   */
  announce?: CompletionAnnouncements | false | undefined;
}

/** The options besides the sources, each set. */
export type Config = Filled<Omit<AutocompleteOptions, "sources">>;

/** The options besides the sources; of several, the highest priority that sets an option wins. */
export const config = defineFacet<Omit<AutocompleteOptions, "sources">, Config>({
  name: "autocompleteConfig",
  combine: (inputs) => ({
    activateOnTyping: inputs.find((c) => c.activateOnTyping !== undefined)?.activateOnTyping ?? true,
    closeOnBlur: inputs.find((c) => c.closeOnBlur !== undefined)?.closeOnBlur ?? true,
    submenuKeys: inputs.find((c) => c.submenuKeys !== undefined)?.submenuKeys ?? false,
    announce: inputs.find((c) => c.announce !== undefined)?.announce ?? defaultAnnouncements,
  }),
});
