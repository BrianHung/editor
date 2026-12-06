# @editor-components/media

The shared layer under image, video, file and embed blocks for `@editor-components/core`. A media block is selected whole and has an optional caption, a width and an alignment. It can have a picker for its source and take files that upload into it. Each media package defines its own node and registers it here. The plugin, the keys and the commands are added once and work on every kind.

You rarely install this package yourself: `@editor-components/image`, `@editor-components/video`, `@editor-components/file` and `@editor-components/embed` depend on it. Use it to write commands that work on any media block, or to build a new kind of block.

## Installation

```bash
npm i @editor-components/media
```

## A media block

```ts
import { defineNodes, union } from "@editor-components/core";
import { defineMediaBlock, mediaAttrs } from "@editor-components/media";

const audio = {
  group: "block",
  content: "inline*",
  marks: "",
  attrs: { src: { default: "" }, ...mediaAttrs },
  // parseDOM, toDOM…
};

export const defineAudio = () =>
  union(
    defineNodes({ audio }),
    defineMediaBlock({
      name: "audio",
      accept: (file) => file.type.startsWith("audio/"),
      upload: async (file, { onProgress }) => ({ src: await myStorage.put(file, { onProgress }) }),
      link: (url) => (/\.(mp3|ogg|wav)$/.test(url) ? { src: url } : null),
    }),
  );
```

A `MediaBlockSpec` says how a node takes its source:

| Field | Meaning |
|---|---|
| `name` | The node's name |
| `source` | The attribute that holds its source. Default `src`; an empty one makes the block wait, with its picker open |
| `accept`, `upload`, `uploadingLabel` | Which files it takes, where they upload (a `MediaUpload`; the app's by default), and what screen readers hear while one uploads. The image, video and file packages take these as their options (`MediaFileOptions`) |
| `fileAttrs(file)` | The attributes a block takes from its file before it uploads. With it, a pasted or dropped file's block goes in at once, shows the upload's progress, and stays with Retry if it fails |
| `link(url, state)` | The attributes a link gives this block, or `null` if it doesn't take the link |
| `claimLinks` | Whether a link given to another kind's picker may become this kind. A video picker given a YouTube link makes an embed this way |
| `fileURL(url)` | Whether a pasted link is the address of a file this kind shows, so it becomes the block |
| `pasteLink(view, url)` | Puts in what a pasted link becomes (an embed), or returns `false` to pass it on |

## Pasted links

A link pasted alone on an empty line goes, in order:

1. To the first kind whose `fileURL` takes it (an image's or a video's address): it becomes that block.
2. To the first kind whose `pasteLink` takes it (an embed's): it becomes an embed, or a link a menu offers to turn into one.
3. To the text, as a link pasted anywhere else does: over selected text the link mark links the text, and elsewhere it is pasted as it is.

`pasteURL(view, url)` runs these steps, and `pastedURL(data)` reads a lone link from a paste.

## Uploads

```ts
import { defineMediaUpload } from "@editor-components/media";

defineMediaUpload(async (file, { onProgress }) => ({ src: await myStorage.put(file, { onProgress }) }));
```

`defineMediaUpload` sets where every media block's files go: pasted, dropped, or chosen in a picker. It returns the URL the block keeps, and may report `onProgress({ loaded, total })`. A block with an `upload` of its own, of the same shape, uses that instead. Without either, files become `data:` URLs.

`isFileURL(text, kind, extensions)` says whether a link names a file of a kind, and `isSafeMediaSrc(src, kind?)` whether a block may load it (`http(s)`, `blob:` or a `data:` URL).

A block uploading into itself has `data-media-uploading`, and `data-media-progress` (`0` to `1`) once the upload reports it; one whose upload failed has `data-media-failed`. Its node view gets these as props. `retryMediaUpload(view, pos)` tries the failed file again.

A block's place is three attributes, each about one thing:

| Attribute | Values | Means |
|---|---|---|
| `align` | `start`, `center` (the default), `end` | Where a block narrower than its column sits in it. Logical sides: on a right-to-left page `start` is the right. |
| `width` | CSS pixels, a percentage of the column, or `null` | How wide it is. `"100%"` fills the column; `null` is its natural width. |
| `layout` | `null`, `wide`, `full` | How far past the text column it reaches on a page (`defineBlockWidth` from `@editor-components/core`, as for code blocks and tables), written as `data-layout`. Outside a page it stays in its column. |

`mediaAttrs` adds `width` and `align`; each media package adds `layout` with `defineBlockWidth`. `spansWidth(attrs)` says whether a block fills its column or reaches past it, and so has no width of its own to drag.

Earlier versions kept size in `align`. Their HTML reads in as it looked: `left` and `right` become `start` and `end`, `full` becomes `center` at `width: "100%"`, and `wide` and `page` become `center` at `layout` `wide` and `full`. `mediaPlacement(align)` gives that mapping, for JSON saved by an earlier version, and `placementOf(element)` reads it from `data-align`.

| Input | Result |
|---|---|
| Pasting or dropping files | Each goes to the first kind that accepts it and uploads. A kind with `fileAttrs` goes in at once; for another, a placeholder shows where it will go |
| An arrow key from the line beside a block | Selects the block |
| Enter on a selected block, or in its caption | A new line below it |
| Backspace at the start of a caption | Selects the block |
| ⌘⌥M | From the block to its caption, and from the caption back to the block |
| Escape | Closes the picker |

## Commands

Every command that takes `pos` works on the selected block when `pos` is left out.

`insertMedia(name, attrs)`, `placeMedia(tr, from, to, block)` (how every block goes in: selected, with a line below it when it ends what it is in), `setMediaAttrs(pos, attrs)`, `setMediaAlign(align, pos?)` (`setBlockWidth(pos, layout)` from `@editor-components/core` for `layout`), `setMediaLink(pos, url, attrs?)`, `editMediaCaption(pos?)`, `toggleMediaCaption()`, `removeMedia(pos?)`, `openMediaPicker(pos?)` and `closeMediaPicker()`. `uploadMedia(view, files, { pos, attrs })`, `replaceMedia(view, pos, file, attrs)` and `retryMediaUpload(view, pos)` take the view. `selectedMedia(state, names?)` gives the selected block, and `mediaPicker(state)` the block whose picker is open.

## React

`@editor-components/media/react` has the headless parts of a media node view, `MediaBlock.Root`, `Frame`, `Resize`, `Shield`, `Placeholder` and `Caption`, and `useMediaBlock(props, options)` to build your own. They have no look: the root carries `data-media`, `data-align`, `data-layout` (past the text column), `data-selected`, `data-empty`, `data-caption="hidden"`, `data-resizing` and `aria-busy`, and its size in `--editor-media-width` and `--editor-media-height`. `@editor-components/react/content.css` styles them from the `--editor-media-*` tokens.

Resize handles are focusable separators, labelled "Resize width" and "Resize height" (pass `aria-label` to `Resize` for other words), that the arrow keys move ten pixels a press, or fifty with Shift. A centred block grows on both sides. Drag events pass through a block's frame, so a block can be dropped onto a picture.

`useMediaToolbar(names?)` gives the block selected or under the pointer, with `align`, `width`, `layout`, `anchor`, `popupProps`, `setAlign` (a block that spanned its column gets its own width back), `setSize` (a share of the column, in pixels), `setWidth` (`"100%"` fills the column), `setLayout` (past the text column, for a block at the top of the document), `toggleCaption`, `replace` and `remove`. `useMediaPicker(names?)` gives the open picker, with `submit(url, attrs?)`, `upload(file, attrs?)` and `close`. The registry's `media-controls` builds a toolbar and a picker from them, on Base UI.

## License

MIT.
