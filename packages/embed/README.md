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
import { defineBasicExtension } from "@editor-components/extensions";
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

The registry's `embed-controls` adds the link field, the toolbar on a selected embed and the "Paste as" menu, built on `useEmbedPicker`, `useEmbedToolbar` and `usePastedLink`. Its `slash-menu` has an "Embed" item.

| Input | Result |
|---|---|
| An `https:` link pasted on an empty line | The link, with a menu to keep it or turn it into an embed or a bookmark. Undo turns it back. |
| "Embed" in the slash menu (`insertEmbed()`) | An empty embed with its link field open |

Arrows, Enter, Backspace, Escape and ⌘⌥M work as on every media block; see `@editor-components/media`.

`defineEmbed({ paste: "embed" })` embeds a supported link at once instead of offering the menu; `paste: "link"` leaves pasted links alone.

Commands: `insertEmbed`, `insertBookmark`, `setEmbedAttrs`, `pasteAs` and `convertEmbed`. To set a link, open the picker or remove a block, use the media commands (`setMediaLink`, `openMediaPicker`, `removeMedia`), which work on any media block.

## Nodes

`embed` has `url` (the link as given), `src` (the frame's address), `provider`, `width`, `height`, `aspect` and `align` (`left`, `center`, `right`, `full`). `bookmark` has `url`, `title`, `description`, `image` and `icon`. Both hold their caption as inline content, and both parse from and serialize to `<figure>` HTML, so they copy, paste and save as HTML. A pasted `<iframe>` with an `https:` source becomes an embed.

Without `defineEmbedViews()` the nodes render as their HTML. The React views add the frame, the resize handles, the card and the caption's placeholder. They are unstyled: `[data-embed]` carries `data-url`, `data-provider`, `data-align`, `data-selected`, `data-empty`, `data-unsupported`, `data-loading`, `data-caption="hidden"` and `data-resizing`, and `data-media` with the shared media attributes, and its size in `--media-width`, `--media-height` and `--media-aspect`. `@editor-components/react`'s `content.css` styles them with the `--editor-media-*` and `--editor-bookmark-*` tokens. For other words, wrap the editor in `<EmbedLabels.Provider value={…}>`.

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

A provider is `{ name, title, match(url), sandbox, allow? }`; `match` returns `{ src, aspectRatio?, height? }` for a link it takes, or `null`. Add one with `embedProviders.of(provider)`, or pass `providers` to replace the list. The first provider to match wins.

`defineEmbed({ generic: true })` also embeds any `https:` page no provider takes. It is off by default, since most sites refuse to be framed and an arbitrary page is the least trusted content an editor can show.

## Security

Every frame is built from the link by its provider. The `src` in a document is never trusted: an embed pasted or loaded from elsewhere is resolved again, and one no provider takes shows its link instead of a frame.

- Only `https:` links embed. `javascript:`, `data:`, `http:`, links with credentials or control characters, and hosts without a dot are rejected.
- Every frame has a `sandbox`. Players get `allow-scripts allow-same-origin allow-popups allow-presentation`; pages get `allow-scripts allow-same-origin allow-popups`, and CodePen also `allow-forms`. No frame gets `allow-top-navigation`, `allow-modals` or `allow-downloads`.
- `allow-same-origin` is removed when a frame would be on your page's own origin, so it can't reach into the page.
- `allow` grants only what a provider needs: `fullscreen` and `picture-in-picture` for video, `encrypted-media` for protected media, `clipboard-write` for Figma.
- `referrerpolicy="strict-origin-when-cross-origin"` sends a provider only your origin, never the page's path.
- `loading="lazy"` loads a frame only when it comes near the screen.
- YouTube uses its no-cookie domain; Vimeo and X are asked not to track (`dnt`).

The serialized HTML has the same `sandbox`, `referrerpolicy` and `loading` attributes, so a page that renders saved HTML gets the same protection. Sanitize saved HTML before rendering it anyway.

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

The editor makes no network requests of its own. `fetchBookmark` is asked once per link for each bookmark without a title, and what it returns is written outside the undo history. Only `https:` image and icon addresses are kept. Look pages up on your server: a browser can't read most sites' metadata, and a server can apply your own limits.

## Changes in 0.x

The block's behaviour moved to `@editor-components/media`, shared with image and video blocks.

- Breaking: the `--editor-embed-*` tokens are now `--editor-media-*`, and the view's size is in `--media-width`, `--media-height` and `--media-aspect`. The frame's `data-slot` is `media-frame`.
- Breaking: `useEmbedToolbar()` also returns the embed under the pointer, so a toolbar can show on hover; check `selected` for the selected one. `useEmbedPicker()` returns `submit(url)` and `upload(file)` like every media picker.
- Changed: `align` also takes `full`. ⌘⌥M from a caption always goes back to the block. A video file's link given to an embed's picker makes a video, when `defineVideo()` is there.
- Breaking: removed, with the media command to use instead: `setEmbedURL` (`setMediaLink`), `removeEmbed` (`removeMedia`), `openEmbedPicker` (`openMediaPicker`), `closeEmbedPicker` (`closeMediaPicker`), `toggleEmbedCaption` (`toggleMediaCaption`), `embedPicker` (`mediaPicker`) and `embedKeys`. `useEmbedPicker().url` is `src`.

## License

MIT.
