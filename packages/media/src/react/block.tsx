import { mediaWidthCSS } from "#internal";
import { blockWidth } from "@editor-components/extensions/block-width";
import {
  keepFocus,
  type NodeViewComponentProps,
  useEditorView,
  useNodeView,
  usePhrase,
  type PartDataAttributes,
  type PartProps,
  type PartState,
} from "@editor-components/react";
import { defaultAction, slotAttribute, usePart } from "@editor-components/react/utils";
import { forwardRef, type MouseEvent } from "react";

import { MediaBlockContext, type MediaBlockOptions, type MediaResizeSide, useMediaBlock, useMediaBlockState } from "./use-media-block";
import { isDOMElement } from "@editor-components/core";
import { useFileOf } from "./use-media";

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
  const state = useMediaBlockState({ source, fill, minWidth, minHeight });
  const block = { ...state, file: useFileOf(useEditorView(), state.node, state.getPos, state.status) };
  const attrs = useNodeView().attrs();
  const style: Record<`--editor-media-${string}`, string> = {};
  const layout = blockWidth.widthOf(block.node);
  const width = mediaWidthCSS(block.width);
  if (width && !layout) style["--editor-media-width"] = width;
  if (block.height) style["--editor-media-height"] = `${block.height}px`;
  if (block.aspectRatio) style["--editor-media-aspect"] = String(block.aspectRatio);
  return (
    <MediaBlockContext.Provider value={block}>
      <figure
        {...attrs}
        {...props}
        className={[attrs.className, props.className].filter(Boolean).join(" ") || undefined}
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
        // Resizing drags over the text; nothing is selected as it goes.
        style={{ ...(block.resizing ? { userSelect: "none" } : null), ...attrs.style, ...props.style, ...style }}
      >
        {children}
      </figure>
    </MediaBlockContext.Provider>
  );
});

export const RootDataAttributes = {
  ...slotAttribute,
  /** The node it draws: `image`, `video`, `file` or `embed`. */
  node: "data-node",
  /** Where the block sits in the column. */
  align: "data-align",
  /** How far the block spans past the text column, when it does. */
  layout: "data-layout",
  /** Present when the block fills the column's width, as a player or a page does. */
  fill: "data-fill",
  /** Present while the block is selected. */
  selected: "data-selected",
  /** Where its file is: `stale` when its uploader went away before it finished. */
  status: "data-status",
  /** Present while the block has no file yet. */
  empty: "data-empty",
  /** `hidden` while the caption is empty and the cursor isn't in it. */
  caption: "data-caption",
  /** Present while it is being resized. */
  resizing: "data-resizing",
} as const satisfies PartDataAttributes;

export const RootCssVars = {
  /** The block's width, once it has been resized; unset while it spans past the column. */
  width: "--editor-media-width",
  /** The block's height, once it has one. */
  height: "--editor-media-height",
  /** The file's aspect ratio, once it is known. */
  aspect: "--editor-media-aspect",
} as const;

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
  return usePart({
    base: block.part("media-frame"),
    render,
    ref: [block.frameRef, ref],
    props: {
      ...props,
      "data-slot": "media-frame",
      contentEditable: false,
      onMouseDown: defaultAction(onMouseDown, (event: MouseEvent<HTMLDivElement>) => {
        if (!selectOnPress || event.button !== 0) return;
        if (isDOMElement(event.target) && event.target.closest("button, a, [data-slot=media-resize]")) return;
        event.preventDefault();
        block.select();
      }),
    },
  });
});

/** What every part of the block carries, as the root does: its slot and the block's state. */
const partAttributes = {
  ...slotAttribute,
  /** Present while the block is selected. */
  selected: "data-selected",
  /** Where its file is: `empty`, `uploading`, `ready`, `failed` or `stale`. */
  status: "data-status",
} as const satisfies PartDataAttributes;

export const FrameDataAttributes = partAttributes satisfies PartDataAttributes;

/** A resize handle's state: what its `className`, `style` and `render` are given, and its `data-*` attributes. */
export interface ResizeState extends PartState {
  /** The side it resizes from. */
  side: MediaResizeSide;
}

/** Props for `MediaBlock.Resize`. */
export interface ResizeProps extends PartProps<"div", ResizeState> {
  /** The side it resizes from: `left`, `right` or `bottom`. */
  side: MediaResizeSide;
}

/**
 * A handle to resize the block from one side, `[data-slot=media-resize][data-side]`. Not drawn
 * while the block can't be edited, isn't showing its source, or spans the column.
 */
export const Resize = forwardRef<HTMLDivElement, ResizeProps>(function Resize({ side, onKeyDown, onPointerDown, render, ...props }, ref) {
  const block = useMediaBlock();
  const say = usePhrase();
  const vertical = side !== "bottom";
  return usePart({
    base: block.part("media-resize", { touchAction: "none" }),
    render,
    ref,
    enabled: block.editable && block.status === "ready" && (side === "bottom" || !block.spans),
    state: { side } satisfies ResizeState,
    props: {
      role: "separator",
      tabIndex: 0,
      "aria-orientation": vertical ? "vertical" : "horizontal",
      "aria-label": vertical ? say("Resize width") : say("Resize height"),
      "aria-valuenow": (vertical ? (typeof block.width === "number" ? block.width : null) : block.height) ?? undefined,
      "aria-valuemin": vertical ? block.minWidth : block.minHeight,
      ...props,
      "data-slot": "media-resize",
      onPointerDown: defaultAction(onPointerDown, block.startResize(side)),
      onKeyDown: defaultAction(onKeyDown, block.resizeByKey(side)),
    },
  });
});

export const ResizeDataAttributes = {
  ...partAttributes,
  /** The side it resizes from. */
  side: "data-side",
} as const satisfies PartDataAttributes<ResizeState>;

/**
 * Over a player or a page, `[data-slot=media-shield]`: it takes the pointer while the block isn't
 * selected (or something is dragged over it, or it is being resized), so a click selects the block
 * and a drop lands in the editor. Selects on click, not press: once the block is selected the shield
 * is gone, and the release must still land on this page rather than in the frame.
 */
export const Shield = forwardRef<HTMLDivElement, PartProps<"div">>(function Shield({ render, ...props }, ref) {
  const block = useMediaBlock();
  return usePart({
    base: block.part("media-shield"),
    render,
    ref,
    enabled: !block.selected || block.dragging || block.resizing,
    props: { ...props, "data-slot": "media-shield", "aria-hidden": true, onMouseDown: keepFocus(), onClick: block.select },
  });
});

export const ShieldDataAttributes = partAttributes satisfies PartDataAttributes;

/** The button an empty block shows, `[data-slot=media-placeholder]`, that opens its picker. */
export const Placeholder = forwardRef<HTMLButtonElement, PartProps<"button">>(function Placeholder({ render, onClick, onMouseDown, ...props }, ref) {
  const block = useMediaBlock();
  return usePart({
    base: block.part("media-placeholder"),
    render,
    ref,
    defaultTagName: "button",
    props: {
      type: "button",
      ...props,
      "data-slot": "media-placeholder",
      "aria-haspopup": "dialog",
      "aria-expanded": block.pickerOpen,
      disabled: !block.editable,
      // Keep the text's focus: the picker takes it.
      onMouseDown: keepFocus(onMouseDown),
      onClick: defaultAction(onClick, (e) => block.setPickerOpen(true, { reason: "pointer", event: e.nativeEvent })),
    },
  });
});

export const PlaceholderDataAttributes = partAttributes satisfies PartDataAttributes;

/**
 * Where the block's upload is, `[data-slot=media-status][data-state]`, drawn only while it uploads,
 * after it failed, or when it didn't finish. Uploading, a status saying "Uploading…", the
 * file's name (`[data-slot=media-upload-name]`) and, here, a `<progress>`; failed, an alert and Retry
 * (`[data-slot=media-retry]`) on the peer that has the file, Remove (`[data-slot=media-remove]`) on
 * the others; stale (its uploader went away), an alert and Remove. `children` replace what it says.
 */
export const Status = forwardRef<HTMLDivElement, PartProps<"div">>(function Status({ children, render, ...props }, ref) {
  const block = useMediaBlock();
  const { part } = block;
  const say = usePhrase();
  const { status } = block;
  const uploading = status === "uploading";
  const name = block.uploadName && <span {...part("media-upload-name", { whiteSpace: "nowrap" })}>{block.uploadName}</span>;
  const content = uploading ? (
    <>
      <span {...part("media-status-text")}>{say("Uploading…")}</span>
      {!block.preview && name}
      {block.progress !== null && <progress {...part("media-progress")} aria-label={say("Uploading…")} max={1} value={block.progress} />}
    </>
  ) : (
    <>
      <span {...part("media-status-text")} role="alert">
        {status === "stale" ? say("Upload didn't finish") : say("Upload failed")}
      </span>
      {!block.preview && name}
      {block.canRetry ? (
        <button type="button" {...part("media-retry")} disabled={!block.editable} onClick={block.retry}>
          {say("Retry")}
        </button>
      ) : (
        <button type="button" {...part("media-remove")} disabled={!block.editable} onClick={block.remove}>
          {say("Remove")}
        </button>
      )}
    </>
  );
  return usePart({
    base: block.part("media-status"),
    render,
    ref,
    enabled: uploading || status === "failed" || status === "stale",
    props: { role: uploading ? "status" : undefined, ...props, "data-slot": "media-status", "data-state": status, children: children ?? content },
  });
});

export const StatusDataAttributes = {
  ...partAttributes,
  /** Where the upload is: `uploading`, `failed`, or `stale` when its uploader went away. */
  state: "data-state",
} as const satisfies PartDataAttributes;

/**
 * In place of a picture whose source didn't load, `[data-slot=media-error]`: "This image couldn't be
 * loaded.", and the host it was to come from (`[data-slot=media-error-source]`). `children`
 * replace what it says.
 */
export const LoadError = forwardRef<HTMLDivElement, PartProps<"div">>(function LoadError({ children, render, ...props }, ref) {
  const block = useMediaBlock();
  const { part } = block;
  const say = usePhrase();
  const host = hostOf(block.src);
  return usePart({
    base: block.part("media-error"),
    render,
    ref,
    props: {
      ...props,
      "data-slot": "media-error",
      children: children ?? (
        <>
          <span {...part("media-error-text")}>{say("This image couldn't be loaded.")}</span>
          {host && <span {...part("media-error-source")}>{host}</span>}
        </>
      ),
    },
  });
});

export const LoadErrorDataAttributes = partAttributes satisfies PartDataAttributes;

/** The host a source is on, or null for one on no host (a `data:` or `blob:` URL). */
function hostOf(src: string | null | undefined): string | null {
  if (!src) return null;
  const base = globalThis.location?.href;
  return URL.canParse(src, base) ? new URL(src, base).host || null : null;
}

/** Props for `MediaBlock.Caption`. */
export interface CaptionProps extends PartProps<"figcaption"> {
  /** Shown while the cursor is in an empty caption. Default "Write a caption…". */
  placeholder?: string | undefined;
}

/**
 * The caption, the node's content: a `figcaption[data-slot=media-caption]` holding the node view's `children`, with
 * `data-placeholder` (`placeholder`, or "Write a caption…") while the cursor is in an empty one.
 */
export const Caption = forwardRef<HTMLElement, CaptionProps>(function Caption({ placeholder, render, ...props }, ref) {
  const block = useMediaBlock();
  const { contentDOMRef } = useNodeView();
  const say = usePhrase();
  return usePart({
    render,
    ref: [contentDOMRef, ref],
    defaultTagName: "figcaption",
    // An empty caption is out of the way until the cursor is in it.
    base: block.part("media-caption", block.node.content.size || block.inCaption ? {} : { display: "none" }),
    props: {
      ...props,
      "data-slot": "media-caption",
      "data-placeholder": block.inCaption && !block.node.content.size ? (placeholder ?? say("Write a caption…")) : undefined,
    },
  });
});

export const CaptionDataAttributes = {
  ...partAttributes,
  /** The placeholder, while the cursor is in an empty caption. */
  placeholder: "data-placeholder",
} as const satisfies PartDataAttributes;
