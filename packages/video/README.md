# @editor-components/video

Videos for `@editor-components/core`: a video file on its own line in the browser's own player, with an optional caption, an alignment and a width. Paste, drop, upload or link one.

## Installation

```bash
npm i @editor-components/video
```

## Usage

```tsx
import { union } from "@editor-components/core";
import { defineEmbed } from "@editor-components/embed";
import { defineEmbedViews } from "@editor-components/embed/react";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineVideo } from "@editor-components/video";
import { defineVideoViews } from "@editor-components/video/react";

const extension = union(
  defineBasicExtension(),
  defineVideo({ upload: async (file, { onProgress }) => ({ src: await myStorage.put(file, { onProgress }) }) }),
  defineVideoViews(),
  defineEmbed(),
  defineEmbedViews(),
);
```

`upload` turns a file into the URL the video keeps. Without it, files become `data:` URLs, which is fine for short clips only.

| Input | Result |
|---|---|
| Pasting or dropping video files | Each uploads, then goes in as a block |
| Pasting a video file's address on an empty line | The video, as a block |
| `insertVideo()` | An empty block, selected, with its picker open |
| A link to a video file in the picker | The video |
| A YouTube, Vimeo or Loom link in the picker | An embed, when `defineEmbed()` is there |

Arrows, Enter, Backspace, Escape and ⌘⌥M work as on every media block; see `@editor-components/media`.

## Node

`video` has `src` (empty while it waits for a video), `poster`, `title`, `width` (CSS pixels, a percentage of the column such as `"100%"`, or `null` for its natural width, never wider than the column), `align` (`start`, `center` or `end`) and `layout` (`null`, or on a page `wide` or `full`); see `@editor-components/media`. In HTML it is `<figure data-video data-align="…" data-layout="…"><video controls preload="metadata"></video><figcaption>…</figcaption></figure>`; a bare `<video>` parses too. Only `http:`, `https:`, `blob:` and `data:video` sources are kept, and for `poster` `data:image`.

## React

`@editor-components/video/react` draws the player with a handle on each side to resize it, the caption's placeholder, and a button that opens an empty block's picker. `useVideoToolbar()` and `useVideoPicker()` give what a toolbar and a picker need. The registry's `video-controls` builds both on Base UI. For other words, wrap the editor in `<VideoLabels.Provider value={…}>`.

## License

MIT.
