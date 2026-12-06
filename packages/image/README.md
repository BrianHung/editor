# @editor-components/image

Images for `@editor-components/core`: blocks with an optional caption, an alignment and a width, and images in a line of text. Paste, drop or upload them.

## Installation

```bash
npm i @editor-components/image
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineImage } from "@editor-components/image";
import { defineImageViews } from "@editor-components/image/react";

const extension = union(
  defineBasicExtension(),
  defineImage({ upload: async (file, { onProgress }) => ({ src: await myStorage.put(file, { onProgress }) }) }),
  defineImageViews(),
);
```

`upload` turns a file into the URL the image keeps. Without it, files become `data:` URLs. While a file uploads, a placeholder shows where its image will go; a rejected upload leaves nothing behind.

| Input | Result |
|---|---|
| Pasting or dropping image files | Each uploads, then goes in as a block |
| Pasting an image's address on an empty line | The image, as a block |
| Pasting HTML | `<figure>` and an `<img>` alone in its paragraph as blocks; an `<img>` among words inline |
| `insertImage()` | An empty block, selected, with its picker open |

Arrows, Enter, Backspace, Escape and ⌘⌥M work as on every media block; see `@editor-components/media`.

## Nodes

`image_block` is an image on its own line. Its caption is its inline content. Its attributes are `src` (empty while it waits for an image), `alt`, `title`, `width` (CSS pixels, a percentage of the column such as `"100%"`, or `null` for the natural width), `align` (`start`, `center` or `end`) and `layout` (`null`, or on a page `wide` or `full`); see `@editor-components/media`. In HTML it is `<figure data-image-block data-align="…" data-layout="…"><img><figcaption>…</figcaption></figure>`, a percentage width being the image's `style`.

`image_inline` is an image in a line, as tall as the text: an atom with `src`, `alt` and `title`, written as `<img data-image-inline>`.

`alt` is `null` until someone writes it, and `""` for a decorative image.

For plain ProseMirror, the specs are exported as `imageBlock` and `imageInline`. Files and pasted addresses go through `@editor-components/media`.

## React

`@editor-components/image/react` draws image blocks on `@editor-components/media/react`: the image with a handle on each side to resize it, keeping its shape, the caption's placeholder, and a button that opens an empty block's picker. It has no look of its own; `@editor-components/react/content.css` styles it from the `--editor-media-*` tokens.

`useImageToolbar()` gives the image selected or under the pointer, an `anchor` to position a toolbar against, and `setAlign`, `setSize`, `setAlt`, `toggleCaption`, `replace` and `remove`. `useImagePicker()` gives the open picker, with `submit(url, { alt })` and `upload(file, { alt })`. The registry's `image-controls` builds both on Base UI.

Commands: `insertImage`, `insertImageInline` and `setImageAttrs`. For the rest, use the media commands, which work on any media block.

## License

MIT.
