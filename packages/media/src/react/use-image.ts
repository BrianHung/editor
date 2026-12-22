import { imageAttrsOf } from "#internal";
import { mediaBlock } from "@editor-components/media";
import { useEditorState, useEditorView } from "@editor-components/react";
import type { EditorState } from "prosemirror-state";
import { useCallback } from "react";
import { selectBlock, type UseMediaPicker, type UseMediaToolbar, useMediaPicker, useMediaToolbar } from "./use-media";

const IMAGE = ["image"] as const;

/** The alt text of the image at `pos`, or null when there is none there. */
function altAt(state: EditorState, pos: number | null): string | null {
  const node = pos === null ? null : state.doc.nodeAt(pos);
  return node ? imageAttrsOf(node).alt : null;
}

/** The image a toolbar is for, and what can be done to it: the media toolbar, with alt text. */
export interface UseImageToolbar extends UseMediaToolbar {
  /** Its text alternative: `null` until written, `""` for a decorative image. */
  alt: string | null;
  /** Its text alternative; `""` marks it decorative. Keeps the image selected. */
  setAlt: (alt: string) => void;
}

/** The image selected whole, or under the pointer, in the nearest `<Editor.Root>`, to build an image toolbar from. */
export function useImageToolbar(): UseImageToolbar {
  const view = useEditorView();
  const toolbar = useMediaToolbar({ types: IMAGE });
  const { pos } = toolbar;
  const alt = useEditorState((state) => altAt(state, pos));
  return {
    ...toolbar,
    alt,
    setAlt: useCallback(
      (alt: string) => {
        if (pos === null || !view) return;
        // The same alt is no edit, so no undo step.
        mediaBlock.setAttrs({ alt }, { pos, name: "image" })(view.state, view.dispatch);
        selectBlock(view, pos);
        view.focus();
      },
      [view, pos],
    ),
  };
}

/** The open image picker: the media picker, with the alt text the image has. */
export interface UseImagePicker extends UseMediaPicker {
  /** The alt text the image has, to start the field from. */
  alt: string | null;
}

/** The image picker open in the nearest `<Editor.Root>`. It has no style of its own: put your own fields in a popover while `open`. */
export function useImagePicker(): UseImagePicker {
  const picker = useMediaPicker({ types: IMAGE });
  const { pos } = picker;
  const alt = useEditorState((state) => altAt(state, pos));
  return { ...picker, alt };
}
