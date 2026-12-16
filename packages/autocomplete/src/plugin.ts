import { type Filled, pluginViewOf, ViewPlugin } from "@editor-components/core";
import { type EditorState, Plugin } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";
import { completionOptionId } from "./commands";
import type { AutocompleteOptions } from "./config";
import { holdPendingKey } from "./keys";
import { cursor } from "./active";
import { applyAutocomplete, initAutocomplete, key, type PluginState } from "./state";
import { CompletionView } from "./view";

/** The plugin, reading its sources and options from each state (from facets). */
export function autocompletePlugin(read: (state: EditorState) => Filled<AutocompleteOptions>): Plugin<PluginState> {
  const completions = new ViewPlugin((view) => new CompletionView(view, read));
  return new Plugin<PluginState>({
    key,
    state: {
      init: (_, state) => initAutocomplete(state, read),
      apply: (tr, value, before, state) => applyAutocomplete(tr, value, before, state, read),
    },
    view: completions.view,
    props: {
      handleKeyDown: (view, event) => holdPendingKey(view, event, (held) => !!pluginViewOf(view, completions)?.hold(held)),
      handleDOMEvents: {
        // Focus may be passing to the list itself: the view looks once it has settled.
        blur: (view) => void (read(view.state).closeOnBlur && pluginViewOf(view, completions)?.blurred()),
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
              (view) => Object.assign(view.dom.ownerDocument.createElement("span"), { textContent: open.placeholder, className: "autocomplete-placeholder" }),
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
