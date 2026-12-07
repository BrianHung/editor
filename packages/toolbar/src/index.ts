import { definePlugin } from "@editor-components/core";
import { type EditorState, Plugin, PluginKey } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** What `bubbleMenuState` reads. */
export interface BubbleMenuState {
  /** The pointer is down in the text, still making the selection, so a toolbar over it waits. */
  selecting: boolean;
}

const key = new PluginKey<BubbleMenuState>("bubble-menu");

/** The bubble menu's state, or null in an editor without `defineBubbleMenu`. */
export const bubbleMenuState = (state: EditorState): BubbleMenuState | null => key.getState(state) ?? null;

const setSelecting = (view: EditorView, selecting: boolean) => {
  if (!view.isDestroyed && key.getState(view.state)?.selecting !== selecting)
    view.dispatch(view.state.tr.setMeta(key, { selecting }).setMeta("addToHistory", false));
};

/**
 * What a toolbar over the selected text needs from the editor: whether the pointer is still making
 * the selection (`bubbleMenuState`), so the toolbar shows once it is made. `useBubbleMenu` in
 * `/react` reads it.
 */
export function defineBubbleMenu() {
  return definePlugin(
    new Plugin<BubbleMenuState>({
      key,
      state: {
        init: () => ({ selecting: false }),
        apply: (tr, value) => (tr.getMeta(key) as BubbleMenuState | undefined) ?? value,
      },
      props: {
        handleDOMEvents: {
          pointerdown: (view) => {
            setSelecting(view, true);
            return false;
          },
        },
      },
      view(view) {
        const doc = view.dom.ownerDocument;
        const up = () => setSelecting(view, false);
        // A press that turns into dragging the text ends in pointercancel and dragend, never pointerup.
        const ends = ["pointerup", "pointercancel", "dragend"];
        for (const type of ends) doc.addEventListener(type, up);
        return {
          destroy: () => {
            for (const type of ends) doc.removeEventListener(type, up);
          },
        };
      },
    }),
  );
}
