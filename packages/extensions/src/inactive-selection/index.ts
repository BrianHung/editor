import { Effect, plugins, type Extension } from "@editor-components/core";
import { skipHistory } from "@editor-components/core/internal";

import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import { scrollerOf } from "../scroller";

const key = new PluginKey<boolean>("inactive-selection");
/** Whether the text has focus. */
const setFocused = Effect.define<boolean>({ name: "setFocused" });

/**
 * Say whether the text has focus, without moving the page. Drawing or clearing the spans replaces
 * the selected text's nodes, and WebKit can lay the line out empty in between: a scroller at its end
 * then clamps up a line, under the pointer of the press that moved focus (a menu's button, which
 * the release then misses).
 */
function setFocus(view: EditorView, focused: boolean) {
  const scroller = scrollerOf(view.dom) ?? view.dom.ownerDocument.scrollingElement;
  const top = scroller?.scrollTop ?? 0;
  view.dispatch(skipHistory(Effect.add(view.state.tr, setFocused.of(focused))));
  if (scroller && scroller.scrollTop !== top) scroller.scrollTop = top;
}

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * Keeps selected text visible while focus is elsewhere: in a link field, a color menu, a comment.
 * While the text doesn't have focus, a selection is drawn as `data-inactive-selection` spans, which
 * `@editor-components/extensions/styles.css` shades with `--editor-inactive-selection`.
 */
export function inactiveSelection(): Extension {
  return (made ??= plugins.of(
    new Plugin<boolean>({
      key,
      state: {
        init: () => false,
        apply: (tr, focused) => Effect.valuesOf(tr, setFocused).at(-1) ?? focused,
      },
      props: {
        decorations(state) {
          const { selection } = state;
          if (key.getState(state) || selection.empty || !(selection instanceof TextSelection)) return null;
          return DecorationSet.create(state.doc, [Decoration.inline(selection.from, selection.to, { "data-inactive-selection": "" })]);
        },
        handleDOMEvents: {
          focus: (view) => (setFocus(view, true), false),
          blur: (view) => (setFocus(view, false), false),
        },
      },
      view: (view) => {
        if (view.hasFocus()) queueMicrotask(() => !view.isDestroyed && view.dispatch(skipHistory(Effect.add(view.state.tr, setFocused.of(true)))));
        return {};
      },
    }),
  ));
}
