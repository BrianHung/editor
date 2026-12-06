# @editor-components/file

File attachments for `@editor-components/core`: a file on its own line, shown as its icon, name and size. Clicking it downloads the file, or opens it in a new tab when it is on another site. Paste, drop, upload or link one.

## Installation

```bash
npm i @editor-components/file
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineFile } from "@editor-components/file";
import { defineFileViews } from "@editor-components/file/react";
import { defineImage } from "@editor-components/image";
import { defineMediaUpload } from "@editor-components/media";

const extension = union(
  defineBasicExtension(),
  defineImage(),
  defineFile(),
  defineFileViews(),
  // Where every pasted, dropped or chosen file goes, images included.
  defineMediaUpload(async (file, { onProgress }) => ({ src: await myStorage.put(file, { onProgress }) })),
);
```

`defineMediaUpload` sets one upload for every media block. It returns the URL the block keeps, and may call `onProgress({ loaded, total })` as it goes. Without it, files become `data:` URLs.

| Input | Result |
|---|---|
| Pasting or dropping a file | A file block goes in at once, with the file's name, and shows the upload's progress. An image file becomes an image instead, when `defineImage()` is there |
| A file that fails to upload | The block stays and says so, with Retry |
| `insertFile()` | An empty block, selected, with its picker open |
| A link in the picker | The file at that address, named by its last path segment |

Arrows, Enter, Backspace and Escape work as on every media block; see `@editor-components/media`.

## Node

`file` is an atom with `src` (empty while it waits for a file), `name`, `size` in bytes (`null` when it isn't known) and `mimeType`. In HTML it is `<div data-file data-size="…" data-mime-type="…"><a href="…" download="…">name</a></div>`. Only `http:`, `https:`, `blob:` and `data:` sources are kept. Its text is its name, so it counts and copies as that.

## Commands

`insertFile(attrs?)` and `setFileAttrs(pos, attrs)` (rename with `{ name }`). `formatFileSize(bytes)` gives a size as people read it (`24.5 KB`), and `fileAttrsOf(file)` a `File`'s attributes.

## React

`@editor-components/file/react` draws the row: a link with the name and size, a `<progress>` while it uploads, an alert and a Retry button when that failed, and a button that opens an empty block's picker. `useFileBlock(nodeProps, props)` gives its state (`status`, `progress`, `href`) and its actions (`download`, `rename`, `replace`, `retry`, `remove`), for a view of your own: `defineFileViews(MyView)`. `useFilePicker()` gives what a picker needs. `@editor-components/react/content.css` styles it from the `--editor-file-*` tokens. The registry's `file-block` adds a menu (Download, View original, Rename, Replace, Delete) and the picker, on Base UI. For other words, wrap the editor in `<FileLabels.Provider value={…}>`.

## License

MIT.
