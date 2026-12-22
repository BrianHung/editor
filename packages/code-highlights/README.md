# @editor-components/code-highlights

Syntax highlighting for code blocks, with [`@pierre/highlights`](https://diffs.com/highlights): a WebAssembly highlighter with 190 languages and Shiki's themes.

An edit re-tokenizes only the code blocks it touched; every other block's decorations are mapped through it, so typing costs the same in a page of a few code blocks as in one of hundreds. Each touched block's live tokenizer is sent the edit as an edit, re-reads from the changed line until its state matches what it had before, and only those lines get new decorations, so typing in a long block costs about what it does in a short one. The editor's state holds the decorations and that editor's tokenizers, as CodeMirror's state holds its parse context: two editors made from one extension never share a tokenizer, and destroying one frees only its own. Each tokenizer is kept for the text it last saw, so a state used twice or left behind (a dry run, a transaction never shown) tokenizes its block again rather than reading a tokenizer out of step.

## Installation

```bash
npm install @editor-components/code-highlights @pierre/highlights@^0.6.0
```

## Usage

```ts
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { codeHighlights } from "@editor-components/code-highlights";
import { loadLanguage } from "@editor-components/code-highlights/languages";

const extension = union(
  basicSetup(),
  codeHighlights({ highlights: () => import("@pierre/highlights"), loadLanguage }),
);
```

A block is highlighted in its `language`. One with no language, or one Pierre has no lexer for, stays plain.

`highlights`, `loadLanguage` and `theme` are typed here (`CodeHighlighter`, `CodeLexer`, `CodeTheme`) as what this package reads of `@pierre/highlights`, which the module and its languages and themes satisfy as they are. A release of Pierre changes none of these types; one this package can't use is a new peer range, and requiring a new minor of Pierre while it is 0.x (a major once it is 1.0) is a major of this package (docs/releasing.md, "What a version promises").

## Loading

Code is plain until its highlighter arrives, then highlighted once, then kept up to date one edit at a time:

1. `loadLanguage` loads each language a page uses on its own, about 20 KB of Wasm, and highlights its blocks whole.
2. `highlights` loads next, once the browser is idle, or straight away when the cursor is in code. It is Pierre's live tokenizer, which re-reads only the lines an edit changes, with every lexer in one module (about 190 KB compressed). If code is edited before it is here, colors move with the text they belong to until it arrives.

A read-only editor doesn't load `highlights` while idle: with `loadLanguage` it loads it only once its code changes (a collaborator's edit). Every editor made from one `codeHighlights` shares what it loads. Without `loadLanguage`, `highlights` loads the first time a block has a language and does both. Pass the module itself (`import * as highlights from "@pierre/highlights"`) to highlight from the first render.

`loadLanguage` imports each of Pierre's languages by name, each in its own chunk. Any function from a name to a language module works, such as one that lists only the languages a site uses.

Any textblock whose spec has `code: true` is highlighted in its `language` attribute, so a code node of your own is too; one with no `language` (an equation's `math_block`) stays plain.

## Themes

There are two ways to color code: with a theme object in JavaScript, or with CSS variables.

### A theme

By default each token gets Pierre Light and Pierre Dark in one `light-dark()` color, so the page's `color-scheme` picks one and switching needs no re-highlight. They load with the first language, or with `highlights`.

`theme` takes any theme `@pierre/highlights` exports (Zed's format), or a light and a dark one in one `light-dark()` color:

```ts
import { codeHighlights } from "@editor-components/code-highlights";
import { githubDark, githubLight } from "@pierre/highlights";

codeHighlights({ highlights, theme: githubDark });
codeHighlights({ highlights, theme: { light: githubLight, dark: githubDark } });
```

A theme is set when the editor is created; changing it means creating the extension again.

### CSS variables

`cssVariablesTheme` colors each token with a variable, `color: var(--editor-code-keyword, <fallback>)`:

```ts
import { cssVariablesTheme, codeHighlights } from "@editor-components/code-highlights";

codeHighlights({ highlights, theme: cssVariablesTheme });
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
| `--editor-code-class` | A class where one is named or made (`class Foo`, `new Foo`); unset, the type's color |
| `--editor-code-variable` | Variables |
| `--editor-code-property` | Properties and object keys |
| `--editor-code-attribute` | Attributes |
| `--editor-code-tag` | Tags and selectors |

An unset variable falls back to Pierre Light's and Pierre Dark's color. `@editor-components/react`'s `tokens.css` sets the same defaults.

## Styling

A token is `<span data-code-token style="color:…">`. The block gets the theme's colors as `--editor-code-theme-foreground` and `--editor-code-theme-background`, to use if you want the theme's background:

```css
.ProseMirror pre {
  color: var(--editor-code-theme-foreground, inherit);
  background: var(--editor-code-theme-background, transparent);
}
```

## License

MIT. `@pierre/highlights` is Apache-2.0.
