# @editor-components/message

Displays a message that people read but don't edit: a sent message, or a model's reply streaming in as Markdown. It uses the same schema and node views as the box that wrote it, so mentions, emoji, links, lists, code blocks and math look the same in both.

## Installation

```bash
npm install @editor-components/message @editor-components/core @editor-components/markdown @editor-components/react
```

`/react` needs `@editor-components/react` and `@handlewithcare/react-prosemirror`. Without React, the package provides only `copyOf`.

## Usage

Create the message's extension once, outside the component. It holds the composer's nodes and marks, and the node views to draw (`codeBlock.views()` for a header with Copy). Each extension brings its own Markdown rules. Messages that share an extension value share one schema and one Markdown parser.

```tsx
import { codeBlock } from "@editor-components/code-block/react";
import { union } from "@editor-components/core";
import { bold } from "@editor-components/extensions/bold";
import { code } from "@editor-components/extensions/code";
import { doc } from "@editor-components/extensions/doc";
import { italic } from "@editor-components/extensions/italic";
import { link } from "@editor-components/extensions/link";
import { list } from "@editor-components/extensions/list";
import { paragraph } from "@editor-components/extensions/paragraph";
import { Message } from "@editor-components/message/react";
import type { Node } from "prosemirror-model";

/** A message's nodes and marks, as the box that wrote it has them; `/react`'s `codeBlock` draws a header with Copy. */
const view = union(doc(), paragraph(), list(), bold(), italic(), code(), link(), codeBlock());

interface Turn {
  id: string;
  doc?: Node;
  markdown?: string;
  streaming: boolean;
}

function Conversation({ turns }: { turns: Turn[] }) {
  return turns.map((turn) => (
    <Message.Root key={turn.id} extension={view} content={turn.doc} markdownSource={turn.markdown} streaming={turn.streaming}>
      <Message.Content />
    </Message.Root>
  ));
}
```

- `content` is a ProseMirror document, such as the one a composer's `onSend` passes, or its JSON. A document from another schema with the same nodes is converted to the message's schema.
- `markdownSource` is Markdown, parsed by the extension's rules.
- `streaming` means more of `markdownSource` is coming. Pass the whole text so far each time.
  - Only the block being written is parsed again. React keeps the earlier blocks' elements, so finished text never flashes or remounts.
  - The block being written displays as it will when finished. An open `**`, `*`, `_`, `~~` or `` ` `` is closed, and a link's text shows before its URL arrives. A line that is only a marker so far (`-`, `1.`, `#`, `>`, a fence's first backticks) waits for its text. An open code fence shows its code as it arrives.
  - The root has `data-streaming`, and a caret, `[data-slot=message-caret]`, follows the last character.
  - When `streaming` becomes false, the message is parsed exactly as `Markdown.parse` parses it. Blocks that parse the same keep their elements.

`Message.Root` is `[data-slot=message]`. Put `Message.Content` inside for the text, and your own name, time or actions around it. `useMessage()` returns the message's `doc` and `streaming` to any part inside it.

## No editor view

A message renders with `Editor.Static` from `@editor-components/react`. This is react-prosemirror's static mode: node views render as React components, with no `EditorView`. Each message costs a React tree, not a view, DOM observer and selection. It also renders on a server: `renderToString` returns the message's HTML.

Node views run as in an editor, without their editing parts:

- `useEditable()` is false and `useMode()` is `"view"`.
- `useEditorView()` is null.
- `Editor.Content` has `contenteditable="false"` and no textbox role.

A code block shows Copy, but not its language menu or Wrap.

## Selection and copy

Text selects as on any page. Copying inside one block copies that block's text, such as a code block's exact code without its header. Copying across blocks copies Markdown, with each mention as its text. HTML is copied too, so an editor pastes the marks and mentions.

`copyOf(range, { root, schema, markdown? })` does the same without React. It returns `{ text, html }` for a DOM range inside a message's content, or null when the range extends outside it.

## Styling

`Message.Content` is `[data-slot=editor-content]`, so `base.css`, each package's `styles.css` and a look (`.style-<name>`) style it like the composer's text. This package's `styles.css`, in the `editor-components.message` layer, adds a pulsing dot after the text while more is coming. The dot stays under reduced motion. The text uses the editor's tokens (`--editor-font`, `--editor-font-size`, `--editor-block-gap`); a look sets them on `[data-slot=message]`.

The registry's `message` component is a styled `Message`, plain or in a bubble. It also provides `messageView(options)`: `message-composer`'s `message(options)` with Markdown rules and code blocks with Copy.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/message` | `copyOf`, `Copied`, `CopyOptions` |
| `@editor-components/message/react` | `Message.Root`, `Message.Content`, `useMessage`, `UseMessage` |
| `@editor-components/message/styles.css` | The message's text and caret |

## License

MIT.
