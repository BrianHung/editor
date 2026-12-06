import { defineNodes, definePlugin, Priority, union, withPriority } from "@editor-components/core";
import { defineMediaBlock } from "@editor-components/media";
import { frameAttrs, pasteAs, resolveIn } from "./commands";
import { type EmbedPaste, embedPlugins, type FetchBookmark } from "./plugin";
import { builtinProviders, type EmbedProvider, embedProviders, genericProvider } from "./providers";
import { bookmark, embed } from "./schema";

export {
  convertEmbed,
  closeEmbedPicker,
  embedPicker,
  insertBookmark,
  insertEmbed,
  openEmbedPicker,
  type PasteAs,
  pasteAs,
  pasteChoices,
  removeEmbed,
  resolveIn,
  type SelectedBlock,
  selectedEmbed,
  setEmbedAttrs,
  setEmbedURL,
  toggleEmbedCaption,
} from "./commands";
export { embedKeys } from "./keymap";
export { type BookmarkMetadata, type EmbedPaste, type FetchBookmark, type PastedLink, pastedLink } from "./plugin";
export {
  builtinProviders,
  codepen,
  DEFAULT_HEIGHT,
  EMBED_REFERRER_POLICY,
  type EmbedMatch,
  type EmbedProvider,
  embedFrameAttrs,
  embedProviders,
  figma,
  genericProvider,
  googleMaps,
  isSafeEmbedSrc,
  loom,
  parseEmbedURL,
  type ResolvedEmbed,
  resolveEmbed,
  spotify,
  vimeo,
  x,
  youtube,
} from "./providers";
export { type BookmarkAttrs, bookmark, type EmbedAlign, type EmbedAttrs, embed, HTML_SANDBOX } from "./schema";

/** Options for `defineEmbed`. */
export interface EmbedOptions {
  /** The providers whose links embed, in the order they're tried. `builtinProviders` by default; add more with `embedProviders.of`. */
  providers?: readonly EmbedProvider[];
  /** Embed any `https:` page no provider takes, in a frame that may only run scripts, keep its own site's storage and open new tabs. Off by default. */
  generic?: boolean;
  /**
   * What an `https:` link pasted on an empty line does: `"menu"` keeps it as a link and offers to
   * turn it into an embed or a bookmark (`pastedLink`, `pasteAs`); `"embed"` embeds it at once when
   * a provider takes it; `"link"` leaves it a link. Undo after either turns it back into the link.
   * Default `"menu"`.
   */
  paste?: EmbedPaste;
  /** Looks up a bookmarked page's title, description, picture and icon. Without it, a bookmark shows its link. */
  fetchBookmark?: FetchBookmark;
}

/**
 * Embeds and bookmarks. `embed` frames a page from a provider (YouTube, Vimeo, Loom, Figma,
 * CodePen, Google Maps, Spotify, X) in a sandboxed iframe; `bookmark` shows a link as a card. Both
 * take a caption. A link pasted on an empty line can become either; arrows select them whole,
 * Enter in a caption starts the next line, ⌘⌥M goes to and from the caption: what every media
 * block shares, from `@editor-components/media`. A link a provider takes, given to another media
 * block's picker (a YouTube link to a video's), makes an embed.
 *
 * The nodes render as plain `<figure>`s. For the frame with its provider's sandbox, resizing, the
 * card and the caption's placeholder, add `defineEmbedViews()` from `@editor-components/embed/react`.
 */
export function defineEmbed({ providers = builtinProviders, generic = false, paste = "menu", fetchBookmark }: EmbedOptions = {}) {
  return union(
    defineNodes({ embed, bookmark }),
    defineMediaBlock({
      name: "embed",
      source: "url",
      link: (url, state) => {
        const resolved = resolveIn(state, url);
        return resolved && frameAttrs(resolved);
      },
      claimLinks: true,
    }),
    defineMediaBlock({ name: "bookmark", source: "url" }),
    ...providers.map((provider) => embedProviders.of(provider)),
    // Last of all: any link the others don't take.
    ...(generic ? [withPriority(embedProviders.of(genericProvider), Priority.lowest)] : []),
    withPriority(
      definePlugin(({ facet }) =>
        embedPlugins({
          providers: facet(embedProviders),
          paste,
          fetchBookmark,
          toEmbed: (state, link) => {
            let out = null;
            pasteAs("embed", link)(state, (tr) => {
              out = tr;
            });
            return out;
          },
        }),
      ),
      Priority.high,
    ),
  );
}
