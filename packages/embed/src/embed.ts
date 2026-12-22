import { nodeSpecs, plugins, Prec, union } from "@editor-components/core";
import { blockType } from "@editor-components/extensions/block-types";
import { blockWidth } from "@editor-components/extensions/block-width";
import { pasteLinkChoice } from "@editor-components/extensions/link";
import { mediaBlock } from "@editor-components/media";
import { frameAttrs, pasteAs, resolveIn, convertEmbed, insertBookmark, insertEmbed, setEmbedAttrs } from "./commands";
import { type EmbedPaste, embedPlugins, type FetchBookmark, pasteEmbedLink } from "./plugin";
import { type EmbedProvider, embedProvider, genericProvider } from "./providers";
import { bookmarkSpec, embedSpec, embedSerializer } from "./schema";
import { embedMarkdown } from "./markdown";

/** Options for `embed`. */
export interface EmbedOptions {
  /**
   * The sites whose links embed, in the order they're tried: your own, or the registry's
   * `embed-provider-*` recipes copied in. None by default, so a pasted link is offered as a bookmark
   * or a link only. `embedProviders.of` adds one from elsewhere.
   */
  providers?: readonly EmbedProvider[] | undefined;
  /** Embed any `https:` page no provider takes, in a frame that may only run scripts, keep its own site's storage and open new tabs. Off by default. */
  generic?: boolean | undefined;
  /**
   * What an `https:` link pasted on an empty line does: `"menu"` leaves it a link and offers
   * Bookmark, and Embed when a provider takes it, in the paste menu (`pasteLinkChoice` from
   * `@editor-components/extensions/link`); `"embed"` embeds it at once when a provider takes it;
   * `"link"` leaves it to the text, offering neither. Undo after either turns it back into the link.
   * Image and video addresses go first (media's `mediaBlock.pasteURL`). Default `"menu"`.
   */
  paste?: EmbedPaste | undefined;
  /**
   * Looks up a bookmarked page's title, description, picture and icon, for a bookmark put in on this
   * peer. Without it, a bookmark shows its link.
   */
  fetchBookmark?: FetchBookmark | undefined;
}

/**
 * Embeds, pages from the `providers` in sandboxed frames, and bookmarks, links as cards: media
 * blocks with captions. The nodes render as plain `<figure>`s; `embed()` from `/react` draws them.
 */
export function embed({ providers: given = [], generic = false, paste = "menu", fetchBookmark }: EmbedOptions = {}) {
  return union(
    nodeSpecs.of({ embed: embedSpec, bookmark: bookmarkSpec }),
    // On a page, past the text column: `layout` `wide` or `full`, as tables and code blocks have.
    blockWidth({ type: "embed" }),
    mediaBlock({
      name: "embed",
      source: "url",
      link: (url, state) => {
        const resolved = resolveIn(state, url);
        return resolved && frameAttrs(resolved);
      },
      claimLinks: true,
      ...(paste === "embed" && {
        pasteLink: pasteEmbedLink((link) => pasteAs("embed", link)),
      }),
    }),
    mediaBlock({ name: "bookmark", source: "url" }),
    ...given.map((provider) => embedProvider.of(provider)),
    ...(paste === "menu"
      ? [
          pasteLinkChoice.of({ kind: "bookmark", command: (link) => pasteAs("bookmark", link) }),
          pasteLinkChoice.of({ kind: "embed", command: (link) => pasteAs("embed", link) }),
        ]
      : []),
    // Last of all: any link the others don't take.
    ...(generic ? [Prec.lowest(embedProvider.of(genericProvider))] : []),
    Prec.high(plugins.of(() => embedPlugins({ fetchBookmark }))),
    blockType.of({
      id: "embed",
      title: "Embed",
      description: "Embed a page from a link.",
      group: "media",
      keywords: ["iframe", "video", "page", "link", "frame"],
      icon: "embed",
      node: "embed",
      insert: mediaBlock.insert("embed"),
    }),
    embed.markdown,
  );
}

/** Embeds and bookmarks as containers with their link and their caption: `:::embed{url="…"}`. */
embed.markdown = embedMarkdown;

/** A page from another site in a frame, with its caption as content: `<figure data-node="embed">`. */
embed.spec = embedSpec;

/** A link as a card, with its caption as content: `<figure data-node="bookmark">`. */
embed.bookmarkSpec = bookmarkSpec;

/**
 * `base` with embeds framed by what `providers` make of each link, for saved HTML. The schema's own
 * `toDOM` writes an embed's link and box, with no frame.
 */
embed.serializer = embedSerializer;

/** A provider that frames any `https:` page, with scripts, its own storage and popups only. */
embed.genericProvider = genericProvider;

/** A command that turns the embed or bookmark at `pos`, the selected one by default, into the other kind. */
embed.convert = convertEmbed;

/** A command that inserts a bookmark of `url` and selects it. */
embed.insertBookmark = insertBookmark;

/** A command that inserts an embed of `url`, if a provider takes it, and selects it. */
embed.insert = insertEmbed;

/** A command that sets an embed's or bookmark's attributes, other than its `url`. */
embed.setAttrs = setEmbedAttrs;
