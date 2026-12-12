---
"@editor-components/media": minor
---

First release. Images, videos and files, and the layer every media block shares, embeds included: a block selected whole, with a caption, width and alignment, a picker and uploads into a reserved box. Whether an upload is still going is presence, not history (`defineUploadPresence`): every peer shows it, and one its uploader abandoned shows as stale with Remove. React parts and hooks (`MediaBlock`, `useMediaBlock`, `useMediaToolbar`, `useMediaPicker`) in `/react`; Markdown rules in `/markdown`.

Breaking: removed `fileNameOf`, `fileAttrsFrom`, `pastedURL`, `MEDIA_ALIGNS` and the `uploadPresence` facet (use `defineUploadPresence`) from the root, and `downloadFile`, `MIN_MEDIA_WIDTH` and `MIN_MEDIA_HEIGHT` from `/react`; they were internals.

`defineImage()`, `defineVideo()` and `defineFile()` add the `"image"`, `"video"` and `"file"` block types to the `blockTypes` facet (`@editor-components/extensions/block-types`), for `/` menus.
A block spec's `naturalWidth` (`defineImage({ naturalWidth: true })`, `defineVideo`) leaves `width` unset as a file or link goes in, so the block shows at its file's own width, no wider than its column; by default the measured width is stored.

The media keys (the arrows, Escape, ⌘⌥M) are a keymap in core's keymap facet at `Priority.high`, so an app can unbind or rebind them from a higher one.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeMediaPicker`, `toggleMediaCaption` are now `Command` values, so write `closeMediaPicker(state, dispatch)` and bind `closeMediaPicker` in a keymap, not `closeMediaPicker()`.

Breaking: a command whose only argument was the block is the command for the selected block, with an `…At(pos)` creator for another: `removeMedia` and `removeMediaAt(pos)`, `editMediaCaption` and `editMediaCaptionAt(pos)`, `openMediaPicker` and `openMediaPickerAt(pos)`.

Breaking: a media block's `measure(src, document)` gets the editor's document to load the source in, as the image's and the video's own measures do; uploads draw their progress by the editor's window's frames, and a file downloads from the editor's document, so an editor in an iframe works as one in the page.

The upload state reads every effect of a transaction in order, so an upload retried and then failed in one transaction has failed. A block's per-window drag store is made when it subscribes, not while it renders. `insertImageInline` asks the parent whether an image can replace the selection (`canReplaceWith`), not whether one could start it.

Breaking: the root entry exports what an app or a media block of its own needs, 48 runtime exports down to 39 (68 to 58 across the entries). `isMedia`, `mediaSourceOf`, `mediaWidthCSS`, `spansWidth` and `mediaUploadAt` are the `/react` entry's own plumbing (`#internal`); `useMediaBlock()` gives a block's upload. `isFileURL` and the node specs `imageNode`, `imageInlineNode`, `videoNode` and `fileNode` are no longer exported: `defineImage`, `defineVideo` and `defineFile` add them.

Media Markdown reads a width or alignment the schema refuses as the default (`parseWidth`, and the new `parseAlign`), so a `:::figure{align="banana"}` makes a valid document.

The Markdown rule says which nodes it writes as containers (`containers`), so a container around them takes the longer fence.

Breaking: `defaultMediaLabels` is no longer exported. `MediaLabels` takes any of its words and keeps English for the rest: `<MediaLabels.Provider value={{ caption: "…" }}>`, with no spread of the defaults.

Markdown reads a block's width with `parseWidth`, as its HTML does: a width that isn't a number or a percentage is left out.

A key or a press in a control inside an image, video or file block in an editor in an iframe is the control's: the block's `stopEvent` told the target's node by `nodeType` (core's `isDOMNode`), where `instanceof Node` was false for every node of the frame.

`setMediaLink(url)` made once and run again gives the link to the block whose picker is open then, not the first one it ran on. A file dragged in from the desktop raises the frames' shield as a drag from the page does (`dragenter`, not only `dragstart`), so it can be dropped over an embed or a video.

Breaking: `setMediaAttrs` (and `setMediaAlign`, and embed's `setEmbedAttrs` through it) fails when the block has every attribute given already, or takes none of them, rather than dispatching a step that changes nothing.

A cancelled resize (`pointercancel`, or the pointer's capture lost) stores nothing.
