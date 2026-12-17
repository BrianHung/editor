# @editor-components/basic

A ready editor for `@editor-components/core`: the blocks, marks, keys and clipboard of `@editor-components/extensions`, with code blocks from `@editor-components/code-block`, in one extension.

## Installation

```bash
npm install @editor-components/basic @editor-components/extensions @editor-components/code-block @editor-components/core
```

## Usage

```ts
import { basicSetup } from "@editor-components/basic";
import { createState } from "@editor-components/core";

const state = createState(basicSetup());
```

`basicSetup()` has every block and mark in `@editor-components/extensions` but callouts, and code blocks, the keys that move and duplicate blocks, the gap cursor, where a drag will drop, a click below the last block to keep writing, and copy and paste with Word, Google Docs and Notion. Callouts, alignment, a trailing paragraph, placeholders, focus mode, typography and Markdown paste are opt-in. For a smaller editor, pick extensions from `@editor-components/extensions` instead.

`" ` makes a quote and `> ` a toggle list. Lists are nested: ProseMirror's list schema, with to-dos and toggle lists of their own.

## Customizing basicSetup: copy it

`basicSetup()` takes no options, as CodeMirror's `basicSetup` doesn't. To change a feature's options, use flat lists or leave a feature out, copy its list of features ([`src/index.ts`](./src/index.ts)) into your own code and edit it there:

```ts
import { union } from "@editor-components/core";
import { blockquote } from "@editor-components/extensions/blockquote";
import { doc } from "@editor-components/extensions/doc";
import { flatList } from "@editor-components/extensions/flat-list";
import { paragraph } from "@editor-components/extensions/paragraph";
// …the rest of basicSetup's imports

export const mySetup = () =>
  union(
    doc(),
    paragraph(),
    flatList(), // in place of list(), collapsibleList() and checklist()
    blockquote({ trigger: ">" }), // `> ` makes a quote, as Markdown has it
    // …the rest of basicSetup's features, as they are or with your options
  );
```

Each feature is its own function with its own options, so an editor's setup is a list you own, not a second set of options for every feature in it.

This package sits above the others: it depends on `extensions` and `code-block`, so neither depends on it.
