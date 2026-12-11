import { defineBlockWidth, defineNodes, definePlugin, Priority, union, withPriority } from "@editor-components/core";
import { pasteLinkChoices } from "@editor-components/extensions/link";
import { defineMediaBlock } from "@editor-components/media";
import { frameAttrs, pasteAs, resolveIn } from "./commands";
import { type EmbedPaste, embedPlugins, type FetchBookmark, pasteEmbedLink } from "./plugin";
import { builtinProviders, type EmbedProvider, embedProviders, genericProvider } from "./providers";
import { bookmark, embed } from "./schema";

export { convertEmbed, insertBookmark, insertEmbed, type PasteAs, pasteAs, resolveIn, setEmbedAttrs } from "./commands";
export { type BookmarkMetadata, type EmbedPaste, type FetchBookmark, isBookmarkPending } from "./plugin";
export {
  builtinProviders,
  type EmbedMatch,
  type EmbedProvider,
  embedFrameAttrs,
  embedProviders,
  genericProvider,
  isSafeEmbedSrc,
  parseEmbedURL,
  providers,
  type ResolvedEmbed,
  resolveEmbed,
} from "./providers";
export { type BookmarkAttrs, bookmark, bookmarkAttrsOf, type EmbedAttrs, embed, embedAttrsOf } from "./schema";

/** Options for `defineEmbed`. */
export interface EmbedOptions {
  /** The providers whose links embed, in the order they're tried. `builtinProviders` by default; add more with `embedProviders.of`. */
  providers?: readonly EmbedProvider[];
  /** Embed any `https:` page no provider takes, in a frame that may only run scripts, keep its own site's storage and open new tabs. Off by default. */
  generic?: boolean;
  /**
   * What an `https:` link pasted on an empty line does: `"menu"` leaves it a link and offers
   * Bookmark, and Embed when a provider takes it, in the paste menu (`pasteLinkChoices` from
   * `@editor-components/extensions/link`); `"embed"` embeds it at once when a provider takes it;
   * `"link"` leaves it to the text, offering neither. Undo after either turns it back into the link.
   * Image and video addresses go first (media's `pasteURL`). Default `"menu"`.
   */
  paste?: EmbedPaste;
  /**
   * Looks up a bookmarked page's title, description, picture and icon, for a bookmark put in on this
   * peer. Without it, a bookmark shows its link.
   */
  fetchBookmark?: FetchBookmark;
}

/**
 * Embeds and bookmarks. `embed` frames a page from a provider (YouTube, Vimeo, Loom, Figma,
 * CodePen, Google Maps, Spotify, X) in a sandboxed iframe; it stores only the link and its box, and
 * the frame is what a provider makes of the link each time. `bookmark` shows a link as a card. Both
 * take a caption. A link pasted on an empty line can become either; arrows select them whole,
 * Enter in a caption starts the next line, ⌘⌥M goes to and from the caption: what every media
 * block shares, from `@editor-components/media`; the paste menu offers both for it
 * (`pasteLinkChoices`). A link a provider takes, given to another media
 * block's picker (a YouTube link to a video's), makes an embed.
 *
 * The nodes render as plain `<figure>`s. For the frame with its provider's sandbox, resizing, the
 * card and the caption's placeholder, add `defineEmbedViews()` from `@editor-components/embed/react`.
 */
export function defineEmbed({ providers: given = builtinProviders, generic = false, paste = "menu", fetchBookmark }: EmbedOptions = {}) {
  return union(
    defineNodes({ embed, bookmark }),
    // On a page, past the text column: `layout` `wide` or `full`, as tables and code blocks have.
    defineBlockWidth({ type: "embed" }),
    defineMediaBlock({
      name: "embed",
      source: "url",
      link: (url, state) => {
        const resolved = resolveIn(state, url);
        return resolved && frameAttrs(resolved);
      },
      claimLinks: true,
      ...(paste === "embed" && {
        pasteLink: pasteEmbedLink((state, link) => {
          let out = null;
          pasteAs("embed", link)(state, (tr) => {
            out = tr;
          });
          return out;
        }),
      }),
    }),
    defineMediaBlock({ name: "bookmark", source: "url" }),
    ...given.map((provider) => embedProviders.of(provider)),
    ...(paste === "menu"
      ? [
          pasteLinkChoices.of({ kind: "bookmark", command: (link) => pasteAs("bookmark", link) }),
          pasteLinkChoices.of({ kind: "embed", command: (link) => pasteAs("embed", link) }),
        ]
      : []),
    // Last of all: any link the others don't take.
    ...(generic ? [withPriority(embedProviders.of(genericProvider), Priority.lowest)] : []),
    withPriority(
      definePlugin(() => embedPlugins({ fetchBookmark })),
      Priority.high,
    ),
  );
}
