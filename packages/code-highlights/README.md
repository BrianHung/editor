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

There are two ways to color code: with a theme object in JavaScript, or with CSS variables.

### A theme

By default each token gets Pierre Light and Pierre Dark in one `light-dark()` color, so the page's `color-scheme` picks one and switching needs no re-highlight. Both themes come from the `@pierre/highlights` module, so they load with it.

Any Pierre or Shiki-compatible theme works. `options` go to Pierre as they are:

```ts
import { githubDark, githubLight } from "@pierre/highlights";

defineCodeHighlights({ highlights, options: { theme: githubDark } });
defineCodeHighlights({ highlights, options: { themes: { light: githubLight, dark: githubDark }, defaultColor: "light-dark()" } });
```

With `defaultColor: false`, tokens get `--hls-light` and `--hls-dark` to choose between in your CSS. A theme is set when the editor is created; changing it means creating the extension again.

### CSS variables

`cssVariablesTheme` colors each token with a variable, `color: var(--editor-code-keyword, <fallback>)`:

```ts
import { cssVariablesTheme, defineCodeHighlights } from "@editor-components/code-highlights";

defineCodeHighlights({ highlights, options: { theme: cssVariablesTheme } });
```

Set the variables on the editor or any ancestor. A class restyles one editor, with no re-highlight:

```css
.solarized {
  --editor-code-keyword: #859900;
  --editor-code-string: #2aa198;
  --editor-code-comment: #93a1a1;
}
```

| Variable | Colors |
|---|---|
| `--editor-code-text` | Code no token matched |
| `--editor-code-comment` | Comments |
| `--editor-code-keyword` | Keywords, `this`, preprocessor directives |
| `--editor-code-operator` | Operators |
| `--editor-code-punctuation` | Brackets and delimiters |
| `--editor-code-string` | Strings |
| `--editor-code-regex` | Regular expressions and escapes |
| `--editor-code-number` | Numbers and booleans |
| `--editor-code-constant` | Constants, enum members, symbols |
| `--editor-code-function` | Functions and methods |
| `--editor-code-type` | Types, classes, namespaces |
| `--editor-code-variable` | Variables |
| `--editor-code-property` | Properties and object keys |
| `--editor-code-attribute` | Attributes |
| `--editor-code-tag` | Tags and selectors |

An unset variable falls back to Pierre Light's and Pierre Dark's color, listed in `codeTokens`. `@editor-components/react`'s `tokens.css` sets the same defaults.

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
