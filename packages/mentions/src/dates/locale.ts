import { defineFacet, type Facet, facetValue } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";

/**
 * The locale dates are shown in, as `Intl` takes it: `defineDateMentions({ locale })`. The last one
 * given wins; with none, the runtime's. Static, so every reader (the view, the `@` list, the
 * picker) takes it from the one place.
 */
export const mentionLocale: Facet<Intl.LocalesArgument, Intl.LocalesArgument> = defineFacet<Intl.LocalesArgument, Intl.LocalesArgument>({
  static: true,
  name: "mentionLocale",
  combine: (inputs) => inputs[inputs.length - 1],
});

/** The locale date mentions are shown in, or undefined for the runtime's. */
export const mentionLocaleOf = (state: EditorState): Intl.LocalesArgument => facetValue(state, mentionLocale);
