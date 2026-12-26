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

`basicSetup()` has every block and mark in `@editor-components/extensions` except callouts. It adds code blocks, keys to move and duplicate blocks, the gap cursor, a drop indicator, click-below-to-write, and copy and paste with Word, Google Docs and Notion. Callouts, alignment, a trailing paragraph, focus mode, typography and Markdown paste are features to add beside it. For a smaller editor, pick extensions from `@editor-components/extensions` instead.

`" ` makes a quote and `> ` a toggle list. Lists use ProseMirror's nested list schema, with separate nodes for to-dos and toggle lists.

## Configuring basicSetup

Each feature takes its options, or `false` to leave it out, under its extension's name (`BasicSetupOptions`):

```ts
import { basicSetup } from "@editor-components/basic";
import { createState } from "@editor-components/core";
import { callout } from "@editor-components/extensions/callout";

const state = createState([
  basicSetup({
    codeBlock: false,
    heading: { levels: 3 },
    blockquote: { trigger: ">" }, // `> ` makes a quote, as Markdown has it
    flatList: true, // in place of list(), collapsibleList() and checklist()
    placeholder: "Write something…",
  }),
  callout(), // a feature beside it is one more entry
]);
```

This package depends on `extensions` and `code-block`; neither depends on it.
