# @editor-components/code-block

Code blocks for `@editor-components/core`, with a language, indenting, soft wrap and a caption. In React, each block has a header with a language menu, Copy and Wrap.

## Installation

```bash
npm install @editor-components/code-block
```

`basicSetup()` from `@editor-components/basic` already includes `codeBlock()`.

## Usage

```ts
import { doc } from "@editor-components/extensions/doc";
import { paragraph } from "@editor-components/extensions/paragraph";
import { codeBlock } from "@editor-components/code-block";

const extension = [doc(), paragraph(), codeBlock({ defaultLanguage: "typescript" })];
```

| Key | Action |
|---|---|
| ```` ``` ```` | Code block, in `defaultLanguage` |
| Tab, Shift+Tab | Indent or outdent the lines the selection touches |
| Enter | New line at the current line's indent |
| Backspace at the start | Turn the block into a paragraph, keeping its lines. A captioned block comes out of its figure, its caption, if it has text, the paragraph after; another peer typing in the caption at the same moment loses that typing, as no step can move the caption's text out of the figure and still map it |
| ⌘Enter | Leave the block |
| ⌘⌥C | Make the block code |
| ⌘⌥M | Go to the block's caption, starting one; from the caption, back to the code, taking an empty caption away |
| Enter, Escape in a caption | Go on to a line after the block; go back to the code |
| Backspace at the start of a caption | Take an empty caption away, or go back to the code |

`defaultLanguage` is a language, or a function called for each new block, such as one returning the last language picked.

Enter is always a new line. Each way of leaving the block from the keyboard is its own extension:

- `codeBlock.exitOnTripleEnter()`: Enter on a second blank line at the end, removing the blank lines.
- `codeBlock.exitOnArrowDown()`: ↓ from the last line of the document's last block.
- `codeBlock.exitOnClosingFence()`: Enter after a last line of only ```` ``` ````.

Their commands are `leaveCodeAfterBlankLines`, `leaveCodeBelow` and `leaveCodeAfterFence`. A message box, where ⌘Enter sends, needs one: `[codeBlock(), codeBlock.exitOnTripleEnter(), codeBlock.exitOnArrowDown()]`.

- `fenceOn: "enter"` makes the block, in that language, on Enter after ```` ```lang ````, not on the third backtick. `"space"` also accepts a space.
- `lineAfterFence` adds an empty paragraph after a fenced block at the document's end, for the cursor to leave to.
- `pasteFromEditor: "lines"` pastes VS Code code as indented paragraphs, one per line.
- `indentUnit` is what Tab indents by, at the caret or across selected lines: two spaces, `"\t"`, or null to leave Tab to the page. `codeBlock.indentLines(unit)`, bound on `indent`, indents at the line's start.
- `captions: false` removes captions: no `code_figure` or `code_caption` nodes, no caption keys, and pasted figures come in as code. `codeBlock.markdown({ captions: false })` drops fence captions too.

⌘⌥C, ⌘Enter, ⌘⌥M and a caption's Escape are named commands: `codeBlock.set`, `exitCodeBlock`, `toggleCodeCaption`, `exitCodeCaption`. Move one with `toggleCodeCaption.keys(["Mod-Shift-m"])`, or remove it with `.keys([])`.

Code copied from VS Code pastes as a block in its language. HTML from GitHub, GitLab and highlighters (`language-*`, `lang-*`) keeps its language. Languages are stored in lower case, with aliases resolved (`ts` is `typescript`).

A command without arguments is the `Command` itself; one with arguments returns one. Setters take the block's position last, defaulting to the selection's block. Commands that take nothing have an `…At(pos)` form for another block:

| Command | What it does |
|---|---|
| `codeBlock.set` | Makes the selected blocks code (⌘⌥C) |
| `codeBlock.exit` | Leaves the code, or its figure from a caption, for a paragraph after it (⌘Enter) |
| `codeBlock.exitCaption` | Leaves a caption for the end of its code (Escape) |
| `codeBlock.setLanguage(language, pos?)` | Sets the language, normalized |
| `codeBlock.setWrap(wrap, pos?)`, `codeBlock.toggleWrap`, `codeBlock.toggleWrapAt(pos)` | Long lines wrap or scroll |
| `codeBlock.setCaption(caption, pos?)` | Sets the caption's words, `""` for an empty one, or takes it away with `null` |
| `codeBlock.toggleCaption`, `codeBlock.toggleCaptionAt(pos)` | What ⌘⌥M does |
| `codeBlock.remove`, `codeBlock.removeAt(pos)` | Deletes the block, the cursor going to the block in its place |
| `codeBlock.openLanguageMenu`, `codeBlock.openLanguageMenuAt(pos)`, `codeBlock.closeLanguageMenu` | Opens or closes the language menu |
| `codeBlock.indent`, `indentCodeWith(unit)`, `codeBlock.indentLines(unit)`, `codeBlock.outdent`, `outdentCodeWith(unit)`, `codeBlock.newlineKeepingIndent`, `codeBlock.exitAfterBlankLines`, `codeBlock.exitAfterFence`, `codeBlock.exitBelow`, `codeBlock.toParagraph` | What the keys above do |

`codeBlock.languages` lists the languages a menu offers, as `CodeLanguage`s (`{ id, label }`). A header shows the label (`useCodeBlock().label`). Without React, `codeBlock.normalizeLanguage(text)` gives the stored id (`" TS "` is `"typescript"`, `"text"` is `""`), and `codeBlock.languageLabel(id)` its label, or the id if unknown.

The node is `code_block`, with `attrs.language` and `attrs.wrap` (`data-wrap` in HTML). Its spec, `codeBlock.spec`, is exported for your own schema.

A caption is a node. A `code_figure` (`codeBlock.figureSpec`) holds the code block and its `code_caption` (`codeBlock.captionSpec`, plain text). In HTML it is `<figure data-node="code-figure"><pre>…</pre><figcaption>…</figcaption></figure>`; any `<figure>` of a `<pre>` and a `<figcaption>` reads as one. The caption is document text: it undoes, syncs and selects like any text. While it exists, the figure holds the block's width (`blockWidth.set`).

## Header and language menu

```tsx
import { basicSetup } from "@editor-components/basic";
import { codeBlock } from "@editor-components/code-block/react";

const extension = [basicSetup(), codeBlock.views()];
```

`codeBlock()` from `/react` adds these views. With `basicSetup()`, add `codeBlock.views()` alone.

Each block gets a header (`[data-slot=code-header]`): the language button, then Copy and Wrap (`[data-slot=code-actions]`). An empty caption shows a placeholder (`data-placeholder`). The registry's components style them with shadcn/ui's variables. Their text is phrases, translated with core's `phrases` facet.

`CodeBlockHeader` is the default. For your own, pass `codeBlock.views({ header: Header })` and compose `CodeBlock.LanguageButton`, `CodeBlock.CopyButton` and `CodeBlock.WrapButton`, which take a button's props and an icon. Or read `useCodeBlock()`, which also gives `menuOpen`, `setMenuOpen`, `wrap`, `toggleWrap`, `captioned`, `toggleCaption` and `remove`.

`codeBlock.views({ preview })` draws a component under the code (`[data-slot=code-preview]`, outside the text), where `useCodeBlock()` works. `MermaidPreview` from `@editor-components/mermaid/react` draws a diagram there.

`codeBlock.views({ lineNumbers: true })` adds a line-number gutter (`[data-slot=code-gutter]`). It is hidden while lines wrap, and until a style sets `[data-slot=code-gutter] { display: block }`.

The language button opens the language menu. `usePopup(codeBlock.languageMenu)` from `@editor-components/react` gives `open`, the block as `target` (its `pos` and `language`), `close`, and the button as `anchor`. `codeBlock.offeredLanguages(languages, language)` is what to offer (the block's own first if the list lacks it), and `codeBlock.pickLanguageAt(pos, id)` sets the language and closes the menu. The registry's `code-language-menu` is a Base UI `Combobox` built on them.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `codeBlock()` brings its Markdown rules (`codeBlock.markdown({ captions })`). A code block is a fence with its language, such as ```` ```ts ```` or ```` ```mermaid ````. Wrap, caption and preview follow the language, where other renderers ignore them: `{wrap caption="…"}`. A captioned fence reads as a `code_figure`. Code in the language `math` is ```` ```math {} ````, since a bare ```` ```math ```` is an equation. GitHub reads only the first word, so it still shows an equation.

## License

MIT.
