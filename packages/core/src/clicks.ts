import { Plugin } from "prosemirror-state";
import { restartClickCount } from "./view-internals";

/** The plugin that makes a press the browser counts as a first click one to prosemirror-view too. */
export const clickCount = new Plugin({
  props: {
    handleDOMEvents: {
      mousedown(view, event) {
        if (event.detail === 1) restartClickCount(view);
        return false;
      },
    },
  },
});
