---
"@editor-components/code-block": minor
---

First release. Code blocks with a language, indenting, soft wrap and a caption, and for React a header with a language menu (`useCodeLanguageMenu`), Copy and Wrap. Its Markdown rules are in `/markdown`.

Breaking: `codeCaptionFocusOf` and `clearCodeCaptionFocus` are no longer exported. `languageLabel(id)` and `normalizeLanguage(text)` are, from the root entry, for a header of your own without React; `useCodeBlock().label` is the header's label in React, and commands store a language normalized.

`defineCodeBlock()` adds the `"code"` block type to the `blockTypes` facet (`@editor-components/extensions/block-types`), so `/` menus, "Turn into" and toolbars offer code blocks wherever the extension is.

`useCodeBlock().copy` copies the block's own text, so Copy works in a block drawn without a view (`Editor.Static`).

Breaking: commands that take no arguments are the command itself, as prosemirror-commands' are, not a function returning one: `closeCodeLanguageMenu`, `codeBlockToParagraph`, `indentCode`, `leaveAfterBlankLines`, `newlineKeepingIndent`, `outdentCode` are now `Command` values, so write `closeCodeLanguageMenu(state, dispatch)` and bind `closeCodeLanguageMenu` in a keymap, not `closeCodeLanguageMenu()`.

Breaking: a caption is a node, not an attribute. A captioned code block is a `code_figure` holding the `code_block` and a `code_caption` (plain text), written as `<figure data-node="code-figure"><pre>…</pre><figcaption>…</figcaption></figure>`, so its words undo, sync and select as text. `code_block` has no `caption` attribute and no `data-caption`; `codeFigure` and `codeCaption` are exported for a schema of your own. The figure takes the block's width while the caption is there. In a caption, Enter goes on past the figure, Escape goes back to the code, and Backspace takes an empty one away. `useCodeBlock().caption` is `captioned`, the `<textarea>` and `[data-slot=code-caption]` are gone (the caption is `figure[data-node=code-figure] > figcaption`), and `CodeBlockLabels.caption` is gone. Markdown keeps `caption="…"` in the fence's attributes, and reads it as a figure. Documents with the old attribute are not read into figures.

Breaking: a command creator always takes an argument, and a command whose only argument was the block is the command for the selection's block, with an `…At(pos)` creator for another: `toggleCodeWrap` and `toggleCodeWrapAt(pos)`, `toggleCodeCaption` and `toggleCodeCaptionAt(pos)`, `deleteCodeBlock` and `deleteCodeBlockAt(pos)`, `openCodeLanguageMenu` and `openCodeLanguageMenuAt(pos)`. `setCodeBlock` is a `Command` value with no language; set one with `setCodeLanguage(language)`.

`defineCodeBlock({ captions: false })` leaves out the `code_figure` and `code_caption` nodes, ⌘⌥M and the caption's Enter, Backspace and Escape, for a schema without them; `defineCodeBlockMarkdown({ captions: false })` reads a fence's caption as the code alone. Captions stay on by default.

`outdentCode` asked without `dispatch` builds no transaction.

Breaking: `defaultCodeBlockLabels` is no longer exported. `CodeBlockLabels` takes any of its words and keeps English for the rest: `<CodeBlockLabels.Provider value={{ copy: "…" }}>`, with no spread of the defaults.

Breaking: `codeLanguageOf` and `codeCaptionOf` are gone: read `node.attrs.language`, and a code block's caption from its `code_figure`'s last child.

A language named like an `Object` member (`constructor`, `__proto__`, `toString`), from a fence, a paste or `setCodeLanguage`, is a language like any other; it used to throw while the block was made.

Breaking: `setCodeLanguage`, `setCodeWrap` and `setCodeCaption` fail where nothing would change (the language, wrapping or caption the block has, or no caption to take away), as prosemirror-commands' `setBlockType` does, rather than dispatching a step that changes nothing and adds an empty undo entry. `targetCodeBlock(state, pos?)` is exported: the code block a command acts on, its caption and figure included.

Code-block commands act on `code_block` only (`targetCodeBlock`, Backspace at a block's start, Tab, Enter, `setCodeLanguage`, `deleteCodeBlock`, the language menu), not on other code nodes: an equation's `math_block` is left alone, whichever extension comes first. A caption is added and taken away by wrapping and lifting the code in place, so positions in it (a comment, another peer's cursor) stay. `deleteCodeBlock` on a captioned block deletes its figure, rather than leaving an empty one. `prosemirror-transform` is a peer.

Leaving a block from the keyboard, each an extension beside `defineCodeBlock()` (were its options): `leaveCodeOnTripleEnter()` (was `leaveOnBlankLines`), `leaveCodeOnArrowDown()` (↓ from the last line of a block that ends the document), and `leaveCodeOnClosingFence()` (Enter after a last line of ```` ``` ````). Their commands are `leaveCodeAfterBlankLines` (was `leaveAfterBlankLines`), `leaveCodeBelow` and `leaveCodeAfterFence`. For Tiptap users, these are `exitOnTripleEnter` and `exitOnArrowDown`. `fenceOn: "enter"` makes a block on Enter after ```` ```lang ````, taking the language, and `indentUnit` is what Tab indents by.

`pasteFromEditor: "lines"` takes code copied from VS Code as a paragraph a line, its indent kept, where it would be a code block in its language.

`indentCodeLines(unit)` indents each line the selection touches at its start, the caret's line alone too, where `indentUnit` inserts at the caret.

Breaking (API freeze, see `docs/api-freeze.md`): `leaveCodeOnBlankLines`, `leaveCodeOnFence` and `leaveCodeDown` are `leaveCodeAfterBlankLines`, `leaveCodeAfterFence` and `leaveCodeBelow`; `defineCodeBlockViews`' `Header` and `Preview` options are `header` and `preview`, as every option is camelCase; `codeLanguages` was `CODE_LANGUAGES`; the header buttons take `render`.
