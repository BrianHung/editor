# @editor-components/media

Images, videos and files for `@editor-components/core`, and the layer all media blocks share, embeds included. A media block is selected as a whole, and has an optional caption, a width, an alignment, a source picker and uploads. It stores its shape, so it keeps its size before its file loads.

## Installation

```bash
npm install @editor-components/media
```

## Usage

```tsx
import { basicSetup } from "@editor-components/basic";
import { mediaUpload } from "@editor-components/media";
import { file, image, video } from "@editor-components/media/react";

const extension = [
  basicSetup(),
  // Each from `/react`: the root entry's extension, drawn with React.
  image(),
  video(),
  file(),
  // Where every pasted, dropped or chosen file goes.
  mediaUpload(async (blob, { onProgress, signal }) => ({ src: await myStorage.put(blob, { onProgress, signal }) })),
];
```

Add only the kinds you need. A file goes to the first kind that accepts it; `file` takes anything.

| Input | Result |
|---|---|
| Pasting or dropping files | Each goes in at once, in the order given, as the block that takes it, and uploads |
| Pasting an image's or a video's address on an empty line | That block, with the address as its source |
| Pasting HTML | `<figure>` and an `<img>` alone in its paragraph as image blocks; an `<img>` among words inline; `<video>` as a video |
| `mediaBlock.insert("image")`, `mediaBlock.insert("video")`, `mediaBlock.insert("file")` | An empty block, selected, with its picker open |
| A video site's link in a video's picker | An embed, when a provider given to `embed({ providers })` from `@editor-components/embed` takes it |
| An arrow key from the line beside a block | Selects the block |
| Enter on a selected block, or in its caption | A new line below it |
| Backspace at the start of a caption | Selects the block |
| ⌘⌥M | From the block to its caption, and from the caption back to the block |
| Escape | Closes the picker |

The keys are a keymap at `Prec.high`. A keymap above it rebinds them: `Prec.highest(keymap.of({ "Mod-Alt-m": null, "Mod-Alt-c": mediaBlock.toggleCaption }))`.

## Nodes

| Node | Attributes | HTML |
|---|---|---|
| `image` | `src`, `alt`, `title`, and the shared ones below | `<figure data-node="image"><img><figcaption>…</figcaption></figure>` |
| `image_inline` | `src`, `alt`, `title` | `<img data-node="image-inline">`, as tall as the text |
| `video` | `src`, `poster`, `title`, and the shared ones below | `<figure data-node="video"><video controls preload="metadata"></video><figcaption>…</figcaption></figure>`; a bare `<video>` reads in too |
| `file` | `src`, `name`, `size` in bytes, `mimeType`, `upload` | `<div data-node="file" data-size data-mime-type><a href download>name</a></div>` |

`image` and `video` have a caption as their inline content. `src` is empty while a block waits for its source. `alt` is `null` until someone writes it, and `""` for a decorative image. Only `http:`, `https:`, `blob:` and `data:` sources of the right kind are kept. An image may also have a relative address.

Every captioned media block has:

| Attribute | Values | Means |
|---|---|---|
| `align` | `start`, `center` (the default), `end` | Where a block narrower than its column sits in it. Logical sides: on a right-to-left page `start` is the right. Written as `data-align`. |
| `width` | CSS pixels, a percentage of the column, or `null` | How wide it is. `"100%"` fills the column; `null` is its natural width, never wider than the column. |
| `aspectRatio` | Width over height, or `null` | Its shape, so it keeps its box before its file loads. Written as `data-aspect-ratio`, and as the `height` of a block with a width in pixels. |
| `layout` | `null`, `wide`, `full` | How far past the text column it reaches on a page (`blockWidth` from `@editor-components/extensions/block-width`, as for code blocks and tables), written as `data-layout`. |
| `upload` | An id, or `null` | The upload filling the block in, from when the block goes in until its source does; it stays after a failure, for the uploader's Retry. |
| `uploadName` | A file name, or `null` | The file uploading, so other peers can say which. |

`aspectRatio` is measured from the file or link when the block is added, or read from HTML `width` and `height`. A block with no width also stores its natural width, unless its spec has `naturalWidth`.

## Uploads

`mediaUpload(upload)` sets where media files go, whether pasted, dropped or chosen in a picker. A `MediaUploader` takes the file and `{ onProgress, signal }`, and returns the URL the block keeps. Call `onProgress({ loaded, total })` as it runs, and stop when `signal` aborts. A kind's own `upload` option, of the same shape, takes precedence. Without either, files become `data:` URLs.

A block is added when its upload starts. Its `upload` attributes hold the upload's id and file name until it finishes, so every peer sees "Uploading… photo.png". The uploading peer also shows the file and its progress, which is never written to the document. The finished address is written outside undo history, so one undo removes the block. These writes are bookkeeping (`mode.markBookkeeping`): every mode allows them, and suggest mode doesn't turn them into suggestions.

### Presence: who is still uploading

Whether an upload is still running is presence, like a cursor, not part of the document. `uploadPresence.of({ publish, read, subscribe })` connects it to the binding's presence, such as a Yjs or Loro awareness or automerge-repo's `Presence`:

| Member | Does |
|---|---|
| `publish(uploads)` | Says what this peer is uploading: `{ id, status }[]`, `status` being `uploading` or `failed`. Called with the whole list each time it changes. |
| `read()` | Every other peer's uploads, or `null` while this peer can't see the others (connecting or offline). |
| `subscribe(changed)` | Calls `changed` whenever `read()` may give something else; returns what stops it. |

Another peer's upload is `uploading` or `failed`, as its presence says. It becomes `stale` ("Upload didn't finish", with Remove) once no peer lists it. An offline peer (`read()` returns `null`) keeps what it last knew. An upload stays in presence until five seconds after it ends, so peers never see a finished upload as stale.

With Yjs, the uploads go in a field of the awareness. y-protocols drops a client's state when it disconnects or misses heartbeats for 30 seconds:

```ts
import { uploadPresence, type UploadPresenceEntry } from "@editor-components/media";

uploadPresence.of({
  publish: (uploads) => awareness.setLocalStateField("uploads", uploads),
  get: () =>
    provider.wsconnected
      ? [...awareness.getStates()].flatMap(([client, state]): UploadPresenceEntry[] => (client === awareness.clientID ? [] : (state.uploads ?? [])))
      : null,
  subscribe(changed) {
    awareness.on("change", changed);
    return () => awareness.off("change", changed);
  },
});
```

With automerge-repo, they go on a channel of the document's `Presence`, which forgets a peer when it says goodbye or its heartbeats stop:

```ts fragment
const presence = new Presence<{ uploads?: UploadPresenceEntry[] }>({ handle });
presence.start({ initialState: { uploads: [] } });
const events = ["update", "snapshot", "goodbye", "pruning"] as const;

uploadPresence.of({
  publish: (uploads) => presence.broadcast("uploads", [...uploads]),
  get: () => (repo.peers.length ? Object.values(presence.getPeerStates().value).flatMap(({ value }) => value.uploads ?? []) : null),
  subscribe(changed) {
    for (const event of events) presence.on(event, changed);
    return () => events.forEach((event) => presence.off(event, changed));
  },
});
```

Without `uploadPresence`, the editor assumes it is the only writer. Any upload it isn't running, such as one left by a reload, shows "Upload didn't finish" with Remove. A collaborative editor needs presence, or peers see each other's uploads this way.

| Event | Result |
|---|---|
| The block is deleted or undone, or the editor closes | The upload's `signal` aborts, and it stops at once even if the app's upload ignores the signal |
| Redo (here, or the binding's own, as y-prosemirror's) brings back a block still uploading | It uploads the same file again |
| Redo brings back a block whose upload finished | It comes back with its address |
| The upload fails | A block it put in stays marked, and presence says it failed: Retry (`mediaBlock.retryUpload(view, pos?)`) on the peer with the file, Remove on the others. A block whose source it was replacing gets back what it had |
| The uploader goes away mid-upload | Other peers show "Upload didn't finish", with Remove |
| The page closes or reloads mid-upload | Its block shows "Upload didn't finish", with Remove, there and everywhere else |
| A file replaces a block's source (`mediaBlock.replace(view, file, pos?)`) | The new source and the file's attributes are one undo step |
| The editor is in the comment or view mode | Nothing uploads |

`useMediaBlock()` returns a block's upload, or `null`: `status` (`uploading`, `failed` or `stale`), `local`, the file's `name`, and on the uploading peer `preview` and `progress`.

Pasted and dropped files go through `filePasteHandler` and `fileDropHandler` (`@editor-components/core`), at high precedence. Your own handler above them sees the files first.

## A media block of your own

```ts
import { nodeSpecs } from "@editor-components/core";
import { mediaBlock } from "@editor-components/media";

const audioSpec = {
  group: "block",
  content: "inline*",
  attrs: { src: { default: "" }, ...mediaBlock.attrs, ...mediaBlock.uploadAttrs },
  // parseDOM, toDOM…
};

export const audio = () =>
  [
    nodeSpecs.of({ audio: audioSpec }),
    mediaBlock({
      name: "audio",
      accept: (file) => file.type.startsWith("audio/"),
      link: (url) => (/\.(mp3|ogg|wav)$/.test(url) ? { src: url } : null),
    }),
  ];
```

A `MediaBlockSpec` says how a node takes its source:

| Field | Meaning |
|---|---|
| `name` | The node's name |
| `source` | The attribute that holds its source. Default `src`; an empty one makes the block wait, with its picker open |
| `accept`, `upload` | Which files it takes, and where they upload. `image`, `video` and `file` take these as their options (`MediaFileOptions`) |
| `naturalWidth` | Leave a block's `width` unset as its file or link goes in, so it shows at the file's own width (never wider than the column) until someone resizes it; its `aspectRatio` is still stored. Off by default, when the measured width is stored. `image({ naturalWidth: true })` and `video` take it too |
| `fileAttrs(file)` | The attributes a block takes from its file as it goes in: a file's name, size and type |
| `measure(src, { ownerDocument, signal })` | The size of a source, `{ width, height }` or `null`, which the block stores as `aspectRatio`; it stops when `signal` aborts (the block or the editor went) |
| `link(url, state)` | The attributes a link gives this block, or `null` if it doesn't take the link |
| `claimLinks` | Whether a link given to another kind's picker may become this kind. A video's picker given a YouTube link makes an embed this way |
| `fileURL(url)` | Whether a pasted link is the address of a file this kind shows, so it becomes the block |
| `pasteLink(view, url)` | Puts in what a pasted link becomes (an embed), or returns `false` to pass it on |

`mediaBlock.attrs` adds `width`, `align` and `aspectRatio`; `mediaBlock.uploadAttrs` adds `upload` and `uploadName`. `mediaBlock.parseFigure(element)` and `mediaBlock.figureAttrs(attrs)` read and write them on a `<figure>`. `mediaBlock.parseWidth`, `parseSize` and `parseAlign` read single values stored elsewhere, such as on an embed's frame.

### Pasted links

A link pasted alone on an empty line goes, in order:

1. To the first kind whose `fileURL` takes it: it becomes that block.
2. To the first kind whose `pasteLink` takes it: it becomes an embed, or a link a menu offers to turn into one.
3. To the text, as a link pasted anywhere else does.

`mediaBlock.pasteURL(view, url)` runs these steps. `mediaBlock.isSafeSrc(src, kind?)` says whether a block may load an address.

## Commands

A command that takes `pos` acts on the selected block when `pos` is omitted. A command with no other arguments acts on the selected block, and has an `…At(pos)` form for another block.

| Command | Does |
|---|---|
| `mediaBlock.insert(name, attrs?)` | Puts in a block, selected, in place of an empty line or after the block the selection is in |
| `mediaBlock.setAttrs(attrs, { pos, name }?)`, `mediaBlock.setAlign(align, pos?)` | Changes its attributes (`SetMediaAttrsOptions`: `pos`, the selected block's by default, and `name`, which limits it to one kind of block). `blockWidth.set` from `@editor-components/extensions/block-width` sets `layout` |
| `mediaBlock.setLink(url, { attrs, pos }?)` | Gives the block whose picker is open a link as its source, with other attributes (`SetMediaLinkOptions`: `attrs`, and `pos`, the open picker's block by default), or turns it into the kind that claims the link |
| `mediaBlock.editCaption`, `mediaBlock.editCaptionAt(pos)`, `mediaBlock.toggleCaption` | Moves into the caption, or between it and the block |
| `mediaBlock.openPicker`, `mediaBlock.openPickerAt(pos)`, `mediaBlock.closePicker` | Opens and closes the picker |
| `mediaBlock.remove`, `mediaBlock.removeAt(pos)` | Deletes the block |
| `mediaBlock.upload(view, files, { pos, attrs })` | Uploads files as new blocks, at `pos` or the selection (in place of an empty line, as `mediaBlock.insert`) |
| `image.insertInline(attrs)` | An image in the line, in place of the selection |

`mediaBlock.attrsOf(node)` reads a block's `width`, `align` and `aspectRatio`. `MediaBlockAttrsOf<N>` types the rest of a kind's attributes (`ImageAttrs`, `VideoAttrs`, `FileAttrs`).

## React

`@editor-components/media/react` has `image()`, `video()` and `file()` drawn with React: the root entry's extensions with their views. The views alone are `image.views()`, `video.views()` and `file.views()`. Each takes `{ component }` for your own view.

The views are built from the `MediaBlock` parts: `Root`, `Frame`, `Resize`, `Shield`, `Placeholder`, `Status` and `Caption`. They use `useMediaBlock()`, which reads the block the part is in, and have no styles. The root has these attributes:

- `data-slot="media-block"`, and the kind's attribute (`data-node="image"`).
- `data-align`, and `data-layout` past the text column.
- `data-selected`, `data-caption="hidden"` and `data-resizing`.
- `data-status`: `empty`, `uploading`, `failed`, `stale` or `ready`. `data-empty` is set when the status is `empty`.
- `aria-busy` while the block uploads.
- Its size, in `--editor-media-width`, `--editor-media-height` and `--editor-media-aspect`.

`Status` shows progress and the file name, or Retry and Remove after a failure. For your own status, `useMediaBlock()` has `uploadName`, `canRetry`, `retry` and `remove`. A file's row is `MediaBlock.FileRow` (`[data-slot=file-row]`). In a file block, `useMediaBlock().file` gives the file, with its `sizeLabel`, `href`, `download()` and `rename(name)`. The registry styles every part with shadcn's variables. The text is phrases, translated with core's `phrases` facet.

Resize handles are focusable separators. Arrow keys move a handle 10 pixels, or 50 with Shift. A centered block grows on both sides.

`useMediaToolbar(kind?)` returns the selected or hovered block, with `anchor`, `popupProps`, `setAlign`, `setSize` (a share of the column), `setWidth`, `setBlockWidth`, `toggleCaption`, `setAlt` (an image's alt text), `convert` (to `convertsTo`, as its spec says), `replace` and `remove`. `usePopup(mediaBlock.picker(kind?))` from `@editor-components/react` returns the open picker: its `target` (`pos`, `type`, `src`, `replacing`, `alt`), `anchor` and `close`; `mediaBlock.setLink(url, { pos, attrs })` and `mediaBlock.replace(view, file, pos, attrs)` give the block its source and close it. A `kind` limits either to some blocks: `useMediaToolbar("image")`, `mediaBlock.picker(["embed", "bookmark"])`. The registry's `image-controls`, `video-controls`, `media-controls` and `file-block` components are built from them.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `image()`, `video()` and `file()` bring their Markdown rules (`image.markdown` and the others). An image is `![alt](src "title")`, inside a `:::figure{width align}` container when it has a caption. Videos and files are containers: `:::video{src}` and `:::file{src name}`. Aspect ratios and uploads in progress are left out.

## License

MIT.
