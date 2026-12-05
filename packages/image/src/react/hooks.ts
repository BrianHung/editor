import {
  closeImagePicker,
  type ImageAlign,
  type ImageAttrs,
  imagePicker,
  openImagePicker,
  removeImage,
  replaceImage,
  selectedImage,
  setImageAttrs,
  toggleImageCaption,
} from "@editor-components/image";
import { shallowEqual, useEditorState, useEditorView } from "@editor-components/react";
import { NodeSelection } from "prosemirror-state";
import { useCallback } from "react";

/** The image block the selection is on, and what can be done to it; what an image toolbar is built from. */
export interface UseImageToolbar {
  /** An image block with an image is selected, or the cursor is in its caption. */
  open: boolean;
  src: string;
  /** Its text alternative: `null` until written, `""` for a decorative image. */
  alt: string | null;
  align: ImageAlign;
  /** Its width in CSS pixels, or `null` for its natural width. */
  width: number | null;
  /** It has a caption, or the cursor is in one. */
  caption: boolean;
  setAlign: (align: ImageAlign) => void;
  /** Size it to a share of the column (`0.5`), or its natural width with `null`. */
  setSize: (share: number | null) => void;
  /** Its text alternative; `""` marks it decorative. Keeps the image selected. */
  setAlt: (alt: string) => void;
  /** Go to the caption, or back to the image from an empty one. */
  toggleCaption: () => void;
  /** Open its picker to choose another image. */
  replace: () => void;
  remove: () => void;
  /** The image itself, to position a toolbar against (Base UI's `anchor`, Floating UI's reference). */
  anchor: () => Element | null;
}

const frameOf = (dom: Node | null | undefined) => (dom instanceof Element ? dom.querySelector("[data-slot=image-frame]") : null);

/** The selected image block in the nearest `<Editor.Root>`, to build an image toolbar from. */
export function useImageToolbar(): UseImageToolbar {
  const view = useEditorView();
  const image = useEditorState((state) => {
    const found = selectedImage(state);
    if (!found?.node.attrs.src) return null;
    const { src, alt, align, width } = found.node.attrs;
    return { pos: found.pos, src, alt, align, width, caption: found.inCaption || found.node.content.size > 0 };
  }, shallowEqual);
  const pos = image?.pos ?? null;
  // Run against the view's current state, then give the text its focus back.
  const run = useCallback(
    (command: ReturnType<typeof removeImage>) => {
      if (!view) return;
      command(view.state, view.dispatch, view);
      view.focus();
    },
    [view],
  );
  return {
    open: !!image,
    src: image?.src ?? "",
    alt: image?.alt ?? null,
    align: image?.align ?? "center",
    width: image?.width ?? null,
    caption: !!image?.caption,
    setAlign: useCallback((align: ImageAlign) => pos !== null && run(setImageAttrs(pos, { align })), [run, pos]),
    setSize: useCallback(
      (share: number | null) => {
        if (pos === null || !view) return;
        const column = (view.nodeDOM(pos) as HTMLElement | null)?.clientWidth ?? 0;
        const attrs: Partial<ImageAttrs> = { width: share === null || !column ? null : Math.round(column * share) };
        // A size means the image no longer spans the column.
        if (share !== null && view.state.doc.nodeAt(pos)?.attrs.align === "full") attrs.align = "center";
        run(setImageAttrs(pos, attrs));
      },
      [run, view, pos],
    ),
    setAlt: useCallback(
      (alt: string) => {
        if (pos === null || !view) return;
        const tr = view.state.tr.setNodeAttribute(pos, "alt", alt);
        view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
        view.focus();
      },
      [view, pos],
    ),
    toggleCaption: useCallback(() => run(toggleImageCaption()), [run]),
    replace: useCallback(() => pos !== null && view && openImagePicker(pos)(view.state, view.dispatch), [view, pos]),
    remove: useCallback(() => pos !== null && run(removeImage(pos)), [run, pos]),
    anchor: useCallback(() => (pos === null ? null : frameOf(view?.nodeDOM(pos))), [view, pos]),
  };
}

/** The open image picker, for choosing a block's image by upload or by link. */
export interface UseImagePicker {
  open: boolean;
  /** The block already has an image, which the choice replaces. */
  replacing: boolean;
  /** The alt text the block has, to start the field from. */
  alt: string | null;
  /**
   * Use the image at a URL. Returns false, changing nothing, unless it is an `http(s)` or
   * `data:image` URL.
   */
  embed: (url: string, alt?: string | null) => boolean;
  /** Upload a file as the block's image (with `defineImage`'s `upload`), showing it meanwhile. */
  upload: (file: File, alt?: string | null) => void;
  /** Close. The text gets focus back unless `focusText` is false (a click went elsewhere). */
  close: (focusText?: boolean) => void;
  /** The block, to position the picker against. */
  anchor: () => Element | null;
}

/** Whether a string is a URL an image can be embedded from. */
export function isEmbeddableURL(text: string): boolean {
  try {
    const url = new URL(text.trim());
    return url.protocol === "https:" || url.protocol === "http:" || /^data:image\//i.test(text.trim());
  } catch {
    return false;
  }
}

/** The image picker open in the nearest `<Editor.Root>`. It has no look: put your own fields in a popover while `open`. */
export function useImagePicker(): UseImagePicker {
  const view = useEditorView();
  const picker = useEditorState((state) => {
    const pos = imagePicker(state);
    const node = pos === null ? null : state.doc.nodeAt(pos);
    return node ? { pos: pos!, replacing: !!node.attrs.src, alt: node.attrs.alt as string | null } : null;
  }, shallowEqual);
  const pos = picker?.pos ?? null;
  const close = useCallback(
    (focusText = true) => {
      if (!view) return;
      closeImagePicker()(view.state, view.dispatch);
      if (focusText) view.focus();
    },
    [view],
  );
  const choose = useCallback(
    (attrs: { src?: string; alt?: string | null }) => {
      if (!view || pos === null) return;
      let tr = view.state.tr;
      for (const [name, value] of Object.entries(attrs)) if (value !== undefined) tr = tr.setNodeAttribute(pos, name, value);
      view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
      closeImagePicker()(view.state, view.dispatch);
      view.focus();
    },
    [view, pos],
  );
  return {
    open: pos !== null,
    replacing: !!picker?.replacing,
    alt: picker?.alt ?? null,
    embed: useCallback(
      (url: string, alt?: string | null) => {
        if (!isEmbeddableURL(url)) return false;
        choose({ src: url.trim(), alt });
        return true;
      },
      [choose],
    ),
    upload: useCallback(
      (file: File, alt?: string | null) => {
        if (!view || pos === null) return;
        if (alt !== undefined) choose({ alt });
        else close();
        void replaceImage(view, pos, file);
      },
      [view, pos, choose, close],
    ),
    close,
    anchor: useCallback(() => {
      const dom = pos === null ? null : view?.nodeDOM(pos);
      return frameOf(dom) ?? (dom instanceof Element ? dom : null);
    }, [view, pos]),
  };
}
