# @editor-components/media

Images, videos and files for `@editor-components/core`, and the layer every media block shares, embeds included. A media block is selected whole and has an optional caption, a width and an alignment. It can have a picker for its source and take files that upload into it. Each block stores its shape, so it keeps its box before its file loads.

## Installation

```bash
npm install @editor-components/media
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { mediaUpload } from "@editor-components/media";
import { file, image, video } from "@editor-components/media/react";

const extension = union(
  basicSetup(),
  // Each from `/react`: the root entry's feature, drawn with React.
  image(),
  video(),
  file(),
  // Where every pasted, dropped or chosen file goes.
  mediaUpload(async (blob, { onProgress, signal }) => ({ src: await myStorage.put(blob, { onProgress, signal }) })),
);
```

Add only the kinds you need. A file goes to the first kind that takes it: an image file to `image`, a video file to `video`, and any other file to `file`, which takes what the others turn down.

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

The keys are a keymap at `Prec.high`, so one above it rebinds them: `Prec.highest(keymap.of({ "Mod-Alt-m": null, "Mod-Alt-c": mediaBlock.toggleCaption }))`.

## Nodes

| Node | Attributes | HTML |
|---|---|---|
| `image` | `src`, `alt`, `title`, and the shared ones below | `<figure data-node="image"><img><figcaption>…</figcaption></figure>` |
| `image_inline` | `src`, `alt`, `title` | `<img data-node="image_inline">`, as tall as the text |
| `video` | `src`, `poster`, `title`, and the shared ones below | `<figure data-node="video"><video controls preload="metadata"></video><figcaption>…</figcaption></figure>`; a bare `<video>` reads in too |
| `file` | `src`, `name`, `size` in bytes, `mimeType`, `upload` | `<div data-node="file" data-size data-mime-type><a href download>name</a></div>` |

`image` and `video` have a caption, their inline content. `src` is empty while a block waits for its source. `alt` is `null` until someone writes it, and `""` for a decorative image. Only `http:`, `https:`, `blob:` and `data:` sources of the right kind are kept; an image may also have a relative address.

Every captioned media block has:

| Attribute | Values | Means |
|---|---|---|
| `align` | `start`, `center` (the default), `end` | Where a block narrower than its column sits in it. Logical sides: on a right-to-left page `start` is the right. Written as `data-align`. |
| `width` | CSS pixels, a percentage of the column, or `null` | How wide it is. `"100%"` fills the column; `null` is its natural width, never wider than the column. |
| `aspectRatio` | Width over height, or `null` | Its shape, so it keeps its box before its file loads. Written as `data-aspect-ratio`, and as the `height` of a block with a width in pixels. |
| `layout` | `null`, `wide`, `full` | How far past the text column it reaches on a page (`blockWidth` from `@editor-components/extensions/block-width`, as for code blocks and tables), written as `data-layout`. |
| `upload` | An id, or `null` | The upload filling the block in, from when the block goes in until its source does; it stays after a failure, for the uploader's Retry. |
| `uploadName` | A file name, or `null` | The file uploading, so other peers can say which. |

`aspectRatio` comes from the file as its upload starts, or from the source when a link goes in, measured off the page by the peer that put it in. A block with no width also takes the natural width then, as its `width`, unless its spec has `naturalWidth`, which leaves `width` `null`. HTML with `width` and `height` gives it too.

## Uploads

`mediaUpload(upload)` sets where every media block's files go: pasted, dropped, or chosen in a picker. A `MediaUpload` takes the file and `{ onProgress, signal }`, and returns the URL the block keeps. Call `onProgress({ loaded, total })` as it goes, and stop when `signal` aborts. A kind's own `upload` option, of the same shape, wins over it. Without either, files become `data:` URLs.

A block goes in as its upload starts. Its `upload` attributes hold the upload's id and the file's name until it is done, so every peer sees "Uploading… photo.png" rather than an empty block. The peer uploading it also shows the file itself and how far it has got. Nothing is written while it runs: progress stays on this peer, every upload's in one transaction a frame. When the upload is done, the block takes its address outside the undo history, so undo removes the block in one step. Those writes are the upload's, not the person's (`mode.bookkeeping`): every mode lets them through, and the suggest mode makes them rather than suggest them.

### Presence: who is still uploading

Whether an upload is still going isn't in the document. It is presence, like a cursor: it ends when its peer does. `uploadPresence.of({ publish, read, subscribe })` connects it to the binding's (a Yjs or Loro awareness, automerge-repo's `Presence`):

| Member | Does |
|---|---|
| `publish(uploads)` | Says what this peer is uploading: `{ id, status }[]`, `status` being `uploading` or `failed`. Called with the whole list each time it changes. |
| `read()` | Every other peer's uploads, or `null` while this peer can't see the others (connecting or offline). |
| `subscribe(changed)` | Calls `changed` whenever `read()` may give something else; returns what stops it. |

A block another peer marks is `uploading` or `failed` as that peer's presence says, and `stale` ("Upload didn't finish", with Remove) once no peer's presence lists it: its uploader closed the page, or dropped off and its presence timed out. No clock decides it, so a peer that is offline itself (`read()` gives `null`) keeps what it last knew rather than take everyone as gone. An upload comes into its uploader's presence before the change that marks its block goes out, and leaves it five seconds after it is over, so a peer that hears presence before the document never sees it unfinished.

With Yjs, the uploads go in a field of the awareness; y-protocols drops a client's state when it disconnects or goes 30 seconds without a heartbeat:

```ts
import { uploadPresence, type UploadPresenceEntry } from "@editor-components/media";

uploadPresence.of({
  publish: (uploads) => awareness.setLocalStateField("uploads", uploads),
  read: () =>
    provider.wsconnected
      ? [...awareness.getStates()].flatMap(([client, state]): UploadPresenceEntry[] => (client === awareness.clientID ? [] : (state.uploads ?? [])))
      : null,
  subscribe(changed) {
    awareness.on("change", changed);
    return () => awareness.off("change", changed);
  },
});
```

With automerge-repo, they go on a channel of the document's `Presence`, which forgets a peer on its goodbye or when its heartbeats stop:

```ts fragment
const presence = new Presence<{ uploads?: UploadPresenceEntry[] }>({ handle });
presence.start({ initialState: { uploads: [] } });
const events = ["update", "snapshot", "goodbye", "pruning"] as const;

uploadPresence.of({
  publish: (uploads) => presence.broadcast("uploads", [...uploads]),
  read: () => (repo.peers.length ? Object.values(presence.getPeerStates().value).flatMap(({ value }) => value.uploads ?? []) : null),
  subscribe(changed) {
    for (const event of events) presence.on(event, changed);
    return () => events.forEach((event) => presence.off(event, changed));
  },
});
```

Without an `uploadPresence`, the editor takes itself as the only one writing: a block marked as uploading that it isn't uploading itself, left by a page closed or reloaded mid-upload, shows "Upload didn't finish" with Remove. A collaborative editor wants presence, or each peer sees the others' uploads that way.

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

`useMediaBlock()` gives a block's upload: `status` (`uploading`, `failed` or `stale`), whether it is `local`, the file's `name`, and on this peer its `preview` and `progress`. It is `null` when none is under way.

Files pasted and dropped come in through `filePasteHandler` and `fileDropHandler` (`@editor-components/extensions/files`), at high precedence. A handler of your own above them sees the files first.

## A media block of your own

```ts
import { nodeSpecs, union } from "@editor-components/core";
import { mediaBlock } from "@editor-components/media";

const audioSpec = {
  group: "block",
  content: "inline*",
  attrs: { src: { default: "" }, ...mediaBlock.attrs, ...mediaBlock.uploadAttrs },
  // parseDOM, toDOM…
};

export const audio = () =>
  union(
    nodeSpecs.of({ audio: audioSpec }),
    mediaBlock({
      name: "audio",
      accept: (file) => file.type.startsWith("audio/"),
      link: (url) => (/\.(mp3|ogg|wav)$/.test(url) ? { src: url } : null),
    }),
  );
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

`mediaBlock.attrs` adds `width`, `align` and `aspectRatio`, and `mediaBlock.uploadAttrs` adds `upload` and `uploadName`. `mediaBlock.parseFigure(element)` and `mediaBlock.figureAttrs(attrs)` read and write them on a `<figure>`, and `mediaBlock.parseWidth`, `mediaBlock.parseSize` and `mediaBlock.parseAlign` read one attribute's value, for a node of your own that stores them elsewhere (an embed's frame).

### Pasted links

A link pasted alone on an empty line goes, in order:

1. To the first kind whose `fileURL` takes it: it becomes that block.
2. To the first kind whose `pasteLink` takes it: it becomes an embed, or a link a menu offers to turn into one.
3. To the text, as a link pasted anywhere else does.

`mediaBlock.pasteURL(view, url)` runs these steps, and `mediaBlock.isSafeSrc(src, kind?)` says whether a block may load an address.

## Commands

Every command that takes `pos` works on the selected block when `pos` is left out. One that takes nothing else is the command for the selected block, with an `…At(pos)` creator for another.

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

`mediaBlock.attrsOf(node)` reads a block's `width`, `align` and `aspectRatio`; `MediaBlockAttrsOf<N>` types the rest of a kind's attributes (`ImageAttrs`, `VideoAttrs`, `FileAttrs`).

## React

`@editor-components/media/react` has `image()`, `video()` and `file()` drawn with React: the root entry's features with their views (`image.views()`, `video.views()`, `file.views()` alone). Each takes `{ component }` for a view of your own.

The views are built from the headless parts in `MediaBlock`: `Root`, `Frame`, `Resize`, `Shield`, `Placeholder`, `Status` and `Caption`, over `useMediaBlock()`, which reads the block the part is in. They have no style of their own. The root has these attributes:

- `data-slot="media-block"`, and the kind's attribute (`data-node="image"`).
- `data-align`, and `data-layout` past the text column.
- `data-selected`, `data-caption="hidden"` and `data-resizing`.
- `data-status`: `empty`, `uploading`, `failed`, `stale` or `ready`. `data-empty` is set when the status is `empty`.
- `aria-busy` while the block uploads.
- Its size, in `--editor-media-width`, `--editor-media-height` and `--editor-media-aspect`.

`Status` says how far an upload has got and the file's name, or that it failed (with Retry on the peer that has the file, Remove elsewhere) or didn't finish (with Remove). `useMediaBlock()` has `uploadName`, `canRetry`, `retry` and `remove` for a status of your own. A file's row is `MediaBlock.FileRow` (`[data-slot=file-row]`, its children after the link), and `useFileBlock()` gives its state and actions (`download`, `rename`, `replace`, `retry`, `remove`). `@editor-components/media/styles.css` styles every part in shadcn's variables (`--border`, `--muted`, `--muted-foreground`, `--radius`). Its words are phrases, translated with core's `phrases` facet.

Resize handles are focusable separators. The arrow keys move one ten pixels a press, or fifty with Shift, and a centered block grows on both sides.

`useMediaToolbar({ types? })` gives the block selected or under the pointer, with `anchor`, `popupProps`, `setAlign`, `setSize` (a share of the column), `setWidth`, `setLayout`, `toggleCaption`, `replace` and `remove`. `useMediaPicker({ types? })` gives the open picker, with `submit(url, attrs?)`, `upload(file, attrs?)` and `close`. `useImageToolbar` and `useImagePicker` add alt text. `useVideoToolbar`, `useVideoPicker` and `useFilePicker` are the same for their kinds. The registry's `image-controls`, `video-controls`, `media-controls` and `file-block` build toolbars, pickers and a file menu from them, on Base UI.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `image()`, `video()` and `file()` bring their Markdown rules (`image.markdown` and the others): an image is `![alt](src "title")`, in a `:::figure{width align}` container with its caption when it has one; videos and files are containers, `:::video{src}` and `:::file{src name}`. Aspect ratios and uploads in progress are left out.

## License

MIT.
