# @editor-components/code-block

Code blocks for `@editor-components/core`, with a language, indenting, soft wrap and a caption, and a header with a language menu, Copy and Wrap for React.

## Installation

```bash
npm install @editor-components/code-block
```

`basicSetup()` from `@editor-components/basic` already includes `codeBlock()`.

## Usage

```ts
import { union } from "@editor-components/core";
import { doc } from "@editor-components/extensions/doc";
import { paragraph } from "@editor-components/extensions/paragraph";
import { codeBlock } from "@editor-components/code-block";

const extension = union(doc(), paragraph(), codeBlock({ defaultLanguage: "typescript" }));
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

`defaultLanguage` is a language, or a function read each time a block is made (to start in the last language picked, say). How the caret leaves a block from the keyboard is an extension of its own beside `codeBlock()`, whose Enter is always a new line, so blank lines can be typed freely: `codeBlock.leaveOnTripleEnter()` leaves on Enter on a second blank line at its end, removing the blank lines (Tiptap's `exitOnTripleEnter`, ProseKit's Enter); `codeBlock.leaveOnArrowDown()` on ↓ from the last line of a block that ends the document (`exitOnArrowDown`); and `codeBlock.leaveOnClosingFence()` on Enter after a last line of only ```` ``` ````, as a closing fence ends one in Markdown. Each binds its command (`leaveCodeAfterBlankLines`, `leaveCodeBelow`, `leaveCodeAfterFence`), as the composer's key behaviours do. A message box, whose ⌘Enter sends, wants one of them: `union(codeBlock(), codeBlock.leaveOnTripleEnter(), codeBlock.leaveOnArrowDown())`. `fenceOn: "enter"` makes a block on Enter after ```` ```lang ```` instead of as the third backtick goes in, taking the language. `fenceOn: "space"` makes one on the space after ```` ```lang ```` as well, as some chat boxes do. `lineAfterFence` puts an empty paragraph after a block a fence makes at the end, a line to leave the code for, as some chat boxes have; leaving the block from the keyboard then moves to it. `pasteFromEditor: "lines"` takes code copied from VS Code as a paragraph a line, its indent kept, where it would be a code block in its language. `indentUnit` is what Tab indents by: two spaces, `"\t"`, or null to leave Tab to the page; at the caret, or across the lines selected. To indent the caret's line at its start instead, bind `codeBlock.indentLines(unit)` on `indent`. `codeBlock({ captions: false })` leaves captions out: the schema has no `code_figure` or `code_caption`, ⌘⌥M and the caption's keys are not bound, and a figure in pasted HTML comes in as its code. Its Markdown rules (`codeBlock.markdown({ captions: false })`) then drop a fence's caption too. ⌘⌥C, ⌘Enter, ⌘⌥M and a caption's Escape are named commands (`codeBlock.set`, `exitCodeBlock`, `toggleCodeCaption`, `exitCodeCaption`): move one with `toggleCodeCaption.keys(["Mod-Shift-m"])`, or take it off with `.keys([])`.

Code copied from VS Code pastes as a block in its language. HTML from GitHub, GitLab and syntax highlighters (`language-*`, `lang-*`) keeps its language. Languages are stored lower case with common aliases resolved (`ts` is `typescript`).

Commands follow prosemirror-commands: one that takes no arguments is the `Command` itself, and one that takes arguments returns one. Those that set something take the block's position last (the code block's, or its figure's), and without it act on the block the selection is in. One that takes nothing else is the command for the selection's block, with an `…At(pos)` creator for another block:

| Command | What it does |
|---|---|
| `codeBlock.set` | Makes the selected blocks code (⌘⌥C) |
| `codeBlock.exit` | Leaves the code, or its figure from a caption, for a paragraph after it (⌘Enter) |
| `codeBlock.exitCaption` | Leaves a caption for the end of its code (Escape) |
| `codeBlock.setLanguage(language, pos?)` | Sets the language, normalized |
| `codeBlock.setWrap(wrap, pos?)`, `codeBlock.toggleWrap`, `codeBlock.toggleWrapAt(pos)` | Long lines wrap or scroll |
| `codeBlock.setCaption(caption, pos?)` | Sets the caption's words, `""` for an empty one, or takes it away with `null` |
| `codeBlock.toggleCaption`, `codeBlock.toggleCaptionAt(pos)` | What ⌘⌥M does |
| `codeBlock.delete`, `codeBlock.deleteAt(pos)` | Deletes the block, the cursor going to the block in its place |
| `codeBlock.openLanguageMenu`, `codeBlock.openLanguageMenuAt(pos)`, `codeBlock.closeLanguageMenu` | Opens or closes the language menu |
| `codeBlock.indent`, `indentCodeWith(unit)`, `codeBlock.indentLines(unit)`, `codeBlock.outdent`, `outdentCodeWith(unit)`, `codeBlock.newlineKeepingIndent`, `codeBlock.leaveAfterBlankLines`, `codeBlock.leaveAfterFence`, `codeBlock.leaveBelow`, `codeBlock.toParagraph` | What the keys above do |

`codeBlock.languages` (each a `CodeLanguage`, `{ id, label }`) lists the languages a menu offers. A language is stored in lower case with its alias resolved (`TS` is `typescript`), and a header shows its label (`useCodeBlock().label`). A header of your own, without React, uses the same two: `codeBlock.normalizeLanguage(text)` stores what someone typed or pasted (`" TS "` is `"typescript"`, `"text"` is `""`), and `codeBlock.languageLabel(id)` names it (`"TypeScript"`, or the id itself for a language not in the list). The node is `code_block` (its spec, `codeBlock.spec`, is exported for a schema of your own), with `attrs.language` and `attrs.wrap` (`data-wrap` in HTML).

A caption is a node, as a figure's is: a `code_figure` (`codeBlock.figureSpec`) holds the code block and then its `code_caption` (`codeBlock.captionSpec`, plain text, no marks), written as `<figure data-node="code_figure"><pre>…</pre><figcaption>…</figcaption></figure>`; anyone's `<figure>` of a `<pre>` and a `<figcaption>` reads as one. The caption's words are the document's, so they undo, sync and select as any text does. The figure is the block on the page: it takes the block's width (`blockWidth.set`) while the caption is there, giving it back to the code when it goes.

## Header and language menu

```tsx
import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { codeBlock, useCodeLanguageMenu } from "@editor-components/code-block/react";

const extension = union(basicSetup(), codeBlock.views());
```

`codeBlock()` from `/react` is the root `codeBlock()` with these views; beside `basicSetup()`, which has the root one, add `codeBlock.views()` alone.

Each block gets a header (`[data-slot=code-header]`): its language button at the start, and Copy and Wrap grouped at the end (`[data-slot=code-actions]`) as icon buttons, and an empty caption shows a placeholder (`data-placeholder`). Its `styles.css` (`@editor-components/code-block/styles.css`) styles them from the `--editor-code-header-*` and `--editor-code-caption-*` tokens. Its words are phrases, translated with core's `phrases` facet. `CodeBlockHeader` is that default. Pass `codeBlock.views({ header: Header })` to draw your own: compose the parts, `CodeBlock.LanguageButton`, `CodeBlock.CopyButton` and `CodeBlock.WrapButton` (each wired to its block, taking a button's props and your own icon as children), or read `useCodeBlock()`, which also gives `menuOpen`, `setMenuOpen`, `wrap`, `toggleWrap`, `captioned`, `toggleCaption` and `remove`.

`codeBlock.views({ preview })` draws a component under the code (`[data-slot=code-preview]`, not part of the text), with `useCodeBlock()` available inside it; `MermaidPreview` from `@editor-components/mermaid/react` draws a diagram there.

`codeBlock.views({ lineNumbers: true })` adds a gutter of line numbers before the code (`[data-slot=code-gutter]`, not part of the text). It is hidden until a style sets `--editor-code-line-numbers-display: block`, and while lines wrap; `--editor-code-line-number-foreground` and `--editor-code-gutter-gap` style it.

The button opens the block's language menu. `useCodeLanguageMenu({ languages, onPick })` gives what a combobox needs: `open`, the block's `language`, the `languages` to offer, `pick`, `close`, and an `anchor`, the button, to position it against. The registry's `code-language-menu` is a Base UI `Combobox` built on it. `onPick` hears each choice, to start the next block in the last language picked.

## Markdown

With [`@editor-components/markdown`](../markdown/README.md), `codeBlock()` brings its Markdown rules (`codeBlock.markdown({ captions })`, from an entry without markdown-it): a code block is a fence with its language, ```` ```ts ````, and Mermaid's is ```` ```mermaid ````. Wrapping, the caption and Mermaid's preview go after the language, where renderers ignore them: `{wrap caption="…"}`. A fence with a caption reads as a `code_figure`. Code in the language `math` is ```` ```math {} ````, since a bare ```` ```math ```` reads as an equation; GitHub reads only an info string's first word, so it shows such a block as an equation.

## License

MIT.
