---
"@editor-components/message": minor
---

First release. A message shown, not edited: `Message.Root` takes a ProseMirror document or its JSON (`content`), or Markdown (`markdown`), and draws it with the same extension, so the same schema and node views, as the box that wrote it (mentions, emoji, code blocks with Copy, math), through `Editor.Static`, with no `EditorView`, on a server too. `streaming` takes Markdown that grows token by token: only the block being written is read again, the blocks before it keep their elements, an open `**`, `` ` `` or link reads as it will once finished, a line that is only a marker so far waits, and a caret (`[data-slot=message-caret]`) follows the last character while the root has `data-streaming`. `Message.Content` is the text (`[data-slot=editor-content]`, drawn by the same styles as the composer's); copied, the text inside one block is its text, and across blocks Markdown with mentions as their text, beside the HTML. `useMessage()` gives a part the message's `doc` and `streaming`; `copyOf(range, root, schema)` is the copy without React. Its `styles.css` (layer `editor-components.message`) reads the new `--editor-message-*` tokens.

Copying inside one block keeps its line breaks: `copyOf` reads a `<br>` as a newline, where it dropped it. Without Markdown, blocks are their text a blank line apart, leaves as core's `leafText`: a divider or image is nothing, where it was a line.

Breaking: `copyOf(range, root, schema, markdown?)` writes Markdown across blocks only with the `Markdown` it is given (`markdownOf(state)`), and the blocks' text otherwise. `useMessage().markdown` is the extension's Markdown, or null without rules: `markdown.serialize(doc)` copies a message whole. The root entry no longer loads markdown-it.

`Message.Root` writes nothing while it renders: streamed Markdown is read on in a layout effect, before paint.
