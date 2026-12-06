import { type UseMediaPicker, type UseMediaToolbar, useMediaPicker, useMediaToolbar } from "@editor-components/media/react";
import { shallowEqual, useEditorState, useEditorView } from "@editor-components/react";
import { NodeSelection } from "prosemirror-state";
import { useCallback } from "react";

export { isEmbeddableURL } from "@editor-components/image";

const IMAGE = ["image_block"] as const;

/** The image block a toolbar is for, and what can be done to it: the media toolbar, with alt text. */
export interface UseImageToolbar extends UseMediaToolbar {
  /** Its text alternative: `null` until written, `""` for a decorative image. */
  alt: string | null;
  /** Its text alternative; `""` marks it decorative. Keeps the image selected. */
  setAlt: (alt: string) => void;
}

/** The image block selected whole, or under the pointer, in the nearest `<Editor.Root>`, to build an image toolbar from. */
export function useImageToolbar(): UseImageToolbar {
  const view = useEditorView();
  const toolbar = useMediaToolbar(IMAGE);
  const { pos } = toolbar;
  const alt = useEditorState((state) => (pos === null ? null : ((state.doc.nodeAt(pos)?.attrs.alt as string | null | undefined) ?? null)), shallowEqual);
  return {
    ...toolbar,
    alt,
    setAlt: useCallback(
      (alt: string) => {
        if (pos === null || !view) return;
        const tr = view.state.tr.setNodeAttribute(pos, "alt", alt);
        view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
        view.focus();
      },
      [view, pos],
    ),
  };
}

/** The open image picker: the media picker, with the alt text the block has. */
export interface UseImagePicker extends UseMediaPicker {
  /** The alt text the block has, to start the field from. */
  alt: string | null;
  /** @deprecated Use `submit(url, { alt })`. */
  embed: (url: string, alt?: string | null) => boolean;
}

/** The image picker open in the nearest `<Editor.Root>`. It has no look: put your own fields in a popover while `open`. */
export function useImagePicker(): UseImagePicker {
  const picker = useMediaPicker(IMAGE);
  const { pos } = picker;
  const alt = useEditorState((state) => (pos === null ? null : ((state.doc.nodeAt(pos)?.attrs.alt as string | null | undefined) ?? null)));
  const { submit } = picker;
  return {
    ...picker,
    alt,
    embed: useCallback((url: string, alt?: string | null) => submit(url, alt === undefined ? {} : { alt }), [submit]),
  };
}
