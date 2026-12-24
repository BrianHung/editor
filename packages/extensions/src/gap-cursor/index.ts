import { attributesOf, plugin, setAttributes, type Extension } from "@editor-components/core";
import { GapCursor, gapCursor as pmGapCursor } from "prosemirror-gapcursor";
import { Plugin, type EditorState } from "prosemirror-state";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";

// Made once, so the feature added twice adds the same parts, which the configuration takes once.
let made: Extension | undefined;

/**
 * The line a gap cursor is drawn as, by the editor rather than a stylesheet: a short rule in the
 * text's color, blinking as a caret does, over the gap without taking room in it.
 */
function line(view: EditorView) {
  const gap = view.dom.ownerDocument.createElement("div");
  gap.className = "ProseMirror-gapcursor";
  gap.style.cssText = "position: relative; height: 0; pointer-events: none";
  const rule = gap.appendChild(view.dom.ownerDocument.createElement("span"));
  rule.style.cssText = "position: absolute; display: block; top: -2px; width: 20px; border-top: 1px solid currentColor";
  rule.animate?.([{ visibility: "visible" }, { visibility: "hidden" }], { duration: 1100, iterations: Infinity, easing: "steps(2, start)" });
  setAttributes(gap, attributesOf(view.state, "gap-cursor", view.state.doc));
  return gap;
}

const drawn = (state: EditorState) =>
  state.selection instanceof GapCursor
    ? DecorationSet.create(state.doc, [Decoration.widget(state.selection.head, line, { key: "gap-cursor" })])
    : null;

/**
 * ProseMirror's gap cursor: a cursor between two blocks where no text can go, such as before a
 * code block, table or image at the start of the document, after one at the end, or between two of
 * them. The arrows and a click reach it, and typing there starts a paragraph. It is drawn as a line
 * in the text's color (`.ProseMirror-gapcursor`, attributes named `"gap-cursor"`).
 */
export const gapCursor = (): Extension => {
  if (made) return made;
  const behaviour = pmGapCursor();
  return (made = plugin.of(new Plugin({ ...behaviour.spec, props: { ...behaviour.spec.props, decorations: drawn } })));
};
