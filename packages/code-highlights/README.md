# @editor-components/code-highlights

Syntax highlighting for code blocks, with [`@pierre/highlights`](https://diffs.com/highlights): a WebAssembly highlighter with 190 languages and Shiki's themes.

An edit re-highlights only the blocks it touches, and in each only the changed lines. Typing costs the same in a long block or a page of hundreds. Each editor has its own tokenizers in its state; destroying an editor frees only its own.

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
  codeHighlights({ highlighter: () => import("@pierre/highlights"), loadLanguage }),
);
```

A block is highlighted in its `language`. A block without a language, or in a language Pierre has no lexer for, stays plain.

`highlighter`, `loadLanguage` and `theme` are typed as `CodeHighlighter`, `CodeLexer` and `CodeTheme`: the parts of `@pierre/highlights` this package reads. Requiring a new minor of Pierre while it is 0.x, or a new major after 1.0, is a major release of this package.

## Loading

Code is plain until its highlighter loads. Then it is highlighted once and updated edit by edit:

1. `loadLanguage` loads each language the page uses, about 20 KB of Wasm each, and highlights its blocks whole.
2. `highlighter` loads next, when the browser is idle or the cursor enters code. It is Pierre's live tokenizer, with every lexer in one module (about 190 KB compressed). Until it arrives, colors move with the text as it is edited.

A read-only editor with `loadLanguage` loads `highlighter` only when its code changes, such as from a collaborator's edit. Editors made from one `codeHighlights` share what it loads. Without `loadLanguage`, `highlights` loads the first time a block has a language. To highlight from the first render, pass the module itself (`import * as highlights from "@pierre/highlights"`).

`loadLanguage` imports each language by name, in its own chunk. Any function from a name to a language module works, such as one that lists only your site's languages.

Any textblock whose spec has `code: true` is highlighted in its `language` attribute, including your own code nodes. One without `language`, such as `math_block`, stays plain.

## Themes

Code is colored by a theme object in JavaScript, or by CSS variables.

### A theme

By default each token gets Pierre Light and Pierre Dark in one `light-dark()` color. The page's `color-scheme` picks one, with no re-highlight. The themes load with the first language, or with `highlighter`.

`theme` takes any theme `@pierre/highlights` exports, or a light and a dark one:

```ts
import { codeHighlights } from "@editor-components/code-highlights";
import { githubDark, githubLight } from "@pierre/highlights";

codeHighlights({ highlighter: highlights, theme: githubDark });
codeHighlights({ highlighter: highlights, theme: { light: githubLight, dark: githubDark } });
```

The theme is fixed when the editor is created. To change it, create the extension again.

### CSS variables

`cssVariablesTheme` colors each token with a variable, `color: var(--editor-code-keyword, <fallback>)`:

```ts
import { cssVariablesTheme, codeHighlights } from "@editor-components/code-highlights";

codeHighlights({ highlighter: highlights, theme: cssVariablesTheme });
```

Set the variables on the editor or an ancestor. A class restyles one editor, with no re-highlight:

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

An unset variable falls back to the Pierre Light or Pierre Dark color. `@editor-components/react/tokens.css` sets the same defaults.

## Styling

A token is `<span data-code-token style="color:…">`. The block gets the theme's colors as `--editor-code-theme-foreground` and `--editor-code-theme-background`, for using the theme's background:

```css
.ProseMirror pre {
  color: var(--editor-code-theme-foreground, inherit);
  background: var(--editor-code-theme-background, transparent);
}
```

## License

MIT. `@pierre/highlights` is Apache-2.0.
