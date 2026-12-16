# @editor-components/basic

A ready editor for `@editor-components/core`: the blocks, marks, keys and clipboard of `@editor-components/extensions`, with code blocks from `@editor-components/code-block`, in one extension.

## Installation

```bash
npm install @editor-components/basic @editor-components/extensions @editor-components/code-block @editor-components/core
```

## Usage

```ts
import { defineBasicExtension } from "@editor-components/basic";
import { createState } from "@editor-components/core";

const state = createState(defineBasicExtension());
```

`defineBasicExtension()` has every block and mark in `@editor-components/extensions` but callouts, and code blocks, the keys that move and duplicate blocks, the gap cursor, where a drag will drop, a click below the last block to keep writing, and copy and paste with Word, Google Docs and Notion. Callouts, alignment, a trailing paragraph, placeholders, focus mode, typography and Markdown paste are opt-in. For a smaller editor, pick extensions from `@editor-components/extensions` instead.

Options:

- `lists`: `"nested"` (the default), ProseMirror's list schema with to-dos and toggle lists of their own, or `"flat"`, one `list` node per item of any kind ([prosemirror-flat-list](https://github.com/ocavue/prosemirror-flat-list)). The extension's type, `BasicExtension<"nested">` or `BasicExtension<"flat">`, names only the nodes of the lists given.
- `blockquote`: `defineBlockquote`'s options. Its `trigger` is `" ` by default here, with `> ` making a toggle list; `{ trigger: ">" }` makes `> ` a quote, as Markdown has it.
- `codeBlock`, `blockKeys`, `color` and `clipboard`: options for `defineCodeBlock`, `defineBlockKeys`, `defineColor` and `defineClipboard`.

This package sits above the others: it depends on `extensions` and `code-block`, so neither depends on it.
