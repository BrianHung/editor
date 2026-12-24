import { embedProvider, embed } from "@editor-components/embed";
import { bookmarkAttrsOf, embedAttrsOf, embedFrameAttrs, isBookmarkPending, isSafeEmbedSrc, parseEmbedURL, resolveEmbed, resolveIn } from "#internal";
import { MediaBlock, useMediaBlock, type UseMediaPicker, type UseMediaToolbar, useMediaPicker, useMediaToolbar } from "@editor-components/media/react";
import { type NodeViewComponentProps, useEditorState, useEditorView, useNodeParts, usePhrase, useCommand } from "@editor-components/react";
import { shallowEqual } from "@editor-components/react/utils";
import { type CSSProperties, forwardRef, useMemo, useState, useSyncExternalStore, useCallback } from "react";

/** The narrowest and shortest a dragged frame gets, in CSS pixels. */
const MIN_EMBED_WIDTH = 160;
const MIN_EMBED_HEIGHT = 80;

type Props = NodeViewComponentProps & { "data-placeholder"?: string | undefined };

/** A store that never changes, for a value read once on the client (`useSyncExternalStore`). */
const unchanging = () => () => {};

/** The frame of a link a provider takes, or the link alone when none does. */
function Frame({ frame, loading, onLoad }: { frame: ReturnType<typeof embedFrameAttrs> | null; loading: boolean; onLoad: (src: string) => void }) {
  const block = useMediaBlock();
  const say = usePhrase();
  const part = useNodeParts(block.node);
  const url = block.src;
  if (!frame) {
    const href = parseEmbedURL(url)?.href;
    return (
      <div {...part("embed-unsupported")}>
        <span>{say("This link can't be embedded")}</span>
        {href ? (
          // A long address breaks anywhere rather than widen the block.
          <a href={href} target="_blank" rel="noopener noreferrer" style={{ overflowWrap: "anywhere" }}>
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
        aria-busy={loading || undefined}
        aria-label={loading ? say("Loading embed") : undefined}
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
  const say = usePhrase();
  const { url, aspectRatio } = embedAttrsOf(nodeProps.node);
  const providers = useEditorState((state) => embedProvider.get(state));
  const resolved = useMemo(() => (url ? resolveEmbed(url, providers) : null), [url, providers]);
  // The origin of the editor's own window, which isn't the global one in a frame; unknown (null) on
  // a server and while hydrating, so a frame drawn there is drawn as for the page's own origin.
  const view = useEditorView();
  const origin = useSyncExternalStore(
    unchanging,
    () => (view?.dom.ownerDocument.defaultView ?? globalThis).location.origin,
    () => null,
  );
  const frame = useMemo(
    () => resolved && embedFrameAttrs(resolved, origin, origin === null ? null : (view?.dom.ownerDocument ?? null)),
    [resolved, origin, view],
  );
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
        {url ? <Frame frame={frame} loading={loading} onLoad={setLoaded} /> : <MediaBlock.Placeholder>{say("Embed a link")}</MediaBlock.Placeholder>}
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
  const part = useNodeParts(block.node);
  return (
    <a
      // A card to press, not text to select.
      {...part("bookmark-card", { userSelect: "none" })}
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
      <span {...part("bookmark-text")}>
        <span {...part("bookmark-title", NOWRAP)}>{title || host}</span>
        {description && <span {...part("bookmark-description")}>{description}</span>}
        <span {...part("bookmark-url", NOWRAP)}>
          {shown(icon) && <img {...part("bookmark-icon")} src={icon} alt="" onError={() => fail(icon)} />}
          <span>{href ?? url}</span>
        </span>
      </span>
      {shown(image) && <img {...part("bookmark-image")} src={image} alt="" loading="lazy" onError={() => fail(image)} />}
    </a>
  );
}

/** A card's title and address stay on one line each. */
const NOWRAP = { whiteSpace: "nowrap" } as const;

const EMBED = ["embed"] as const;
const BLOCKS = ["embed", "bookmark"] as const;

/** The open embed picker: the media picker of an embed, where it takes its link. */
export type UseEmbedPicker = UseMediaPicker;

/** The embed picker open in the nearest `<Editor.Root>`. It has no style of its own: put a field of your own in a popover while `open`. */
export const useEmbedPicker = (): UseEmbedPicker => useMediaPicker({ types: EMBED });

/** The embed or bookmark a toolbar is for, and what can be done to it: the media toolbar, with the provider and converting. */
export interface UseEmbedToolbar extends UseMediaToolbar {
  kind: "embed" | "bookmark" | null;
  /** The link, as `src` has it. */
  url: string;
  /** The provider's name for people (`"Video Site"`), for an embed. */
  provider: string | null;
  /** It has a width narrower than the column, so its alignment shows. */
  sized: boolean;
  /** Show it as the other kind: an embed as a bookmark card, a bookmark as an embed (when a provider takes its link). */
  convert: () => void;
  /** Whether `convert` would do anything. */
  convertible: boolean;
}

/** The embed or bookmark selected whole, or under the pointer, in the nearest `<Editor.Root>`. */
export function useEmbedToolbar(): UseEmbedToolbar {
  const toolbar = useMediaToolbar({ types: BLOCKS });
  const { pos, type, src } = toolbar;
  const kind = type === "embed" || type === "bookmark" ? type : null;
  const extra = useEditorState((state) => {
    if (!kind || !src) return { provider: null, convertible: false };
    const resolved = resolveIn(state, src);
    return {
      provider: kind === "embed" ? (resolved?.provider.title ?? null) : null,
      convertible: kind === "embed" ? !!state.schema.nodes.bookmark : !!resolved && resolved.provider.name !== embed.genericProvider.name,
    };
  }, shallowEqual);
  const run = useCommand();
  return {
    ...toolbar,
    ...extra,
    kind,
    url: src,
    sized: kind === "embed" && toolbar.width !== null && toolbar.width !== "100%" && !toolbar.blockWidth,
    convert: useCallback(() => pos !== null && kind && run(embed.convert(kind === "embed" ? "bookmark" : "embed", pos)), [run, pos, kind]),
  };
}
