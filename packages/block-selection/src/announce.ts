import { phrase } from "@editor-components/core";
import type { EditorState } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isBlockSelection } from "./selection";

const say = (state: EditorState, count: number) => (count === 1 ? phrase(state, "1 block selected") : phrase(state, "$1 blocks selected", count));

/** A live region, out of sight, that says how many blocks are selected as the selection changes, in the editor's words. */
export function announcer(view: EditorView) {
  const doc = view.dom.ownerDocument;
  const region = doc.createElement("div");
  region.setAttribute("role", "status");
  region.setAttribute("data-slot", "block-selection-announcer");
  region.style.cssText = "position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap";
  doc.body.append(region);
  let count = 0;
  return {
    update(view: EditorView) {
      const { selection } = view.state;
      const next = isBlockSelection(selection) ? selection.blocks.length : 0;
      if (next === count) return;
      count = next;
      region.textContent = next ? say(view.state, next) : "";
    },
    destroy: () => region.remove(),
  };
}
