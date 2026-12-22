# @editor-components/basic

A complete editor setup in one extension: the blocks, marks, keys and clipboard of `@editor-components/extensions`, plus code blocks.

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

`basicSetup()` has every block and mark in `@editor-components/extensions` except callouts. It adds code blocks, keys to move and duplicate blocks, the gap cursor, a drop indicator, click-below-to-write, and copy and paste with Word, Google Docs and Notion. Callouts, alignment, a trailing paragraph, placeholders, focus mode, typography and Markdown paste are opt-in. For a smaller editor, pick extensions from `@editor-components/extensions` instead.

`" ` makes a quote and `> ` a toggle list. Lists use ProseMirror's nested list schema, with separate nodes for to-dos and toggle lists.

## Customizing basicSetup: copy it

`basicSetup()` takes no options. To change an extension's options, use flat lists or leave an extension out, copy its list ([`src/index.ts`](./src/index.ts)) into your code and edit it:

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

Each extension has its own options, so a setup is a list you own rather than one more layer of options.

This package depends on `extensions` and `code-block`; neither depends on it.
