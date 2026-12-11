import { type EditorState, Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { completionOptionId } from "./commands";
import type { AutocompleteOptions } from "./config";
import { handleCompletionKey } from "./keys";
import { applyAutocomplete, cursor, initAutocomplete, key, type PluginState } from "./state";
import { closeOnBlur, completionView } from "./view";

/** The plugin, reading its sources and options from each state (from facets). */
export function autocompletePlugin(read: (state: EditorState) => Required<AutocompleteOptions>): Plugin<PluginState> {
  return new Plugin<PluginState>({
    key,
    state: {
      init: (_, state) => initAutocomplete(state, read),
      apply: (tr, value, before, state) => applyAutocomplete(tr, value, before, state, read),
    },
    view: (view) => completionView(view, read),
    props: {
      handleKeyDown: (view, event) => handleCompletionKey(view, event, read),
      handleDOMEvents: {
        blur: (view) => read(view.state).closeOnBlur && closeOnBlur(view),
      },
      attributes(state): Record<string, string> {
        const value = key.getState(state);
        // Only while a list is on screen to point at. The text stays a textbox, which takes neither
        // `aria-expanded` nor `aria-haspopup`, and its role never changes under the caret.
        if (!value?.open || !value.list) return {};
        const attrs: Record<string, string> = { "aria-autocomplete": "list" };
        // A list that takes its own keys names itself and its active option.
        if (!value.list.ownKeys) {
          attrs["aria-controls"] = value.list.id;
          if (value.open.highlighted >= 0) attrs["aria-activedescendant"] = completionOptionId(value.list.id, value.open, value.open.highlighted);
        }
        return attrs;
      },
      decorations(state) {
        const open = key.getState(state)?.open;
        const pos = cursor(state);
        if (!open || open.from === null || pos === null || pos < open.from) return null;
        const decorations: Decoration[] = [];
        // The trigger is its value, so a style can draw `/` as a chip and leave `@` plain.
        if (pos > open.from)
          decorations.push(Decoration.inline(open.from, pos, { "data-autocomplete-query": state.doc.textBetween(open.from, open.from + 1) }));
        if (open.placeholder && open.queryFrom === pos)
          decorations.push(
            Decoration.widget(
              pos,
              () => Object.assign(document.createElement("span"), { textContent: open.placeholder, className: "autocomplete-placeholder" }),
              {
                side: 1,
                key: `placeholder-${open.placeholder}`,
                ignoreSelection: true,
              },
            ),
          );
        return DecorationSet.create(state.doc, decorations);
      },
    },
  });
}
