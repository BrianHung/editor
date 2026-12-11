# @editor-components/embed

Embedded pages and link cards for `@editor-components/core`: an `embed` node that frames a page from a known provider in a sandboxed iframe, and a `bookmark` node that shows a link as a card.

## Installation

```bash
npm i @editor-components/embed
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineEmbed } from "@editor-components/embed";
import { defineEmbedViews } from "@editor-components/embed/react";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { Editor } from "@editor-components/react";

const extension = union(defineBasicExtension(), defineEmbed(), defineEmbedViews());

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
| An `https:` link pasted on an empty line | The link, which the paste menu offers to turn into a bookmark, or an embed when a provider takes it, beside what other extensions offer (a mention). Undo turns it back. An image's or video's address becomes that block first; see `@editor-components/media`. |
| "Embed" in the slash menu (`insertEmbed()`) | An empty embed with its link field open |

Arrows, Enter, Backspace, Escape and ⌘⌥M work as on every media block; see `@editor-components/media`.

The paste menu is `pasteLinkChoices` from `@editor-components/extensions/link`: `defineEmbed()` adds its Bookmark and Embed choices, offered only for a link alone on its line, and `pasteLinkAs("embed")` makes one. `defineEmbed({ paste: "embed" })` embeds a supported link at once instead; `paste: "link"` offers neither.

Commands: `insertEmbed(url?)`, `insertBookmark(url)`, `setEmbedAttrs(attrs, pos?)`, `pasteAs(kind, link)` (what the menu's choices run) and `convertEmbed(to, pos)`. To set a link, open the picker or remove a block, use the media commands (`setMediaLink`, `openMediaPicker`, `removeMedia`), which work on any media block.

## Nodes

`embed` stores only its link and its box: `url` (the link as given), `width` (CSS pixels, a percentage of the column, or `null` for the column's width), `aspectRatio` (its provider's shape when it goes in, for a frame that keeps one), `height` (for a frame with a fixed height), `align` (`start`, `center` or `end`) and `layout` (`null`, or on a page `wide` or `full`); see `@editor-components/media`. What the frame loads, its provider and its sandbox are worked out from the link each time it is drawn. `bookmark` has `url`, `title`, `description`, `image` and `icon`. Both hold their caption as inline content, and both parse from and serialize to `<figure>` HTML, so they copy, paste and save as HTML. A pasted `<iframe>` with an `https:` source becomes an embed of its address.

Without `defineEmbedViews()` the nodes render as their HTML. It takes `{ component, bookmark }` for views of your own. The React views add the frame, the resize handles, the card and the caption's placeholder. They are unstyled: `[data-node=embed]` carries `data-url`, `data-provider`, `data-align`, `data-layout`, `data-selected`, `data-empty`, `data-unsupported`, `data-loading`, `data-caption="hidden"` and `data-resizing`, and `data-slot="media-block"` with the shared media attributes, and its size in `--editor-media-width`, `--editor-media-height` and `--editor-media-aspect`. `@editor-components/react`'s `content.css` styles them with the `--editor-media-*`, `--editor-embed-*` and `--editor-bookmark-*` tokens. A bookmark is `data-loading` only while your `fetchBookmark` looks it up (`isBookmarkPending(state, url)`); with no title it shows its host. For other words, wrap the editor in `<EmbedLabels.Provider value={…}>`.

## Providers

| Provider | Links | Frame |
|---|---|---|
| `youtube` | `youtube.com/watch`, `youtu.be`, `/shorts`, `/live`, `/embed`; start time and playlist kept | `youtube-nocookie.com`, 16:9 (Shorts 9:16) |
| `vimeo` | `vimeo.com/<id>`, unlisted `/<id>/<hash>` | `player.vimeo.com` with `dnt=1`, 16:9 |
| `loom` | `loom.com/share`, `/embed` | 16:9 |
| `figma` | files, designs, prototypes, FigJam boards, slides | `figma.com/embed`, 450px |
| `codepen` | pens | the result tab, 400px |
| `google-maps` | `google.com/maps` places, searches and coordinates (not `maps.app.goo.gl` short links) | `output=embed`, 400px |
| `spotify` | tracks, episodes, albums, playlists, shows, artists | 152px for one track or episode, 352px otherwise |
| `x` | posts on `x.com` and `twitter.com` | `platform.twitter.com` with `dnt=true`, 560px |

A provider is `{ name, title, match(url), sandbox, allow? }`; `match` returns `{ src, aspectRatio?, height? }` for a link it takes, or `null`. The built-in ones are `builtinProviders`, and by name in `providers` (`providers.youtube`). Add one with `embedProviders.of(provider)`, or pass `providers` to `defineEmbed` to replace the list. The first provider to match wins.

`defineEmbed({ generic: true })` also embeds any `https:` page no provider takes. It is off by default, since most sites refuse to be framed and an arbitrary page is the least trusted content an editor can show.

## Security

Every frame is built from the link by its provider, each time it is drawn; a document holds no frame address to trust. An embed whose link no provider takes shows its link instead of a frame.

- Only `https:` links embed. `javascript:`, `data:`, `http:`, links with credentials or control characters, and hosts without a dot are rejected.
- Every frame has a `sandbox`. Players get `allow-scripts allow-same-origin allow-popups allow-presentation`; pages get `allow-scripts allow-same-origin allow-popups`, and CodePen also `allow-forms`. No frame gets `allow-top-navigation`, `allow-modals` or `allow-downloads`.
- `allow-same-origin` is removed when a frame would be on your page's own origin, so it can't reach into the page.
- `allow` grants only what a provider needs: `fullscreen` and `picture-in-picture` for video, `encrypted-media` for protected media, `clipboard-write` for Figma.
- `referrerpolicy="strict-origin-when-cross-origin"` sends a provider only your origin, never the page's path.
- `loading="lazy"` loads a frame only when it comes near the screen.
- YouTube uses its no-cookie domain; Vimeo and X are asked not to track (`dnt`).

The serialized HTML frames only what a built-in provider makes of each link; an embed from a provider you added is saved without a frame, as its link. Its frame has the provider's `sandbox` without `allow-same-origin`, since the page that renders saved HTML may share the frame's origin, and the same `referrerpolicy` and `loading`. Sanitize saved HTML before rendering it anyway.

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

The embed package makes no network requests of its own. `fetchBookmark` is asked once per link for each bookmark without a title, and what it returns is written outside the undo history. Only `https:` image and icon addresses are kept. Look pages up on your server: a browser can't read most sites' metadata, and a server can apply your own limits.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), add `defineEmbedMarkdown()` from `@editor-components/embed/markdown`: embeds and bookmarks are containers with their link and caption: `:::embed{url width height}`, `:::bookmark{url title}`. An embed's aspect ratio is left out.

## License

MIT.
