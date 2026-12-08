import { type PageAttrs, pageAttrsOf, setPageAttrs } from "@editor-components/page";
import { shallowEqual, useEditable, useEditorState, useEditorView } from "@editor-components/react";
import { useCallback, useMemo, useState } from "react";

/** The page's settings in the nearest `<Editor.Root>`, and a way to change them. */
export interface UsePageAttrs extends PageAttrs {
  /** Change some settings in one undoable step; false when nothing changed. */
  set: (attrs: Partial<PageAttrs>) => boolean;
  /** Whether the editor can be changed. */
  editable: boolean;
}

/** The page's settings, to draw a header or a settings menu from. Add `definePageAttrs()` to the editor. */
export function usePageAttrs(): UsePageAttrs {
  const view = useEditorView();
  const editable = useEditable();
  const attrs = useEditorState(pageAttrsOf, shallowEqual);
  const set = useCallback((next: Partial<PageAttrs>) => !!view && setPageAttrs(next)(view.state, view.dispatch), [view]);
  return useMemo(() => ({ ...attrs, set, editable }), [attrs, set, editable]);
}

/** What `PageHeader`'s parts share: the page's settings, and the cover while it is being repositioned. */
export interface UsePageHeader extends UsePageAttrs {
  /** Whether the cover is being dragged to a new position. */
  repositioning: boolean;
  /** The cover's position as shown: the one being dragged while repositioning. */
  position: number;
  /** Start repositioning the cover. */
  reposition: () => void;
  /** Keep the dragged position, in one undoable step, and stop repositioning. */
  savePosition: () => void;
  /** Stop repositioning, keeping the position the cover had. */
  cancelReposition: () => void;
  /** Move the shown position by `delta`, from 0 (the cover's top) to 100 (its bottom). */
  moveBy: (delta: number) => void;
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/**
 * The header's state, for `<PageHeader.Root value={…}>` and a cover's buttons or an icon's picker of
 * your own: the page's settings, and the cover while it is being repositioned.
 */
export function usePageHeader(): UsePageHeader {
  const attrs = usePageAttrs();
  const [repositioning, setRepositioning] = useState(false);
  const [dragged, setDragged] = useState(attrs.coverPosition);
  const position = repositioning ? dragged : attrs.coverPosition;
  const { set, coverPosition } = attrs;
  return useMemo<UsePageHeader>(
    () => ({
      ...attrs,
      repositioning,
      position,
      reposition: () => {
        setDragged(coverPosition);
        setRepositioning(true);
      },
      savePosition: () => {
        set({ coverPosition: Math.round(dragged * 10) / 10 });
        setRepositioning(false);
      },
      cancelReposition: () => setRepositioning(false),
      moveBy: (delta: number) => setDragged((p) => clamp(p + delta)),
    }),
    [attrs, repositioning, position, dragged, set, coverPosition],
  );
}
