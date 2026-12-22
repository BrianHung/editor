import { useContext, useSyncExternalStore } from "react";
import { EditorContext } from "./context";
import { type Direction, textDirection } from "@editor-components/core/binding";

const unchanging = () => () => {};

/**
 * Which way the nearest editor's text runs, read from its DOM as core's `textDirection` reads it (a
 * `dir` attribute or CSS `direction` on the editor or anything around it), as of its last state:
 * for a part placed beside the text (a block's handle at the line's start), or a popup portalled out
 * of the editor that should run the same way (`dir={useTextDirection()}`). `"ltr"` until the view
 * mounts, and outside an editor.
 */
export function useTextDirection(): Direction {
  const context = useContext(EditorContext);
  const view = context?.view;
  const read = () => (view && !view.isDestroyed ? textDirection(view) : "ltr");
  return useSyncExternalStore(context ? context.store.subscribe : unchanging, read, read);
}
