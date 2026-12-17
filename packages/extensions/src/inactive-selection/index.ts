import { addEffects, definePlugin, effectValues, StateEffect } from "@editor-components/core";
import { skipHistory } from "@editor-components/core/internal";
import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet } from "prosemirror-view";

const key = new PluginKey<boolean>("inactive-selection");
/** Whether the text has focus. */
const setFocused = StateEffect.define<boolean>();

/**
 * Keeps selected text visible while focus is elsewhere: in a link field, a color menu, a comment.
 * While the text doesn't have focus, a selection is drawn as `data-inactive-selection` spans, which
 * `@editor-components/extensions/styles.css` shades with `--editor-inactive-selection`.
 */
export function defineInactiveSelection() {
  return definePlugin(
    new Plugin<boolean>({
      key,
      state: {
        init: () => false,
        apply: (tr, focused) => effectValues(tr, setFocused).at(-1) ?? focused,
      },
      props: {
        decorations(state) {
          const { selection } = state;
          if (key.getState(state) || selection.empty || !(selection instanceof TextSelection)) return null;
          return DecorationSet.create(state.doc, [Decoration.inline(selection.from, selection.to, { "data-inactive-selection": "" })]);
        },
        handleDOMEvents: {
          focus: (view) => (view.dispatch(skipHistory(addEffects(view.state.tr, setFocused.of(true)))), false),
          blur: (view) => (view.dispatch(skipHistory(addEffects(view.state.tr, setFocused.of(false)))), false),
        },
      },
      view: (view) => {
        if (view.hasFocus()) queueMicrotask(() => !view.isDestroyed && view.dispatch(skipHistory(addEffects(view.state.tr, setFocused.of(true)))));
        return {};
      },
    }),
  );
}
