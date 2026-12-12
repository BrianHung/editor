# @editor-components/embed

Embedded pages and link cards for `@editor-components/core`: an `embed` node that frames a page from a provider you pass in a sandboxed iframe, and a `bookmark` node that shows a link as a card. The package names no site: which links embed is yours to say.

## Installation

```bash
npm i -E @editor-components/embed@alpha
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineEmbed } from "@editor-components/embed";
import { defineEmbedViews } from "@editor-components/embed/react";
import { defineBasicExtension } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
// Copied in from the registry: npx shadcn add https://editor-components.brianhung.me/r/embed-provider-youtube.json
import { youtube } from "@/components/ui/embed-provider-youtube";

const extension = union(defineBasicExtension(), defineEmbed({ providers: [youtube] }), defineEmbedViews());

export function Page() {
  return (
    <Editor.Root extension={extension}>
      <Editor.Content />
    </Editor.Root>
  );
}
```

The registry's `embed-controls` adds the link field and the toolbar on a selected embed, built on `useEmbedPicker` and `useEmbedToolbar`, and its `paste-menu` the menu under a pasted link. Its `slash-menu` has an "Embed" item.

| Input | Result |
|---|---|
| An `https:` link pasted on an empty line | The link, which the paste menu offers to turn into a bookmark, or an embed when one of your providers takes it, beside what other extensions offer (a mention). Undo turns it back. An image's or video's address becomes that block first; see `@editor-components/media`. |
| "Embed" in the slash menu (`insertMedia("embed")`) | An empty embed with its link field open |

Arrows, Enter, Backspace, Escape and ⌘⌥M work as on every media block; see `@editor-components/media`.

The paste menu is `pasteLinkChoices` from `@editor-components/extensions/link`: `defineEmbed()` adds its Bookmark and Embed choices, offered only for a link alone on its line, and `pasteLinkAs("embed")` makes one. `defineEmbed({ paste: "embed" })` embeds a supported link at once instead; `paste: "link"` offers neither. With no `providers`, nothing embeds: a pasted link is offered as a bookmark or a link.

Commands: `insertEmbed(url)`, `insertBookmark(url)`, `setEmbedAttrs(attrs, pos?)`, `pasteAs(kind, link)` (what the menu's choices run) and `convertEmbed(to, pos)`. To set a link, open the picker or remove a block, use the media commands (`setMediaLink`, `openMediaPicker`, `removeMedia`), which work on any media block.

## Nodes

`embed` stores only its link and its box: `url` (the link as given), `width` (CSS pixels, a percentage of the column, or `null` for the column's width), `aspectRatio` (its provider's shape when it goes in, for a frame that keeps one), `height` (for a frame with a fixed height), `align` (`start`, `center` or `end`) and `layout` (`null`, or on a page `wide` or `full`); see `@editor-components/media`. What the frame loads, its provider and its sandbox are worked out from the link each time it is drawn. `bookmark` has `url`, `title`, `description`, `image` and `icon`. Both hold their caption as inline content, and both parse from and serialize to `<figure>` HTML, so they copy, paste and save as HTML. A pasted `<iframe>` with an `https:` source becomes an embed of its address.

Without `defineEmbedViews()` the nodes render as their HTML. It takes `{ component, bookmark }` for views of your own. The React views add the frame, the resize handles, the card and the caption's placeholder. They are unstyled: `[data-node=embed]` carries `data-url`, `data-provider`, `data-align`, `data-layout`, `data-selected`, `data-empty`, `data-unsupported`, `data-loading`, `data-caption="hidden"` and `data-resizing`, and `data-slot="media-block"` with the shared media attributes, and its size in `--editor-media-width`, `--editor-media-height` and `--editor-media-aspect`. `@editor-components/embed/styles.css` styles them, with `@editor-components/media/styles.css`, from the `--editor-media-*`, `--editor-embed-*` and `--editor-bookmark-*` tokens. A bookmark is `data-loading` only while your `fetchBookmark` looks it up; with no title it shows its host. For other words, wrap the editor in `<EmbedLabels.Provider value={…}>`.

## Providers

A provider is a site whose links embed: `{ name, title, match(url), sandbox, allow? }`. `match` gets an `https:` link and returns `{ src, aspectRatio?, height? }` for one it takes, or `null`. Pass yours in `defineEmbed({ providers })`, in the order they're tried (the first that matches wins), or add one from elsewhere with `embedProviders.of(provider)`.

```ts
import { defineEmbed, type EmbedProvider } from "@editor-components/embed";

const loom: EmbedProvider = {
  name: "loom", // kept in `data-provider`
  title: "Loom", // for people: "View on Loom"
  match(url) {
    const id = url.hostname.replace(/^www\./, "") === "loom.com" && /^\/share\/([\w-]+)/.exec(url.pathname)?.[1];
    return id ? { src: `https://www.loom.com/embed/${id}`, aspectRatio: 16 / 9 } : null;
  },
  // Its scripts run and keep Loom's own storage; links open in a new tab; it can cast.
  sandbox: ["allow-scripts", "allow-same-origin", "allow-popups", "allow-presentation"],
  allow: ["fullscreen", "picture-in-picture"],
};

defineEmbed({ providers: [loom] });
```

The registry has a recipe for each common site, to copy in and edit, each saying why every permission it asks for is needed: `embed-provider-youtube`, `-vimeo`, `-loom`, `-figma`, `-codepen`, `-google-maps`, `-spotify` and `-x`, and `embed-providers` with all eight in one list. A recipe is your code once copied: change what it matches, or leave a site out. Each is plain TypeScript whose only import is `EmbedProvider`'s type, and `embed-providers` imports the eight from beside it, so they work copied into any folder of any app, with shadcn or without. The package ships no providers, on any entry: which sites your pages frame, and with what permissions, is your app's policy, and a site that changes its links is a change to your copy, not a release to wait for.

```bash
npx shadcn add https://editor-components.brianhung.me/r/embed-provider-youtube.json
```

`defineEmbed({ generic: true })` also embeds any `https:` page no provider takes, after yours. It is off by default, since most sites refuse to be framed and an arbitrary page is the least trusted content an editor can show.

`resolveEmbed(url, providers)` is what an editor does with a link: the first provider's frame, or `null`. `parseEmbedURL` is its check.

## Security

Every frame is built from the link by a provider you chose, each time it is drawn; a document holds no frame address to trust. An embed whose link no provider takes shows its link instead of a frame. These hold for any provider, whoever wrote it:

- Only `https:` links reach a provider. `javascript:`, `data:`, `http:`, links with credentials or control characters, and hosts without a dot are rejected.
- A `src` a provider returns that isn't such an `https:` address is refused: the link doesn't embed.
- Every frame has the provider's `sandbox`, and never `allow-top-navigation` (in any form), `allow-modals` or `allow-downloads`, whatever it asks for: an embed can't navigate your page, block it with a dialog or start a download.
- `allow-same-origin` is removed when a frame would be on your page's own origin, so it can't reach into the page.
- `allow` names features only (`fullscreen`), so each is granted to the frame's own origin, never to a list of origins or `*`.
- `referrerpolicy="strict-origin-when-cross-origin"` sends a provider only your origin, never the page's path.
- `loading="lazy"` loads a frame only when it comes near the screen.

The schema's own `toDOM` writes an embed's link and box, with no frame, since a node alone can't know which providers an editor has. Saved HTML that frames what the editor's providers make of each link, as its views do, comes from `embedSerializer(base, providers)`, which extends a `DOMSerializer`: `getHTML(doc, { serializer: embedSerializer(DOMSerializer.fromSchema(state.schema), facetValue(state, embedProviders)) })`. The frame has the provider's `sandbox` without `allow-same-origin`, since the page that renders saved HTML may share the frame's origin, and the same `referrerpolicy` and `loading`. A link no provider takes is saved as its link, and parsing HTML keeps only the link, never the frame's address. Sanitize saved HTML before rendering it anyway.

## Bookmarks

A bookmark shows its link until it has a title. Give `defineEmbed` a `fetchBookmark` to fill the card in:

```ts
defineEmbed({
  fetchBookmark: async (url, signal) => {
    const res = await fetch(`/api/unfurl?url=${encodeURIComponent(url)}`, { signal });
    return res.ok ? res.json() : null; // { title, description, image, icon }
  },
});
```

The embed package makes no network requests of its own. `fetchBookmark` is asked about a link when a bookmark of it without a title is put in, once at a time, and what it returns is written outside the undo history. A link it returns `null` for gets an empty title, so the card shows its host and isn't asked about again; a lookup that rejects (offline) leaves the title out, so the next bookmark of the link put in asks again. An image or icon given as a path (`/og.png`) is resolved against the bookmark's link, and only `https:` addresses are kept: `bookmarkPicture(src, page)` does both, as the Markdown reader does too. Look pages up on your server: a browser can't read most sites' metadata, and a server can apply your own limits.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), add `defineEmbedMarkdown()` from `@editor-components/embed/markdown`: embeds and bookmarks are containers with their link and caption: `:::embed{url width height}`, `:::bookmark{url title}`. An embed's aspect ratio is left out.

## License

MIT.
