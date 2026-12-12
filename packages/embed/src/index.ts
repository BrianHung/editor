import { defineNodes, definePlugin, Priority, union, withPriority } from "@editor-components/core";
import { blockTypes } from "@editor-components/extensions/block-types";
import { defineBlockWidth } from "@editor-components/extensions/block-width";
import { pasteLinkChoices } from "@editor-components/extensions/link";
import { defineMediaBlock, insertMedia } from "@editor-components/media";
import { frameAttrs, pasteAs, pastedAs, resolveIn } from "./commands";
import { type EmbedPaste, embedPlugins, type FetchBookmark, pasteEmbedLink } from "./plugin";
import { type EmbedProvider, embedProviders, genericProvider } from "./providers";
import { bookmark, embed } from "./schema";

export { convertBlock, convertEmbed, insertBookmark, insertEmbed, type PasteAs, pasteAs, setEmbedAttrs } from "./commands";
export type { BookmarkMetadata, EmbedPaste, FetchBookmark } from "./plugin";
export {
  type EmbedMatch,
  type EmbedProvider,
  embedProviders,
  genericProvider,
  parseEmbedURL,
  type ResolvedEmbed,
  resolveEmbed,
} from "./providers";
export { type BookmarkAttrs, bookmark, bookmarkAttrsOf, type EmbedAttrs, embed, embedAttrsOf, embedSerializer } from "./schema";

/** Options for `defineEmbed`. */
export interface EmbedOptions {
  /**
   * The sites whose links embed, in the order they're tried: your own, or the registry's
   * `embed-provider-*` recipes copied in. None by default, so a pasted link is offered as a bookmark
   * or a link only. `embedProviders.of` adds one from elsewhere.
   */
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
 * Embeds, pages from the `providers` in sandboxed frames, and bookmarks, links as cards: media
 * blocks with captions. The nodes render as plain `<figure>`s; `defineEmbedViews()` draws them.
 */
export function defineEmbed({ providers: given = [], generic = false, paste = "menu", fetchBookmark }: EmbedOptions = {}) {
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
        pasteLink: pasteEmbedLink((state, link) => pastedAs(state, "embed", link)),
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
    blockTypes.of({
      id: "embed",
      title: "Embed",
      description: "Embed a page from a link.",
      group: "media",
      keywords: ["iframe", "video", "youtube", "vimeo", "loom", "figma", "codepen", "maps", "spotify", "tweet", "x"],
      icon: "embed",
      node: "embed",
      insert: insertMedia("embed"),
    }),
  );
}
