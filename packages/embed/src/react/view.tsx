import { facetValue } from "@editor-components/core";
import { embedProviders } from "@editor-components/embed";
import { bookmarkAttrsOf, embedAttrsOf, embedFrameAttrs, isBookmarkPending, isSafeEmbedSrc, parseEmbedURL, resolveEmbed } from "#internal";
import { MediaBlock, useMediaBlock } from "@editor-components/media/react";
import { type NodeViewComponentProps, useEditorState, useEditorView } from "@editor-components/react";
import { type CSSProperties, createContext, forwardRef, useContext, useMemo, useState, useSyncExternalStore } from "react";

/** The words embeds show; their captions take `MediaLabels`' from `@editor-components/media/react`. */
export interface EmbedLabels {
  /** An embed with no link yet: the button that opens its picker. */
  addEmbed: string;
  /** An embed whose link no provider takes: said above the link. */
  unsupported: string;
  /** A frame still loading, for screen readers. */
  loading: string;
}

const english: EmbedLabels = {
  addEmbed: "Embed a link",
  unsupported: "This link can't be embedded",
  loading: "Loading embed",
};

/** Other words for any of them: `<EmbedLabels.Provider value={{ … }}>`; the rest stay English. */
export const EmbedLabels = createContext<Partial<EmbedLabels>>({});

/** The words in use: the provider's, and English for the rest. */
export function useEmbedLabels(): EmbedLabels {
  const words = useContext(EmbedLabels);
  return useMemo(() => ({ ...english, ...words }), [words]);
}

/** The narrowest and shortest a dragged frame gets, in CSS pixels. */
const MIN_EMBED_WIDTH = 160;
const MIN_EMBED_HEIGHT = 80;

type Props = NodeViewComponentProps & { "data-placeholder"?: string | undefined };

/** A store that never changes, for a value read once on the client (`useSyncExternalStore`). */
const unchanging = () => () => {};

/** The frame of a link a provider takes, or the link alone when none does. */
function Frame({ frame, loading, onLoad }: { frame: ReturnType<typeof embedFrameAttrs> | null; loading: boolean; onLoad: (src: string) => void }) {
  const block = useMediaBlock();
  const labels = useEmbedLabels();
  const url = block.src;
  if (!frame) {
    const href = parseEmbedURL(url)?.href;
    return (
      <div data-slot="embed-unsupported">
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
  }
  return (
    <>
      <iframe
        // A sandbox applies from the frame's next navigation: a new one (the page's origin known
        // once hydrated) is a new frame.
        key={`${frame.src} ${frame.sandbox}`}
        src={frame.src}
        sandbox={frame.sandbox}
        allow={frame.allow || undefined}
        referrerPolicy={frame.referrerPolicy}
        loading={frame.loading}
        title={frame.title}
        allowFullScreen={frame.allow.includes("fullscreen") || undefined}
        aria-busy={loading || undefined}
        aria-label={loading ? labels.loading : undefined}
        onLoad={() => onLoad(frame.src)}
      />
      <MediaBlock.Shield />
      <MediaBlock.Resize side="left" />
      <MediaBlock.Resize side="right" />
    </>
  );
}

/**
 * An embed on `MediaBlock`'s parts: its provider's page in a sandboxed `[data-slot=media-frame]`,
 * under a `[data-slot=media-shield]` that takes the pointer while it isn't selected.
 */
export const EmbedView = forwardRef<HTMLElement, Props>(function EmbedView({ nodeProps, children, ...props }, ref) {
  const labels = useEmbedLabels();
  const { url, aspectRatio } = embedAttrsOf(nodeProps.node);
  const providers = useEditorState((state) => facetValue(state, embedProviders));
  const resolved = useMemo(() => (url ? resolveEmbed(url, providers) : null), [url, providers]);
  // The origin of the editor's own window, which isn't the global one in a frame; unknown (null) on
  // a server and while hydrating, so a frame drawn there is drawn as for the page's own origin.
  const view = useEditorView();
  const origin = useSyncExternalStore(
    unchanging,
    () => (view?.dom.ownerDocument.defaultView ?? globalThis).location.origin,
    () => null,
  );
  const frame = useMemo(() => resolved && embedFrameAttrs(resolved, origin), [resolved, origin]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const loading = !!frame && loaded !== frame.src;
  const aspect = aspectRatio ?? resolved?.aspectRatio ?? null;
  // What the block's own attributes don't say, its provider does.
  const style: CSSProperties & Record<`--editor-media-${string}`, string> = { ...props.style };
  if (aspect) style["--editor-media-aspect"] = String(aspect);
  else if (resolved?.height) style["--editor-media-height"] = `${resolved.height}px`;
  return (
    <MediaBlock.Root
      {...props}
      ref={ref}
      source="url"
      fill
      minWidth={MIN_EMBED_WIDTH}
      minHeight={MIN_EMBED_HEIGHT}
      style={style}
      data-url={url || undefined}
      data-provider={resolved?.provider.name}
      data-unsupported={url && !frame ? "" : undefined}
      data-loading={loading ? "" : undefined}
    >
      <MediaBlock.Frame>
        {url ? <Frame frame={frame} loading={loading} onLoad={setLoaded} /> : <MediaBlock.Placeholder>{labels.addEmbed}</MediaBlock.Placeholder>}
        {url && frame && !aspect && <MediaBlock.Resize side="bottom" />}
      </MediaBlock.Frame>
      <MediaBlock.Caption>{children}</MediaBlock.Caption>
    </MediaBlock.Root>
  );
});

/**
 * A bookmark on `MediaBlock`'s parts: its link as an `a[data-slot=bookmark-card]` with the page's
 * title, description, icon and picture, or its host alone.
 */
export const BookmarkView = forwardRef<HTMLElement, Props>(function BookmarkView({ nodeProps, children, ...props }, ref) {
  const { url, title } = bookmarkAttrsOf(nodeProps.node);
  const loading = useEditorState((state) => title === null && !!url && isBookmarkPending(state, url));
  return (
    <MediaBlock.Root {...props} ref={ref} source="url" fill data-loading={loading ? "" : undefined}>
      <MediaBlock.Frame>
        <Card />
      </MediaBlock.Frame>
      <MediaBlock.Caption>{children}</MediaBlock.Caption>
    </MediaBlock.Root>
  );
});

function Card() {
  const block = useMediaBlock();
  const { url, title, description, image, icon } = bookmarkAttrsOf(block.node);
  const href = parseEmbedURL(url)?.href;
  const host = href ? new URL(href).hostname.replace(/^www\./, "") : url;
  // Each picture that failed, by address: one for the icon and one for the image, so neither's failure draws the other again.
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
  const fail = (src: string) => setBroken((prev) => new Set(prev).add(src));
  // A picture from a document or a peer is drawn only from an `https:` address, as `toDOM` draws it.
  const shown = (src: string | null): src is string => !!src && isSafeEmbedSrc(src) && !broken.has(src);
  return (
    <a
      data-slot="bookmark-card"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      draggable={false}
      // A press selects the block (and keeps the text's focus); the click that follows opens the page.
      onMouseDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        block.select();
      }}
    >
      <span data-slot="bookmark-text">
        <span data-slot="bookmark-title">{title || host}</span>
        {description && <span data-slot="bookmark-description">{description}</span>}
        <span data-slot="bookmark-url">
          {shown(icon) && <img data-slot="bookmark-icon" src={icon} alt="" onError={() => fail(icon)} />}
          <span>{href ?? url}</span>
        </span>
      </span>
      {shown(image) && <img data-slot="bookmark-image" src={image} alt="" loading="lazy" onError={() => fail(image)} />}
    </a>
  );
}
