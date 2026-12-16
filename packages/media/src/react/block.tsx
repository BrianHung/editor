import { isDOMElement } from "@editor-components/core";
import { mediaWidthCSS } from "#internal";
import { blockWidthOf } from "@editor-components/extensions/block-width";
import { type NodeViewComponentProps, useNodeProps, Part, type PartProps } from "@editor-components/react";
import { forwardRef, type MouseEvent as ReactMouseEvent, type Ref } from "react";
import { useMediaLabels } from "./labels";

import { MediaBlockContext, type MediaBlockOptions, type MediaResizeSide, useMediaBlock, useMediaBlockState } from "./use-media-block";

/** Props for `MediaBlock.Root`. */
export type RootProps = Omit<NodeViewComponentProps, "nodeProps"> &
  MediaBlockOptions & {
    /** Taken off the node view's props, so the `<figure>` doesn't get it; `Caption` shows the placeholder. */
    "data-placeholder"?: string | undefined;
  };

/**
 * A media block's `<figure>` for a node view, given the view's props but `nodeProps`, with `data-*`
 * attributes for its state and `--editor-media-*` for its size.
 */
export const Root = forwardRef<HTMLElement, RootProps>(function MediaBlockRoot(
  { children, source, fill, minWidth, minHeight, "data-placeholder": _placeholder, ...props },
  ref,
) {
  const block = useMediaBlockState({ source, fill, minWidth, minHeight });
  const style: Record<`--editor-media-${string}`, string> = {};
  const layout = blockWidthOf(block.node);
  const width = mediaWidthCSS(block.width);
  if (width && !layout) style["--editor-media-width"] = width;
  if (block.height) style["--editor-media-height"] = `${block.height}px`;
  if (block.aspectRatio) style["--editor-media-aspect"] = String(block.aspectRatio);
  return (
    <MediaBlockContext.Provider value={block}>
      <figure
        {...props}
        ref={ref}
        data-slot="media-block"
        data-node={block.node.type.name}
        data-align={block.align}
        data-layout={layout ?? undefined}
        data-fill={fill ? "" : undefined}
        data-selected={block.selected ? "" : undefined}
        data-status={block.status}
        data-empty={block.status === "empty" ? "" : undefined}
        data-caption={block.node.content.size || block.inCaption ? undefined : "hidden"}
        data-resizing={block.resizing ? "" : undefined}
        aria-busy={block.status === "uploading" ? true : undefined}
        style={{ ...props.style, ...style }}
      >
        {children}
      </figure>
    </MediaBlockContext.Provider>
  );
});

/** Props for `MediaBlock.Frame`. */
export interface FrameProps extends PartProps<"div"> {
  /** Pressing it selects the block, unless the press is on a button, a link or a resize handle. Default true. */
  selectOnPress?: boolean | undefined;
}

/**
 * What the block shows, `[data-slot=media-frame]`: the picture, the player or the page, and the
 * handles. A press on it selects the block whole, as clicking an atom does; from the keyboard, the
 * arrows select it.
 */
export const Frame = forwardRef<HTMLDivElement, FrameProps>(function MediaBlockFrame({ selectOnPress = true, onMouseDown, render, ...props }, ref) {
  const block = useMediaBlock();
  return (
    <Part render={render}>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a press selects the block, as clicking an atom does; from the keyboard the arrows select it. */}
      <div
        {...props}
        ref={(el) => {
          block.frameRef(el);
          setRef(ref, el);
        }}
        data-slot="media-frame"
        contentEditable={false}
        onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) => {
          onMouseDown?.(event);
          if (event.defaultPrevented || !selectOnPress || event.button !== 0) return;
          if (isDOMElement(event.target) && event.target.closest("button, a, [data-slot=media-resize]")) return;
          event.preventDefault();
          block.select();
        }}
      />
    </Part>
  );
});

/** Props for `MediaBlock.Resize`. */
export interface ResizeProps extends PartProps<"div"> {
  /** The side it resizes from: `left`, `right` or `bottom`. */
  side: MediaResizeSide;
}

/**
 * A handle to resize the block from one side, `[data-slot=media-resize][data-side]`. Not drawn
 * while the block can't be edited, isn't showing its source, or spans the column.
 */
export const Resize = forwardRef<HTMLDivElement, ResizeProps>(function Resize({ side, onKeyDown, onPointerDown, render, ...props }, ref) {
  const block = useMediaBlock();
  const labels = useMediaLabels();
  if (!block.editable || block.status !== "ready" || (side !== "bottom" && block.spans)) return null;
  const vertical = side !== "bottom";
  return (
    <Part render={render}>
      <div
        role="separator"
        tabIndex={0}
        aria-orientation={vertical ? "vertical" : "horizontal"}
        aria-label={vertical ? labels.resizeWidth : labels.resizeHeight}
        aria-valuenow={(vertical ? (typeof block.width === "number" ? block.width : null) : block.height) ?? undefined}
        aria-valuemin={vertical ? block.minWidth : block.minHeight}
        {...props}
        ref={ref}
        data-slot="media-resize"
        data-side={side}
        onPointerDown={(e) => {
          onPointerDown?.(e);
          if (!e.defaultPrevented) block.startResize(side)(e);
        }}
        onKeyDown={(e) => {
          onKeyDown?.(e);
          if (!e.defaultPrevented) block.resizeByKey(side)(e);
        }}
      />
    </Part>
  );
});

/**
 * Over a player or a page, `[data-slot=media-shield]`: it takes the pointer while the block isn't
 * selected (or something is dragged over it, or it is being resized), so a click selects the block
 * and a drop lands in the editor. Selects on click, not press: once the block is selected the shield
 * is gone, and the release must still land on this page rather than in the frame.
 */
export const Shield = forwardRef<HTMLDivElement, PartProps<"div">>(function Shield({ render, ...props }, ref) {
  const block = useMediaBlock();
  if (block.selected && !block.dragging && !block.resizing) return null;
  return (
    <Part render={render}>
      <div {...props} ref={ref} data-slot="media-shield" aria-hidden onMouseDown={(e) => e.preventDefault()} onClick={block.select} />
    </Part>
  );
});

/** The button an empty block shows, `[data-slot=media-placeholder]`, that opens its picker. */
export const Placeholder = forwardRef<HTMLButtonElement, PartProps<"button">>(function Placeholder({ children, render, ...props }, ref) {
  const block = useMediaBlock();
  return (
    <Part render={render}>
      <button
        type="button"
        {...props}
        ref={ref}
        data-slot="media-placeholder"
        aria-haspopup="dialog"
        aria-expanded={block.pickerOpen}
        disabled={!block.editable}
        // Keep the text's focus: the picker takes it.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => block.setPickerOpen(true)}
      >
        {children}
      </button>
    </Part>
  );
});

/**
 * Where the block's upload is, `[data-slot=media-status][data-state]`, drawn only while it uploads,
 * after it failed, or when it didn't finish. Uploading, a status with `MediaLabels`' uploading, the
 * file's name (`[data-slot=media-upload-name]`) and, here, a `<progress>`; failed, an alert and Retry
 * (`[data-slot=media-retry]`) on the peer that has the file, Remove (`[data-slot=media-remove]`) on
 * the others; stale (its uploader went away), an alert and Remove. `children` replace what it says.
 */
export const Status = forwardRef<HTMLDivElement, PartProps<"div">>(function Status({ children, render, ...props }, ref) {
  const block = useMediaBlock();
  const labels = useMediaLabels();
  const name = block.uploadName && <span data-slot="media-upload-name">{block.uploadName}</span>;
  if (block.status === "uploading")
    return (
      <Part render={render}>
        <div role="status" {...props} ref={ref} data-slot="media-status" data-state="uploading">
          {children ?? (
            <>
              <span>{labels.uploading}</span>
              {!block.preview && name}
              {block.progress !== null && <progress aria-label={labels.uploading} max={1} value={block.progress} />}
            </>
          )}
        </div>
      </Part>
    );
  if (block.status === "failed" || block.status === "stale")
    return (
      <Part render={render}>
        <div {...props} ref={ref} data-slot="media-status" data-state={block.status}>
          {children ?? (
            <>
              <span role="alert">{block.status === "stale" ? labels.stale : labels.failed}</span>
              {!block.preview && name}
              {block.canRetry ? (
                <button type="button" data-slot="media-retry" disabled={!block.editable} onClick={block.retry}>
                  {labels.retry}
                </button>
              ) : (
                <button type="button" data-slot="media-remove" disabled={!block.editable} onClick={block.remove}>
                  {labels.remove}
                </button>
              )}
            </>
          )}
        </div>
      </Part>
    );
  return null;
});

/**
 * In place of a picture whose source didn't load, `[data-slot=media-error]`: `MediaLabels`'
 * loadFailed, and the host it was to come from (`[data-slot=media-error-source]`). `children`
 * replace what it says.
 */
export const LoadError = forwardRef<HTMLDivElement, PartProps<"div">>(function LoadError({ children, render, ...props }, ref) {
  const block = useMediaBlock();
  const labels = useMediaLabels();
  const host = hostOf(block.src);
  return (
    <Part render={render}>
      <div {...props} ref={ref} data-slot="media-error">
        {children ?? (
          <>
            <span>{labels.loadFailed}</span>
            {host && <span data-slot="media-error-source">{host}</span>}
          </>
        )}
      </div>
    </Part>
  );
});

/** The host a source is on, or null for one on no host (a `data:` or `blob:` URL). */
function hostOf(src: string | null | undefined): string | null {
  if (!src) return null;
  try {
    return new URL(src, globalThis.location?.href).host || null;
  } catch {
    return null;
  }
}

/** Props for `MediaBlock.Caption`. */
export interface CaptionProps extends PartProps<"figcaption"> {
  /** Shown while the cursor is in an empty caption. Default `MediaLabels`' caption. */
  placeholder?: string | undefined;
}

/**
 * The caption, the node's content: a `figcaption` holding the node view's `children`, with
 * `data-placeholder` (`placeholder`, or `MediaLabels`' caption) while the cursor is in an empty one.
 */
export const Caption = forwardRef<HTMLElement, CaptionProps>(function Caption({ placeholder, render, ...props }, ref) {
  const block = useMediaBlock();
  const { contentDOMRef } = useNodeProps();
  const labels = useMediaLabels();
  return (
    <Part render={render}>
      <figcaption
        {...props}
        ref={(el) => {
          setRef(contentDOMRef, el);
          setRef(ref, el);
        }}
        data-placeholder={block.inCaption && !block.node.content.size ? (placeholder ?? labels.caption) : undefined}
      />
    </Part>
  );
});

function setRef<T>(ref: Ref<T> | undefined, el: T | null) {
  if (typeof ref === "function") ref(el);
  else if (ref) {
    // React 18's types read a ref object's `current` as read-only.
    const object: { current: T | null } = ref;
    object.current = el;
  }
}
