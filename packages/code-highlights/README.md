# @editor-components/code-highlights

Syntax highlighting for code blocks, with [`@pierre/highlights`](https://diffs.com/highlights): a WebAssembly highlighter with 190 languages and Shiki's themes.

Each code block keeps a live tokenizer. An edit is sent to it as an edit, the tokenizer re-reads from the changed line until its state matches what it had before, and only those lines get new decorations. Typing in a long block costs about what it does in a short one.

## Installation

```bash
npm i @editor-components/code-highlights @pierre/highlights
```

## Usage

```ts
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineCodeHighlights } from "@editor-components/code-highlights";

const extension = union(
  defineBasicExtension(),
  // Imported the first time a code block has a language, so the Wasm stays off the first paint.
  defineCodeHighlights({ highlights: () => import("@pierre/highlights") }),
);
```

A block is highlighted in its `language`. One with no language, or one Pierre has no lexer for, stays plain. Pass the module itself (`import * as highlights from "@pierre/highlights"`) to highlight from the first render.

For an editor not built with `@editor-components/core`, `codeHighlightsPlugin(options)` is the same as a ProseMirror plugin. It highlights any node whose spec has `code: true`.

## Themes

By default each token gets Pierre Light and Pierre Dark in one `light-dark()` color, so the page's `color-scheme` picks one and switching needs no re-highlight. `options` go to Pierre as they are:

- One theme: `{ options: { theme: pierreDark } }`.
- Custom properties: `{ options: { themes: { light, dark }, defaultColor: false } }` gives tokens `--hls-light` and `--hls-dark` to choose between in your CSS.

## Styling

A token is `<span class="highlights" style="color:…">`. The block gets the theme's colors as `--prosemirror-highlight` and `--prosemirror-highlight-bg`, to use if you want the theme's background:

```css
.ProseMirror pre {
  color: var(--prosemirror-highlight, inherit);
  background: var(--prosemirror-highlight-bg, transparent);
}
```

## License

MIT. `@pierre/highlights` is Apache-2.0.
