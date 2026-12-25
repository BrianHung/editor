# @editor-components/embed

Embedded pages and link cards for `@editor-components/core`. An `embed` node shows a page in a sandboxed iframe, from a provider you pass in. A `bookmark` node shows a link as a card. The package names no sites; you choose which links embed.

## Installation

```bash
npm install @editor-components/embed
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { embed } from "@editor-components/embed/react";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
// Copied in from the registry: npx shadcn@latest add @editor/embed-provider-youtube
import { youtube } from "@/components/ui/embed-provider-youtube";

const extension = union(basicSetup(), embed({ providers: [youtube] }));

export function Page() {
  return (
    <Editor.Root extension={extension}>
      <Editor.Content />
    </Editor.Root>
  );
}
```

The registry's `embed-controls` adds the link field and the toolbar on a selected embed, built on `useMediaPicker("embed")` and `useMediaToolbar(["embed", "bookmark"])` from `@editor-components/media/react`; the toolbar's `provider` and `convertsTo` are the embed's. Its `paste-menu` adds the menu under a pasted link, and its `slash-menu` has an "Embed" item.

| Input | Result |
|---|---|
| An `https:` link pasted on an empty line | The link, which the paste menu offers to turn into a bookmark, or an embed when one of your providers takes it, beside what other extensions offer (a mention). Undo turns it back. An image's or video's address becomes that block first; see `@editor-components/media`. |
| "Embed" in the slash menu (`mediaBlock.insert("embed")`) | An empty embed with its link field open |

Arrows, Enter, Backspace, Escape and ⌘⌥M work as on every media block; see `@editor-components/media`.

The paste menu is `link.pasteChoice` from `@editor-components/extensions/link`. `embed()` adds Bookmark and Embed choices for a link alone on its line. `embed({ paste: "embed" })` embeds a supported link at once instead, and `paste: "link"` offers neither. Without `providers`, nothing embeds, and a pasted link is offered as a bookmark or a link.

Commands: `embed.insert(url)`, `embed.insertBookmark(url)`, `embed.setAttrs(attrs, pos?)`, `embed.convert(to, pos?)`, and the paste choices `link.pasteAs("bookmark")` and `link.pasteAs("embed")`. The media commands (`mediaBlock.setLink`, `mediaBlock.openPicker`, `mediaBlock.remove`) set a link, open the picker or remove a block.

## Nodes

`embed` stores only its link and box: `url`, `width` (pixels, a percentage, or `null` for the column's width), `aspectRatio`, `height`, `align` (`start`, `center`, `end`) and `layout` (`null`, `wide` or `full`). The frame's address, provider and sandbox come from the link each time it is drawn. `bookmark` has `url`, `title`, `description`, `image` and `icon`. Both keep their caption as inline content, and both read and write `<figure>` HTML. A pasted `<iframe>` with an `https:` source becomes an embed of its address.

`embed()` from `@editor-components/embed/react` adds React views: the frame, resize handles, card and caption placeholder. From the root entry, the nodes render as HTML. `embed({ component, bookmark })`, or `embed.views({ component, bookmark })`, takes your own views.

The views are unstyled. `[data-node=embed]` carries `data-url`, `data-provider`, `data-align`, `data-layout`, `data-selected`, `data-empty`, `data-unsupported`, `data-loading`, `data-caption="hidden"` and `data-resizing`. It also has `data-slot="media-block"` with the shared media attributes, and its size in `--editor-media-width`, `--editor-media-height` and `--editor-media-aspect`. The registry styles them with shadcn/ui's variables. A bookmark is `data-loading` while `fetchBookmark` runs, and shows its host until it has a title. The text is phrases, translated with core's `phrases` facet.

## Providers

A provider is a site whose links embed: `{ name, title, match(url), sandbox, allow? }`. `match` gets an `https:` link and returns `{ src, aspectRatio?, height? }`, or `null`. Pass providers to `embed({ providers })` in the order to try them; the first match wins. Or add one with `embedProvider.of(provider)`.

```ts
import { embed, type EmbedProvider } from "@editor-components/embed";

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

embed({ providers: [loom] });
```

The registry has a provider for each common site, each explaining the permissions it asks for: `embed-provider-youtube`, `-vimeo`, `-loom`, `-figma`, `-codepen`, `-google-maps`, `-spotify` and `-x`. `embed-providers` lists all eight. Once copied, a provider is your code to edit. Each is plain TypeScript that imports only the `EmbedProvider` type, so it works in any app. The package ships no providers: which sites your pages frame is your app's policy.

```bash
npx shadcn@latest add @editor/embed-provider-youtube
```

`embed({ generic: true })` also embeds any `https:` page no provider takes. It is off by default: most sites refuse to be framed, and an arbitrary page is the least trusted content.

## Security

A provider you chose builds each frame from the link when it is drawn, so a document holds no frame address to trust. An embed no provider takes shows its link. These rules hold for every provider:

- Only `https:` links reach a provider. `javascript:`, `data:`, `http:`, links with credentials or control characters, and hosts without a dot are rejected.
- A `src` a provider returns that isn't such an `https:` address is refused: the link doesn't embed.
- Every frame has the provider's `sandbox`, but never `allow-top-navigation` (in any form), `allow-modals` or `allow-downloads`. An embed can't navigate your page, show a dialog or start a download.
- `allow-same-origin` is removed when a frame would share your page's origin.
- `allow` names features only (`fullscreen`), granted to the frame's own origin, never to other origins or `*`.
- `referrerpolicy="strict-origin-when-cross-origin"` sends a provider your origin, never the page's path.
- `loading="lazy"` loads a frame only when it nears the screen.

The schema's `toDOM` writes an embed's link and box without a frame, since a node alone doesn't know the editor's providers. For saved HTML with frames, use `embed.serializer(base, providers)`, which extends a `DOMSerializer`: `htmlOf(doc, { serializer: embed.serializer(DOMSerializer.fromSchema(state.schema), embedProvider.get(state)) })`. Its frames drop `allow-same-origin` and keep the same `referrerpolicy` and `loading`. A link no provider takes is saved as a link. Parsing HTML keeps only the link, never the frame's address. Sanitize saved HTML before rendering it.

## Bookmarks

A bookmark shows its link until it has a title. Give `embed` a `fetchBookmark` to fill the card in:

```ts fragment
embed({
  fetchBookmark: async (url, signal) => {
    const res = await fetch(`/api/unfurl?url=${encodeURIComponent(url)}`, { signal });
    return res.ok ? res.json() : null; // { title, description, image, icon }
  },
});
```

The package makes no network requests itself. `fetchBookmark` runs, one at a time, when a bookmark without a title is inserted, and its result skips the undo history. `null` sets an empty title, so the card shows its host and isn't looked up again. A rejection leaves the title unset, so the next insert tries again. Paths such as `/og.png` resolve against the link; only `https:` addresses are kept. Look pages up on your server, since browsers can't read most sites' metadata.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `embed()` brings its Markdown rules (`embed.markdown`). Embeds and bookmarks are containers with their link and caption: `:::embed{url width height}`, `:::bookmark{url title}`. The aspect ratio is left out.

## License

MIT.
