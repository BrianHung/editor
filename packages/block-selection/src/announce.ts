import type { EditorView } from "prosemirror-view";
import { isBlockSelection } from "./selection";

export const defaultAnnounce = (count: number) => (count === 1 ? "1 block selected" : `${count} blocks selected`);

/** A live region, out of sight, that says how many blocks are selected as the selection changes. */
export function announcer(view: EditorView, say: (count: number) => string) {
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
      const next = isBlockSelection(selection) ? selection.$to.index() - selection.$from.index() : 0;
      if (next === count) return;
      count = next;
      region.textContent = next ? say(next) : "";
    },
    destroy: () => region.remove(),
  };
}
