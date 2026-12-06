import { facetValue } from "@editor-components/core";
import {
  type EmbedAlign,
  embedFrameAttrs,
  embedPicker,
  embedProviders,
  openEmbedPicker,
  parseEmbedURL,
  resolveEmbed,
  setEmbedAttrs,
} from "@editor-components/embed";
import { type NodeViewComponentProps, useEditable, useEditorState, useEditorView } from "@editor-components/react";
import { useStopEvent } from "@handlewithcare/react-prosemirror";
import { NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  type CSSProperties,
  createContext,
  forwardRef,
  type PointerEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

/** The words embeds and bookmarks show. */
export interface EmbedLabels {
  /** An embed with no link yet: the button that opens its picker. */
  addEmbed: string;
  /** An empty caption with the cursor in it. */
  caption: string;
  /** An embed whose link no provider takes: said above the link. */
  unsupported: string;
  /** A frame still loading, for screen readers. */
  loading: string;
}

/** The English labels. */
export const defaultEmbedLabels: EmbedLabels = {
  addEmbed: "Embed a link (YouTube, Figma, Google Maps, Spotify…)",
  caption: "Write a caption…",
  unsupported: "This link can't be embedded",
  loading: "Loading embed",
};

/** Other words for embeds and bookmarks: wrap the editor in `<EmbedLabels.Provider value={…}>`. */
export const EmbedLabels = createContext<EmbedLabels>(defaultEmbedLabels);

/** The narrowest and shortest a dragged frame gets, in CSS pixels. */
export const MIN_EMBED_WIDTH = 160;
export const MIN_EMBED_HEIGHT = 80;

/** Whether something is being dragged over the page: frames give up the pointer meanwhile, so a block can be dropped over one. */
function useDragging(): boolean {
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    const start = () => setDragging(true);
    const end = () => setDragging(false);
    window.addEventListener("dragstart", start);
    window.addEventListener("dragend", end);
    window.addEventListener("drop", end);
    return () => {
      window.removeEventListener("dragstart", start);
      window.removeEventListener("dragend", end);
      window.removeEventListener("drop", end);
    };
  }, []);
  // A drag that ends outside the window sends no dragend here: the next pointer move ends it.
  useEffect(() => {
    if (!dragging) return;
    const end = () => setDragging(false);
    window.addEventListener("pointermove", end);
    return () => window.removeEventListener("pointermove", end);
  }, [dragging]);
  return dragging;
}

/** Whether the block at `getPos()` is selected whole, and whether the cursor is in its caption. */
function useBlockSelection(name: string, getPos: () => number) {
  const selected = useEditorState((state) => state.selection instanceof NodeSelection && state.selection.from === getPos());
  const inCaption = useEditorState((state) => {
    const { $from } = state.selection;
    return $from.depth > 0 && $from.parent.type.name === name && $from.before() === getPos();
  });
  return { selected, inCaption };
}

/** The view leaves events in `box` to its own elements, except drags and drops, which the editor handles. */
function useOwnEvents(box: RefObject<HTMLElement | null>) {
  useStopEvent(
    (_view, event) =>
      !event.type.startsWith("drag") && event.type !== "drop" && !!box.current && event.target instanceof Node && box.current.contains(event.target),
  );
}

/** A press selects the block whole, as clicking an atom does. */
function selectOnPress(view: EditorView | null, getPos: () => number) {
  return (event: { button: number; preventDefault(): void }) => {
    if (!view || event.button !== 0) return;
    event.preventDefault();
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, getPos())));
    view.focus();
  };
}

/** A caption under a block: the node's content, with a placeholder while the cursor is in an empty one. */
function Caption({ nodeProps, inCaption, children }: { nodeProps: NodeViewComponentProps["nodeProps"]; inCaption: boolean; children: ReactNode }) {
  const labels = useContext(EmbedLabels);
  return (
    <figcaption ref={nodeProps.contentDOMRef as Ref<HTMLElement>} data-placeholder={inCaption && !nodeProps.node.content.size ? labels.caption : undefined}>
      {children}
    </figcaption>
  );
}

type Side = "left" | "right" | "bottom";

/**
 * An embed: its provider's page in a sandboxed frame, with handles to resize it, and its caption
 * below. The frame is drawn only for a link a provider takes now, from that provider's address
 * and sandbox; an empty embed shows a button that opens its picker. While the embed isn't selected
 * (or a block is being dragged), a shield over the frame takes the pointer, so a click selects the
 * block and a drop lands in the editor.
 *
 * Unstyled. `[data-embed]` has `data-url`, `data-provider`, `data-align`, `data-selected`, `data-empty`, `data-unsupported`,
 * `data-loading`, `data-caption="hidden"` and `data-resizing`, and `--embed-width`, `--embed-height`
 * or `--embed-aspect`. Inside are `[data-slot=embed-frame]`, `[data-slot=embed-shield]`,
 * `[data-slot=embed-resize][data-side]`, `[data-slot=embed-placeholder]`,
 * `[data-slot=embed-unsupported]` and the `figcaption`.
 */
export const EmbedView = forwardRef<HTMLElement, NodeViewComponentProps & { "data-placeholder"?: string }>(function EmbedView(
  { nodeProps, children, "data-placeholder": _placeholder, ...props },
  ref,
) {
  const { node, getPos } = nodeProps;
  const view = useEditorView();
  const editable = useEditable();
  const labels = useContext(EmbedLabels);
  const dragging = useDragging();
  const { url, width, height, align } = node.attrs as { url: string; width: number | null; height: number | null; align: EmbedAlign };
  const providers = useEditorState((state) => facetValue(state, embedProviders));
  const resolved = useMemo(() => (url ? resolveEmbed(url, providers) : null), [url, providers]);
  const frame = useMemo(() => resolved && embedFrameAttrs(resolved), [resolved]);
  const { selected, inCaption } = useBlockSelection("embed", getPos);
  const pickerOpen = useEditorState((state) => embedPicker(state) === getPos());

  const box = useRef<HTMLDivElement>(null);
  useOwnEvents(box);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [live, setLive] = useState<{ width: number | null; height: number | null } | null>(null);

  const aspect = resolved?.aspectRatio ?? null;
  const shownWidth = live?.width ?? width;
  const shownHeight = aspect ? null : (live?.height ?? height ?? resolved?.height ?? null);

  /** Drag a handle: a centered frame grows on both sides, so a side follows the pointer at twice the pace. */
  const startResize = (side: Side) => (event: PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    if (!editable || !view || !el || event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const rect = el.getBoundingClientRect();
    const column = (el.parentElement as HTMLElement).clientWidth;
    const pace = (align === "center" ? 2 : 1) * (side === "left" ? -1 : 1);
    const x = event.clientX;
    const y = event.clientY;
    let next = { width: width, height: shownHeight };
    const move = (e: globalThis.PointerEvent) => {
      if (side === "bottom") next = { width, height: Math.round(Math.max(MIN_EMBED_HEIGHT, rect.height + e.clientY - y)) };
      else {
        const w = Math.round(Math.min(column, Math.max(MIN_EMBED_WIDTH, rect.width + (e.clientX - x) * pace)));
        // As wide as the column is the column's width, and follows it.
        next = { width: w >= column ? null : w, height: shownHeight };
      }
      setLive(next);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      setLive(null);
      const attrs = side === "bottom" ? { height: next.height } : { width: next.width };
      if (side === "bottom" ? next.height !== height : next.width !== width) setEmbedAttrs(getPos(), attrs)(view.state, view.dispatch);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  const style: Record<string, string> = {};
  if (shownWidth) style["--embed-width"] = `${shownWidth}px`;
  if (aspect) style["--embed-aspect"] = String(aspect);
  if (shownHeight) style["--embed-height"] = `${shownHeight}px`;
  const loading = !!frame && loaded !== frame.src;
  const press = selectOnPress(view, getPos);

  let body: ReactNode;
  if (!url)
    body = (
      <button
        type="button"
        data-slot="embed-placeholder"
        aria-haspopup="dialog"
        aria-expanded={pickerOpen}
        disabled={!editable}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => view && openEmbedPicker(getPos())(view.state, view.dispatch)}
      >
        {labels.addEmbed}
      </button>
    );
  else if (!frame) {
    const href = parseEmbedURL(url)?.href;
    body = (
      // biome-ignore lint/a11y/noStaticElementInteractions: a press selects the block; the link inside opens the page.
      <div data-slot="embed-unsupported" onMouseDown={(e) => !(e.target as Element).closest("a") && press(e)}>
        <span>{labels.unsupported}</span>
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {url}
          </a>
        ) : (
          <span>{url}</span>
        )}
      </div>
    );
  } else
    body = (
      <>
        <iframe
          key={frame.src}
          src={frame.src}
          sandbox={frame.sandbox}
          allow={frame.allow || undefined}
          referrerPolicy={frame.referrerPolicy}
          loading={frame.loading}
          title={frame.title}
          allowFullScreen={frame.allow.includes("fullscreen") || undefined}
          aria-busy={loading || undefined}
          onLoad={() => setLoaded(frame.src)}
        />
        {(!selected || dragging || live) && (
          // Selects on click, not press: the shield is gone once the embed is selected, and the release
          // must still land on this page rather than in the frame.
          <div data-slot="embed-shield" aria-hidden onMouseDown={(e) => e.preventDefault()} onClick={press} />
        )}
        {editable && (
          <>
            <div data-slot="embed-resize" data-side="left" aria-hidden onPointerDown={startResize("left")} />
            <div data-slot="embed-resize" data-side="right" aria-hidden onPointerDown={startResize("right")} />
            {!aspect && <div data-slot="embed-resize" data-side="bottom" aria-hidden onPointerDown={startResize("bottom")} />}
          </>
        )}
      </>
    );

  return (
    <figure
      {...props}
      ref={ref}
      data-embed=""
      data-align={align}
      data-provider={resolved?.provider.name}
      data-url={url || undefined}
      data-selected={selected ? "" : undefined}
      data-empty={url ? undefined : ""}
      data-unsupported={url && !frame ? "" : undefined}
      data-loading={loading ? "" : undefined}
      data-caption={node.content.size || inCaption ? undefined : "hidden"}
      data-resizing={live ? "" : undefined}
      style={{ ...props.style, ...style } as CSSProperties}
    >
      <div ref={box} data-slot="embed-frame" contentEditable={false}>
        {body}
      </div>
      <Caption nodeProps={nodeProps} inCaption={inCaption}>
        {children}
      </Caption>
    </figure>
  );
});

/**
 * A bookmark: its link as a card with the page's title, description, icon and picture, as
 * `fetchBookmark` found them, or the link alone. Pressing the card selects the block; a click
 * opens the page in a new tab. Unstyled: `[data-bookmark]` has `data-selected`, `data-loading`
 * (no title yet) and `data-caption="hidden"`; the card is `a[data-slot=bookmark-card]` with
 * `[data-slot=bookmark-title]`, `-description`, `-url`, `-icon` and `-image`.
 */
export const BookmarkView = forwardRef<HTMLElement, NodeViewComponentProps & { "data-placeholder"?: string }>(function BookmarkView(
  { nodeProps, children, "data-placeholder": _placeholder, ...props },
  ref,
) {
  const { node, getPos } = nodeProps;
  const view = useEditorView();
  const { url, title, description, image, icon } = node.attrs as {
    url: string;
    title: string | null;
    description: string | null;
    image: string | null;
    icon: string | null;
  };
  const { selected, inCaption } = useBlockSelection("bookmark", getPos);
  const box = useRef<HTMLAnchorElement>(null);
  useOwnEvents(box);
  const href = parseEmbedURL(url)?.href;
  const host = href ? new URL(href).hostname.replace(/^www\./, "") : url;
  const [broken, setBroken] = useState<string | null>(null);
  const press = selectOnPress(view, getPos);
  return (
    <figure
      {...props}
      ref={ref}
      data-bookmark=""
      data-selected={selected ? "" : undefined}
      data-loading={title === null ? "" : undefined}
      data-caption={node.content.size || inCaption ? undefined : "hidden"}
    >
      <a
        ref={box}
        data-slot="bookmark-card"
        contentEditable={false}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        draggable={false}
        // A press selects the block (and keeps the text's focus); the click that follows opens the page.
        onMouseDown={(event) => {
          if (event.button !== 0) return;
          press(event);
        }}
      >
        <span data-slot="bookmark-text">
          <span data-slot="bookmark-title">{title || host}</span>
          {description && <span data-slot="bookmark-description">{description}</span>}
          <span data-slot="bookmark-url">
            {icon && broken !== icon && <img data-slot="bookmark-icon" src={icon} alt="" onError={() => setBroken(icon)} />}
            <span>{href ?? url}</span>
          </span>
        </span>
        {image && broken !== image && <img data-slot="bookmark-image" src={image} alt="" loading="lazy" onError={() => setBroken(image)} />}
      </a>
      <Caption nodeProps={nodeProps} inCaption={inCaption}>
        {children}
      </Caption>
    </figure>
  );
});
