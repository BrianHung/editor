---
"@editor-components/media": minor
---

First release. Images, videos and files, and the layer every media block shares, embeds included: a block selected whole, with a caption, width and alignment, a picker and uploads into a reserved box. Whether an upload is still going is presence, not history (`defineUploadPresence`): every peer shows it, and one its uploader abandoned shows as stale with Remove. React parts and hooks (`MediaBlock`, `useMediaBlock`, `useMediaToolbar`, `useMediaPicker`) in `/react`; Markdown rules in `/markdown`.

Breaking: removed `fileNameOf`, `fileAttrsFrom`, `pastedURL`, `MEDIA_ALIGNS` and the `uploadPresence` facet (use `defineUploadPresence`) from the root, and `downloadFile`, `MIN_MEDIA_WIDTH` and `MIN_MEDIA_HEIGHT` from `/react`; they were internals.

`defineImage()`, `defineVideo()` and `defineFile()` add the `"image"`, `"video"` and `"file"` block types to core's `blockTypes`, for `/` menus.
A block spec's `naturalWidth` (`defineImage({ naturalWidth: true })`, `defineVideo`) leaves `width` unset as a file or link goes in, so the block shows at its file's own width, no wider than its column; by default the measured width is stored.

The media keys (the arrows, Escape, ⌘⌥M) are a keymap in core's keymap facet at `Priority.high`, so an app can unbind or rebind them from a higher one.

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeMediaPicker`, `toggleMediaCaption` are now `Command` values, so write `closeMediaPicker(state, dispatch)` and bind `closeMediaPicker` in a keymap, not `closeMediaPicker()`.

Breaking: a command whose only argument was the block is the command for the selected block, with an `…At(pos)` creator for another: `removeMedia` and `removeMediaAt(pos)`, `editMediaCaption` and `editMediaCaptionAt(pos)`, `openMediaPicker` and `openMediaPickerAt(pos)`.

Breaking: a media block's `measure(src, document)` gets the editor's document to load the source in, and `measureImage` and `measureVideo` take it too; uploads draw their progress by the editor's window's frames, and a file downloads from the editor's document, so an editor in an iframe works as one in the page.
