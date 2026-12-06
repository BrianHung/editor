import { facetValue } from "@editor-components/core";
import { embedFrameAttrs, embedProviders, parseEmbedURL, resolveEmbed } from "@editor-components/embed";
import { MediaBlock, useMediaBlockContext } from "@editor-components/media/react";
import { type NodeViewComponentProps, useEditorState } from "@editor-components/react";
import { createContext, forwardRef, useContext, useMemo, useState } from "react";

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

type Props = NodeViewComponentProps & { "data-placeholder"?: string };

/** The frame of a link a provider takes, or the link alone when none does. */
function Frame({ frame, loading, onLoad }: { frame: ReturnType<typeof embedFrameAttrs> | null; loading: boolean; onLoad: (src: string) => void }) {
  const block = useMediaBlockContext();
  const labels = useContext(EmbedLabels);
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
        key={frame.src}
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
 * An embed, on `MediaBlock`'s parts: its provider's page in a sandboxed frame, with handles to
 * resize it, and its caption below. The frame is drawn only for a link a provider takes now, from
 * that provider's address and sandbox; an empty embed shows a button that opens its picker. While
 * the embed isn't selected (or a block is being dragged), a shield over the frame takes the
 * pointer, so a click selects the block and a drop lands in the editor.
 *
 * Unstyled. `[data-media][data-embed]` has the `MediaBlock.Root` attributes and `data-url`,
 * `data-provider`, `data-unsupported` and `data-loading`, and `--editor-media-aspect` or `--editor-media-height`.
 * Inside are `[data-slot=media-frame]`, `[data-slot=media-shield]`,
 * `[data-slot=media-resize][data-side]`, `[data-slot=media-placeholder]`,
 * `[data-slot=embed-unsupported]` and the `figcaption`.
 */
export const EmbedView = forwardRef<HTMLElement, Props>(function EmbedView({ nodeProps, children, ...props }, ref) {
  const labels = useContext(EmbedLabels);
  const { url } = nodeProps.node.attrs as { url: string };
  const providers = useEditorState((state) => facetValue(state, embedProviders));
  const resolved = useMemo(() => (url ? resolveEmbed(url, providers) : null), [url, providers]);
  const frame = useMemo(() => resolved && embedFrameAttrs(resolved), [resolved]);
  const [loaded, setLoaded] = useState<string | null>(null);
  const loading = !!frame && loaded !== frame.src;
  const aspect = resolved?.aspectRatio ?? null;
  const style: Record<string, string> = { ...(props.style as Record<string, string>) };
  if (aspect) style["--editor-media-aspect"] = String(aspect);
  else if (resolved?.height) style["--editor-media-height"] = `${resolved.height}px`;
  return (
    <MediaBlock.Root
      {...props}
      ref={ref}
      nodeProps={nodeProps}
      kind="data-embed"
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
      <MediaBlock.Caption nodeProps={nodeProps} placeholder={labels.caption}>
        {children}
      </MediaBlock.Caption>
    </MediaBlock.Root>
  );
});

/**
 * A bookmark, on `MediaBlock`'s parts: its link as a card with the page's title, description, icon
 * and picture, as `fetchBookmark` found them, or the link alone. Pressing the card selects the
 * block; a click opens the page in a new tab. Unstyled: `[data-media][data-bookmark]` has
 * `data-selected`, `data-loading` (no title yet) and `data-caption="hidden"`; the card is
 * `a[data-slot=bookmark-card]` with `[data-slot=bookmark-title]`, `-description`, `-url`, `-icon`
 * and `-image`.
 */
export const BookmarkView = forwardRef<HTMLElement, Props>(function BookmarkView({ nodeProps, children, ...props }, ref) {
  const labels = useContext(EmbedLabels);
  const { title } = nodeProps.node.attrs as { title: string | null };
  return (
    <MediaBlock.Root {...props} ref={ref} nodeProps={nodeProps} kind="data-bookmark" source="url" fill data-loading={title === null ? "" : undefined}>
      <MediaBlock.Frame>
        <Card />
      </MediaBlock.Frame>
      <MediaBlock.Caption nodeProps={nodeProps} placeholder={labels.caption}>
        {children}
      </MediaBlock.Caption>
    </MediaBlock.Root>
  );
});

function Card() {
  const block = useMediaBlockContext();
  const { url, title, description, image, icon } = block.node.attrs as {
    url: string;
    title: string | null;
    description: string | null;
    image: string | null;
    icon: string | null;
  };
  const href = parseEmbedURL(url)?.href;
  const host = href ? new URL(href).hostname.replace(/^www\./, "") : url;
  const [broken, setBroken] = useState<string | null>(null);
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
          {icon && broken !== icon && <img data-slot="bookmark-icon" src={icon} alt="" onError={() => setBroken(icon)} />}
          <span>{href ?? url}</span>
        </span>
      </span>
      {image && broken !== image && <img data-slot="bookmark-image" src={image} alt="" loading="lazy" onError={() => setBroken(image)} />}
    </a>
  );
}
