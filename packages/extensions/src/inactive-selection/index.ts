import { StateEffect, plugin, type Extension, skipHistory, scrollerOf, decorationAttributesOf } from "@editor-components/core";

import { Plugin, PluginKey, TextSelection } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

const key = new PluginKey<boolean>("inactive-selection");
/** Whether the text has focus. */
const setFocused = StateEffect.define<boolean>({ name: "setFocused" });

/**
 * Say whether the text has focus, once the event that moved it is over: focus moves inside whatever
 * moved it, a React commit among them (a field focused in a layout effect), where a view that renders
 * each state at once can't take a dispatch. And without moving the page: drawing or clearing the spans
 * replaces the selected text's nodes, and WebKit can lay the line out empty in between, so a scroller
 * at its end then clamps up a line, under the pointer of the press that moved focus (a menu's button,
 * which the release then misses).
 */
function setFocus(view: EditorView, focused: boolean) {
  queueMicrotask(() => {
    if (view.isDestroyed || key.getState(view.state) === focused) return;
    const scroller = scrollerOf(view.dom) ?? view.dom.ownerDocument.scrollingElement;
    const top = scroller?.scrollTop ?? 0;
    view.dispatch(skipHistory(StateEffect.add(view.state.tr, setFocused.of(focused))));
    if (scroller && scroller.scrollTop !== top) scroller.scrollTop = top;
  });
}

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * Keeps selected text visible while focus is elsewhere: in a link field, a color menu, a comment.
 * While the text doesn't have focus, a selection is drawn as `data-inactive-selection` spans, which
 * a stylesheet shades (the registry's with `--editor-selected`).
 */
export function inactiveSelection(): Extension {
  return (made ??= plugin.of(
    new Plugin<boolean>({
      key,
      state: {
        init: () => false,
        apply: (tr, focused) => StateEffect.valuesOf(tr, setFocused).at(-1) ?? focused,
      },
      props: {
        decorations(state) {
          const { selection } = state;
          if (key.getState(state) || selection.empty || !(selection instanceof TextSelection)) return null;
          return DecorationSet.create(state.doc, [
            Decoration.inline(selection.from, selection.to, decorationAttributesOf(state, "inactive-selection", { "data-inactive-selection": "" })),
          ]);
        },
        handleDOMEvents: {
          focus: (view) => (setFocus(view, true), false),
          blur: (view) => (setFocus(view, false), false),
        },
      },
      view: (view) => {
        if (view.hasFocus()) setFocus(view, true);
        return {};
      },
    }),
  ));
}
