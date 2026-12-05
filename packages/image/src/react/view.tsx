import { type ImageAlign, imagePicker, openImagePicker, PREVIEW_ATTR, setImageAttrs } from "@editor-components/image";
import { type NodeViewComponentProps, useEditable, useEditorState, useEditorView } from "@editor-components/react";
import { useStopEvent } from "@handlewithcare/react-prosemirror";
import { NodeSelection } from "prosemirror-state";
import { type CSSProperties, createContext, forwardRef, type PointerEvent, type Ref, useContext, useRef, useState } from "react";

/** The words an image block shows. */
export interface ImageLabels {
  /** A block with no image yet: the button that opens its picker. */
  addImage: string;
  /** An empty caption with the cursor in it. */
  caption: string;
  /** A block uploading its image, for screen readers. */
  uploading: string;
}

/** The English labels. */
export const defaultImageLabels: ImageLabels = { addImage: "Add an image", caption: "Write a caption…", uploading: "Uploading image" };

/** Other words for an image block: wrap the editor in `<ImageLabels.Provider value={…}>`. */
export const ImageLabels = createContext<ImageLabels>(defaultImageLabels);

/** The narrowest a dragged image gets, in CSS pixels. */
export const MIN_IMAGE_WIDTH = 64;

type Props = NodeViewComponentProps & { [PREVIEW_ATTR]?: string; "data-placeholder"?: string };

/**
 * An image block: the image with a handle on each side to resize it, its caption below. A block
 * with no image shows a button that opens its picker. Unstyled; `[data-image-block]` has
 * `data-align`, `data-selected`, `data-empty` (no image), `data-caption="hidden"` (no caption and the
 * cursor elsewhere), `data-resizing` and `data-image-uploading`, and `--image-width` when it has a
 * width. Inside are `[data-slot=image-frame]`, `[data-slot=image-resize][data-side]`,
 * `[data-slot=image-placeholder]` and the `figcaption`.
 */
export const ImageBlockView = forwardRef<HTMLElement, Props>(function ImageBlockView(
  { nodeProps, children, [PREVIEW_ATTR]: preview, "data-placeholder": _placeholder, ...props },
  ref,
) {
  const { node, getPos, contentDOMRef } = nodeProps;
  const view = useEditorView();
  const editable = useEditable();
  const labels = useContext(ImageLabels);
  const { src, alt, title, width, align } = node.attrs as { src: string; alt: string | null; title: string | null; width: number | null; align: ImageAlign };
  const selected = useEditorState((state) => state.selection instanceof NodeSelection && state.selection.from === getPos());
  const inCaption = useEditorState((state) => {
    const { $from } = state.selection;
    return $from.depth > 0 && $from.parent.type.name === "image_block" && $from.before() === getPos();
  });
  const pickerOpen = useEditorState((state) => imagePicker(state) === getPos());

  const frame = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState<number | null>(null);
  // The image, its handles and its button are this view's: the editor leaves their events to it.
  useStopEvent((_view, event) => !!frame.current && event.target instanceof Node && frame.current.contains(event.target));

  /** Drag a side handle: a centered image grows on both sides, so it follows the pointer at twice the pace. */
  const startResize = (side: "left" | "right") => (event: PointerEvent<HTMLDivElement>) => {
    const box = frame.current;
    if (!editable || !view || !box || event.button !== 0) return;
    // Not a click into the text: keep the selection and the focus where they are.
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const start = box.getBoundingClientRect().width;
    const column = (box.parentElement as HTMLElement).clientWidth;
    const pace = (align === "center" ? 2 : 1) * (side === "right" ? 1 : -1);
    const x = event.clientX;
    let next = start;
    const move = (e: globalThis.PointerEvent) => {
      next = Math.round(Math.min(column, Math.max(MIN_IMAGE_WIDTH, start + (e.clientX - x) * pace)));
      setLive(next);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      setLive(null);
      if (next !== start) setImageAttrs(getPos(), { width: next })(view.state, view.dispatch);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  const shown = preview ?? src;
  const shownWidth = live ?? width;
  const resizable = editable && !!shown && align !== "full";

  return (
    <figure
      {...props}
      ref={ref}
      data-image-block=""
      data-align={align}
      data-selected={selected ? "" : undefined}
      data-empty={shown ? undefined : ""}
      data-caption={node.content.size || inCaption ? undefined : "hidden"}
      data-resizing={live === null ? undefined : ""}
      aria-busy={preview ? true : undefined}
      style={shownWidth && align !== "full" ? ({ ...props.style, "--image-width": `${shownWidth}px` } as CSSProperties) : props.style}
    >
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a press selects the block, as clicking an atom does; from the keyboard the arrows select it. */}
      <div
        ref={frame}
        data-slot="image-frame"
        contentEditable={false}
        // A press on the image selects the block whole, as clicking an atom does.
        onMouseDown={(event) => {
          if (!view || event.button !== 0 || (event.target as HTMLElement).closest("[data-slot=image-placeholder]")) return;
          event.preventDefault();
          view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, getPos())));
          view.focus();
        }}
      >
        {shown ? (
          <>
            <img src={shown} alt={preview ? labels.uploading : (alt ?? undefined)} title={title ?? undefined} draggable={false} />
            {resizable && (
              <>
                <div data-slot="image-resize" data-side="left" aria-hidden onPointerDown={startResize("left")} />
                <div data-slot="image-resize" data-side="right" aria-hidden onPointerDown={startResize("right")} />
              </>
            )}
          </>
        ) : (
          <button
            type="button"
            data-slot="image-placeholder"
            aria-haspopup="dialog"
            aria-expanded={pickerOpen}
            disabled={!editable}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => view && openImagePicker(getPos())(view.state, view.dispatch)}
          >
            {labels.addImage}
          </button>
        )}
      </div>
      <figcaption ref={contentDOMRef as Ref<HTMLElement>} data-placeholder={inCaption && !node.content.size ? labels.caption : undefined}>
        {children}
      </figcaption>
    </figure>
  );
});
