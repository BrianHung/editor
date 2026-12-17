# @editor-components/message

A message shown, not edited: a finished message, or an AI reply still streaming in as Markdown, drawn with the same schema and node views as the box that wrote it. Mentions, emoji, links, lists, code blocks with Copy and math look as they did in the composer, because they are the same nodes drawn by the same components and styles.

## Installation

```bash
npm install @editor-components/message @editor-components/core @editor-components/markdown @editor-components/react
```

`@editor-components/react` and `@handlewithcare/react-prosemirror` are for `/react`. Without React, the package gives `copyOf` alone.

## Usage

Make the message's extension once, outside the component: the composer's nodes and marks, and the node views you want drawn (`codeBlock.views()` for a header with Copy). Each feature brings its own Markdown rules. Every message drawn with the same extension value shares one schema and one Markdown parser.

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
    <Message.Root key={turn.id} extension={view} content={turn.doc} markdown={turn.markdown} streaming={turn.streaming}>
      <Message.Content />
    </Message.Root>
  ));
}
```

- `content` is a ProseMirror document (a composer's `onSend` gives one) or its JSON. A document from another schema with the same nodes, such as the box's, is read into the message's.
- `markdown` is Markdown, read by the extension's rules.
- `streaming` says more of `markdown` is coming. Give the whole text so far each time, with more on the end.
  - Only the block being written is read again. The blocks before it are the same nodes, so React keeps their elements: nothing finished flashes or mounts again.
  - The block being written reads as it will once finished. An open `**`, `*`, `_`, `~~` or `` ` `` is closed, and a link's text shows before its URL arrives. A line that is only a marker so far (`-`, `1.`, `#`, `>`, a fence's first backticks) waits for its text. An open code fence shows its code as it comes.
  - The root has `data-streaming`, and a caret, `[data-slot=message-caret]`, follows the last character.
  - When `streaming` turns false, the message is read exactly as `Markdown.parse` reads it, and the blocks that read the same keep their elements.

`Message.Root` is `[data-slot=message]`. Put `Message.Content` inside for the text, and anything of yours around it: a name, a time, actions. `useMessage()` gives any part inside the message's `doc` and `streaming`.

## No editor view

A message is drawn with `Editor.Static` from `@editor-components/react`: react-prosemirror's static mode, with the extension's node views as React components and no `EditorView`. A list of hundreds of messages costs a React tree each, not a view, a DOM observer and a selection each. It renders on a server too: `renderToString` gives the message's HTML.

Node views run as they do in an editor. Their editing parts aren't there:

- `useEditable()` is false and `useMode()` is `"view"`.
- `useEditorView()` is null.
- `Editor.Content` has `contenteditable="false"` and no textbox role.

A code block's Copy works, and its language menu and Wrap don't show.

## Selection and copy

The text selects as any page's does. A copy from inside one block gives that block's text: a code block's code, exactly, with none of its header. A copy across blocks gives Markdown, with each mention as its text. Either way the HTML goes beside it, for an editor to paste with its marks and mentions.

`copyOf(range, { root, schema, markdown? })` is the same without React: it returns `{ text, html }` for a DOM range inside a message's content, or null when the range leaves it.

## Styling

`Message.Content` is `[data-slot=editor-content]`, so `base.css`, each package's `styles.css` and a style (`.style-<name>`) draw it as they draw the composer's text. This package's `styles.css`, in the `editor-components.message` layer, adds:

| Token | Default |
|---|---|
| `--editor-message-font`, `--editor-message-font-size`, `--editor-message-line-height`, `--editor-message-font-weight` | The editor's own (`--editor-font`, …) |
| `--editor-message-block-gap` | `--editor-block-gap` |
| `--editor-message-caret-size`, `-gap`, `-radius`, `-color`, `-duration` | A dot after the text that pulses, still under reduced motion |
| `--editor-message-bubble-*` | A bubble, for the registry's `message` (`variant="bubble"`) |

The registry's `message` item is a styled `Message`, plain or in a bubble, and `messageView(options)`: `message-composer`'s `message(options)` with its Markdown rules and code blocks drawn with Copy.

## Entry points

| Import | Contents |
|---|---|
| `@editor-components/message` | `copyOf`, `Copied`, `CopyOptions` |
| `@editor-components/message/react` | `Message.Root`, `Message.Content`, `useMessage`, `UseMessage` |
| `@editor-components/message/styles.css` | The message's text and caret |

## License

MIT.
